"use strict";
/* ================= R14 · 码垛机内核 PAL（包装线末端 · 龙门整层码垛） =================
 * 取代 R9 的「按产量直接折托」：成品良品瓶（S.finished 增量）先攒够 bottlesPerCase 成整箱、
 * 进进料缓冲队列 caseQueue；码垛机以 rateCasesPerMin 的额定速率把箱子逐箱送上成层台，
 * 攒满 casesPerLayer 一层后抓手走一个周期（cycleT 0→1，cycleReleaseAt 时刻整层落托：
 * forming 清零、curCases += 一层），码满 layersPerPallet 层即满托——沿出托辊道滑到
 * 下线暂存位空位（slideT 推进，落位一刻才 logiStagePush + WH.producedCases+1，与 R9
 * 「托盘真实到位才算数」的事件口径一致）；暂存位全满时满托停在托盘位等待（state="full"），
 * 不越位、不丢托。守恒：本节只决定「托何时出现在暂存位」，库存恒等式仍由 AGV 物理
 * 事件维护（syncWhStock / __whCheck 不变）；规格断言 12×25=300=whBottlesPerCase。
 * 探针/读数口 window.__palletizer()：下线总箱数、完成托数、暂存峰值、进料峰值、运力比。 */
var PAL = {
  bottleBank: 0, lastFinished: 0,           /* 未成箱的瓶（良品瓶增量先入此账，攒满 12 瓶成 1 箱） */
  caseQueue: 0, totalCasesIn: 0,            /* 进料缓冲里的整箱数 / 累计下线总箱数 */
  forming: 0, acc: 0,                       /* 成层台上的箱数 / 速率分数累加器 */
  cycling: false, cycleT: 0, released: true,/* 抓手周期与本周期是否已放层 */
  gripperLayer: 0, clamped: false,          /* 抓手已夹起的整层箱数（夹层后成层台即续攒下一层，两者并行不互相等） */
  curCases: 0,                              /* 当前托盘已码箱数（0..25） */
  state: "idle",                            /* idle 待机 / working 码垛中 / full 满托待取 / sliding 满托滑出中 */
  slideT: 0, slideEntry: null,              /* 滑出进度与目标暂存条目（落位前 stage 条目带 sliding 标记，暂存垛不提前显形） */
  completed: 0, totalPlaced: 0,             /* 累计完成托数 / 累计码上托盘的箱数 */
  stagePeak: 0, queuePeak: 0,               /* 探针证据：暂存位峰值积压（托）/ 进料缓冲峰值（箱，含未成箱瓶折箱） */
  activeMin: 0, rateNow: 0, winT: 0, winCases: 0,  /* 实际速率（近 2 仿真分钟滑窗，箱/分） */
  loggedFull: false,
  /* R32 分段埋点（与 queuePeak/stagePeak 同点更新）：瓶账峰值（瓶）/ 满托待取累计
   * 次数与等待分钟（state="full" 的停留只在这里计，不另设时钟）；segVis 是画面侧
   * 每帧回写的绘制计数（updatePalletizerVisual 写、探针读，验画面 = 账本）。 */
  bankPeak: 0, fullCount: 0, fullWaitMin: 0,
  segVis: { queueDrawn: 0, bankDrawn: 0, bankCases: 0, queueOverflow: 0, bankOverflow: 0 }
};
function palletCasesPerPallet(){ return CONFIG.r14.casesPerLayer * CONFIG.r14.layersPerPallet; }
function palletizerState(){
  if(typeof PALUP !== "undefined" && PALUP && PALUP.building) return "upgrading";   /* R24：改造施工中（停机）优先于一切码垛状态 */
  if(PAL.state === "full") return "full";
  if(PAL.state === "sliding") return "sliding";
  return (PAL.cycling || PAL.forming > 0 || PAL.caseQueue > 0 || PAL.curCases > 0) ? "working" : "idle";
}
function palletizerText(){
  var R = CONFIG.r14, st = palletizerState();
  if(st === "upgrading") return "高速化改造中：码垛机停机施工（剩 " + Math.ceil(PALUP.building.leftMin) + " 仿真分钟）· 成品箱在进料段积压 " + (PAL.caseQueue + Math.ceil(PAL.bottleBank / R.bottlesPerCase)) + " 箱（进料缓冲 " + PAL.caseQueue + " / " + R.caseBufferCap + " 箱 + 未成箱瓶账 " + Math.floor(PAL.bottleBank) + " 瓶）· 完工后额定升至 " + CONFIG.r24.palletUpgrade.rateAfter + " 箱/分";
  var layer = Math.floor(PAL.curCases / R.casesPerLayer) + 1;
  var bankTxt = PAL.bottleBank >= 1 ? " · 瓶账 " + Math.floor(PAL.bottleBank) + " 瓶（≈" + Math.ceil(PAL.bottleBank / R.bottlesPerCase) + " 箱待成箱 · 缓冲架蓝灰箱）" : "";   /* R32：瓶账段文案（与缓冲架蓝灰箱同源同数） */
  if(st === "full") return "满托待取：第 " + (PAL.completed + 1) + " 托已码满（" + palletCasesPerPallet() + " 箱）· 暂存位已满，等 AGV 取走一托后自动续码" + bankTxt + " · 累计满托等待 " + PAL.fullCount + " 次 / " + Math.round(PAL.fullWaitMin) + " 仿真分钟";
  if(st === "sliding") return "满托出托：第 " + PAL.completed + " 托正沿辊道滑到下线暂存位" + bankTxt;
  if(st === "working") return "码垛中：第 " + Math.min(layer, R.layersPerPallet) + " 层 · 本托 " + PAL.curCases + " / " + palletCasesPerPallet() + " 箱 · " + Math.round(PAL.rateNow) + " 箱/分（额定 " + R.rateCasesPerMin + "）" + (PAL.caseQueue ? " · 待码 " + PAL.caseQueue + " 箱（输送带 + 缓冲架全量可见）" : "") + bankTxt;
  return "待机 · 等待整箱下线（额定 " + R.rateCasesPerMin + " 箱/分）";
}
function stepPalletizer(dtMin){
  var R = CONFIG.r14;
  /* R18：码垛速率倍速小幅联动——额定值 × min(倍速, palCompCap)，仅倍速 >1 时生效；
   * 码垛内核本走仿真时钟（dtMin 已含倍速），此联动是额外提额帮清积压，上限低于车辆补偿。 */
  PAL.rateEff = R.rateCasesPerMin * ((S.speed > 1) ? Math.min(S.speed, CONFIG.r18.palCompCap) : 1);
  /* ① 良品瓶 → 整箱：增量入瓶账，攒满 bottlesPerCase 成箱进缓冲（缓冲满则瓶留在账上，不丢） */
  var dFin = S.finished - PAL.lastFinished; PAL.lastFinished = S.finished;
  if(dFin > 0) PAL.bottleBank += dFin;
  while(PAL.bottleBank >= R.bottlesPerCase && PAL.caseQueue < R.caseBufferCap){
    PAL.bottleBank -= R.bottlesPerCase; PAL.caseQueue++; PAL.totalCasesIn++;
  }
  /* R32 分段埋点：瓶账峰值（成箱前那一刻的账面存量）+ 满托待取停留计时 */
  if(PAL.bottleBank > PAL.bankPeak) PAL.bankPeak = PAL.bottleBank;
  if(PAL.state === "full") PAL.fullWaitMin += dtMin;
  /* R24：高速化改造施工中——码垛机停机，只入账不推进：良品瓶照常成箱进缓冲、
   * 缓冲满后留在瓶账里，积压量 = caseQueue + 瓶账折箱（queuePeak 证据口径不变），
   * 完工后 stepPalletizer 恢复推进、按新额定速率追赶清空。 */
  if(typeof PALUP !== "undefined" && PALUP && PALUP.building){
    PAL.rateEff = 0; PAL.rateNow = 0;
    if(LOGI.stage.length > PAL.stagePeak) PAL.stagePeak = LOGI.stage.length;
    var qUp = PAL.caseQueue + Math.ceil(PAL.bottleBank / R.bottlesPerCase);
    if(qUp > PAL.queuePeak) PAL.queuePeak = qUp;
    return;
  }
  /* ② 机器推进按 0.005 分钟量子子步进：抓手周期（5/460≈0.0109 分）与滑出（0.008 分）
   * 都短于主循环步长上限与探针大步长（0.55 分），不量子化会把有效速率压成「每步一层」；
   * 量子取周期的一半以下，周期尾巴/滑出等待的量化损耗压到每托 <0.005 分。 */
  var remain = dtMin;
  while(remain > 0.000001){
    var q = Math.min(remain, 0.005); remain -= q;
    palletizerQuantum(q);
  }
  /* ③ 证据与实际速率：暂存/进料峰值 + 近 2 分钟滑窗实际速率 */
  if(LOGI.stage.length > PAL.stagePeak) PAL.stagePeak = LOGI.stage.length;
  var qNow = PAL.caseQueue + Math.ceil(PAL.bottleBank / R.bottlesPerCase);
  if(qNow > PAL.queuePeak) PAL.queuePeak = qNow;
  PAL.winT += dtMin;
  if(PAL.winT >= 2){ PAL.rateNow = PAL.winCases / PAL.winT; PAL.winT = 0; PAL.winCases = 0; }
  if(palletizerState() === "working") PAL.activeMin += dtMin;
}
/* 放层事件（抓手周期与结转重启共用）：抓手整层落托；码满即完成一托——有暂存空位
 * 就滑出（producedCases+1），无空位转满托待取（state="full"，等 AGV 取走一托）。 */
