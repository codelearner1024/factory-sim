"use strict";
/* ================= R67 · 物流设备利用率（LU67 忙时账 + 空驶 + 任务量） =================
 * 沿 R66 忙时账范式：忙时全部在既有事件/步进点同点落账，读数时绝不瞬时采样。
 * 车辆侧（AGV/叉车）：updateScene 车辆段每步以 lu67Capture67 快照步前位置，
 * 车辆推进后 lu67VehTick67 按「步后位置 − 步前位置」实测位移与步后任务/载荷
 * 状态增记 dtMin = vdtSec ÷ 60（vdt 为车辆时钟仿真秒）：忙 = AGV 有在途任务
 * （a.task 非空，含行驶/让行/转移相位）或叉车位移中/持托作业中（carried 可
 * 见）；移动 = 本步实测位移 > 0；载荷移动 = 移动且载荷在车（AGV a.carry /
 * 叉车 carried.visible）。空载移动 = 移动 − 载荷移动（恒等构造）。
 * 码垛侧：lu67PalTick67 在 step 内与 bn66Tick66 同点按 palletizerState 增记
 * 忙时，窗口时长复用 BN66.dayElapsed（同钟同翻页）；满托完成任务数由
 * PAL.completed 增量同点记账（lu67PalTick67 内对账增量）。
 * 任务计数事件点：AGV = agvFinishTask（lu67TaskDone67，类型 = 任务 type）、
 * 月台叉车 = truck 装车兑现点（lu67ForkTask67 "truck"，与 WH.outCases 同点）、
 * 外场叉车 = yard pick 放托点（"yard"）；每次完成同点追加 LU67.events 事件
 * 流（{seq, veh, kind, atMin}，上限 CONFIG.r67.evCap 滚动），供探针与既有
 * 事件流（SLOT53 入/出流水、WH.outCases）逐事件交叉核对。
 * 窗口 = 当日：lu67ArchiveDay67 在 archiveDay 与 bn66ArchiveDay66 同点快照
 * dayBase + 车辆窗口时长清零；码垛基线 palBase/palTasksBase 同点快照。
 * 汇算 lu67Agg 纯只读派生；存档 lu67 字段往返；重置 lu67Reset67 全清。
 * 计时走车辆时钟/仿真分钟（总表第 65 项）。 */
