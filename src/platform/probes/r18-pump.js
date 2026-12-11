"use strict";
/* ================= R18 · 确定性泵与场景尺寸分桶（探针工具） =================
 * __pumpSim(seconds)：按主循环 loop() 的同一换算（dtMin = dt × simMinutesPerRealSecond
 * × S.speed；step 只在 S.running 时推进）以固定切片同步泵 step + updateScene——车辆、
 * 人员、码垛视觉状态机全部随泵推进，与真实帧循环的区别仅在不渲染、不移相机。
 * 无头/软件渲染环境真实帧时可达秒级且 dt 被钳制，活页面采样会被时间稀释失真；
 * 车辆节拍类探针一律走本泵（R17 诊断定案：活页面 1fps 下 AGV 表观速度仅标称 ~4%）。
 * __sceneStats()：全场可见渲染数按世界包围盒最大边分桶（DrawCall 压减定位用，一次性遍历）。 */
window.__pumpSim = function(seconds, slice){
  /* 切片默认 0.025：车辆相位推进是「每次 updateScene 至多推进一步」，0.1 切片在 2 倍速下
   * 单步车辆步长 6.6 仿真秒、相位量化会吞掉约 2/3 运力（实测出库 0.36 vs 细切片 ~1.5+/仿真分钟）；
   * 0.025 切片 ≈ 真机 40–60fps 的帧步，探针口径与真实运行一致。 */
  var dt = slice || 0.025, n = Math.max(1, Math.round(seconds / dt)), t = 0;
  for(var i = 0; i < n; i++){
    t += dt;
    if(S.running){ var dtMin = dt * CONFIG.simMinutesPerRealSecond * S.speed; if(dtMin > 0) step(dtMin); }
    updateScene(dt, t);
  }
  renderKpis();
  return { pumpedSec: seconds, simMin: Math.round(S.simMin * 10) / 10, finished: S.finished };
};
window.__sceneStats = function(){
  var buckets = { e06: 0, e12: 0, e25: 0, e52: 0, big: 0, instanced: 0, total: 0 };
  var box = new THREE.Box3(), v = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  scene.traverse(function(o){
    if(!(o.isMesh || o.isLine || o.isPoints) || !o.visible) return;
    var p = o; while(p){ if(!p.visible) return; p = p.parent; }
    buckets.total++;
    if(o.isInstancedMesh){ buckets.instanced++; return; }
    box.setFromObject(o);
    var e = box.getSize(v); var m = Math.max(e.x, e.y, e.z);
    if(m < 0.6) buckets.e06++; else if(m < 1.2) buckets.e12++; else if(m < 2.5) buckets.e25++; else if(m < 5.2) buckets.e52++; else buckets.big++;
  });
  return buckets;
};
/* ================= R18 · 读数口与探针包 =================
 * __r18()：本轮单一读数口（补偿系数/车辆电耗/满意度/远距剔除/DrawCall）。
 * __r18Probe.compRun(seconds, speed, compOn)：倍速补偿对照跑——设定倍速与补偿开关后
 * 以 __pumpSim 5 秒切片推进（车辆与内核同泵），逐片记录暂存占用，给出峰值、后段
 * 均值、满位占比、入库交付增量与守恒；开/关各跑一次即得对照（注意：两次跑是先后
 * 承接同一厂状态，比较时以「满位占比与后段回落」为主、绝对峰值为辅）。
 * __r18Probe.satRun(steps)：满意度情景跑——先 satForce(88) 跑固定步数统计客户新单
 * 到达数与平均规模，再用真实事件入口 satOnOrderSettled 制造两单逾期（满意度应即时
 * 下降），satForce(28) 后同口径复跑，到达应变稀、规模应变小，前后数字一并返回。 */