function palletizerReleaseLayer(){
  var R = CONFIG.r14;
  PAL.released = true; PAL.curCases += PAL.gripperLayer; PAL.totalPlaced += PAL.gripperLayer; PAL.gripperLayer = 0;
  if(PAL.curCases >= palletCasesPerPallet()){
    PAL.completed++;
    if(LOGI.stage.length < CONFIG.r9.stagePos.length){
      logiStagePush();
      var eDone = LOGI.stage[LOGI.stage.length - 1]; eDone.sliding = true;
      PAL.slideEntry = eDone; PAL.state = "sliding"; PAL.slideT = 0; PAL.curCases = 0;
      WH.producedCases++;
    } else {
      PAL.state = "full"; PAL.fullCount++;   /* R32 埋点：进入满托待取计数（等待时长在 stepPalletizer 累计） */
      if(!PAL.loggedFull){ PAL.loggedFull = true; log("码垛机满托待取：下线暂存位已满（" + CONFIG.r9.stagePos.length + " 托），满托停在码垛位等 AGV 取走一托后自动滑出——积压在暂存位与码垛位都看得见，不会凭空消失。", "bad"); }
    }
  }
}
/* 码垛机量子推进（q ≤ 0.005 仿真分钟）：滑出 → 满托转滑出 → 抓手周期（夹层/放层）→ 成层进料。
 * 成层与抓手并行：周期进行到 cycleClampAt 时整层转入 gripperLayer、成层台清零续攒下一层，
 * 故有效速率 = 额定速率（不是串行的一半）；放层只认 gripperLayer，画面与账同一时刻。 */
