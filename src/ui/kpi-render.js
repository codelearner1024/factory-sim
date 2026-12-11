"use strict";
/* ================= drawer / KPI render ================= */
function renderKpis(){
  gate92Banner();   /* R92：哨兵横幅随 KPI 节奏同步显隐（触发/解除在 gate92Tick 边沿落账） */
  $("kpiTotal").textContent = fmt(S.finished);
  $("mTotal").textContent = fmt(S.finished);
  $("kpiRate").textContent = fmt(lineRatePerHour());
  $("mRate").textContent = fmt(lineRatePerHour());
  $("kpiWip").textContent = fmt(totalWip());
  var o = oee();
  $("kpiOee").textContent = o===null ? "—" : Math.round(o*100)+"%";
  var bn = bottleneck();
  var bnName, bnSub, bnCls;
  var gateBn92 = (S.running && !S.changeover && !S.reservation) ? gateBottleneck92() : null;   /* R92：闸门纠偏前置——关死时点名闸门，不让回堵队列冒名 */
  if(gateBn92){
    bnName = gateBn92.name; bnSub = gateBn92.sub; bnCls = "bad";
  } else if(S.changeover){
    bnName = "换型中"; bnSub = S.changeover.fromName+" → "+S.changeover.to.name+" · 剩余 "+Math.ceil(S.changeover.left)+" 分钟"; bnCls = "warn";
  } else if(S.reservation){
    bnName = "排空换型预约中"; bnSub = "→ "+S.reservation.to.name+" · 在制剩 "+fmt(totalWip())+" 瓶，排空后自动换型"; bnCls = "warn";
  } else if(S.running && bn){
    bnName = bn.name; bnSub = bn.fault ? "故障停机中 · 全线受阻" : fmt(bn.rate)+" 瓶/分 · 积压 "+fmt(bn.queue)+" 瓶"; bnCls = bn.fault ? "bad" : "warn";
  } else {
    bnName = S.finished>0 && bn ? bn.name : "—"; bnSub = S.finished>0 ? "已暂停" : "等待开工"; bnCls = "";
  }
  $("kpiBneck").textContent = bnName;
  $("kpiBneckSub").textContent = bnSub;
  $("kpiBneckCard").className = "kpi " + bnCls;
  $("mBneck").textContent = bnName;
  $("mBneckCard").className = "mini glass " + bnCls;
  var profit = totalProfit();
  $("kpiProfit").textContent = fmtMoney(profit);
  $("kpiProfit").parentElement.className = "kpi " + (profit>=0 ? "good" : "bad");
  $("kpiProfitSub").textContent = "当前产品利润 " + fmtMoney(ledgerProfit(curL()));
  $("mProfit").textContent = fmtMoney(profit);
  $("mProfit").parentElement.className = "mini glass " + (Math.round(profit) >= 0 ? "good" : "bad");   /* R18：红/绿与显示值同口径（取整后判定），避免 ¥0 却标红 */
  var uu2 = CONFIG.utilities;
  $("uWater").textContent = S.waterM3.toFixed(1)+" m³ · "+fmtMoney(S.waterM3*uu2.water.pricePerM3);
  var tier33 = touTierAt(S.simMin);   /* R33：用电行带当前分时档位与档位价，金额 = 分时累计电费（totalPowerCostYuan，与台账/日报同源） */
  $("uPower").textContent = fmt(S.powerKwh)+" kWh · "+fmtMoney(totalPowerCostYuan())+" · 当前"+tier33.name+" ¥"+tier33.price.toFixed(3)+"/kWh";
  if($("touHint33")) $("touHint33").textContent = touHint33();
  $("uSteam").textContent = (S.steamKg>=1000 ? (S.steamKg/1000).toFixed(2)+" t" : fmt(S.steamKg)+" kg") + " · " + fmtMoney(S.steamKg*uu2.steam.pricePerKg);
  /* R2 公用工程状态总览（与场景同源 UTIL/RAW/WH/SHIP，一行一系统，不做大表格） */
  if($("usBoiler")){
    $("usBoiler").textContent = "负荷 "+Math.round(UTIL.steamLoad*100)+"% · 总管 "+UTIL.steamPressure.toFixed(2)+" MPa · "+(UTIL.steamLoad>0.6 ? "大火（杀菌用汽高峰）" : UTIL.steamLoad>0.25 ? "中火" : UTIL.steamLoad>0.08 ? "小火保温" : "待机保压");
    $("usAir").textContent = "运行 "+UTIL.airRunning+" / "+CONFIG.r2.airCompCount+" 台 · 储气 "+UTIL.airPressure.toFixed(2)+" MPa";
    $("usWater").textContent = (UTIL.roRunning ? "RO 产水中" : "RO 待机")+" · 原水 "+Math.round(UTIL.rawWaterLevel*100)+"% → 软水 "+Math.round(UTIL.softWaterLevel*100)+"%"+(curBlendStage() && curBlendStage().source==="water" && S.running ? " · 调配进水中" : "");
    $("usCold").textContent = (UTIL.coldRunning ? "制冷运行 "+UTIL.coldUnitsRunning+" 台" : "停机保温 1 台")+" · 库温 "+UTIL.coldTemp.toFixed(1)+"℃ · 库存 "+WH.stockCases+" 箱";
    $("usRaw").textContent = "液位 "+Math.round(RAW.level*100)+"% · 预计耗尽 "+rawEtaText()+" · "+(RAW.tanker==="unloading" ? "罐车卸料中（余 "+Math.ceil(RAW.tankerLeft)+" 分）" : RAW.tanker==="ordered" ? "已下单 · 罐车在途（约 "+Math.ceil(RAW.tankerLeft)+" 分到场）" : RAW.tanker==="departed" ? "罐车离场中" : "罐车待命")+" · 下单 "+RAW.orders+" 次 / 到场 "+RAW.arrivals+" 次"+(RAW.stockouts ? " · 断料 "+RAW.stockouts+" 次 / "+RAW.stockoutMin.toFixed(1)+" 分" : "");   /* R13：ETA/下单/断料同源 */
    $("usWh").textContent = "入库 "+WH.inCases+" · 出库 "+WH.outCases+" · 库存 "+WH.stockCases+" 托 · 已发 "+SHIP.trips+" 车 · 下线暂存待取 "+LOGI.stage.length+" 托";
  }
  $("eQuality").textContent = (effQuality()*100).toFixed(1)+"%" + (QC.penaltyLeft>0 ? "（抽检整改期 · 标称 "+(product.quality*100).toFixed(1)+"%）" : "");
  var lbHtml = "";
  PRODUCTS.forEach(function(p){
    var L = ledger[p.id];
    var pr = ledgerProfit(L);
    lbHtml += '<tr'+(p.id===product.id?' class="cur"':'')+'><td><span class="dot" style="background:'+p.color+'"></span>'+p.name+'</td>' +
      '<td class="mono">'+fmt(L.finished)+'</td><td class="mono">'+fmtMoney(L.revenue)+'</td><td class="mono">'+fmtMoney(ledgerCost(L))+'</td>' +
      '<td class="mono '+(pr>=0?"pos":"neg")+'">'+fmtMoney(pr)+'</td></tr>';
  });
  $("ledgerBody").innerHTML = lbHtml;
  if(S.changeover){
    $("coBanner").classList.add("show");
    $("coBanner").classList.remove("reserved");
    $("coText").textContent = "🔧 换型中：" + S.changeover.fromName + " → " + S.changeover.to.name + "（全厂停线 · 清线 / CIP / 换模）";
    $("coLeft").textContent = "剩余 " + Math.ceil(S.changeover.left) + " 分钟";
    $("coProg").style.width = ((1 - S.changeover.left/S.changeover.total)*100) + "%";
  } else if(S.reservation){
    /* R6 排空预约横幅（蓝）：生产不停，进度 = 在制排空比例；取消钮只在此态显示（CSS .reserved 控制） */
    var resWip = totalWip();
    $("coBanner").classList.add("show");
    $("coBanner").classList.add("reserved");
    $("coText").textContent = "📌 已预约排空换型：" + S.reservation.fromName + " → " + S.reservation.to.name + "（生产不停 · 停进新料，灌装排空后自动换型）";
    $("coLeft").textContent = "在制剩 " + fmt(resWip) + " 瓶 · 无菌库存 " + fmt(ASEPTIC.stock) + " 瓶";
    $("coProg").style.width = (S.reservation.startWip > 0 ? Math.min(100, Math.max(0, (1 - resWip/S.reservation.startWip)*100)) : 100) + "%";
  } else {
    $("coBanner").classList.remove("show");
    $("coBanner").classList.remove("reserved");
  }
  var pctDone = Math.min(100, S.orderDone/S.orderTarget*100);
  $("orderProg").style.width = pctDone+"%";
  $("orderDoneTxt").textContent = fmt(S.orderDone);
  $("orderTargetTxt").textContent = fmt(S.orderTarget)+" 瓶";
  /* R12：当前单交期倒计时（懒初始化首单交期；剩余不足变黄、逾期变红，完成结算后显示结算结果） */
  if(!S.orderDueMin && !S.orderDoneLogged) setCurrentOrderDue();
  var odTxt = $("orderDueTxt"), odLeft = $("orderDueLeft");
  if(odTxt && odLeft){
    if(S.orderDoneLogged){
      odTxt.textContent = S.orderDueMin ? fmtSimClock(S.orderDueMin) : "—";
      odLeft.textContent = "已结算"; odLeft.className = "mono";
    } else if(S.orderDueMin){
      var dLeft = Math.round(S.orderDueMin - S.simMin);
      odTxt.textContent = fmtSimClock(S.orderDueMin);
      odLeft.textContent = dLeft >= 0 ? "剩 " + dLeft + " 分" : "已逾期 " + Math.abs(dLeft) + " 分 · 罚金累积中";
      odLeft.className = "mono" + (dLeft < 0 ? " due-over" : (dLeft < CONFIG.r12.dueWarnMinutes ? " due-warn" : ""));
    } else { odTxt.textContent = "—"; odLeft.textContent = "—"; odLeft.className = "mono"; }
  }
  if(S.lastSettle){ $("settleNote").textContent = "🧾 " + S.lastSettle; $("settleNote").classList.add("show"); }
  else { $("settleNote").classList.remove("show"); }
  var rate = lineRatePerHour();
  if(S.orderDone>=S.orderTarget){
    $("orderEta").textContent = "已完成 ✓";
    $("doneBanner").classList.add("show");
    if(!S.orderDoneLogged){ S.orderDoneLogged=true; ORDERS_DONE++; var od12 = settleOrderDue(); satOnOrderSettled(od12);   /* R18：结单按时/逾期与罚金进客户满意度滚动窗 */ if(od12.fine > 0) log("⏰ 本单逾期交付：交期 "+fmtSimClock(od12.dueMin)+"，实际逾期 "+od12.overdueMin+" 分钟，按 ¥"+CONFIG.r12.penaltyPerMinute+"/分钟计延误罚金 "+fmtMoney(od12.fine)+"，已计入「"+product.name+"」台账并从利润扣除（台账单列「延误罚金」口径见交接文档 R12 节）。","bad"); log("订单完成！本单共 "+fmt(S.orderDone)+" 瓶。当前产品累计利润 "+fmtMoney(ledgerProfit(curL()))+"，全厂总利润 "+fmtMoney(totalProfit())+"。","good"); if(ORDERQ.length && !S.changeover && !S.reservation) advanceOrderQueue(); }
  } else {
    $("doneBanner").classList.remove("show");
    $("orderEta").textContent = S.changeover ? "换型中，暂停计数" : S.reservation ? "已预约排空换型 →「"+S.reservation.to.name+"」，排空后自动换型并结单" : rate>10 ? "预计还需 "+Math.max(1,Math.ceil((S.orderTarget-S.orderDone)/rate*60))+" 分钟" : "等待产能爬坡";
  }
  var day = Math.floor(S.simMin/1440)+1;
  var hh = String(Math.floor((S.simMin%1440)/60)).padStart(2,"0");
  var mm = String(Math.floor(S.simMin%60)).padStart(2,"0");
  $("clock").innerHTML = "第 "+day+" 天 <span>·</span> "+hh+":"+mm+" <span>·</span> "+shiftInfoAt(S.simMin).name+" <span>·</span> "+dayPhase48(S.simMin).short+" <span>·</span> 电价"+touTierAt(S.simMin).name+((typeof handPendingAck49 === "function" && handPendingAck49()) ? " <span style=\"color:#fbbf24\">● 交接待确认</span>" : ""); if(typeof almBadge56 === "function"){ var ab56 = almBadge56(); if(ab56) $("clock").innerHTML += ab56; }   /* R13：顶栏时钟带当前班次；R48：同排带昼夜相位（与光伏曲线同源）与峰谷电价档位；R49：最新交接记录未接班确认时同排给提示点（不阻塞生产） */
  /* 控制台唤回钮状态（隐藏时也能一眼看出线在不在跑）：与 S 同步，renderKpis 每轮刷新；仅属控制台这颗钮，调度台唤回钮无状态点、互不影响（R6 独立隐藏） */
  var cDot = $("consoleDot"), cSt = $("consoleStatus");
  if(cDot && cSt){
    if(S.changeover){ cDot.className = "console-dot co"; cSt.textContent = "换型中"; }
    else if(S.reservation){ cDot.className = "console-dot co"; cSt.textContent = "排空预约中"; }
    else if(S.running){ cDot.className = "console-dot run"; cSt.textContent = "运行中"; }
    else if(S.everRan || S.finished>0){ cDot.className = "console-dot pause"; cSt.textContent = "已暂停"; }
    else { cDot.className = "console-dot"; cSt.textContent = "待机"; }
  }
  /* R5 真机性能四格（数据抽屉）：帧率近 60 帧均值 / 设备档+阴影档+降级级数 / 像素比 / 上一帧 draw call。
   * 数据源 perfAvgFps() 与 renderer.info（render 后读，info 为最近一帧口径）；本函数本就按 8 帧分频，
   * 不新增任何渲染循环内的 DOM 操作。renderer 未就绪（建场前）时显示占位，不报错。 */
  var pfFps = $("perfFps");
  if(pfFps){
    pfFps.textContent = (typeof perfAvgFps === "function" && perfAvgFps() > 0) ? Math.round(perfAvgFps()) + " FPS" : "— FPS";
    var pfTier = $("perfTier");
    if(pfTier) pfTier.textContent = (window.__perfTier === "mobileLow" ? "移动低端档" : "桌面档") + " · " + (window.__shadowTier || "—") + (typeof qualityLevel !== "undefined" && qualityLevel > 0 ? " · 已降 " + qualityLevel + " 级" : " · 未降级");
    var pfPr = $("perfPr");
    if(pfPr) pfPr.textContent = renderer ? renderer.getPixelRatio().toFixed(2) + " / " + (window.devicePixelRatio || 1) : "—";
    var pfCalls = $("perfCalls");
    if(pfCalls) pfCalls.textContent = (renderer && renderer.info && renderer.info.render) ? fmt(renderer.info.render.calls) : "—";
    /* R7 合并摘要：与 __mergeStats 同源（R5 登记组 + R7 设备组两阶段），让 draw call 的降幅在抽屉里可直接核对 */
    var pfMerge = $("perfMerge");
    if(pfMerge && window.__mergeStats){
      var ms = window.__mergeStats, eq = ms.equipment;
      pfMerge.textContent = "静态合并：全场网格 " + fmt(ms.before) + " → " + fmt(ms.after) + (eq ? "（其中设备静态子件 " + fmt(eq.before) + " → " + fmt(eq.after) + "，合并桶 " + eq.buckets + "）" : "");
      var pfMergeEx = $("perfMergeEx");
      if(pfMergeEx && eq && eq.excluded) pfMergeEx.textContent = "未合并（动态/灯管材质/透明/点选盒/单件）：" + fmt(eq.excluded.dynamic) + " / " + fmt(eq.excluded.hotMaterial) + " / " + fmt(eq.excluded.transparent) + " / " + fmt(eq.excluded.hitbox) + " / " + fmt(eq.excluded.single);
    }
    /* R9 车辆最小净距行：读 __navStats 全程累计最小值（Infinity = 尚无样本，跑过一轮发货后有值） */
    var pfNav = $("perfNav");
    if(pfNav){
      var ns9 = window.__navStats;
      function navFmt(v){ return (ns9 && isFinite(v)) ? v.toFixed(2) + " m" : "—"; }
      pfNav.textContent = "车辆最小净距（全程累计）：AGV ↔ 设备 " + navFmt(ns9 && ns9.agvMinEquip) + " · 叉车 ↔ 设备 " + navFmt(ns9 && ns9.forkMinEquip) + " · 车 ↔ 车 " + navFmt(ns9 && ns9.minVehicle) + " · 车 ↔ 人 " + navFmt(ns9 && ns9.minPerson) + " · 任务人员 ↔ 设备 " + navFmt(ns9 && ns9.personMinEquip) + "（R27 口径：与 __navStats 同源——车车带硬间隔守卫、靠边点按障碍钳制；人员作业位接触样本单列豁免 " + ((ns9 && ns9.exempt) ? ns9.exempt.crewWork : 0) + " 个、不计入人员最小值；跑完一轮发货后读数才有意义）";
    }
    /* R11：画质档当前态同步登记 UIPREFS（自动降级 / 手动恢复都落在 __shadowTier 与 qualityLevel 上，此处按既有节奏回读，不新增循环） */
    if(typeof UIPREFS !== "undefined"){ UIPREFS.qualityTier = window.__shadowTier || null; UIPREFS.qualityLevel = (typeof qualityLevel !== "undefined") ? qualityLevel : 0; }
    /* R9 物流任务播报：两行与 AGV 的 taskText 同源（入库行附带下线暂存积压数）；
     * R17：车队扩至 3 台后按角色汇总——入库行拼全部入库车（1 号/2 号）、出库行拼出库车，
     * 任一车在互援对方任务时其 taskText 本身即写明方向，行归属按车辆角色不变 */
    var lgIn = $("logiLineIn"), lgOut = $("logiLineOut");
    if(lgIn && typeof D !== "undefined" && D.agvs && D.agvs.length >= 2){
      var inTxts = [], outTxts = [];
      D.agvs.forEach(function(av){ (av.role === "inbound" ? inTxts : outTxts).push(av.taskText); });
      lgIn.textContent = inTxts.join("；") + (LOGI.stage.length ? "（下线暂存积压 " + LOGI.stage.length + " 托待取）" : "");
      lgOut.textContent = outTxts.join("；");
    }
    /* R14：码垛机播报行（与 PAL 状态机同源：层数/箱数/实际速率/满托待取） */
    var lgPal = $("logiLinePal");
    if(lgPal) lgPal.textContent = palletizerText();
    /* R18：物流补偿行（系数与车辆耗电同源：vehComp/palComp/VEH.totalKwh） */
    var lgComp = $("logiLineComp");
    if(lgComp){
      var vc18 = vehComp(), pc18 = palComp();
      lgComp.textContent = (vc18 > 1 || pc18 > 1)
        ? "倍速 " + S.speed + "× 分段补偿：车辆 ×" + vc18.toFixed(2) + "（≤" + CONFIG.r21.compLinearTo + " 线性同步 · 4× 上限 " + CONFIG.r21.compCurveMax + " · 残余失配 " + (S.speed / vc18).toFixed(2) + "×）· 码垛额定 ×" + pc18.toFixed(2) + "（上限 " + CONFIG.r21.palCompCap + "）· 车辆已耗电 " + VEH.totalKwh.toFixed(2) + " kWh（其中高速附加 " + VEH.surchargeKwh.toFixed(2) + " kWh · 放大段平方级计入台账）"
        : "1× 基准节拍（无补偿）· 车辆已耗电 " + VEH.totalKwh.toFixed(2) + " kWh（已计入电耗台账）";
    renderPromoBtn();   /* R21：促销按钮文案（产品/剩余分钟）随 renderKpis 节奏同源刷新 */
    renderStressStatus();   /* R22：压力测试状态行 + 排班摘要随 renderKpis 节奏同源刷新 */
    renderR23();   /* R23：告警中心 / 班次目标 / 停机归因随 renderKpis 节奏同源刷新 */
    renderR29();   /* R29：季节/现金/贷款/因子明细随 renderKpis 节奏同源刷新 */
    renderTasks30();   /* R30：任务链同节奏刷新（签名未变时零开销早退） */
  renderLineProd36();   /* R36：双线分工卡同节奏刷新（签名未变时零开销早退） */
  renderSterQueue37();   /* R37：灭菌队列卡同节奏刷新（签名未变时零开销早退） */
  renderSched38();   /* R38：排产建议卡同节奏刷新（签名未变时零开销早退；方向变化写日志留痕） */
    renderChal32();   /* R32：经营挑战同节奏刷新（判定只读既有数据源；四线满产连续时长在此按仿真分钟差累计） */
    if(typeof renderChal64 === "function") renderChal64();   /* R64：挑战第三季同节奏刷新（判定全挂既有结算点/数据源，渲染只读 CHAL64 与回测） */
    if(typeof renderChal75 === "function") renderChal75();   /* R75：挑战第四季同节奏刷新（判定全挂既有台账/结算点，渲染只读 CHAL75 与各源台账） */
    if(typeof renderChal85 === "function") renderChal85();   /* R85：挑战第五季同节奏刷新（判定全挂既有台账读数时汇算，渲染只读 CHAL85 与各源台账） */
    }
    /* R18：调度台满意度行 + 当日均值采样（与 SAT 同源；采样随 renderKpis 既有节奏） */
    SAT.accV += SAT.value; SAT.accN++;
    var satOut18 = $("satOut"), satBar18 = $("satBar"), satNote18 = $("satNote");
    if(satOut18){
      satOut18.textContent = Math.round(SAT.value) + " / 100（按时率 " + Math.round(satAvg(SAT.orderOutcomes) * 100) + "% · 抽检合格率 " + Math.round(satAvg(SAT.qcOutcomes) * 100) + "%）";
      if(satBar18){ satBar18.style.width = SAT.value + "%"; satBar18.style.background = SAT.value >= 70 ? "#2fbf8f" : (SAT.value >= 50 ? "#f5a623" : "#e5534b"); }
      if(satNote18) satNote18.textContent = "客户新单：到达间隔 ×" + satIntervalFactor().toFixed(2) + " · 规模 ×" + satSizeFactor().toFixed(2) + " · 已自动到达 " + SAT.arrivals.length + " 单（队列 " + ORDERQ.length + " 单）。满意度由近 12 单按时率、近 40 次抽检合格率与延误罚金滚动计算——逾期与抽检不合格会实打实拉低它。" + (PROMO.active ? " 🏷 促销中（" + prodById(PROMO.active.pid).name + "）：到达间隔再 ×" + CONFIG.r21.promo.intervalFactor + "、该产品选品倾斜 " + Math.round(CONFIG.r21.promo.productShare * 100) + "%、规模 ×" + CONFIG.r21.promo.sizeFactor + "。" : "");
    }
  }
  renderMix();   /* R26：组合建议卡随 renderKpis 节奏刷新（建议只读归档/库龄/库存/结算统计，无第二套数） */
  /* R20：扩容状态（调度台）+ 库龄分布/预警/周转建议（抽屉 + 精益看板）——全部直读 EXP/逐货位账本，不另立第二套数；
   * 预警集合签名变化时置 rackDirty，让货架醒目色/红标记随库龄增长刷新（不依赖出入库事件）。 */
  (function(){
    var C20 = CONFIG.r20, sum20 = ageSummary(), adv20 = ageAdviceTick(sum20);
    var sig20 = sum20.warnSlots.map(function(w){ return w.slot.idx + ":" + (w.stale ? 2 : 1); }).join(",");
    if(sig20 !== AGE.lastMarkSig){ AGE.lastMarkSig = sig20; LOGI.rackDirty = true; }
    var eo = $("expOut"), ea = $("expAlert"), eb = $("expBtn");
    if(eo) eo.textContent = SLOTS.length + " 位 · " + (3 + EXP.done) + " 排" + (EXP.building ? "（+" + C20.slotsPerRack + " 位施工中）" : "") + " · 累计支出 " + fmtMoney(EXP.spent);
    if(ea){
      if(EXP.building){ ea.className = "supply-alert warn"; ea.textContent = "🏗 扩容施工中：" + rackNameOf(EXP.building.rack) + " 排区域已围挡 · 剩 " + Math.ceil(EXP.building.leftMin) + " 仿真分钟完工；施工期新货位不可用，入库只落既有 " + SLOTS.length + " 位。"; }
      else if(EXP.done >= C20.expand.maxExpansions){ ea.className = "supply-alert ok"; ea.textContent = "仓库已扩至上限：" + (3 + EXP.done) + " 排共 " + SLOTS.length + " 个货位（扩容 " + EXP.done + " / " + C20.expand.maxExpansions + " 次已用满）。"; }
      else { ea.className = "supply-alert ok"; ea.textContent = "仓库容量：" + (3 + EXP.done) + " 排共 " + SLOTS.length + " 个货位 · 在库 " + sum20.taken + " 托 · 空位 " + (SLOTS.length - sum20.taken) + " 个。可再扩 " + (C20.expand.maxExpansions - EXP.done) + " 次。"; }
    }
    if(eb){
      if(EXP.building){ eb.disabled = true; eb.textContent = "🏗 扩容施工中（剩 " + Math.ceil(EXP.building.leftMin) + " 仿真分钟）"; }
      else if(EXP.done >= C20.expand.maxExpansions){ eb.disabled = true; eb.textContent = "🏗 已达扩容上限（" + SLOTS.length + " 位）"; }
      else { eb.disabled = false; eb.textContent = "🏗 扩容一排货架（+" + C20.slotsPerRack + " 位 · ¥" + fmt(C20.expand.costYuan) + " · 工期 " + C20.expand.buildMinutes + " 分）"; }
    }
    var el20 = $("expLeanTxt");
    if(el20) el20.textContent = "货位 " + SLOTS.length + " 位（" + (3 + EXP.done) + " 排）· 已扩 " + EXP.done + " 次 · 支出 " + fmtMoney(EXP.spent) + (EXP.building ? " · " + rackNameOf(EXP.building.rack) + " 排施工中剩 " + Math.ceil(EXP.building.leftMin) + " 分" : "");
    var ad20 = $("ageDist");
    if(ad20) ad20.textContent = sum20.per.length ? sum20.per.map(function(r){ return r.name + " " + r.pallets + " 托 · 均 " + r.avgDays.toFixed(1) + " 天 / 最老 " + r.oldestDays.toFixed(1) + " 天（" + r.oldestLabel + "）"; }).join("；") : "暂无在库托盘";
    var aw20 = $("ageWarn");
    if(aw20){
      if(!sum20.warnSlots.length) aw20.textContent = "暂无临期/滞销托盘（阈值：库龄 ≥ 保质期 " + Math.round(C20.age.warnFrac * 100) + "% 预警 · ≥ " + Math.round(C20.age.staleFrac * 100) + "% 重警）";
      else aw20.textContent = sum20.warnSlots.slice(0, 6).map(function(w){ return (w.stale ? "🔴 滞销 " : "🟠 临期 ") + w.name + " · " + w.label + " · 库龄 " + w.days.toFixed(1) + " 天（占保质期 " + Math.round(w.frac * 100) + "%）"; }).join("；") + (sum20.warnSlots.length > 6 ? "；…共 " + sum20.warnSlots.length + " 托" : "") + "。出库 FIFO 最老先出，优先消化临期。";
    }
    var aa20 = $("ageAdvice");
    if(aa20){
      if(sum20.turnoverDays === null) aa20.textContent = "库存周转天数：样本积累中（开局 0.5 仿真天后按在库托 ÷ 日均出库托计算）· 在库 " + sum20.taken + " 托";
      else if(adv20.advice) aa20.textContent = "🔴 库存周转 " + sum20.turnoverDays.toFixed(1) + " 天（在库 " + sum20.taken + " 托 ÷ 日均出库 " + sum20.outPerDay.toFixed(1) + " 托/天）已持续高于阈值 " + C20.age.turnoverWarnDays + " 天满 " + C20.age.turnoverSustainMin + " 分钟：建议减产 / 促销出货消化库存（仅提示，不自动调整产线）。";
      else if(adv20.high) aa20.textContent = "🟠 库存周转 " + sum20.turnoverDays.toFixed(1) + " 天已高于阈值 " + C20.age.turnoverWarnDays + " 天，持续观察中（已持续 " + adv20.sustainedMin + " / " + C20.age.turnoverSustainMin + " 分钟，满额后出减产/促销建议）。";
      else aa20.textContent = "库存周转 " + sum20.turnoverDays.toFixed(1) + " 天（在库 " + sum20.taken + " 托 ÷ 日均出库 " + sum20.outPerDay.toFixed(1) + " 托/天）· 低于阈值 " + C20.age.turnoverWarnDays + " 天，周转健康。";
    }
    var al20 = $("ageLeanTxt");
    if(al20) al20.textContent = sum20.oldest ? "最老在库 " + sum20.oldest.name + " " + sum20.oldest.days.toFixed(1) + " 天（" + sum20.oldest.label + "）· 临期 " + sum20.warn + " 托 · 滞销 " + sum20.stale + " 托" + (sum20.turnoverDays !== null ? " · 周转 " + sum20.turnoverDays.toFixed(1) + " 天" : "") + (adv20.advice ? " · 🔴 建议减产/促销" : "") : "暂无在库托盘";
  })();
  /* R10 读数：单瓶能耗（每千瓶）+ 质检抽检 + 班次日报 + 订单队列交期刷新（与上方同节奏，不新增循环） */
  var epW = $("ePerWater");
  if(epW){
    if(S.finished > 0){
      $("ePerWater").textContent = (S.waterM3 / S.finished * 1000 * 1000).toFixed(1) + " L / 千瓶";
      $("ePerPower").textContent = (S.powerKwh / S.finished * 1000).toFixed(1) + " kWh / 千瓶";
      $("ePerSteam").textContent = (S.steamKg / S.finished * 1000).toFixed(1) + " kg / 千瓶";
    } else {
      $("ePerWater").textContent = "—"; $("ePerPower").textContent = "—"; $("ePerSteam").textContent = "—";
    }
    $("qcCounts").textContent = QC.samples + " / " + QC.fails + "（临界 " + QC.marginals + "）";
    $("qcLast").textContent = QC.samples ? QC.lastResult + " · " + fmtSimClock(QC.lastAt) : "尚未抽检";
    $("qcEff").textContent = (effQuality()*100).toFixed(1) + "%" + (QC.penaltyLeft > 0 ? "（整改期剩 " + Math.ceil(QC.penaltyLeft) + " 分 · 标称 " + (product.quality*100).toFixed(1) + "%）" : "（= 标称值）");
    /* R12：ECO 单瓶电耗开/关对比 + 可靠性与备件读数（与 ECO/SPARES/FAULTLOG 同源同节奏刷新） */
    var ecoOnEl = $("ecoPerOn"), ecoOffEl = $("ecoPerOff");
    if(ecoOnEl && ecoOffEl){
      ecoOnEl.textContent = ECO.onFinished > 0 ? (ECO.onPower / ECO.onFinished * 1000).toFixed(1) + " kWh / 千瓶" : "—";
      ecoOffEl.textContent = ECO.offFinished > 0 ? (ECO.offPower / ECO.offFinished * 1000).toFixed(1) + " kWh / 千瓶" : "—";
    }
    var rMt = $("relMtbf");
    if(rMt){
      rMt.textContent = mtbfMin() === null ? "—（尚无故障）" : Math.round(mtbfMin()) + " 分";
      $("relMttr").textContent = mttrMin() === null ? "—（尚无修复记录）" : mttrMin().toFixed(1) + " 分";
      $("relFaults").textContent = FAULTLOG.events + " / " + FAULTLOG.repaired;
      $("relSpares").textContent = SPARES.stock + " 件 / " + SPARES.used + " 件" + (SPARES.stock === 0 ? "（缺货！下次故障将走紧急采购）" : "");
      $("relSpareCost").textContent = fmtMoney(totalSpareCost()) + "（补货 " + SPARES.restocked + " 次 · 紧急采购 " + SPARES.emergency + " 次）";
    }
    /* R15：预测性维护读数（调度台/抽屉/看板同读 HEALTH 与 PM）+ 谱系 chips 与打开中谱系卡的实时刷新 */
    var low15 = (typeof pmLowest === "function") ? pmLowest() : null;
    if(low15){
      var pmOutEl = $("pmOut"); if(pmOutEl) pmOutEl.textContent = "最低 " + Math.round(low15.health) + " · " + low15.name;
      var pmAl = $("pmAlert");
      if(pmAl){
        var warned15 = healthEntries().filter(function(e){ return e.health <= CONFIG.r15.warnThreshold; });
        if(warned15.length){
          pmAl.className = "supply-alert warn";
          pmAl.textContent = "⚠ 健康预警：" + warned15.map(function(e){ return e.name + " " + Math.round(e.health); }).join(" · ") + "——建议保养，跌到 " + CONFIG.r15.faultThreshold + " 将劣化成故障。";
        } else { pmAl.className = "supply-alert ok"; pmAl.textContent = "健康度监控中：关键设备暂无预警（最低 " + low15.name + " " + Math.round(low15.health) + "）。"; }
      }
      var pmh = $("pmMinHealth"); if(pmh) pmh.textContent = Math.round(low15.health) + " · " + low15.name + "（" + healthStateTxt(low15.health) + "）";
      var pmw = $("pmWarnMaint"); if(pmw) pmw.textContent = PM.warnings + " 次 / " + PM.maintenances + " 次";
      var pmc = $("pmCost"); if(pmc) pmc.textContent = fmtMoney(PM.maintCost) + "（保养 " + PM.maintenances + " 次 · 劣化故障 " + PM.degFaults + " 次）";
      var pml = $("pmLeanTxt"); if(pml) pml.textContent = "最低健康度 " + Math.round(low15.health) + "（" + low15.name + "）· 预警 " + PM.warnings + " 次 · 保养 " + PM.maintenances + " 次 · 劣化故障 " + PM.degFaults + " 次";
    }
    /* R59 懒构建门：以下抽屉分析节在 LAZY59 激活前整组跳过（首次打开抽屉或首帧后
     * idle 冲刷激活，见 lazy59Activate）；激活后与治理前同节奏、同渲染器、同签名
     * 守卫刷新，读数逐项一致。门外消费者为零（各节 DOM 只在抽屉内可见；顶栏报警
     * 徽标 almBadge56 / 大屏 big58 走源函数直读、不经这些渲染器）。 */
    if(LAZY59.active){
    if(typeof renderTraceChips === "function") renderTraceChips();
    if(typeof renderBa76Chips === "function") renderBa76Chips();   /* R76：批次档案在册 chips 同节奏刷新（懒构建门内） */
    if(TRACE.viewKey && TRACE.byKey[TRACE.viewKey]) renderGenealogy(TRACE.viewKey);
    if(typeof renderRecall33 === "function") renderRecall33();   /* R33：召回面板随抽屉节奏刷新（签名守卫，状态不变零重建） */
    if(typeof renderRawRecall34 === "function") renderRawRecall34();   /* R34：原料召回面板同节奏刷新（签名守卫） */
    if(typeof renderSup35 === "function") renderSup35();   /* R35：供应商台账同节奏刷新（签名守卫） */
    if(typeof renderHandover49 === "function") renderHandover49();   /* R49：交接班节同节奏刷新（签名守卫） */
    if(typeof renderWater50 === "function") renderWater50();   /* R50：水平衡节同节奏刷新 */
    if(typeof renderMonth50 === "function") renderMonth50();   /* R50：月度目标节同节奏刷新 */
    if(typeof renderOee52 === "function") renderOee52();   /* R52：OEE 按线节同节奏刷新 */
    if(typeof renderShift53 === "function") renderShift53();   /* R53：班次绩效节同节奏刷新（签名守卫） */
    if(typeof renderSlot53 === "function") renderSlot53();   /* R53：库位周转节同节奏刷新（签名守卫） */
    if(typeof renderMaint54 === "function") renderMaint54();   /* R54：保养计划节同节奏刷新（签名守卫） */
    if(typeof renderCover54 === "function") renderCover54();   /* R54：覆盖天数节同节奏刷新（签名守卫） */
    if(typeof renderFc55 === "function") renderFc55();   /* R55：需求预测节同节奏刷新（签名守卫） */
    if(typeof renderUc55 === "function") renderUc55();   /* R55：单瓶成本节同节奏刷新（签名守卫） */
    if(typeof renderTrend60 === "function") renderTrend60();   /* R60：KPI 趋势节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderWeekly61 === "function") renderWeekly61();   /* R61：经营周报节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderMonthly72 === "function") renderMonthly72();   /* R72：月度评审节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderHo82 === "function") renderHo82();   /* R82：交接班报告节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderHc84 === "function") renderHc84();   /* R84：数据体检节同节奏刷新（只渲染最近一次运行结论、签名守卫，懒构建门内；体检本体只在点「运行」时执行） */
    if(typeof renderInt88 === "function") renderInt88();   /* R88：单位产品强度节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderPack89 === "function") renderPack89();   /* R89：经营复盘包节同节奏刷新（签名守卫，懒构建门内；只汇编快照、不代跑体检） */
    if(typeof renderFefo90 === "function") renderFefo90();   /* R90：批次效期节同节奏刷新（签名守卫，懒构建门内；纯只读汇算） */
    if(typeof renderTank73 === "function") renderTank73();   /* R73：罐组运营节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderSup74 === "function") renderSup74();   /* R74：供应商绩效节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderOrd63 === "function") renderOrd63();   /* R63：订单结构节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderCo64 === "function") renderCo64();   /* R64：换型分析节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderAge65 === "function") renderAge65();   /* R65：库龄分析节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderBn66 === "function") renderBn66();   /* R66：瓶颈雷达节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderLu67 === "function") renderLu67();   /* R67：物流利用率节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderFn68 === "function") renderFn68();   /* R68：履约漏斗节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderOt79 === "function") renderOt79();   /* R79：订单满足率节同节奏刷新（签名守卫，懒构建门内） */
    if(typeof renderAlm56 === "function") renderAlm56();   /* R56：报警管理节同节奏刷新（签名守卫） */
    if(typeof renderEv56 === "function") renderEv56();   /* R56：事件回放节同节奏刷新（签名守卫） */
    if(typeof renderCockpit57 === "function") renderCockpit57();   /* R57：今日驾驶舱同节奏刷新（签名守卫） */
    if(typeof renderTraceAudit34 === "function") renderTraceAudit34();   /* R34：谱系自检读数行同节奏刷新（签名守卫，未跑时只显一行） */
    }
    var spOut = $("spareOut");
    if(spOut) spOut.textContent = SPARES.stock + " 件" + (SPARES.stock === 0 ? "（缺货）" : "") + " · 已领用 " + SPARES.used + " 件";
    /* R13：调度台原料预警行 + 精益看板原料行（与 rawAlertState 同源同节奏刷新） */
    var raEl = $("rawAlert");
    if(raEl){
      var raSt = rawAlertState();
      var raTxt = "原料库存：液位 " + Math.round(RAW.level*100) + "%（安全线 " + Math.round(CONFIG.r13.raw.safetyFrac*100) + "%）· 预计耗尽 " + rawEtaText() + "（消耗 " + fmt(RAW.useRate) + " 瓶/分）";
      if(raSt === "warn") raTxt = "⚠ 原料预警：" + raTxt + (RAW.tanker === "ordered" ? " · 已下单，罐车约 " + Math.ceil(RAW.tankerLeft) + " 分钟到场" : "");
      else if(raSt === "critical") raTxt = "🔴 原料告急（跌破 " + Math.round(CONFIG.r13.raw.criticalFrac*100) + "% 红线）：" + raTxt + (RAW.tanker === "ordered" ? " · 罐车在途，约 " + Math.ceil(RAW.tankerLeft) + " 分钟到场" : "");
      else if(raSt === "stockout") raTxt = "⛔ 原料断料：罐区见底、进料已停。" + (RAW.tanker === "ordered" ? "罐车约 " + Math.ceil(RAW.tankerLeft) + " 分钟到场" : RAW.tanker === "unloading" ? "罐车卸料中" : "尚未下单") + " · 累计断料 " + RAW.stockoutMin.toFixed(1) + " 分";
      raEl.className = "supply-alert " + raSt;
      raEl.textContent = raTxt;
      var rlT = $("rawLeanTxt");
      if(rlT) rlT.textContent = "液位 " + Math.round(RAW.level*100) + "% · ETA " + rawEtaText() + " · 下单 " + RAW.orders + " 次 · 断料 " + RAW.stockouts + " 次 / " + RAW.stockoutMin.toFixed(1) + " 分";
      /* R16：原料市场面（现价/当日均价/折线/建议/采购累计，与 MARKET 同源同节奏） */
      var mkO = $("mktOut");
      if(mkO){
        mkO.textContent = MARKET.idx.toFixed(2) + " · 均 " + marketDayAvgIdx().toFixed(2) + " · ¥" + marketUnitPrice(product).toFixed(3) + "/瓶";
        var mkL = $("mktLine");
        if(mkL && MARKET.hist.length){
          var lo = Infinity, hi = -Infinity;
          MARKET.hist.forEach(function(h){ if(h.idx < lo) lo = h.idx; if(h.idx > hi) hi = h.idx; });
          lo = Math.min(lo, 1); hi = Math.max(hi, 1); if(hi - lo < 0.1){ hi += 0.05; lo -= 0.05; }
          mkL.setAttribute("points", MARKET.hist.map(function(h, i){
            var x = MARKET.hist.length > 1 ? (i / (MARKET.hist.length - 1) * 100) : 50;
            var y = 26 - (h.idx - lo) / (hi - lo) * 24;
            return x.toFixed(1) + "," + y.toFixed(1);
          }).join(" "));
        }
        var adv = rawAdvice(), raDv = $("rawAdvice");
        if(raDv){ raDv.className = "supply-alert " + adv.cls; raDv.textContent = "采购建议：" + adv.txt; }
        var fmO = $("fillModeOut"); if(fmO) fmO.textContent = FILL_MODE_NAMES[RAW.orderMode] + (RAW.tanker !== "idle" ? "（本车已按单时模式执行）" : "");
        var mkB = $("mktBuys");
        if(mkB) mkB.textContent = "采购落账：已到货 " + MARKET.buyCount + " 车 · 累计 " + fmt(MARKET.buyQty) + " 瓶当量 · 采购额 " + fmtMoney(MARKET.buySpent) + (MARKET.lastBuy ? " · 最近一车 " + fmt(MARKET.lastBuy.qty) + " 瓶当量 @ 指数 " + MARKET.lastBuy.idx.toFixed(2) + " = " + fmtMoney(MARKET.lastBuy.spent) : "") + "。卸料完成时按实到量 × 当期指数计价进台账。";
      }
    }
    var rep = $("shiftReport");
    if(rep){
      var dd = dayrepDelta();
      var dTotOut = dd.finished + dd.rejected;
      var dRejRate = dTotOut > 0 ? (dd.rejected / dTotOut * 100) : 0;
      var oNow = oee();
      var shareTxt = dd.finished > 0 ? PRODUCTS.map(function(p, i){ return dd.perProd[i] > 0 ? p.name + " " + fmt(dd.perProd[i]) + "（" + Math.round(dd.perProd[i] / dd.finished * 100) + "%）" : null; }).filter(Boolean).join(" · ") : "—";
      var esgD = esgFromDelta(dd);   /* R26：环境账与日报同段做差同源 */
      var cells = [
        ["当日总产量（良品）", fmt(dd.finished) + " 瓶"],
        ["各产品产量与占比", shareTxt],
        ["当日实际报废率", dRejRate.toFixed(2) + "%（报废 " + fmt(dd.rejected) + " 瓶）"],
        ["OEE（当前）", oNow === null ? "—" : Math.round(oNow*100) + "%"],
        ["当日利润", fmtMoney(dd.profit)],
        ["水 / 电 / 汽总耗（当日）", dd.water.toFixed(1) + " m³ · " + fmt(dd.power) + " kWh · " + fmt(dd.steam) + " kg"],
        ["单瓶耗（当日 · 每千瓶）", dd.finished > 0 ? "水 " + (dd.water / dd.finished * 1000 * 1000).toFixed(0) + " L · 电 " + (dd.power / dd.finished * 1000).toFixed(1) + " kWh · 汽 " + (dd.steam / dd.finished * 1000).toFixed(1) + " kg" : "—"],
        ["换型次数（当日）", "立即 " + dd.coI + " 次 · 排空 " + dd.coD + " 次"],
        ["平均换型时长（会话累计 · SMED）", "立即 " + (smedAvg("immediate") === null ? "—" : smedAvg("immediate").toFixed(1) + " 分（" + SMED.stats.immediate.n + " 次）") + " · 排空 " + (smedAvg("drained") === null ? "—" : smedAvg("drained").toFixed(1) + " 分（" + SMED.stats.drained.n + " 次）")],
        ["当日延误罚金", fmtMoney(dd.fine) + "（会话累计 " + fmtMoney(totalFine()) + " · 口径 ¥" + CONFIG.r12.penaltyPerMinute + "/逾期分钟）"],
        ["客户满意度（当日 · R18）", satDayText() + " · 新单到达 ×" + satIntervalFactor().toFixed(2) + " / 规模 ×" + satSizeFactor().toFixed(2) + " · 当日自动到达 " + SAT.arrivals.filter(function(a){ return a.t >= (DAYREP.base ? DAYREP.base.simMin : 0); }).length + " 单"],
        ["ECO 累计节省（会话）", fmtMoney(ECO.savedYuan) + " · 电 " + fmt(ECO.savedKwh) + " kWh · 汽 " + fmt(ECO.savedSteamKg) + " kg" + (ECO.on ? "（ECO 开启中）" : "")],
        ["单瓶电耗 ECO 开 / 关（每千瓶）", (ECO.onFinished > 0 ? (ECO.onPower / ECO.onFinished * 1000).toFixed(1) : "—") + " / " + (ECO.offFinished > 0 ? (ECO.offPower / ECO.offFinished * 1000).toFixed(1) : "—") + " kWh"],
        ["环境 · 当日碳排（ESG · R26 / R47 净外购口径）", fmt(Math.round(esgD.carbonKg)) + " kg CO₂ · 单瓶 " + (esgD.perBottleG == null ? "—" : esgD.perBottleG.toFixed(1) + " g/瓶") + "（净外购电 ×" + CONFIG.r26.esg.gridKgPerKwh + " kg/kWh + 汽 ×" + CONFIG.r26.esg.steamKgPerKg + " kg/kg，与电/汽台账同源；ECO 与车辆补偿附加电耗均已入账）"],
        ["环境 · 光伏自发电（估算 · R47）", "发电 " + fmt(Math.round(esgD.pvGenKwh || 0)) + " kWh · 自用抵减 " + fmt(Math.round(esgD.pvSelfUseKwh || 0)) + " kWh · 净外购 " + fmt(Math.round(esgD.netGridKwh || 0)) + " kWh（三行对账：自用 + 净外购 = 总用电；发电量 = 屋面光伏装机 " + CONFIG.r47.pv.capacityKw + " kWp × 日照曲线 × 保守系数 " + CONFIG.r47.pv.derate + " 的模型估算，非实测）"],
        ["环境 · 当日废水（ESG · R26）", esgD.wasteM3.toFixed(2) + " m³ · 单瓶 " + (esgD.wastePerBottleL == null ? "—" : esgD.wastePerBottleL.toFixed(2) + " L/瓶") + "（来源 = CIP + 换产清洗用水 × 排放系数 " + CONFIG.r26.esg.wasteFactor + "，与用水同源拆分）"],
        ["环境 · 水平衡（当日 · R50）", (function(){ var wb = waterBalanceFrom50({ water: dd.water, steam: dd.steam, waste: dd.waste, cip: dd.cipM3, coldMin: dd.coldMin, elMin: dd.elMin }); return "进水 " + wb.total.toFixed(2) + " m³ = 配料/工艺 " + wb.items.product.toFixed(2) + " + CIP " + wb.items.cip.toFixed(2) + " + 锅炉 " + wb.items.boiler.toFixed(2) + " + 冷却 " + wb.items.cool.toFixed(2) + " + 生活 " + wb.items.domestic.toFixed(2) + " + 损耗 " + wb.loss.toFixed(2) + "（恒等差 " + wb.identDiff.toFixed(3) + " · 废水交叉差 " + wb.wasteCrossDiff.toFixed(3) + "）"; })()],
        ["故障与备件（会话累计）", "故障 " + FAULTLOG.events + " 次 · MTBF " + (mtbfMin() === null ? "—" : Math.round(mtbfMin()) + " 分") + " · MTTR " + (mttrMin() === null ? "—" : mttrMin().toFixed(1) + " 分") + " · 备件领用 " + SPARES.used + " 件 · 紧急采购 " + SPARES.emergency + " 次"],
        ["预测性维护（会话累计 · R15）", "预警 " + PM.warnings + " 次 · 保养 " + PM.maintenances + " 次（" + fmtMoney(PM.maintCost) + "）· 劣化故障 " + PM.degFaults + " 次 · 最低健康度 " + (pmLowest() ? Math.round(pmLowest().health) + "（" + pmLowest().name + "）" : "—")],
        ["批次追溯（R15）", "已归档谱系 " + TRACE.records.length + " 批（保留最近 " + CONFIG.r15.traceArchiveCap + " 批）· 抽屉「批次追溯」输批次号或点货架托盘查全链"],
        ["发货波次（当日）", dd.waves + " 波 · 已发 " + dd.trips + " 车"],
        ["当前库存", WH.stockCases + " 托（下线暂存 " + LOGI.stage.length + " 托 · 交接位 " + LOGI.handover.filter(function(h){ return !!h; }).length + " 托）"],
        ["班次小计 · 白班（当前生产日）", "产量 " + fmt(SHIFT.totals.day.finished) + " 瓶 · 利润 " + fmtMoney(SHIFT.totals.day.profit) + " · 人工 " + fmtMoney(SHIFT.totals.day.laborCost) + "（¥" + fmt(CONFIG.r13.shifts.dayLaborCostPerShift) + "/班）"],   /* R13 */
        ["班次小计 · 夜班（当前生产日）", "产量 " + fmt(SHIFT.totals.night.finished) + " 瓶 · 利润 " + fmtMoney(SHIFT.totals.night.profit) + " · 人工 " + fmtMoney(SHIFT.totals.night.laborCost) + "（¥" + fmt(CONFIG.r13.shifts.nightLaborCostPerShift) + "/班 · 津贴 ×1.30 · 产能 ×" + CONFIG.r13.shifts.nightCapacityFactor + "）"],   /* R13 */
        ["原料供应（当日）", "补料下单 " + dd.rawOrders + " 次 · 断料 " + dd.rawStockouts + " 次 / " + dd.rawStockoutMin.toFixed(1) + " 分 · 当前液位 " + Math.round(RAW.level*100) + "% · ETA " + rawEtaText()],   /* R13 */
        ["原料采购（当日 · R16）", "采购额 " + fmtMoney(dd.buySpent) + " · 到货 " + fmt(dd.buyQty) + " 瓶当量 · 当日均价指数 " + marketDayAvgIdx().toFixed(2) + "（现价 " + MARKET.idx.toFixed(2) + "）· 采购额已按到货计入成本台账"],   /* R16 */
        ["仓库扩容（当日 · R20）", "支出 " + fmtMoney(dd.expand) + "（会话累计 " + fmtMoney(EXP.spent) + "）· 已扩 " + EXP.done + " / " + CONFIG.r20.expand.maxExpansions + " 次 · 当前货位 " + SLOTS.length + " 位" + (EXP.building ? " · " + rackNameOf(EXP.building.rack) + " 排施工中（剩 " + Math.ceil(EXP.building.leftMin) + " 分）" : "")],
        ["最老在库批次库龄（R20）", ageOldestText()],
        ["促销出货（当日 · R21）", "让利 " + fmtMoney(dd.promoYuan || 0) + " · 促销期出货 " + (dd.promoShip || 0) + " 托" + (PROMO.active ? " · 进行中：「" + prodById(PROMO.active.pid).name + "」剩 " + Math.max(0, Math.ceil(PROMO.active.endsAtMin - S.simMin)) + " 分" : " · 当前无促销")],
        ["压力测试（当日 · R22）", stressDayText()],
        ["排班人力（当日 · R22）", "白班「" + staffTier("day").name + "」" + fmtMoney(SHIFT.totals.day.laborCost) + " · 夜班「" + staffTier("night").name + "」" + fmtMoney(SHIFT.totals.night.laborCost) + "（当前" + currentShift().name + "「" + staffTier(currentShift().key).name + "」档：人工 ×" + staffTier(currentShift().key).labor + " · 维修 ×" + staffTier(currentShift().key).repair + " · 抽检 ×" + staffTier(currentShift().key).qc + "）"],
        ["告警与停机（当日 · R23）", "当前告警 " + alerts23().length + " 条（严重 " + alerts23().filter(function(a){ return a.cls === "bad"; }).length + "）· 当日停机归因：" + downTopText(dd.down) + "（当日运行 " + dd.down.runMin.toFixed(0) + " 分）· 班次目标：" + shiftTargetState23().shift + " " + fmt(shiftTargetState23().done) + " / " + fmt(shiftTargetState23().target) + " 瓶（" + Math.round(shiftTargetState23().pct * 100) + "%）"],
        ["产能扩容（当日 · R23）", "第 4 条线投资 " + fmtMoney(dd.line4 || 0) + "（会话累计 " + fmtMoney(EXP4.spent) + "）· 灌装线 " + lines.length + " 条" + (EXP4.building ? " · 第 4 条线施工中（剩 " + Math.ceil(EXP4.building.leftMin) + " 分）" : EXP4.built ? " · 第 4 条线已上线 · 码垛峰值运力比 " + palUtilization23().toFixed(2) : " · 未扩容")],
        ["码垛扩容（当日 · R24）", "高速化改造投资 " + fmtMoney(dd.palUp || 0) + "（会话累计 " + fmtMoney(PALUP.spent) + "）· 额定 " + CONFIG.r14.rateCasesPerMin + " 箱/分" + (PALUP.building ? " · 改造施工中（剩 " + Math.ceil(PALUP.building.leftMin) + " 分 · 进料积压 " + (PAL.caseQueue + Math.ceil(PAL.bottleBank / CONFIG.r14.bottlesPerCase)) + " 箱）" : PALUP.done ? " · 已改造 · 对 " + lines.length + " 线峰值运力比 " + (CONFIG.r14.rateCasesPerMin / Math.round(palPeakCasesPerMin())).toFixed(2) : " · 未改造 · 运力比 " + (CONFIG.r14.rateCasesPerMin / Math.round(palPeakCasesPerMin())).toFixed(2))],
        ["告警处置（当日 · R24）", alertDayText24() + " · 当前告警 " + alerts23().length + " 条"]
      ];
      rep.innerHTML = cells.map(function(c){ return '<div class="dcell"><div class="l">' + c[0] + '</div><div class="v" style="font-size:13px">' + c[1] + '</div></div>'; }).join("");
      renderDayHistory();
    }
    renderOrderQueue();
    /* R11：精益看板 SMED 累计平均行（与日报同读 SMED.stats，两种模式分开） */
    var smL = $("smedAvgTxt");
    if(smL){
      smL.textContent = (SMED.stats.immediate.n + SMED.stats.drained.n) === 0 ? "尚无完成的换型记录"
        : "立即换型平均 " + (smedAvg("immediate") === null ? "—" : smedAvg("immediate").toFixed(1) + " 分钟（" + SMED.stats.immediate.n + " 次）")
        + " · 排空换型平均 " + (smedAvg("drained") === null ? "—" : smedAvg("drained").toFixed(1) + " 分钟（" + SMED.stats.drained.n + " 次）")
        + (SMED.history.length ? " · 最近一次：" + SMED.history[0].fromName + " → " + SMED.history[0].toName + " " + SMED.history[0].total.toFixed(1) + " 分钟" : "");
    }
  }
  /* R17：大屏 KPI 带同节奏刷新（只在大屏开启时写那几个节点，普通模式零开销） */
  if(typeof BIG !== "undefined" && BIG.on) renderBigBand();
}
function drawChart(){
  var W=640,H=190,pad=10;
  var g = $("chartGrid");
  var max = Math.max(20000, Math.max.apply(null, history.concat([1])));
  max = Math.ceil(max/10000)*10000;
  var gl="";
  for(var i=0;i<=3;i++){
    var y = pad + (H-2*pad)*(i/3);
    gl += '<line x1="'+pad+'" y1="'+y+'" x2="'+(W-pad)+'" y2="'+y+'" stroke="#2a3530" stroke-width="1"/>';
  }
  g.innerHTML = gl;
  $("chartMax").textContent = "峰值 "+fmt(Math.max.apply(null, history.concat([0])))+" 瓶/时 · 纵轴上限 "+fmt(max);
  if(history.length<2){ $("chartLine").setAttribute("d",""); $("chartArea").setAttribute("d",""); return; }
  var pts = history.map(function(v,i){
    var x = pad + (W-2*pad)*(i/(CONFIG.historySamples-1)); // 横轴按曲线保留点数归一化，点数改 CONFIG 时自动跟随
    var y = H-pad - (H-2*pad)*(v/max);
    return [x,y];
  });
  var d = pts.map(function(p,i){ return (i===0?"M":"L")+p[0].toFixed(1)+","+p[1].toFixed(1); }).join(" ");
  $("chartLine").setAttribute("d", d);
  $("chartArea").setAttribute("d", d+" L"+pts[pts.length-1][0].toFixed(1)+","+(H-pad)+" L"+pad+","+(H-pad)+" Z");
  var last = pts[pts.length-1];
  var dot = $("chartDot"); dot.setAttribute("cx", last[0]); dot.setAttribute("cy", last[1]);
}
function renderAll(){ renderKpis(); renderInfo(); }