window.__r18 = function(){
  return { comp: vehComp(), palComp: palComp(), vehKwh: Math.round(VEH.totalKwh * 100) / 100,
           sat: window.__sat(), farCull: window.__farCull ? window.__farCull() : null,
           draw: drawProfile16(), perf: window.__perfSnapshot() };
};
function satForce(v){
  var C = CONFIG.r18.sat, i;
  SAT.orderOutcomes = []; SAT.qcOutcomes = [];
  for(i = 0; i < C.orderWindow; i++) SAT.orderOutcomes.push(i < Math.round(C.orderWindow * v / 100) ? 1 : 0);
  for(i = 0; i < C.qcWindow; i++) SAT.qcOutcomes.push(i < Math.round(C.qcWindow * v / 100) ? 1 : 0);
  SAT.fine24 = [];
  satRecompute();
  return SAT.value;
}
window.__r18Probe = {
  compRun: function(seconds, speed, compOn){
    var prevSpeed = S.speed, prevComp = VEH.compEnabled;
    S.speed = speed; VEH.compEnabled = !!compOn;
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var in0 = WH.inCases, done0 = (window.__palletizer ? window.__palletizer().completedPallets : 0), series = [], fullN = 0;
    var slotsFree0 = SLOTS.filter(function(s){ return !s.taken; }).length;
    var slices = Math.max(1, Math.round(seconds / 5));
    for(var i = 0; i < slices; i++){
      window.__pumpSim(5);
      var st = LOGI.stage.length;
      series.push(st);
      if(st >= CONFIG.r9.stagePos.length) fullN++;
    }
    var tail = series.slice(-3);
    var out = { speed: speed, compOn: !!compOn, comp: vehComp(), seconds: seconds,
      stageSeries: series, stagePeak: Math.max.apply(null, series),
      stageTailAvg: Math.round(tail.reduce(function(a, b){ return a + b; }, 0) / tail.length * 10) / 10,
      stageFullFrac: Math.round(fullN / slices * 100) / 100,
      inDelta: WH.inCases - in0, completedDelta: (window.__palletizer ? window.__palletizer().completedPallets : 0) - done0,
      slotsFreeStart: slotsFree0, bankEnd: (window.__palletizer ? window.__palletizer().bottleBank : null),
      vehKwh: Math.round(VEH.totalKwh * 100) / 100, wh: window.__whCheck() };
    S.speed = prevSpeed; VEH.compEnabled = prevComp;
    return out;
  },
  satRun: function(pumpSec){
    pumpSec = pumpSec || 3000;   /* 每阶段 __pumpSim 3000 秒 ≈ 1650 仿真分钟：到达计数进入两位数/高个位数，对照才有统计意义（实测每阶段约 1.5 分钟真实时间） */
    if(!S.running){ S.running = true; var pb2 = $("playBtn"); if(pb2) pb2.textContent = "⏸ 暂停"; }
    function phase(){
      var a0 = SAT.arrivals.length, v0 = SAT.value;
      /* 分块泵送（25 秒/块，块末 renderKpis 结单）：队列持续流动、到达不撞 queueCap 上限；
       * 结单节奏 13.75 仿真分钟 ≪ 交期富余，阶段内结单基本按时、满意度维持在强制值附近，
       * avgSatDuring（到达单自带的 sat 均值）即驱动到达的满意度实况；结单跌幅另由 eventDrop 段验。 */
      for(var pumped = 0; pumped < pumpSec; pumped += 25) window.__pumpSim(25);
      var arr = SAT.arrivals.slice(a0);
      return { arrivals: arr.length, avgSize: arr.length ? Math.round(arr.reduce(function(a, b){ return a + b.target; }, 0) / arr.length) : 0,
               avgSatDuring: arr.length ? Math.round(arr.reduce(function(a, b){ return a + (b.sat || 0); }, 0) / arr.length * 10) / 10 : null,
               satStart: Math.round(v0 * 10) / 10, satEndAfterSettle: Math.round(SAT.value * 10) / 10 };
    }
    satForce(88);
    var hi = phase();
    var vBefore = SAT.value;
    satOnOrderSettled({ overdueMin: 40, fine: 480 });
    satOnOrderSettled({ overdueMin: 40, fine: 480 });
    var vAfterLate = SAT.value;
    satForce(28);
    var lo = phase();
    return { pumpSecPerPhase: pumpSec, high: hi, low: lo, eventDrop: { before: vBefore, afterTwoLateOrders: vAfterLate },
             verdict: { fewerArrivalsWhenLow: lo.arrivals < hi.arrivals, smallerOrdersWhenLow: lo.avgSize <= hi.avgSize } };
  }
};
window.__r18Check = function(){
  var c17 = window.__r17Check();
  return { wh: c17.wh, fineAudit: c17.fineAudit, traceCheck: c17.traceCheck, soda: c17.soda,
           cssSafeArea: c17.cssSafeArea, healthModel: c17.healthModel, market: c17.market,
           palletizer: c17.palletizer, marketAudit: c17.marketAudit, bigScreen: c17.bigScreen,
           comp: vehComp(), sat: window.__sat(), farCull: window.__farCull ? window.__farCull() : null,
           draw: drawProfile16() };
};
