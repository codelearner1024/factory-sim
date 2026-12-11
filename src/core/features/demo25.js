"use strict";
/* ================= [M1] R25 · 一键演示日（DEMO） =================
 * 控制台「▶ 演示日」：脚本化跑完一个浓缩生产日，全程走真实状态机与台账——
 * 接单 enqueueCurrentOrder（当前产品）+ 第二产品队列单（同一交期核定口径）；
 * 开工置 S.running；抽检阶段把 QC.elapsed 推满，由 stepQC 真实抽一次（结果
 * 随机、合格/临界/不合格的整改与隔离报废全走既有链）；健康预警阶段把一台
 * 在用设备的健康度定点压到 CONFIG.r25.demo.healthSet，由 stepPM 真实预警、
 * 再走 startMaintenance 真实保养恢复；排空换型 reserveChangeover 到第二产品；
 * 发货阶段等 WAVES 真实成波装车；收尾 archiveDay 出日报（与手动跑一天同
 * 口径同源，演示结束可逐项对账）。阶段推进由 demoTick25 在 step 末尾按仿真
 * 时钟检查完成条件（总表第 26 项），超时如实记录并继续、绝不假装完成。
 * 字幕复用巡游字幕 #tourCap（showTourCaption），加 .demo 类隐藏巡游按钮。
 * 接管：演示中点任意处（演示钮本身除外）或按 Esc 立即停脚本——订单、在制、
 * 库存、台账全部如实保留、不回滚；倍速在开始时切 CONFIG.r25.demo.speed、
 * 退出时恢复演示前倍速（倍速是观看设置而非生产状态）。重置会结束演示。 */