function palletizerQuantum(q){
  var R = CONFIG.r14;
  /* 满托滑出：落位一刻才把托盘交给暂存位（producedCases 与 R9 旧口径同为「已到暂存位托数」） */
  if(PAL.state === "sliding"){
    PAL.slideT += q / R.slideDurMin;
    if(PAL.slideT >= 1){
      if(PAL.slideEntry) PAL.slideEntry.sliding = false;
      PAL.slideEntry = null; PAL.state = "idle"; PAL.loggedFull = false;
    }
  }
  /* 满托待取：暂存位腾出空位即滑出 */
  if(PAL.state === "full" && LOGI.stage.length < CONFIG.r9.stagePos.length){
    logiStagePush();
    var eFull = LOGI.stage[LOGI.stage.length - 1]; eFull.sliding = true;
    PAL.slideEntry = eFull; PAL.state = "sliding"; PAL.slideT = 0; PAL.curCases = 0;
    WH.producedCases++;
  }
  /* 抓手周期：夹层（成层转抓手）→ 放层（抓手落托，码满即出托/转满托待取）→ 周期结束。
   * 周期时长（5/460≈0.0109 分）与量子（0.01 分）同量级，若结束时把溢出时间丢掉，
   * 每个周期被向上取整到 2 个量子、有效速率腰斩——故结束时把溢出结转进下一周期
   * （下一层已攒满且托盘位可用时立即带余量重启），长期速率精确等于额定速率。 */
  if(PAL.cycling){
    var cycDur = R.casesPerLayer / (PAL.rateEff || R.rateCasesPerMin);   /* 一个周期的仿真时长 = 码一层的额定时间（R18：读联动后有效速率） */
    PAL.cycleT += q / cycDur;
    if(!PAL.clamped && PAL.cycleT >= R.cycleClampAt){
      PAL.clamped = true; PAL.gripperLayer = PAL.forming; PAL.forming = 0;   /* 整层被夹起，成层台腾空续攒 */
    }
    if(!PAL.released && PAL.cycleT >= R.cycleReleaseAt) palletizerReleaseLayer();
    if(PAL.cycleT >= 1){
      var over = PAL.cycleT - 1;
      PAL.cycling = false; PAL.cycleT = 0;
      if(!(PAL.forming >= R.casesPerLayer && PAL.state !== "sliding" && PAL.state !== "full")){
        PAL.acc = Math.min(PAL.acc + over * R.casesPerLayer, R.casesPerLayer * 2);   /* 未结转的周期溢出折算回成层进料，不让量化损耗吃掉速率 */
      }
      if(PAL.forming >= R.casesPerLayer && PAL.state !== "sliding" && PAL.state !== "full"){
        PAL.cycling = true; PAL.cycleT = over; PAL.clamped = false; PAL.released = false;   /* 带溢出重启，不丢时间 */
        if(PAL.cycleT >= R.cycleClampAt){ PAL.clamped = true; PAL.gripperLayer = PAL.forming; PAL.forming = 0; }
        if(PAL.cycleT >= R.cycleReleaseAt) palletizerReleaseLayer();
      }
    }
  }
  /* 额定速率进料：缓冲箱逐箱上成层台（抓手夹层后即可续攒；满托/滑出期间成层照常攒，
   * 只是不起新周期——托盘位被占，放层无处可放）；攒满一层且托盘位可用即起抓手周期。
   * R17 注：此处曾试「暂存高位降速」的节拍联动，复跑实测有害已撤销（见 CONFIG.r17 注）。 */
  PAL.acc = Math.min(PAL.acc + (PAL.rateEff || R.rateCasesPerMin) * q, R.casesPerLayer * 2);   /* 累加器封顶两层量，防长时间阻塞后瞬时爆发（成层台容量本身也限流） */
  while(PAL.acc >= 1 && PAL.caseQueue > 0 && PAL.forming < R.casesPerLayer && (!PAL.cycling || PAL.clamped)){
    PAL.acc -= 1; PAL.caseQueue--; PAL.forming++; PAL.winCases++;
  }
  if(PAL.forming >= R.casesPerLayer && !PAL.cycling && PAL.state !== "sliding" && PAL.state !== "full"){
    PAL.cycling = true; PAL.cycleT = 0; PAL.released = false; PAL.clamped = false;
  }
}
function resetPalletizer(){
  PAL.bottleBank = 0; PAL.lastFinished = 0; PAL.caseQueue = 0; PAL.totalCasesIn = 0;
  PAL.forming = 0; PAL.acc = 0; PAL.cycling = false; PAL.cycleT = 0; PAL.released = true;
  PAL.gripperLayer = 0; PAL.clamped = false;
  PAL.curCases = 0; PAL.state = "idle"; PAL.slideT = 0; PAL.slideEntry = null;
  PAL.completed = 0; PAL.totalPlaced = 0; PAL.stagePeak = 0; PAL.queuePeak = 0;
  PAL.activeMin = 0; PAL.rateNow = 0; PAL.winT = 0; PAL.winCases = 0; PAL.loggedFull = false;
  PAL.bankPeak = 0; PAL.fullCount = 0; PAL.fullWaitMin = 0;   /* R32 分段埋点复位 */
  PAL.segVis = { queueDrawn: 0, bankDrawn: 0, bankCases: 0, queueOverflow: 0, bankOverflow: 0 };
}
/* R14 探针/读数口：标准倍速跑固定时长后读此一组数即证码垛运力——
 * offlineCases 下线总箱数（良品瓶 ÷ 12）/ completedPallets 码垛完成托数 / stagePeak
 * 下线暂存位峰值积压（托，上限 = stagePos 数）/ queuePeak 进料缓冲峰值（箱）/
 * capacityRatio 运力比 = 额定码垛速率 ÷ 三线包装下线峰值（应 ≥ 1）。 */
