"use strict";
/* ================= [M1] 仿真内核 · 主推进 step(dtMin) =================
 * 数据流（拉式生产，下游拉动上游）：装箱出瓶 → 封盖队列 capQ → 灌装队列 queue
 * → 杀菌队列（向在线且无故障的产线均分）→ 调配队列 → 原料供应（无限源、按速度注入）。
 * 每步顺序不可乱：先扣故障/CIP 计时，再算流量，最后结算良品/能耗/账本。
 * dtMin = 仿真分钟增量，由主循环按 CONFIG.simMinutesPerRealSecond × 倍速换算。 */
function step(dtMin){
  if(!(dtMin > 0) || !isFinite(dtMin)) return;   /* R4 边界守卫：异常 dt 直接跳步，杜绝 NaN 污染库存/账本 */
  /* R13 班次结算准备：先按区间起点切班次段（跨界步切两段），首尾快照供 settleShiftStats
   * 在步末把本步产量/报废/利润增量按段分摊；人工成本在此按段入账（在制产品即当前 product）。 */
  var shSegs = shiftSegments(S.simMin, dtMin);
  var shFin0 = S.finished, shRej0 = S.rejected, shProf0 = totalProfit();
  var shPrevKey = shiftInfoAt(S.simMin).key;
  S.simMin += dtMin;
  stepExpansion(dtMin);   /* R20：扩容工期走仿真时钟（换型步同样推进，施工不停工） */
  stepLine4(dtMin);   /* R23：第 4 条线工期走仿真时钟（总表第 23 项） */
  stepPalUp(dtMin);   /* R24：码垛机高速化改造工期走仿真时钟（总表第 25 项） */
  stepSter2(dtMin);   /* R37：第二灭菌链工期走仿真时钟（总表第 38 项） */
  pvTick47(dtMin);   /* R47：屋面光伏发电估算积分走仿真时钟（总表第 45 项） */
  promoTick();   /* R21：促销到期走仿真时钟（总表第 20 项） */
  stressTick22(dtMin);   /* R22：压力测试恢复判据/连环二段/复电爬坡走仿真时钟（总表第 21 项） */
  downTick23(dtMin); alertLogTick23(); alertCenterTick24(); if(typeof almTick56 === "function") almTick56();   /* R56：分级报警同步/搁置到期/恢复判定与告警中心同点推进（总表第 54 项） */   /* R23：停机归因分桶 + 严重告警去重入日志（总表第 23 项；钩子在换型/停电分支之前，两类步同样计入）；R24：告警聚合/未确认时长同点推进（总表第 25 项） */
  oeeTick52(dtMin);   /* R52：双线 OEE 子账与 downTick23 同点按线分桶（总表第 50 项） */
  if(typeof bn66Tick66 === "function") bn66Tick66(dtMin);   /* R66：瓶颈雷达忙时账与 OEE 子账同点按环节累计（总表第 64 项） */
  if(typeof fca70Tick70 === "function") fca70Tick70();   /* R70：预测精度台账——日界跨越判定点留存当日预测 / 落账昨日精度行（总表第 68 项） */
  if(typeof lu67PalTick67 === "function") lu67PalTick67(dtMin);   /* R67：码垛机忙时与 BN66 同点累计（窗口时长复用 BN66.dayElapsed 同钟，总表第 65 项） */
  demoTick25();   /* R25：演示日脚本按仿真时钟检查阶段完成条件（总表第 26 项；DEMO.off 时空转返回） */
  accrueShiftLabor(shSegs);
  var shNowInfo = shiftInfoAt(S.simMin);
  if(shNowInfo.key !== shPrevKey){
    SHIFT.changes++;
    taskMark30("shift");   /* R30：新手任务「跑满一个班次」挂班次交接事件 */
    if(typeof handoverMake49 === "function") handoverMake49(shPrevKey, shNowInfo);   /* R49：交接当时按真实状态生成结构化交接记录（只读生成、零副作用） */
    if(typeof shift53OnBoundary === "function") shift53OnBoundary(shPrevKey, shNowInfo);   /* R53：班次绩效同点快照做差（与交接同边界、同口径） */
    if(typeof chal64OnBoundary === "function") chal64OnBoundary(shPrevKey, shNowInfo);   /* R64：挑战第三季同点判定（单班 OEE 快照做差 + 报警纪律班次计数，与交接/班次绩效同边界同口径） */
    log("🌗 班次交接：" + (shPrevKey === "day" ? "白班" : "夜班") + " → " + shNowInfo.name + "（在制批次、订单与物流任务照常延续，不停线交接）。" + (shNowInfo.key === "night" ? "夜班人工带 1.30 津贴系数计入成本、产能系数 ×" + CONFIG.r13.shifts.nightCapacityFactor + "、厂区切换夜间照明。" : "人工与产能系数恢复白班口径，厂区恢复日间照明。"), "good");
  }
  if(S.running) FAULTLOG.runMin += dtMin;   /* R12：MTBF 分子（累计运行时长，只在运行推进时计） */
  var fc = dtMin * (CONFIG.fixedCostPerHour/60);
  S.fixedCost += fc;
  curL().fixedCost += fc;
  stepCash29(dtMin);   /* R29：贷款计息/到期还款/逾期补还走仿真时钟（总表第 30 项；钩子在换型/停电分支之前，两类步同样推进） */
  if(typeof traceAuditTick34 === "function") traceAuditTick34();   /* R34：谱系自检常驻触发之二——每 360 仿真分钟跑一次（总表第 36 项；与出料归档触发互补） */

  if(S.changeover){
    S.changeover.left = Math.max(0, S.changeover.left - dtMin);
    stations.forEach(function(st){ st.lastMove = 0; });
    /* R36：上游换型期间产线不停——两条线继续从各自无菌分区拉料灌装（lineFlowStep36），
     * 本线换型倒计时同步推进；产量按线产品结算进口账。无分区库存的线如实等料。 */
    lines.forEach(function(l){ lineCoTick36(l, dtMin); });
    var coProd36 = lineFlowStep36(dtMin);
    var coGood36 = settleLineProd36();
    if(coGood36 > 0 && SMED.awaiting && ledger[product.id].finished > SMED.awaiting.baseFinished) smedFinalize();
    stepR2(dtMin, coProd36, 0, 0);   /* R2：换型期间公用工程降到清线负荷、仓储波次冻结推进（stepR2 内部按状态判定）；R36：produced 传产线实际产出，下游码垛/暂存不断流 */
    if(S.changeover.left<=0) completeChangeover();
    settleShiftStats(shSegs, shFin0, shRej0, shProf0);   /* R13：换型步同样结班次分摊（利润增量含人工/固定成本；R36 起含产线分区产出） */
    pushSample(coProd36, dtMin);
    return;
  }

  /* R22 停电分支：全厂无电——生产流量全停（不结算良品/能耗），但维修/保养照常推进、
   * 公用工程与仓储走 stepR2 清线口径，班次分摊照结。复电一刻记 finAtOutageEnd 并
   * 进入 powerRampMin 爬坡期（流量四处 ×powerRampFactor，见 rampF22）。 */
  if(typeof STRESS !== "undefined" && STRESS.powerLeft > 0){
    STRESS.powerLeft = Math.max(0, STRESS.powerLeft - dtMin);
    var dtRepP22 = dtMin * staffRepairFactor();
    stations.forEach(function(st){ if(st.faultLeft>0){ st.faultLeft = Math.max(0, st.faultLeft-dtRepP22); if(st.faultMeta && st.faultMeta.waitLeft>0) st.faultMeta.waitLeft = Math.max(0, st.faultMeta.waitLeft-dtRepP22); if(st.faultLeft===0) faultCleared(st); } if(st.maintLeft>0){ st.maintLeft = Math.max(0, st.maintLeft-dtRepP22); if(st.maintLeft===0) pmOnMaintDone(st); } });
    lines.forEach(function(l){ if(l.faultLeft>0){ l.faultLeft = Math.max(0, l.faultLeft-dtRepP22); if(l.faultMeta && l.faultMeta.waitLeft>0) l.faultMeta.waitLeft = Math.max(0, l.faultMeta.waitLeft-dtRepP22); if(l.faultLeft===0) faultCleared(l); } if(l.maintLeft>0){ l.maintLeft = Math.max(0, l.maintLeft-dtRepP22); if(l.maintLeft===0) pmOnMaintDone(l); } });
    stepR2(dtMin, 0, 0, 0);
    if(STRESS.powerLeft <= 0){
      STRESS.finAtOutageEnd = S.finished; S.powerRamp = CONFIG.r22.stress.powerRampMin;
      log("🔌 复电：按开机顺序恢复——公用工程先行、杀菌与产线在 " + CONFIG.r22.stress.powerRampMin + " 分钟爬坡期内以 " + Math.round(CONFIG.r22.stress.powerRampFactor * 100) + "% 产能爬升至全速。", "good");
    }
    settleShiftStats(shSegs, shFin0, shRej0, shProf0);
    pushSample(0, dtMin);
    return;
  }

  var ster = stations[2];
  var draining = !!S.reservation;   /* R6 排空预约中：停新料、冻批次时钟、顺流排空（见 reserveChangeover 口径） */
  var frozenCur34 = (typeof rawFrozen34 === "function") && rawFrozen34(traceCurrentKey());   /* R34：原料召回冻结——在制调配批次待检挂起，批次时钟与领料同点冻结（与排空预约同级闸门） */
  if(!draining && !frozenCur34) advanceBlendBatch(dtMin);   /* 调配批次时钟与生产同步推进（换型/排空预约时冻结：不开新批，当前批随队列顺流成瓶） */
  var dtRep22 = dtMin * staffRepairFactor();   /* R22：维修/保养作业速度随当前班排班档位（精简 0.6 慢、加强 1.5 快） */
  stations.forEach(function(st){
    if(st.faultLeft>0){ st.faultLeft = Math.max(0, st.faultLeft-dtRep22); if(st.faultMeta && st.faultMeta.waitLeft>0) st.faultMeta.waitLeft = Math.max(0, st.faultMeta.waitLeft-dtRep22); if(st.faultLeft===0) faultCleared(st); }   /* R12：等待备件期同步递减、修好记 MTTR */
    if(st.maintLeft>0){ st.maintLeft = Math.max(0, st.maintLeft-dtRep22); if(st.maintLeft===0) pmOnMaintDone(st); }   /* R15：保养停机倒计时，完成恢复健康度 */
  });
  lines.forEach(function(l){ if(l.faultLeft>0){ l.faultLeft = Math.max(0, l.faultLeft-dtRep22); if(l.faultMeta && l.faultMeta.waitLeft>0) l.faultMeta.waitLeft = Math.max(0, l.faultMeta.waitLeft-dtRep22); if(l.faultLeft===0) faultCleared(l); } if(l.maintLeft>0){ l.maintLeft = Math.max(0, l.maintLeft-dtRep22); if(l.maintLeft===0) pmOnMaintDone(l); } lineCoTick36(l, dtRep22); });   /* R15：产线保养倒计时；R36：本线单独换型倒计时同点推进 */
  stepPM(dtMin);   /* R15：健康度劣化推进（预警/劣化故障）——在故障计时之后、流量之前判定 */
  if(ster.cipLeft>0){ ster.cipLeft = Math.max(0, ster.cipLeft-dtMin); if(ster.cipLeft===0) log("杀菌机 CIP 清洗完成，恢复生产。","good"); }
  else if(S.cipOn && S.running){
    ster.sinceCip += dtMin;
    if(ster.sinceCip>=CONFIG.cipIntervalMinutes){ ster.sinceCip=0; ster.cipLeft=CONFIG.cipDurationMinutes; ESG.cipN = (ESG.cipN || 0) + 1; if(typeof tk73StationEvt73 === "function") tk73StationEvt73("cip"); /* R73：TK73 站级事件与 ESG.cipN 同点落账 */ var ce = CONFIG.utilities.cipEvent; chargeUtilities(curL(), ce.waterM3, ce.powerKwh, ce.steamKg, ce.waterM3 * CONFIG.r26.esg.wasteFactor); log("杀菌机到时强制 CIP 清洗，预计 "+CONFIG.cipDurationMinutes+" 分钟。" + (STER2.built ? "第二灭菌链按自身周期独立清洗、仍可处理（见灭菌队列卡）。" : "全线会一起等料。") + "本次 CIP 消耗：水 "+ce.waterM3+" m³ · 蒸汽 "+ce.steamKg+" kg · 电 "+ce.powerKwh+" kWh，已计入当前产品账本。"); }
  }
  sterCipTick37(dtMin);   /* R37：第二灭菌链 CIP 独立周期（链 1 上方旧口径不变） */

  stepQC(dtMin);   /* R10：质检抽检时钟（整改期扣减经 effQuality 影响下方良品结算） */
  traceTickQC();   /* R15：抽检事件记入当刻在调批次的谱系卡（与 QC.samples 同源） */

  if(S.faultsOn){
    stations.forEach(function(st){
      if(st.faultLeft<=0 && Math.random() < dtMin*CONFIG.faultProbPerMin){
        applyFaultStart(st, CONFIG.faultMinMinutes+Math.random()*CONFIG.faultSpanMinutes, st.name);   /* R12：统一走备件判定 */
      }
    });
    lines.forEach(function(l){
      if(l.on && l.faultLeft<=0 && Math.random() < dtMin*CONFIG.faultProbPerMin){
        applyFaultStart(l, CONFIG.faultMinMinutes+Math.random()*CONFIG.faultSpanMinutes, l.name + " 灌装机");
      }
    });
  }

  /* flow: pack/cap pull -> filler -> sterilize split -> blend -> supply */
  var feedFrozen34 = (typeof rawFrozen34 === "function") && rawFrozen34(traceFeedKey());   /* R34：无菌库存中的批次被冻结待检时，其料绝不进灌装——封盖拉料/灌装进料/无菌拉料三处同闸（探针断言冻结期该批 bottles/pallets 零增长） */
  var produced = 0;
  lines.forEach(function(l){
    var mv = feedFrozen34 ? 0 : Math.min(l.capQ, PACK_RATE*dtMin);
    l.capQ -= mv; produced += mv; l.done += mv; l._prod36 = mv;   /* R36：本线本步产出留痕，结算时按线产品分别入账 */
  });
  /* cap stage pulls from filler queue via a virtual: filler output goes to capQ */
  lines.forEach(function(l){
    var down = feedFrozen34 || !l.on || l.faultLeft>0 || (l.maintLeft||0)>0 || (l.coLeft||0)>0;   /* R15：保养停机与故障同口径断流；R34：冻结批同口径断流；R36：本线换型中同口径断流 */
    var cap = down ? 0 : l.fillRate() * rampF22();   /* R22：复电爬坡期灌装产能系数 */
    var move = Math.min(l.queue, cap*dtMin, Math.max(0, LINE_Q_CAP - l.capQ + PACK_RATE*dtMin));
    l.queue -= move; l.capQ += move; l.lastMove = move; l.lastCap = cap; l.lastDt = dtMin;
  });
  /* R1 物料守恒链：杀菌处理 → 无菌罐库存（ASEPTIC.stock）→ 灌装拉料，三段分开结算，不再杀菌直灌产线。
   * 杀菌段产能 = 额定 × 当前产品 flowFactor（CONFIG.sterilizeProcess）；无菌罐满则杀菌背压停转（BLOCKED）。
   * 灌装段只能从 stock 拉料：stock=0 时产线队列见底 → lineStatus 饥饿待料，绝不无料无限灌装。 */
  var feed = lines.filter(function(l){ return l.on && l.faultLeft<=0 && (l.maintLeft||0)<=0; });   /* R15：保养中的线不拉料 */
  /* R37：灭菌段改按链处理——stepSterChains37 按批次段调度（单链口径与旧连续流同式：
   * 速率 = 工位额定 × 段产品 flowFactor × 爬坡系数、无菌罐群按段产品封顶、产出按段
   * 产品入罐认领；双链时两段并行）。ster.lastMove/lastCap 与 ASEPTIC.lastSterMove
   * 在其中同点写定，下方 want36 与 stepR2 的 sterMove 入参口径不变。 */
  var sterMove = stepSterChains37(dtMin, ster);
  /* R36：供料按线分开——每条线只从自己产品的无菌分区拉料（分区空了就等料，绝不
   * 串抽别的产品）；单线需求口径与旧版一致（灌装速率 × 1.25 泵能力 / 与本步灭菌量取大）。 */
  var feedMove = 0;
  if(feed.length && !feedFrozen34){
    var totFill36 = feed.reduce(function(a,l){ return a + l.fillRate(); }, 0) || 1;
    feed.forEach(function(l){
      if((l.coLeft||0) > 0 || l.drainTo) return;   /* R36：换型中/排空预约中的线停进新料 */
      var avail36 = asepticOf36(l.pid);
      if(avail36 <= 0) return;
      var want36 = Math.max(l.fillRate() * dtMin * 1.25, sterMove * (l.fillRate() / totFill36));
      var mv36 = Math.min(avail36, Math.max(0, LINE_Q_CAP - l.queue), want36);
      if(mv36 > 0){ l.queue += mv36; asepticAdd36(l.pid, -mv36); feedMove += mv36; }
    });
  }
  ASEPTIC.lastFeed = feedMove; ASEPTIC.lastDt = dtMin;
  sterStarveLogTick37();   /* R37：线等料边沿触发因果日志（主 step 同点，lineFlowStep36 换型期同挂） */
  /* blend -> sterilize queue */
  var blend = stations[1], supply = stations[0];
  var blendDown = blend.faultLeft>0 || (blend.maintLeft||0)>0;   /* R15：调配保养停机 */
  var blendCap = blendDown ? 0 : blend.rateFn() * rampF22();   /* R22：爬坡系数 */
  var blendMove = Math.min(blend.queue, blendCap*dtMin, Math.max(0, QUEUE_CAP*CONFIG.upstreamBufferFactor - ster.queue));
  blend.queue -= blendMove; ster.queue += blendMove;
  sterSegInflow37(blendMove);   /* R37：流入记到当前开放段（归属当刻 STER_FEED 批次），与队列池同点同量 */
  blend.lastMove = blendMove; blend.lastCap = blendCap; blend.lastDt = dtMin;
  /* supply -> blend queue */
  var supCap = (supply.faultLeft>0 || (supply.maintLeft||0)>0) ? 0 : supply.rateFn() * rampF22();   /* R15：供应保养停机；R22：爬坡系数 */
  var supMove = (draining || frozenCur34) ? 0 : Math.min(supCap*dtMin, Math.max(0, QUEUE_CAP*CONFIG.upstreamBufferFactor - blend.queue), rawAvailQty34());   /* R6：排空期停注新料；R13：供应流量按原料罐实物库存封顶——罐存见底即 supMove=0 真断料，不再有无源之水；R34：封顶改按「未隔离原料批可用量」（隔离批领料自动跳过，余批照常供料） */
  blend.queue += supMove;
  supply.lastMove = supMove; supply.lastCap = supCap; supply.lastDt = dtMin;
  supply.done += supMove; blend.done += blendMove; ster.done += sterMove;

  var good = settleLineProd36();   /* R36：良品按线结算——每条线的产出按该线产品的价格/成本/良品率记入该产品台账（R10 有效良品率口径按线产品取，见 effQuality(p)）；S.finished/S.orderDone 已在 settleLineProd36 内按全厂合计累加 */
  /* R11：SMED 首件定版——换型完成后新产品良品首次下线（本步 good 已入新产品账本），排空/清洗/首件三段收官 */
  if(SMED.awaiting && good > 0 && ledger[product.id].finished > SMED.awaiting.baseFinished) smedFinalize();
  if(produced>0) S.everRan = true;
  var totalFlow = supMove + blendMove + sterMove + lines.reduce(function(a,l){ return a + (l.lastMove||0); }, 0) + produced;
  /* 公用工程按流量三分记账：水（m³）/ 电（kWh）/ 蒸汽（kg）各有系数与单价，见 CONFIG.utilities */
  var uu = CONFIG.utilities;
  var L = curL();
  /* R12 ECO：流量电/汽按节能百分比打折入账（水不打折；CIP/换产事件整场消耗不走这里、不打折）。
   * saved* 按反事实累计（毛耗 − 实耗）；单瓶电耗按 ECO 开/关分开累计供抽屉与日报对比。 */
  var pUse = totalFlow*uu.power.perFlow, sUse = totalFlow*uu.steam.perFlow;
  if(ECO.on){
    var pFull = pUse, sFull = sUse;
    pUse *= 1 - CONFIG.r12.ecoPowerSave; sUse *= 1 - CONFIG.r12.ecoSteamSave;
    ECO.savedKwh += pFull - pUse; ECO.savedSteamKg += sFull - sUse;
    ECO.savedYuan += (pFull - pUse) * uu.power.pricePerKwh + (sFull - sUse) * uu.steam.pricePerKg;
  }
  chargeUtilities(L, totalFlow*uu.water.perFlow, pUse, sUse);
  if(ECO.on){ ECO.onPower += pUse; ECO.onFinished += good; } else { ECO.offPower += pUse; ECO.offFinished += good; }
  /* R36：良品归属已在 settleLineProd36 内按线产品批次写定（traceAttributeLine36，与逐批台账 yieldByKey 同点同值）；旧 traceAttribute（按上游单指针归属）保留供探针兼容，step 不再调用——双产品并行下单指针归属必然串味。 */
  /* R36：finished / rejected / 收入（含 R21 促销让利）/ 非原料变动成本（R16 口径）/ AUDIT17
   * 逐产品产量留痕已全部在 settleLineProd36 内按线产品分别结算——两条线产不同产品时
   * 两本台账同时增长，不再全部记到全局产品一本账上。此处 L 仅承接公用工程流量入账。 */

  stepR2(dtMin, produced, sterMove, supMove);   /* R2 联动推进：读本步已结算的真实流量驱动公用工程/仓储/发货/罐车 */
  satTickArrivals();   /* R18：客户新单到达节拍（满意度调制间隔与规模，生成走 ORDERQ 既有入口） */
  pushSample(produced, dtMin);

  /* R6 排空触发：本步结算后在制（含无菌库存/各队列/产线）降到阈值以下 → 灌装完成这一刻自动换型。
   * 故障/暂停时 step 不推进或流量为 0，totalWip 不降，预约自然保留、恢复后继续排空，不需要额外状态。 */
  if(S.reservation && S.running && drainWip36() <= CONFIG.drainChangeover.epsilonBottles){   /* R36：排空判定按当前上游产品一路（其他产品分区/产线不阻塞换型） */
    var res = S.reservation;
    S.reservation = null;
    log("灌装排空完成：无菌库存与在制已全部成瓶（预约期间共灌装 "+fmt(S.finished - res.startFinished)+" 瓶），自动执行换型 →「"+res.to.name+"」。","good");
    startChangeover(res.to, { drained:true, drainedInfo:{ produced: S.finished - res.startFinished, startWip: res.startWip }, drainMinutes: S.simMin - (res.t0 || S.simMin) });   /* R11：排空期实测（预约 t0 → 触发）随 opts 传入 SMED */
  }
  settleShiftStats(shSegs, shFin0, shRej0, shProf0);   /* R13：本步产量/报废/利润增量按班次段分摊入 SHIFT.totals */
  gate92Tick(dtMin);   /* R92：实流落账 + 零产出哨兵判定（呈现/告警层，不动本步任何流量结算） */
}