var DEMO = { on: false, phase: -1, t0Min: 0, prevSpeed: 1, startedAt: 0, marks: {}, target: null, healthName: null, sub: 0, log: [] };
function syncSpeedSeg25(){
  document.querySelectorAll("#speedSeg button").forEach(function(b){ b.classList.toggle("on", +b.dataset.speed === S.speed); });
}
function demoCaption(title, text){
  showTourCaption({ title: "演示日 · " + title, text: text });
  $("tourCap").classList.add("demo");
}
function demoNote(s){ DEMO.log.push({ min: Math.round(S.simMin), note: s }); if(DEMO.log.length > 30) DEMO.log.shift(); }
function startDemo(){
  if(DEMO.on) return false;
  if(typeof BIG !== "undefined" && BIG.on){ log("大屏模式中，请先退出大屏再开始演示日。", "warn"); return false; }
  if(S.changeover){ log("换型进行中，暂不能开始演示日（等换型完成再试）。", "warn"); return false; }
  if(touring) stopTour();
  DEMO.on = true; DEMO.startedAt = performance.now();
  DEMO.prevSpeed = S.speed; S.speed = CONFIG.r25.demo.speed; syncSpeedSeg25();
  DEMO.marks = { finished: S.finished, qcSamples: QC.samples, waves: WAVES };
  DEMO.target = PRODUCTS[(PRODUCTS.indexOf(product) + 1) % PRODUCTS.length];
  DEMO.healthName = null; DEMO.sub = 0; DEMO.log = [];
  /* ① 自动接单：只把第二产品订单入队（真实交期核定口径）——当前单继续生产，
   * 当前单完成后队列自动接目标产品单，与演示的排空换型同向推进、不互相打架 */
  var ahead2 = Math.max(0, S.orderTarget - S.orderDone) + ORDERQ.reduce(function(a, q){ return a + q.target; }, 0);
  ORDERQ.push({ pid: DEMO.target.id, target: S.orderTarget, dueMin: S.simMin + dueOffsetMin(S.orderTarget, ahead2, DEMO.target) });
  renderOrderQueue();
  log("演示接单：「" + DEMO.target.name + "」订单已入队（目标 " + fmt(S.orderTarget) + " 瓶，交期自动核定），当前单完成后自动接单。", "good");
  /* ② 开工 */
  if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
  DEMO.phase = 0; DEMO.t0Min = S.simMin;
  var db = $("demoBtn"); if(db) db.textContent = "⏹ 演示中（点任意处接管）";
  demoCaption("接单与开工", "演示日开始：当前「" + product.name + "」订单继续生产，「" + DEMO.target.name + "」的新订单已入队（目标 " + fmt(S.orderTarget) + " 瓶，交期按当前产能与排队量自动核定，调度台订单队列可查，当前单完成后自动接单）。产线已开工，演示以 " + CONFIG.r25.demo.speed + " 倍速浓缩一天：先看原料经调配、杀菌、无菌罐顺流到灌装线成瓶、下线码垛。");
  demoNote("目标产品单入队并开工");
  log("▶ 演示日开始：自动接单 → 开工 → 质检抽检 → 健康预警与保养 → 排空换型 → 发货波次 → 日报收尾，全程真实状态机与台账；演示中点任意处可随时接管（状态不回滚）。", "good");
  renderKpis();
  return true;
}
function endDemo(takeover){
  if(!DEMO.on) return;
  DEMO.on = false; DEMO.phase = -1;
  S.speed = DEMO.prevSpeed; syncSpeedSeg25();
  $("tourCap").classList.remove("demo"); hideTourCaption();
  var db = $("demoBtn"); if(db) db.textContent = "▶ 演示日";
  demoNote(takeover ? "用户接管退出" : "演示完成");
  log(takeover ? "演示日已被接管：脚本停止，订单 / 在制 / 库存 / 台账全部如实保留，工厂继续按当前状态运行。" : "▶ 演示日完成：浓缩生产日跑完——接单、开工、抽检、预警保养、排空换型、发货波次、日报归档全部走真实状态机，日报已进抽屉「生产日报」可逐项对账。", "good");
  renderKpis();
}
function demoReserve(){
  /* 换型预订守卫：已在目标产品、或订单队列接单已触发换型时不重复预订（防自换型） */
  if(product.id === DEMO.target.id || S.changeover || S.reservation) return false;
  reserveChangeover(DEMO.target);
  return true;
}
function demoTick25(){
  if(!DEMO.on) return;
  var C = CONFIG.r25.demo, age = S.simMin - DEMO.t0Min;
  function next(i){ DEMO.phase = i; DEMO.t0Min = S.simMin; DEMO.sub = 0; }
  if(DEMO.phase === 0){                       /* 生产爬坡 → 触发抽检 */
    if(S.finished - DEMO.marks.finished >= 1500 || age > 300){
      QC.elapsed = CONFIG.r10.qcIntervalMinutes;   /* 只把计时推满：抽与不抽、结果如何全由 stepQC 既有逻辑决定 */
      demoCaption("质检抽检", "产量爬坡中。实验室每 " + CONFIG.r10.qcIntervalMinutes + " 仿真分钟抽检一次在制批次——演示把抽检计时推满，下一刻就由质检系统真实抽一次：合格放行，临界 / 不合格会触发整改期良品率扣减与无菌库存隔离报废，结果记进台账与客户满意度。盯生产日志与抽屉「质检抽检」。");
      demoNote("抽检计时推满，等真实抽检");
      next(1);
    }
  } else if(DEMO.phase === 1){                /* 等抽检发生 → 健康预警 */
    if(QC.samples > DEMO.marks.qcSamples || age > 180){
      var fired = QC.samples > DEMO.marks.qcSamples;
      var pick = null;
      healthEntries().forEach(function(e){
        if(!pick && !e.warned && !(e.obj.faultLeft > 0) && (e.obj.maintLeft || 0) <= 0 && e.obj.on !== false && e.health > CONFIG.r15.warnThreshold) pick = e;
      });
      if(pick){ pick.health = C.healthSet; DEMO.healthName = pick.name; }
      demoCaption("健康度预警与保养", (fired ? "抽检结果：" + QC.lastResult + "。" : "抽检未在窗口内发生（如实记录）。") + (pick ? "接着演示预测性维护：把「" + pick.name + "」的健康度定点压到 " + C.healthSet + "（模拟长期磨损），它跌破预警线 " + CONFIG.r15.warnThreshold + " 后系统会真实预警；预警一到就安排保养，看它如何在劣化成故障之前被救回来——保养费与停机都进台账。" : "当前没有可定点压降的健康设备（均已预警或停机），本步直接继续。"));
      demoNote(fired ? "抽检完成：" + QC.lastResult : "抽检窗口内未发生");
      next(2);
    }
  } else if(DEMO.phase === 2){                /* 等预警 → 保养 → 换型 */
    if(!DEMO.healthName){
      if(age > 30){ demoReserve(); demoCaption("排空换型", "健康预警步跳过。接下来换产品：排空换型到「" + DEMO.target.name + "」——不停线，把无菌库存与在制全部灌装成现产品成品后自动清洗换型（排空省的是料，换型费与清洗时长不变）。盯顶部横幅的排空进度与 SMED 计时牌。"); demoNote("跳过预警步，预约排空换型"); next(3); }
      return;
    }
    var he = null; healthEntries().forEach(function(e){ if(e.name === DEMO.healthName) he = e; });
    if(DEMO.sub === 0){
      if((he && he.warned) || age > 120){
        var low = pmLowest(); if(low) startMaintenance(low.obj);
        DEMO.marks.maint0 = PM.maintenances; DEMO.sub = 1; DEMO.t0Min = S.simMin;
        demoCaption("保养恢复中", "预警已真实触发（告警中心与生产日志可见）。已对健康度最低的设备安排保养：停机 " + CONFIG.r15.maintMinutes + " 分钟、费用 ¥" + fmt(CONFIG.r15.maintCost) + " 进当前产品台账、不耗备件，完成后健康度恢复到 " + CONFIG.r15.maintHealth + "。取舍就在这：花小钱停几分钟，还是等健康度耗尽劣化成故障——停更久、搭备件、修好也只回 " + CONFIG.r15.repairHealth + "。");
        demoNote("预警触发并安排保养");
      }
    } else if((PM.maintenances > (DEMO.marks.maint0 || 0) && !healthEntries().some(function(e){ return (e.obj.maintLeft || 0) > 0; })) || age > 300){
      demoReserve();
      demoCaption("排空换型", "保养完成。接下来换产品：排空换型到「" + DEMO.target.name + "」——不停线，把无菌库存与在制全部灌装成现产品成品后自动清洗换型（排空省的是料）。盯顶部横幅的排空进度与 SMED 计时牌（排空 / 清洗 / 首件三段计时）。");
      demoNote("保养完成，预约排空换型");
      next(3);
    }
  } else if(DEMO.phase === 3){                /* 等换型完成 → 发货波次 */
    if(product.id === DEMO.target.id && !S.changeover && !S.reservation){
      DEMO.marks.waves = WAVES;
      demoCaption("发货波次", "换型完成，现在生产「" + product.name + "」。成品经码垛机整层码托、入库 AGV 送上货架；攒够波次（或库存压力达线）后，出库 AGV 按先进先出取最老批次那托送交接位、月台叉车装车发运。看仓库货架颜色（越深批次越老）与月台车次——波次数与装车量都会进今日日报。");
      demoNote("换型完成，等发货波次");
      next(4);
    } else if(age > C.phaseTimeoutMin){
      DEMO.marks.waves = WAVES;
      demoCaption("发货波次", "换型未在窗口内完成（如实记录，不假装）——先继续看发货：成品码垛成托、AGV 上架，波次成波后按先进先出装车发运，波次数与装车量进今日日报。");
      demoNote("换型超时，如实跳过");
      next(4);
    }
  } else if(DEMO.phase === 4){                /* 等波次 → 日报收尾 */
    if(WAVES > DEMO.marks.waves || age > C.phaseTimeoutMin){
      var waved = WAVES > DEMO.marks.waves;
      archiveDay();
      demoCaption("收尾 · 今日日报", (waved ? "发货波次已成波并装车发运。" : "波次未在窗口内成波（如实记录）。") + "演示日收尾：今日生产日报已生成并归档（抽屉「生产日报」与「经营趋势」），产量 / 利润 / 罚金 / 采购 / 告警处置与手动跑一天同口径同源——本次演示累计产量 " + fmt(S.finished) + " 瓶、预估利润 " + fmtMoney(totalProfit()) + "、日报归档共 " + DAYREP.history.length + " 天。演示到此结束，工厂保持当前状态继续运行，点任意处即可接管。");
      demoNote(waved ? "波次成波，日报归档" : "波次超时，日报归档");
      next(5);
    }
  } else if(DEMO.phase === 5){                /* 尾声字幕停留后自动收尾 */
    if(age > 120) endDemo(false);
  }
}
$("demoBtn").addEventListener("click", function(){ if(DEMO.on) endDemo(true); else startDemo(); });
$("resetBtn").addEventListener("click", function(){ if(DEMO.on) endDemo(false); });
document.addEventListener("click", function(e){
  if(!DEMO.on) return;
  if(performance.now() - DEMO.startedAt < 600) return;   /* 开始演示的那次点击不算接管 */
  if(e.target && e.target.closest && e.target.closest("#demoBtn")) return;
  endDemo(true);
}, true);
document.addEventListener("keydown", function(e){ if(DEMO.on && e.key === "Escape") endDemo(true); });