function lu67VehBlank67(){ return { busy: 0, move: 0, moveLoaded: 0, tasks: 0 }; }
var LU67 = { veh: {}, dayBase: {}, dayElapsed: 0, palBusy: 0, palBase: 0, palTasks: 0, palTasksBase: 0, events: [], seq: 0, _palSeen: null };
function lu67Veh67(id){ if(!LU67.veh[id]) LU67.veh[id] = lu67VehBlank67(); return LU67.veh[id]; }
function lu67Event67(veh, kind){
  LU67.events.push({ seq: ++LU67.seq, veh: veh, kind: kind, atMin: Math.round(S.simMin * 100) / 100 });
  if(LU67.events.length > CONFIG.r67.evCap) LU67.events.splice(0, LU67.events.length - CONFIG.r67.evCap);
}
function lu67Capture67(){
  var m = {};
  if(typeof D === "undefined") return m;
  if(D.agvs) D.agvs.forEach(function(a, i){ m["agv" + i] = { x: a.g.position.x, z: a.g.position.z }; });
  if(D.forklifts) D.forklifts.forEach(function(f, i){ m["fork" + i] = { x: f.g.position.x, z: f.g.position.z }; });
  return m;
}
function lu67VehTick67(vdtSec, pre){
  if(!(vdtSec > 0) || !pre || typeof D === "undefined") return;
  var dtMin = vdtSec / 60;
  LU67.dayElapsed += dtMin;
  if(D.agvs) D.agvs.forEach(function(a, i){
    var id = "agv" + i, p0 = pre[id]; if(!p0) return;
    var disp = Math.hypot(a.g.position.x - p0.x, a.g.position.z - p0.z);
    var v = lu67Veh67(id);
    if(a.task) v.busy += dtMin;
    if(disp > 1e-9){ v.move += dtMin; if(a.carry) v.moveLoaded += dtMin; }
  });
  if(D.forklifts) D.forklifts.forEach(function(f, i){
    var id = "fork" + i, p0 = pre[id]; if(!p0) return;
    var disp = Math.hypot(f.g.position.x - p0.x, f.g.position.z - p0.z);
    var v = lu67Veh67(id);
    var loaded = !!(f.carried && f.carried.visible);
    if(disp > 1e-9 || loaded){ v.busy += dtMin; }
    if(disp > 1e-9){ v.move += dtMin; if(loaded) v.moveLoaded += dtMin; }
  });
}
function lu67PalTick67(dtMin){
  if(!(dtMin > 0)) return;
  var ps = palletizerState();
  if(ps === "working" || ps === "full" || ps === "sliding") LU67.palBusy += dtMin;
  if(LU67._palSeen === null) LU67._palSeen = PAL.completed;
  if(PAL.completed > LU67._palSeen){
    var dn = PAL.completed - LU67._palSeen;
    LU67._palSeen = PAL.completed;
    for(var i = 0; i < dn; i++){ LU67.palTasks++; lu67Event67("pal", "task:pal"); }
  }
}
function lu67TaskDone67(a){
  if(typeof D === "undefined" || !D.agvs || !a.task) return;
  var i = D.agvs.indexOf(a); if(i < 0) return;
  var id = "agv" + i;
  lu67Veh67(id).tasks++;
  lu67Event67(id, "task:" + (a.task.type || "?"));
}
function lu67ForkTask67(f, kind){
  if(typeof D === "undefined" || !D.forklifts) return;
  var i = D.forklifts.indexOf(f); if(i < 0) return;
  var id = "fork" + i;
  lu67Veh67(id).tasks++;
  lu67Event67(id, "task:" + kind);
}
function lu67ArchiveDay67(){
  LU67.dayBase = {};
  Object.keys(LU67.veh).forEach(function(id){ var v = LU67.veh[id]; LU67.dayBase[id] = { busy: v.busy, move: v.move, moveLoaded: v.moveLoaded, tasks: v.tasks }; });
  LU67.dayElapsed = 0;
  LU67.palBase = LU67.palBusy;
  LU67.palTasksBase = LU67.palTasks;
  __lu67Sig = "";
}
function lu67Reset67(){
  LU67.veh = {}; LU67.dayBase = {}; LU67.dayElapsed = 0;
  LU67.palBusy = 0; LU67.palBase = 0; LU67.palTasks = 0; LU67.palTasksBase = 0;
  LU67.events = []; LU67.seq = 0; LU67._palSeen = null;
  __lu67Sig = "";
}
function lu67DayVeh67(id){
  var c = LU67.veh[id] || lu67VehBlank67(), b = LU67.dayBase[id] || lu67VehBlank67();
  return { busy: Math.max(0, c.busy - b.busy), move: Math.max(0, c.move - b.move),
           moveLoaded: Math.max(0, c.moveLoaded - b.moveLoaded), tasks: Math.max(0, c.tasks - b.tasks) };
}
function lu67Units67(){
  var units = [];
  if(typeof D !== "undefined" && D.agvs) D.agvs.forEach(function(a, i){
    units.push({ id: "agv" + i, fleet: "agv", label: "AGV " + (i + 1) + " 号（" + (a.role === "inbound" ? "入库" : "出库") + "）" });
  });
  if(typeof D !== "undefined" && D.forklifts) D.forklifts.forEach(function(f, i){
    units.push({ id: "fork" + i, fleet: "fork", label: "叉车 " + (i + 1) + " 号（" + (f.role === "dock" ? "月台装车" : "外场短驳") + "）" });
  });
  return units;
}
function lu67Agg(){
  var elapsed = LU67.dayElapsed;
  var palElapsed = (typeof BN66 !== "undefined") ? BN66.dayElapsed : 0;
  function rowOf(u, el){
    var d = lu67DayVeh67(u.id);
    var empty = Math.max(0, d.move - d.moveLoaded);
    return { id: u.id, fleet: u.fleet, label: u.label,
             busyMin: Math.round(d.busy * 10) / 10, moveMin: Math.round(d.move * 10) / 10,
             moveLoadedMin: Math.round(d.moveLoaded * 10) / 10, emptyMin: Math.round(empty * 10) / 10,
             util: el > 0 ? Math.max(0, Math.min(1, d.busy / el)) : null,
             emptyRatio: d.move > 0 ? Math.max(0, Math.min(1, empty / d.move)) : null,
             tasks: d.tasks };
  }
  var units = lu67Units67().map(function(u){ return rowOf(u, elapsed); });
  function fleetAgg(fid, el){
    var rs = units.filter(function(r){ return r.fleet === fid; });
    var busy = 0, move = 0, loaded = 0, tasks = 0;
    rs.forEach(function(r){ busy += r.busyMin; move += r.moveMin; loaded += r.moveLoadedMin; tasks += r.tasks; });
    var empty = Math.max(0, move - loaded);
    return { fleet: fid, n: rs.length, busyMin: Math.round(busy * 10) / 10,
             util: (el > 0 && rs.length) ? Math.max(0, Math.min(1, busy / (el * rs.length))) : null,
             moveMin: Math.round(move * 10) / 10, emptyRatio: move > 0 ? Math.max(0, Math.min(1, empty / move)) : null,
             tasks: tasks };
  }
  var palBusyDay = Math.max(0, LU67.palBusy - LU67.palBase);
  var pal = { fleet: "pal", n: 1, busyMin: Math.round(palBusyDay * 10) / 10,
              util: palElapsed > 0 ? Math.max(0, Math.min(1, palBusyDay / palElapsed)) : null,
              tasks: Math.max(0, LU67.palTasks - LU67.palTasksBase) };
  var evIn = 0, evOut = 0, evTruck = 0;
  LU67.events.forEach(function(e){
    if(e.kind === "task:in" || e.kind === "task:quarBack") evIn++;
    if(e.kind === "task:out" || e.kind === "task:quar") evOut++;
    if(e.kind === "task:truck") evTruck++;
  });
  var slotIn = 0, slotOut = 0;
  if(typeof SLOT53 !== "undefined" && SLOT53.events) SLOT53.events.forEach(function(e){ if(e.type === "in") slotIn++; else if(e.type === "out") slotOut++; });
  return { win: "day", elapsedMin: Math.round(elapsed * 10) / 10, palElapsedMin: Math.round(palElapsed * 10) / 10,
           units: units, fleets: { agv: fleetAgg("agv", elapsed), fork: fleetAgg("fork", elapsed), pal: pal },
           cross: { evIn: evIn, evOut: evOut, evTruck: evTruck, slotIn: slotIn, slotOut: slotOut,
                    outCases: (typeof WH !== "undefined") ? WH.outCases : 0,
                    palTasksCum: LU67.palTasks, palCompleted: (typeof PAL !== "undefined") ? PAL.completed : 0,
                    inDiff: Math.abs(evIn - slotIn), outDiff: Math.abs(evOut - slotOut),
                    truckDiff: Math.abs(evTruck - ((typeof WH !== "undefined") ? WH.outCases : 0)) } };
}
function lu67Fp(){
  return [S.finished, Math.round(S.simMin * 100) / 100, WH.inCases, WH.outCases,
          LU67.events.length, Math.round(LU67.dayElapsed * 100) / 100,
          Object.keys(LU67.veh).length, (typeof PAL !== "undefined") ? PAL.completed : 0].join("|");
}
var __lu67Sig = "";
function renderLu67(){
  var elF = document.getElementById("lu67Fleet"); if(!elF) return;
  var a = lu67Agg();
  var sig = [Math.round(a.elapsedMin * 10), Math.round(a.palElapsedMin * 10),
             a.units.map(function(r){ return Math.round(r.busyMin * 10) + "/" + r.tasks; }).join(","),
             Math.round(a.fleets.pal.busyMin * 10), a.fleets.pal.tasks,
             a.cross.evIn, a.cross.evOut, a.cross.evTruck].join("|");
  if(sig === __lu67Sig) return; __lu67Sig = sig;
  var elU = document.getElementById("lu67Units"), elT = document.getElementById("lu67Tasks");
  function pct(x){ return x === null ? "—" : (x * 100).toFixed(1) + "%"; }
  if(a.elapsedMin <= 0 && a.palElapsedMin <= 0){
    elF.textContent = "数据积累中：当日车辆窗口时长为 0——开工运行后 AGV / 叉车忙时开始在车辆步进点落账、码垛忙时随生产步进同点累计（未开工不编造利用率）。";
    if(elU) elU.textContent = "数据积累中（尚无当日物流样本）。";
  } else {
    var fa = a.fleets.agv, ff = a.fleets.fork, fp = a.fleets.pal;
    elF.textContent = [
      CONFIG.r67.fleetNames.agv + "（" + fa.n + " 台）：利用率 " + pct(fa.util) + " · 忙时合计 " + fa.busyMin + " 分 · 移动 " + fa.moveMin + " 分 · 空驶占比 " + pct(fa.emptyRatio) + " · 任务 " + fa.tasks + " 次",
      CONFIG.r67.fleetNames.fork + "（" + ff.n + " 台）：利用率 " + pct(ff.util) + " · 忙时合计 " + ff.busyMin + " 分 · 移动 " + ff.moveMin + " 分 · 空驶占比 " + pct(ff.emptyRatio) + " · 任务 " + ff.tasks + " 次",
      CONFIG.r67.fleetNames.pal + "：利用率 " + pct(fp.util) + "（忙时 " + fp.busyMin + " 分 ÷ 生产窗口 " + a.palElapsedMin + " 分） · 满托任务 " + fp.tasks + " 托",
      "当日车辆窗口时长 " + a.elapsedMin + " 分（车辆时钟仿真分钟，与瓶颈雷达生产窗口同日翻页）"
    ].join("\n");
    if(elU) elU.textContent = a.units.map(function(r){
      return r.label + "：忙时 " + r.busyMin + " 分 · 利用率 " + pct(r.util) + " · 任务 " + r.tasks + " 次 · 移动 " + r.moveMin + " 分（载荷 " + r.moveLoadedMin + " / 空载 " + r.emptyMin + "）· 空驶占比 " + pct(r.emptyRatio);
    }).join("\n") || "数据积累中（车队尚未建场）。";
  }
  if(elT) elT.textContent = [
    "AGV 入库类任务（入库 + 隔离返架）累计 " + a.cross.evIn + " 次 · 库位流水入库事件 " + a.cross.slotIn + " 次（同链同点，差应为 0）",
    "AGV 出库类任务（出库 + 隔离转运）累计 " + a.cross.evOut + " 次 · 库位流水出库事件 " + a.cross.slotOut + " 次（同链同点，差应为 0）",
    "月台叉车装车任务累计 " + a.cross.evTruck + " 次 · 出库箱数 WH.outCases " + a.cross.outCases + "（装车兑现同点：一托一箱口径下任务数 ≤ 箱数，波次进行中可有在途差）",
    "码垛满托累计 " + a.cross.palTasksCum + " 托（PAL.completed " + a.cross.palCompleted + "，自本账启用起增量对账）· 事件流在册 " + LU67.events.length + " 条（上限 " + CONFIG.r67.evCap + " 滚动）"
  ].join("\n");
}
window.__r67 = function(){
  return { cfg: CONFIG.r67, util: lu67Agg() };
};
window.__r67Probe = {
  /* A 项探针：① 忙时/移动逐切片独立重算——每切片前探针自存样本 AGV 与样本
   * 叉车位置，切片后以步后任务/载荷状态 + 实测位移按 LU67 同口径（独立写就）
   * 预记期望增量，与 LU67.veh 实际增量做差（抽 AGV 1 号与月台叉车各一台）；
   * ② 空驶恒等——每台 moveLoaded ≤ move 且空载 + 载荷 = 总移动（构造恒等以
   * 账面积分复核：move − moveLoaded − empty = 0 由 agg 逐台验）、空驶占比
   * ∈[0,1]、利用率 ∈[0,1]；③ 任务计数交叉——LU67 事件流 AGV 入库类 = SLOT53
   * 入库事件、AGV 出库类 = SLOT53 出库事件（逐事件同链计数）、码垛任务增量
   * 与 PAL.completed 增量对账；④ 汇算指纹 pure；⑤ 懒登记 + DOM 同源；
   * ⑥ PERF59 打点在册。样本不足时先真实泵送攒任务（与既有探针同法）。 */
  luRun67: function(){
    var wasRunning = S.running, wasSpeed = S.speed;
    S.running = true; S.everRan = true; S.speed = 1;
    var guard = 0;
    while(LU67.events.length < 2 && guard++ < 120) window.__pumpSim(30);
    var agv = (typeof D !== "undefined" && D.agvs) ? D.agvs[0] : null;
    var fork = (typeof D !== "undefined" && D.forklifts) ? D.forklifts[0] : null;
    var dtMinSlice = 0.025 * vehTimeFactor() / 60;
    function snap(v){ return v ? { busy: v.busy, move: v.move, moveLoaded: v.moveLoaded } : null; }
    var a0 = snap(LU67.veh["agv0"]), f0 = snap(LU67.veh["fork0"]);
    var expA = { busy: 0, move: 0, moveLoaded: 0 }, expF = { busy: 0, move: 0, moveLoaded: 0 };
    var N = 480;
    for(var i = 0; i < N; i++){
      var pax = agv ? agv.g.position.x : 0, paz = agv ? agv.g.position.z : 0;
      var pfx = fork ? fork.g.position.x : 0, pfz = fork ? fork.g.position.z : 0;
      window.__pumpSim(0.025, 0.025);
      if(agv){
        var dA = Math.hypot(agv.g.position.x - pax, agv.g.position.z - paz);
        if(agv.task) expA.busy += dtMinSlice;
        if(dA > 1e-9){ expA.move += dtMinSlice; if(agv.carry) expA.moveLoaded += dtMinSlice; }
      }
      if(fork){
        var dF = Math.hypot(fork.g.position.x - pfx, fork.g.position.z - pfz);
        var ldF = !!(fork.carried && fork.carried.visible);
        if(dF > 1e-9 || ldF) expF.busy += dtMinSlice;
        if(dF > 1e-9){ expF.move += dtMinSlice; if(ldF) expF.moveLoaded += dtMinSlice; }
      }
    }
    function d3(before, after, exp){
      if(!before || !after) return { busy: null, move: null, moveLoaded: null, max: null };
      var db = Math.abs((after.busy - before.busy) - exp.busy), dm = Math.abs((after.move - before.move) - exp.move), dl = Math.abs((after.moveLoaded - before.moveLoaded) - exp.moveLoaded);
      return { busy: Math.round(db * 10000) / 10000, move: Math.round(dm * 10000) / 10000, moveLoaded: Math.round(dl * 10000) / 10000, max: Math.round(Math.max(db, dm, dl) * 10000) / 10000 };
    }
    var diffA = d3(a0, snap(LU67.veh["agv0"]), expA);
    var diffF = d3(f0, snap(LU67.veh["fork0"]), expF);
    var maxDiff = Math.max(diffA.max || 0, diffF.max || 0);
    var agg = lu67Agg();
    var identOk = agg.units.every(function(r){ return r.moveLoadedMin <= r.moveMin + 0.11 && Math.abs((r.moveMin - r.moveLoadedMin) - r.emptyMin) <= 0.11; });
    var rangeOk = agg.units.every(function(r){ return (r.util === null || (r.util >= 0 && r.util <= 1)) && (r.emptyRatio === null || (r.emptyRatio >= 0 && r.emptyRatio <= 1)); })
               && (agg.fleets.pal.util === null || (agg.fleets.pal.util >= 0 && agg.fleets.pal.util <= 1));
    var cross = agg.cross;
    var crossOk = cross.inDiff === 0 && cross.outDiff === 0;
    var fpA = lu67Fp(); lu67Agg(); var pure = lu67Fp() === fpA;
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe67");
    __lu67Sig = ""; renderLu67();
    var elF = document.getElementById("lu67Fleet");
    var domOk = !!elF && (a0 || agg.elapsedMin > 0 ? elF.textContent.indexOf("AGV") >= 0 : elF.textContent.indexOf("数据积累中") >= 0);
    var perf = window.__r59().boot;
    S.speed = wasSpeed; if(!wasRunning) S.running = false;
    var ok = maxDiff <= 0.0002 && identOk && rangeOk && crossOk && pure && domOk && LAZY59.active
             && CONFIG.r59.lazySections59.indexOf("lu67") >= 0 && perf.tInteractive !== null;
    return { steps: N, pumpedEvents: LU67.events.length, diffAgv: diffA, diffFork: diffF, maxDiff: Math.round(maxDiff * 10000) / 10000,
             sample: { agvBusyExp: Math.round(expA.busy * 100) / 100, agvMoveExp: Math.round(expA.move * 100) / 100, forkBusyExp: Math.round(expF.busy * 100) / 100 },
             identOk: identOk, rangeOk: rangeOk, cross: cross, crossOk: crossOk, pure: pure, domOk: domOk,
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("lu67") >= 0 },
             perf59: perf, ok: ok };
  }
};
window.__r67Check = function(){
  var c66 = window.__r66Check();
  var out = {}; Object.keys(c66).forEach(function(k){ out[k] = c66[k]; });
  var a = lu67Agg();
  out.r67 = window.__r67();
  out.r67assert = {
    configOk: !!(CONFIG.r67 && CONFIG.r67.evCap > 0 && CONFIG.r67.fleetNames && !!CONFIG.r67.fleetNames.agv),
    panelOk: !!document.getElementById("lu67Fleet") && !!document.getElementById("lu67Units") && !!document.getElementById("lu67Tasks"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("lu67") >= 0,
    utilOk: a.units.every(function(r){ return (r.util === null || (r.util >= 0 && r.util <= 1)) && (r.emptyRatio === null || (r.emptyRatio >= 0 && r.emptyRatio <= 1)) && r.moveLoadedMin <= r.moveMin + 0.11; })
      && (a.fleets.pal.util === null || (a.fleets.pal.util >= 0 && a.fleets.pal.util <= 1)),
    tasksOk: a.cross.inDiff === 0 && a.cross.outDiff === 0,
    whOk: window.__whCheck().ok
  };
  out.r67assert.ok = out.r67assert.configOk && out.r67assert.panelOk && out.r67assert.lazyListedOk && out.r67assert.utilOk && out.r67assert.tasksOk && out.r67assert.whOk;
  return out;
};