window.__palletizer = function(){
  var R = CONFIG.r14;
  var maxPackCases = CONFIG.lineCount * CONFIG.packRate / R.bottlesPerCase;
  return {
    spec: { bottlesPerCase: R.bottlesPerCase, casesPerLayer: R.casesPerLayer, layersPerPallet: R.layersPerPallet,
            casesPerPallet: palletCasesPerPallet(), bottlesPerPallet: palletCasesPerPallet() * R.bottlesPerCase,
            specMatchesWh: palletCasesPerPallet() * R.bottlesPerCase === CONFIG.whBottlesPerCase },
    rateCasesPerMin: R.rateCasesPerMin, maxPackCasesPerMin: Math.round(maxPackCases),
    capacityRatio: Math.round(R.rateCasesPerMin / maxPackCases * 100) / 100,
    upgrade24: (typeof PALUP !== "undefined" && PALUP) ? { done: PALUP.done, buildingLeftMin: PALUP.building ? Math.round(PALUP.building.leftMin) : null, spent: PALUP.spent, rateBefore: CONFIG.r24.palletUpgrade.rateBefore, rateAfter: CONFIG.r24.palletUpgrade.rateAfter, backlogCases: PAL.caseQueue + Math.ceil(PAL.bottleBank / R.bottlesPerCase) } : null,   /* R24 */
    state: palletizerState(), text: palletizerText(),
    offlineCases: Math.floor(S.finished / R.bottlesPerCase), totalCasesIn: PAL.totalCasesIn,
    completedPallets: PAL.completed, producedCases: WH.producedCases,
    curCases: PAL.curCases, forming: PAL.forming, caseQueue: PAL.caseQueue,
    bottleBank: Math.floor(PAL.bottleBank), rateNow: Math.round(PAL.rateNow),
    seg32: { bankNowBottles: Math.floor(PAL.bottleBank), bankNowCases: Math.ceil(PAL.bottleBank / R.bottlesPerCase), bankPeakBottles: Math.floor(PAL.bankPeak),
             queueNow: PAL.caseQueue, queuePeak: PAL.queuePeak, formingNow: PAL.forming, gripperNow: PAL.gripperLayer, curNow: PAL.curCases,
             fullCount: PAL.fullCount, fullWaitMin: Math.round(PAL.fullWaitMin * 10) / 10,
             stageNow: LOGI.stage.length, stagePeak: PAL.stagePeak,
             vis: { queueDrawn: PAL.segVis.queueDrawn, bankDrawn: PAL.segVis.bankDrawn, bankCases: PAL.segVis.bankCases,
                    queueOverflow: PAL.segVis.queueOverflow, bankOverflow: PAL.segVis.bankOverflow,
                    stageStacksVisible: (typeof D !== "undefined" && D.stageStacks) ? D.stageStacks.filter(function(s){ return s.g.visible; }).length : null,
                    stageLedgerVisible: LOGI.stage.filter(function(p){ return !p.sliding; }).length } },   /* R32 分段埋点 + 画面同步计数 */
    inboundAgvs: (typeof D !== "undefined" && D.agvs) ? D.agvs.filter(function(a){ return a.role === "inbound"; }).length : null,   /* R17 节拍修复读数口：入库车台数 */
    stageNow: LOGI.stage.length, stagePeak: PAL.stagePeak, stageCap: CONFIG.r9.stagePos.length,
    queuePeak: PAL.queuePeak, wh: window.__whCheck ? window.__whCheck() : null
  };
};
/* R2 联动推进（step 末尾调用；produced/sterMove/supMove 是本步内核已结算的真实流量，禁止在此另算产量） */
function stepR2(dtMin, produced, sterMoveVal, supMoveVal){
  var R = CONFIG.r2;
  /* --- 锅炉/蒸汽：负荷由杀菌实际处理速率驱动（满负荷处理→1，运行无料→保温小火，停机→近 0），总管压力随负荷在带内浮动 --- */
  var sterRate = dtMin > 0 ? sterMoveVal/dtMin : 0;
  var sterCapNow = S.sterilize * sterProcOf(product).flowFactor;
  var loadT;
  if(S.changeover) loadT = 0.30;                                            /* 换型清线：CIP 冲洗用汽，中等负荷 */
  else if(!S.running) loadT = S.everRan ? R.steamStandbyLoad*0.5 : 0.04;    /* 停机保压小火 / 冷态 */
  else if(stations[2].cipLeft > 0) loadT = 0.45;                            /* CIP 加热 */
  else if(sterRate > 10) loadT = Math.min(1, 0.35 + (sterCapNow > 0 ? sterRate/sterCapNow : 0)*0.65);
  else loadT = R.steamStandbyLoad;                                          /* 运行热待机：只保温 */
  UTIL.steamLoad += (loadT - UTIL.steamLoad) * Math.min(1, dtMin*0.8);
  var pressT = R.steamPressureMPa[0] + UTIL.steamLoad * (R.steamPressureMPa[1]-R.steamPressureMPa[0]) + Math.sin(S.simMin*0.6)*0.008;
  UTIL.steamPressure += (pressT - UTIL.steamPressure) * Math.min(1, dtMin*0.6);
  /* --- 空压站：运行台数随在线产线数（1 线 1 台、2~3 线 2 台并联，停机 0 台）；储气压力在带内被供/用拉扯 --- */
  var nLines = activeLines().length;
  UTIL.airRunning = (S.running && !S.changeover) ? Math.min(R.airCompCount, nLines) : 0;
  var airT = 0.70 + UTIL.airRunning*0.05 - nLines*0.018 + Math.sin(S.simMin*0.9)*0.006;
  airT = Math.max(R.airPressureMPa[0], Math.min(R.airPressureMPa[1], airT));
  UTIL.airPressure += (airT - UTIL.airPressure) * Math.min(1, dtMin*0.5);
  /* --- 水处理：RO 在软水位不满或调配正在进水时产水；原水被 RO 消耗、软水被调配进水/定容消耗（方向守恒，不求逐升精确） --- */
  var bStage = (typeof curBlendStage === "function") ? curBlendStage() : null;
  var drawing = S.running && !S.changeover && bStage && bStage.source === "water";
  UTIL.roRunning = S.running && !S.changeover && (UTIL.softWaterLevel < 0.88 || drawing);
  if(UTIL.roRunning){
    UTIL.rawWaterLevel = Math.max(0.05, UTIL.rawWaterLevel - R.roRatePerMin*0.7*dtMin);
    UTIL.softWaterLevel = Math.min(0.98, UTIL.softWaterLevel + R.roRatePerMin*dtMin);
  }
  if(drawing) UTIL.softWaterLevel = Math.max(0.05, UTIL.softWaterLevel - R.waterDrawPerMin*dtMin);
  UTIL.rawWaterLevel = Math.min(0.97, UTIL.rawWaterLevel + 0.012*dtMin);   /* 市政原水常压补水（慢于 RO 抽水：重载时原水仍净降、停产时缓慢回满） */
  /* --- 原料罐区（R13 供应链预警重做；R2 的 30% 阈值保留为 critical 红线）：
   * 消耗按实物流 supMove 扣罐存（step 已按罐存封顶 supMove，到 0 即真断料，不再有 0.03 地板）；
   * useRate 为供应消耗的指数平滑（瓶/分），ETA = 罐存瓶当量 ÷ useRate。下单触发 =
   * 液位 ≤ 安全线 safetyFrac 或 ETA ≤ 提前期 + 缓冲；下单后先 ordered 倒计时 leadMinutes
   * （车在场外、画面不动），到点才 unloading（到场次数 arrivals 在这一刻 +1）。
   * 等到见底才下单的情形会在提前期内真断料：stockoutActive 期间 step 的 supMove 被罐存
   * 截断为 0、断料分钟累计入账、进日报。 --- */
  var R13R = CONFIG.r13.raw;
  stepMarket(dtMin);   /* R16：原料价格指数按仿真分钟推进（随机游走 + 均值回归） */
  if(supMoveVal > 0 && dtMin > 0){
    var instRate = supMoveVal / dtMin;
    RAW.useRate = RAW.useRate > 0 ? RAW.useRate + (instRate - RAW.useRate) * R13R.forecastSmoothing : instRate;
  }
  if(supMoveVal > 0) RAW.level = Math.max(0, RAW.level - supMoveVal / R.rawTankBottlesPerFull);
  if(supMoveVal > 0) rawLotDrain34(supMoveVal);   /* R34：领料按 FIFO 逐批扣减原料批账（隔离批跳过），与 RAW.level 同点同量 */
  if(supMoveVal > 0 && typeof coverTick54 === "function") coverTick54(supMoveVal);   /* R54：覆盖天数滚动消耗与扣罐同点累计（同一领料事件，不另算第二份消耗） */
  if(RAW.level < RAW.minLevel) RAW.minLevel = RAW.level;
  RAW.etaMin = RAW.useRate > 1 ? (RAW.level * R.rawTankBottlesPerFull) / RAW.useRate : Infinity;
  if(RAW.level <= R13R.emptyFrac && RAW.tanker !== "unloading"){
    if(!RAW.stockoutActive){
      RAW.stockoutActive = true; RAW.stockouts++;
      log("⛔ 原料断料：罐区已见底，进料停线（供应流量被实物库存截断为 0）。"+(RAW.tanker === "ordered" ? "补料罐车已在途，约 "+Math.ceil(RAW.tankerLeft)+" 分钟后到场。" : "尚未下单补料。"), "bad");
    }
    RAW.stockoutMin += dtMin;
  } else if(RAW.stockoutActive && RAW.level > R13R.emptyFrac){
    RAW.stockoutActive = false;
    log("原料补给恢复：罐区液位回升，进料恢复。本轮累计断料 "+RAW.stockoutMin.toFixed(1)+" 分钟（计 "+RAW.stockouts+" 次）。","good");
  }
  if(RAW.level < R13R.criticalFrac && RAW.tanker === "ordered" && !RAW.critLogged){
    RAW.critLogged = true;
    log("🔴 原料告急：液位已跌破 "+Math.round(R13R.criticalFrac*100)+"% 红线（现 "+Math.round(RAW.level*100)+"%），罐车仍在途（约 "+Math.ceil(RAW.tankerLeft)+" 分钟到场）——安全库存应在液位到安全线 "+Math.round(R13R.safetyFrac*100)+"% 时就下单，等见底再补必断料。","bad");
  }
  if(typeof STRESS !== "undefined" && STRESS.rawCutUntil > S.simMin){
    /* R22 断供演练：罐车停运——状态机整段冻结（不自动下单、在途不倒计时、卸料暂停），罐存只出不进、断料如实发生 */
  } else if(RAW.tanker === "idle"){
    if(RAW.level <= R13R.safetyFrac || RAW.etaMin <= supLeadEff35(SUP35.sel) + R13R.orderEtaBufferMinutes){
      /* R16：自动下单走统一入口 orderRawNow（量模式 = 调度台所选 RAW.orderMode，默认补满）；
       * R35：ETA 触发线按所选供应商风险提前期（甲 18 / 乙 50）+ 缓冲——选乙后自动提前加宽下单，不断货风险口径随供应商走 */
      log("原料预警：罐区液位 "+Math.round(RAW.level*100)+"%（安全线 "+Math.round(R13R.safetyFrac*100)+"%）"+(isFinite(RAW.etaMin) ? "、按当前消耗预计 "+Math.round(RAW.etaMin)+" 分钟耗尽" : "")+"，触发安全库存自动下单（按供应商「"+supCfg35(SUP35.sel).short+"」风险提前期 "+supLeadEff35(SUP35.sel)+" 分核定触发线）。","bad");
      orderRawNow("auto");
    }
  } else if(RAW.tanker === "ordered"){
    RAW.tankerLeft -= dtMin;
    if(RAW.tankerLeft <= 0){
      /* R16：到场一刻按模式与当时液位定版目标量（此后液位涨落不再改本车目标） */
      RAW.tanker = "unloading"; RAW.arrivals++;
      RAW.unloadStartLevel = RAW.level;
      /* R35：到场结算本单供应商事件——延迟（实际提前期 > 承诺 + 容差）如实记日志；
       * 少送在此抽定：应到量先按模式目标定版（planQty），实到目标按 (1−短缺比例)
       * 折减，卸料完成按实到量计价——短缺多少、少付多少，台账可查，不静默。 */
      var supA = supCfg35(RAW.curSupplier || "a");
      if(RAW.leadActual != null && RAW.leadPromised != null && RAW.leadActual > RAW.leadPromised + CONFIG.r35.onTimeTolMin){
        log("🚚⚠ 供应商「"+supA.short+"」罐车延迟到场：承诺约 "+Math.round(RAW.leadPromised)+" 分钟、实际 "+Math.round(RAW.leadActual)+" 分钟（晚 "+Math.round(RAW.leadActual - RAW.leadPromised)+" 分）——延迟事件已记入采购台账与供应商准时率统计。", "bad");
      }
      var baseTarget = fillTargetFor(RAW.orderMode, RAW.level);
      RAW.planQty = Math.max(0, (baseTarget - RAW.level) * R.rawTankBottlesPerFull);
      RAW.shortFrac = (Math.random() < supA.shortProb) ? Math.random() * supA.shortMaxFrac : 0;
      RAW.fillTarget = RAW.level + (baseTarget - RAW.level) * (1 - RAW.shortFrac);
      if(RAW.shortFrac > 0.005){
        log("🚚⚠ 供应商「"+supA.short+"」本车少送：应到 "+fmt(Math.round(RAW.planQty))+" 瓶当量，实到约 "+Math.round((1 - RAW.shortFrac) * 100)+"%（短缺 "+(RAW.shortFrac * 100).toFixed(1)+"%）——按实到量计价，缺斤事件已记入采购台账与供应商缺斤率统计。", "bad");
      }
      var needMin = (RAW.fillTarget - RAW.level) / R.tankerRefillPerMin;
      RAW.tankerLeft = Math.max(1.5, needMin + 0.5);
      log("原料罐车到场（供应商「"+supA.short+"」· 下单后 "+Math.round(RAW.leadActual != null ? RAW.leadActual : R13R.leadMinutes)+" 分钟），在卸料泵台卸料：本车模式「"+FILL_MODE_NAMES[RAW.orderMode]+"」，目标液位 "+Math.round(RAW.fillTarget*100)+"%（现 "+Math.round(RAW.level*100)+"%）。","good");
    }
  } else if(RAW.tanker === "unloading"){
    RAW.tankerLeft -= dtMin;
    /* R16：液位钳到本车 fillTarget——大步长下也不过冲目标量（实到量按起止液位差计价，过冲即多买） */
    RAW.level = Math.min(0.96, RAW.fillTarget != null ? RAW.fillTarget : 0.96, RAW.level + R.tankerRefillPerMin*dtMin);
    if(RAW.tankerLeft <= 0 || RAW.level >= (RAW.fillTarget != null ? RAW.fillTarget : 0.95)){
      /* R16：卸料完成点按实到量计价——增量瓶当量 × 当前产品原料基准价 × 完成时指数，
       * 进当前产品台账 procure（ledgerCost 同源扣减总利润），这就是「按现价买原料」的落账点。 */
      var gotFrac = Math.max(0, RAW.level - (RAW.unloadStartLevel != null ? RAW.unloadStartLevel : RAW.level));
      var gotQty = gotFrac * R.rawTankBottlesPerFull;
      /* R35：计价 = 实到量 × 基准价 × 完成时指数 × 供应商价格倍率（甲 1.00 / 乙 0.88）；
       * buysLog 逐笔带 pm，marketAudit 重算式同步乘 pm，三方对账口径不变。 */
      var supC = supCfg35(RAW.curSupplier || "a");
      var buyCost = gotQty * marketUnitPrice(product) * supC.priceMult;
      if(gotQty > 0){
        curL().procure += buyCost;
        MARKET.buyQty += gotQty; MARKET.buySpent += buyCost; MARKET.buyCount++;
        MARKET.lastBuy = { t: S.simMin, qty: Math.round(gotQty), spent: Math.round(buyCost * 100) / 100, idx: Math.round(MARKET.idx * 1000) / 1000, mode: RAW.orderMode, productId: product.id, supplier: supC.id, pm: supC.priceMult };
        MARKET.buysLog.push({ t: S.simMin, qty: gotQty, base: rawCostPerBottle(product), idx: MARKET.idx, spent: buyCost, productId: product.id, mode: RAW.orderMode, supplier: supC.id, pm: supC.priceMult, planQty: (RAW.planQty != null ? RAW.planQty : gotQty), leadPromised: RAW.leadPromised, leadActual: RAW.leadActual, onTime: !(RAW.leadActual != null && RAW.leadPromised != null && RAW.leadActual > RAW.leadPromised + CONFIG.r35.onTimeTolMin), shortFrac: RAW.shortFrac || 0, ordMin: (RAW.ordMin != null ? RAW.ordMin : null) });   /* R74：下单时刻同点增记（本轮前旧笔无此字段，记分卡明细尾对旧笔如实标「未记」） */   /* R17：逐笔精确留痕（不舍入），供 marketAudit 重算对账；R35：供应商/倍率/应到量/提前期/准时/短缺逐笔同记 */
        supStatsOnDelivery35(RAW, gotQty, buyCost);   /* R35：供应商实测台账同点累计（准时/缺斤/量/额） */
        rawLotOnUnload34(RAW.arrivals, gotQty, supC.id);   /* R34：本车原料另立一批（批号 = 到场车次），不与罐存余批混批；R35：批账带供应商字段，谱系/上游召回可按供应商反查 */
      }
      RAW.tanker = "departed"; RAW.tankerLeft = 4;
      RAW.fillTarget = null; RAW.unloadStartLevel = null;
      log("罐车卸料完成：实到 "+fmt(gotQty)+" 瓶当量原料，按现价指数 "+MARKET.idx.toFixed(2)+"（¥"+marketUnitPrice(product).toFixed(3)+"/瓶当量）计价 "+fmtMoney(buyCost)+"，已计入「"+product.name+"」成本台账；罐区液位回升至 "+Math.round(RAW.level*100)+"% ，罐车离场。","good");
    }
  } else if(RAW.tanker === "departed"){
    RAW.tankerLeft -= dtMin;
    if(RAW.tankerLeft <= 0) RAW.tanker = "idle";
  }
  /* --- 成品仓（R9 物理兑现制 + R14 码垛机）：成品瓶不再按产量凭空折托——先经线末码垛机
   * 成箱、整层码上托盘，满托滑到「下线暂存位」（LOGI.stage）才推进 producedCases；暂存位满
   * 时满托停在码垛位等待（积压在码垛位与暂存位都可见）；库存 WH.stockCases 不在这里动——
   * 只有入库 AGV 把托盘真实放进货位才 inCases+1/库存+1（事件在物流控制器 putXfer 完成点）。 --- */
  if(produced > 0) WH.sinceProduce = 0; else WH.sinceProduce += dtMin;
  stepPalletizer(dtMin);
  /* --- 发货波次：订单进度到可发运节点 + 实存够装车 → 激活。装车不再按速率凭空扣库存（R2 旧口径已废）：
   * 出库 AGV 按 FIFO 把托盘从货位实取到交接位、装车叉车实取装车，每装上一托才 loadCases/outCases+1，
   * 波次完成判定在叉车装车事件点（updateDockForklifts），本层只负责激活与目标量。 --- */
  if(!SHIP.active){
    /* R19 循环节流修复：原波次只认订单进度——货架满 → 生产被暂存/码垛堵住 → orderDone 冻结 →
     * 波次不再形成 → 出库停摆 → 货架永不排空（2× 长跑实测系统被这条回路钉在约 1.44 托/分、
     * 货架 97-99 托饱和）。真实工厂按库存发货：实存 ≥ wavePressureStock 时凭库存压力直接成波
     * （货是已下线成品、走同一 FIFO/装车兑现链，不产生任何账外货），回路就此解开。 */
    var waveReady = S.orderDone >= SHIP.nextWaveAt || (S.orderDone >= S.orderTarget && WH.stockCases >= 8) || WH.stockCases >= CONFIG.r19.wavePressureStock;
    if(waveReady && WH.stockCases >= 8 && !S.changeover){
      SHIP.active = true; SHIP.loadAcc = 0; SHIP.loadCases = 0; WAVES++;   /* R10 细化：发货波次形成计数（日报用，与已发车次 SHIP.trips 分开） */
      taskMark30("wave");   /* R30：新手任务「发出一次出库波次」挂波次形成事件 */
      SHIP.targetCases = Math.min(R.shipTruckCases, WH.stockCases);
      log("发货波次形成：订单进度 "+fmt(S.orderDone)+" 瓶达可发运节点，出库 AGV 开始按先进先出从货架取货到交接位、月台叉车装车（本车 "+SHIP.targetCases+" 箱）。");
    }
  }
  /* --- 冷库：制冷按启停循环运行，入库活跃/库存高时停机段缩短（近似恒温控制）；库温在运行/停机间小幅摆动 --- */
  var cyc = R.coldOnMin + (WH.stockCases > 55 || WH.sinceProduce < 2 ? R.coldOffMin*0.4 : R.coldOffMin);
  UTIL.coldRunning = (S.simMin % cyc) < R.coldOnMin;
  if(UTIL.coldRunning && typeof ESG !== "undefined") ESG.coldMin = (ESG.coldMin || 0) + dtMin;   /* R50：制冷运行分钟累计（水平衡冷却塔补水分项的事件源） */
  UTIL.coldUnitsRunning = UTIL.coldRunning ? (WH.stockCases > 55 ? 3 : 2) : 1;
  var coldT = UTIL.coldRunning ? -22.3 : -19.2;
  UTIL.coldTemp += (coldT - UTIL.coldTemp) * Math.min(1, dtMin*0.25);
}

