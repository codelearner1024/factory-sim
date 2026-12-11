"use strict";
/* ================= [M1] R35 · 双供应商体系（SUP35） + 一键审计包导出（AUDITPACK35） =================
 * 【双供应商】SUP35.sel = 下一次下单的供应商（调度台 #supSeg35，默认甲；手动单与
 * 安全库存自动单同走所选供应商）。下单点 orderRawNow 按供应商参数抽定本单承诺/
 * 实际提前期（延迟真实发生），到场点 stepR2 抽定少送比例并折减实到目标，完成点
 * 按 实到量 × 基准价 × 指数 × priceMult 计价、buysLog 逐笔带供应商字段、供应商
 * 台账 supStatsOnDelivery35 同点累计。原料批账 rawLot 带 supplier（rawLotOnUnload34
 * 第三参），rawLotsBySupplier35 按供应商反查批次。风险提前期 supLeadEff35 =
 * leadMin + leadJitterMin（甲 18 / 乙 50），rawAlertState 与自动下单 ETA 触发线
 * 同读它——选乙即加宽。R22 断供冻结在 orderRawNow 入口先行判定，与供应商参数
 * 叠加不冲突（见 CONFIG.r35 口径注）。
 * 【审计包】buildAuditPack35() 把当前期间全部台账打包为一份结构化对象：分文件
 * （procure.csv + ledgers/cash/dayrep/genealogy/alerts/esg/recalls/rawlots/saves
 * 九份 JSON）+ manifest（导出时刻/覆盖区间/每份行数与 cyrb53 校验和，与存档同
 * 校验函数 saveChecksum）。exportAuditPack35() 下载为单个 JSON 文件（内嵌 CSV
 * 文本），导出动作进生产日志。auditPackVerify35 逐项复验：校验和重算、采购额
 * 与台账 procure 做差、谱系行数对账——探针 auditRun 与 __r35Check 同读此验。 */
function supStatsNew35(){ return { orders: 0, delivered: 0, onTime: 0, late: 0, shortEvents: 0, orderedQty: 0, gotQty: 0, spent: 0, leadSum: 0 }; }
var SUP35 = { sel: CONFIG.r35.defaultSupplier, stats: { a: supStatsNew35(), b: supStatsNew35() } };
function supCfg35(id){ return CONFIG.r35.suppliers[id] || CONFIG.r35.suppliers.a; }
function supLeadEff35(id){ var s = supCfg35(id); return s.leadMin + s.leadJitterMin; }
function supStatsOnDelivery35(raw, gotQty, buyCost){
  var st = SUP35.stats[raw.curSupplier || "a"]; if(!st) return;
  st.delivered++;
  st.orderedQty += (raw.planQty != null ? raw.planQty : gotQty);
  st.gotQty += gotQty;
  st.spent += buyCost;
  st.leadSum += (raw.leadActual != null ? raw.leadActual : supCfg35(raw.curSupplier || "a").leadMin);
  if(raw.leadActual != null && raw.leadPromised != null && raw.leadActual > raw.leadPromised + CONFIG.r35.onTimeTolMin) st.late++; else st.onTime++;
  if((raw.shortFrac || 0) > 0.005) st.shortEvents++;
}
function supDerived35(id){
  var st = SUP35.stats[id];
  return { orders: st.orders, delivered: st.delivered,
           onTimeRate: st.delivered >= CONFIG.r35.statsMinSample ? Math.round(st.onTime / st.delivered * 1000) / 10 : null,
           onTime: st.onTime, late: st.late, shortEvents: st.shortEvents,
           shortRate: st.orderedQty > 0 ? Math.round((1 - st.gotQty / st.orderedQty) * 1000) / 10 : null,
           orderedQty: Math.round(st.orderedQty), gotQty: Math.round(st.gotQty),
           spent: Math.round(st.spent * 100) / 100,
           avgLeadMin: st.delivered ? Math.round(st.leadSum / st.delivered * 10) / 10 : null };
}
function rawLotsBySupplier35(sup){
  return RAWLOTS34.lots.filter(function(L){ return (L.supplier || null) === sup; })
    .map(function(L){ return { lot: L.lot, qty: Math.round(L.qty), quar: L.quar }; });
}
function syncSupSeg35(){
  var seg = $("supSeg35"), out = $("supOut35"), btn = $("orderRawBtn");
  var s = supCfg35(SUP35.sel);
  if(seg) for(var i = 0; i < seg.children.length; i++) seg.children[i].classList.toggle("on", seg.children[i].getAttribute("data-sup") === SUP35.sel);
  if(out) out.textContent = s.name + " · 价 ×" + s.priceMult.toFixed(2) + " · 风险提前期 " + supLeadEff35(SUP35.sel) + " 分";
  if(btn) btn.textContent = "🚚 立即下单补料（供应商" + s.short + " · 价 ×" + s.priceMult.toFixed(2) + " · 提前期 " + (SUP35.sel === "b" ? "34–50 分 + 可能延迟" : "18 分") + "）";
}
function supReset35(){
  SUP35.sel = CONFIG.r35.defaultSupplier;
  SUP35.stats = { a: supStatsNew35(), b: supStatsNew35() };
  __supSig35 = "";
  syncSupSeg35();
}
$("supSeg35").addEventListener("click", function(e){
  var b = e.target && e.target.closest ? e.target.closest("[data-sup]") : null;
  if(!b) return;
  if(b.getAttribute("data-sup") === "b" && typeof SCEN78 !== "undefined" && SCEN78.supplierBBlocked){ log("🎬 情景剧本「供应危机」生效中：供应商乙临时不可用，已回落供应商甲（重置或换局后解除）。", "bad"); return; }   /* R78：供应危机封选乙——走既有供应商选择机制封选，不改供应商参数本身 */
  SUP35.sel = b.getAttribute("data-sup");
  syncSupSeg35();
  var s = supCfg35(SUP35.sel);
  log("采购供应商切换为「" + s.name + "」：下一次下单（手动/自动同口径）按价 ×" + s.priceMult.toFixed(2) + " 计价、风险提前期 " + supLeadEff35(SUP35.sel) + " 分核定断货预警与自动下单触发线" + (SUP35.sel === "b" ? "；乙延迟概率约 " + Math.round(s.delayProb * 100) + "%、少送概率约 " + Math.round(s.shortProb * 100) + "%（短缺 ≤" + Math.round(s.shortMaxFrac * 100) + "%），发生即进日志与台账" : "；甲无延迟/少送") + "。已在途的车按其下单时供应商执行不变。");
  renderKpis();
});
var __supSig35 = "";
function renderSup35(){
  var box = $("supStats35"), lotsBox = $("supLots35");
  if(!box) return;
  var sig = JSON.stringify(SUP35.stats) + "|" + SUP35.sel + "|" + RAWLOTS34.lots.length + "|" + MARKET.buysLog.length;
  if(sig === __supSig35) return;
  __supSig35 = sig;
  function line(id){
    var s = supCfg35(id), d = supDerived35(id);
    return "<b>" + s.name + "</b>（价 ×" + s.priceMult.toFixed(2) + " · 名义提前期 " + s.leadMin + " 分" + (s.leadJitterMin ? " + 抖动 " + s.leadJitterMin : "") + " · 风险提前期 " + supLeadEff35(id) + " 分）<br>"
      + "下单 " + d.orders + " 车 · 交付 " + d.delivered + " 车 · 准时 " + d.onTime + " / 迟到 " + d.late
      + "（准时率 " + (d.onTimeRate === null ? "样本不足（&lt;" + CONFIG.r35.statsMinSample + " 单）" : d.onTimeRate + "%") + "）· 少送 " + d.shortEvents + " 车"
      + " · 缺斤率 " + (d.shortRate === null ? "—" : d.shortRate + "%") + "（应到 " + fmt(d.orderedQty) + " / 实到 " + fmt(d.gotQty) + " 瓶当量）"
      + " · 累计采购额 " + fmtMoney(d.spent) + (d.avgLeadMin !== null ? " · 平均实际提前期 " + d.avgLeadMin + " 分" : "");
  }
  box.innerHTML = line("a") + "<br>" + line("b")
    + "<br><span class=\"sub\">当前选择：供应商「" + supCfg35(SUP35.sel).short + "」——断货预警与自动下单按其风险提前期 " + supLeadEff35(SUP35.sel) + " 分核定；两家分列额与采购台账 procure 合计同源（探针 supRun 验做差 0）。</span>";
  if(lotsBox){
    function lotLine(sup, label){
      var ls = rawLotsBySupplier35(sup);
      return label + "：" + (ls.length ? ls.map(function(L){ return "原料批 #" + L.lot + "（余 " + fmt(L.qty) + " 瓶当量" + (L.quar ? " · 隔离中" : "") + "）"; }).join("、") : "暂无批次");
    }
    lotsBox.innerHTML = lotLine("a", "供应商甲") + "<br>" + lotLine("b", "供应商乙") + "<br>" + lotLine(null, "未分供应商（期初罐存）");
  }
}
/* ---------- R35 · 审计包 ---------- */
function auditCsvCell35(v){
  if(v === null || v === undefined) return "";
  var s = String(v);
  return /[",\n]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s;
}
function buildAuditPack35(){
  var files = [];
  function addFile(name, kind, rows, content){ files.push({ name: name, kind: kind, rows: rows, sha: saveChecksum(content), content: content }); }
  var hdr = "t,supplier,productId,mode,qty,planQty,base,idx,pm,spent,leadPromised,leadActual,onTime,shortFrac";
  var csvLines = MARKET.buysLog.map(function(b){
    return [Math.round(b.t * 100) / 100, b.supplier || "a", b.productId, b.mode, b.qty, (b.planQty != null ? b.planQty : b.qty), b.base, b.idx, (b.pm || 1), b.spent,
            (b.leadPromised != null ? Math.round(b.leadPromised * 100) / 100 : ""), (b.leadActual != null ? Math.round(b.leadActual * 100) / 100 : ""),
            (b.onTime === undefined ? "" : (b.onTime ? 1 : 0)), (b.shortFrac || 0)].map(auditCsvCell35).join(",");
  });
  addFile("procure.csv", "csv", MARKET.buysLog.length, hdr + "\n" + csvLines.join("\n"));
  var led = {}; PRODUCTS.forEach(function(p){ led[p.id] = JSON.parse(JSON.stringify(ledger[p.id])); });
  addFile("ledgers.json", "json", PRODUCTS.length, JSON.stringify({ perProduct: led,
    totals: { procure: PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].procure || 0); }, 0),
              fine: totalFine(), promo: PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].promo || 0); }, 0),
              recall: totalRecallLoss(), rawRecall: totalRawRecallLoss34(),
              cost: PRODUCTS.reduce(function(a, p){ return a + ledgerCost(ledger[p.id]); }, 0),
              profit: totalProfit() } }, null, 1));
  addFile("cash.json", "json", CASH.loans.length, JSON.stringify(cashAudit29(), null, 1));
  addFile("dayrep.json", "json", DAYREP.history.length, JSON.stringify(DAYREP.history, null, 1));
  var gene = JSON.parse(saveStringify(TRACE.records));
  var palletN = TRACE.records.reduce(function(a, r){ return a + (r.pallets ? r.pallets.length : 0); }, 0);
  addFile("genealogy.json", "json", TRACE.records.length, JSON.stringify({ records: gene, palletCount: palletN }, null, 1));
  addFile("alerts.json", "json", ALERTC.history.length, JSON.stringify({ day: ALERTC.day, history: ALERTC.history, tracked: ALERTC.items }, null, 1));
  var esgTot = esgFromDelta({ power: S.powerKwh, steam: S.steamKg, finished: S.finished, waste: ESG.wasteM3, pvGen: ESG.pvGenKwh || 0 });   /* R47：审计包 ESG 总量带光伏三行（净外购口径） */
  addFile("esg.json", "json", DAYREP.history.length, JSON.stringify({ factors: CONFIG.r26.esg, totals: { powerKwh: S.powerKwh, steamKg: S.steamKg, finished: S.finished, carbonKg: esgTot.carbonKg, perBottleG: esgTot.perBottleG, wasteM3: ESG.wasteM3,
      pvGenKwh: Math.round((ESG.pvGenKwh || 0) * 100) / 100, pvSelfUseKwh: Math.round(Math.min(ESG.pvGenKwh || 0, S.powerKwh) * 100) / 100, netGridKwh: Math.round((S.powerKwh - Math.min(ESG.pvGenKwh || 0, S.powerKwh)) * 100) / 100,
      waterBal: (function(){ var wb = waterBalance50(); function r3(x){ return Math.round(x * 1000) / 1000; } return { totalM3: r3(wb.total), productM3: r3(wb.items.product), cipM3: r3(wb.items.cip), boilerM3: r3(wb.items.boiler), coolM3: r3(wb.items.cool), domesticM3: r3(wb.items.domestic), lossM3: r3(wb.loss), identDiff: r3(wb.identDiff), wasteCrossDiff: r3(wb.wasteCrossDiff), cipEvents: (ESG.cipN || 0) + (ESG.coN || 0) }; })() },   /* R49 清单刷新：光伏三行（发电/自用抵减/净外购）独立落值，三行恒等 自用+净外购=总用电 由 verify 复核 */
    byDay: DAYREP.history.map(function(h){ return h.data ? { day: h.data.day, carbonKg: h.data.carbonKg, perCarbonG: h.data.perCarbonG, wasteM3: h.data.wasteM3, pvGenKwh: h.data.pvGenKwh, pvSelfUseKwh: h.data.pvSelfUseKwh, netGridKwh: h.data.netGridKwh } : null; }).filter(Boolean) }, null, 1));
  addFile("recalls.json", "json", RECALL.events.length + RAWREC34.events.length, JSON.stringify({ finishedRecall: RECALL.events, rawRecall: RAWREC34.events, totalFinishedLoss: totalRecallLoss(), totalUpstreamLoss: totalRawRecallLoss34() }, null, 1));
  addFile("rawlots.json", "json", RAWLOTS34.lots.length, JSON.stringify({ lots: RAWLOTS34.lots, bySupplier: { a: rawLotsBySupplier35("a").length, b: rawLotsBySupplier35("b").length, unset: rawLotsBySupplier35(null).length }, supStats: JSON.parse(JSON.stringify(SUP35.stats)) }, null, 1));
  /* R49 清单刷新：R36 以后新增账目独立成文——双线产量归属基底（每线产品 + 无菌分区账 + 罐级对账）、双供应商分账、班次交接记录 */
  addFile("lines.json", "json", lines.length, JSON.stringify({ lines: lines.map(function(l, i){ var p = prodById(l.pid); return { idx: i + 1, pid: l.pid, product: p ? p.name : l.pid, on: !!l.on, ledgerFinished: Math.round(ledger[l.pid] ? ledger[l.pid].finished : 0) }; }),
    asepticByProd: JSON.parse(JSON.stringify(ASEPTIC.byProd)), asepticTotal: Math.round(ASEPTIC.stock), tankAudit: tankAudit36() }, null, 1));
  addFile("suppliers.json", "json", 2, JSON.stringify({ sel: SUP35.sel, a: supDerived35("a"), b: supDerived35("b"), stats: JSON.parse(JSON.stringify(SUP35.stats)),
    scorecard74: (typeof sup74Agg === "function") ? { note: "R76 升级内嵌：R74 供应商绩效记分卡双窗口汇算（d30 = 近 30 日 / all = 全部），与在页「供应商绩效」节 sup74Agg 同源同值，由 auditPackVerify35 的 supDiff 对账复核", d30: sup74Agg("d30"), all: sup74Agg("all") } : null }, null, 1));   /* R76：suppliers.json 为 R49 既有文件名，本轮升级内嵌 R74 记分卡（不新增文件名、不重复计数） */
  addFile("handover.json", "json", (typeof HAND49 !== "undefined" ? HAND49.records.length : 0), JSON.stringify({ records: (typeof HAND49 !== "undefined" ? HAND49.records : []) }, null, 1));
  /* R58 二刷：纳入 R53 班次汇算 / R55 预测台账 / R56 报警与事件流——各带关键合计供 verify 与源台账逐份对账差 = 0 */
  (function(){
    var rows58 = (typeof shift53Rows === "function") ? shift53Rows() : [];
    var sum58 = rows58.reduce(function(a, r){ var d = r.delta || {}; return { finished: a.finished + (d.finished || 0), settled: a.settled + (d.settled || 0), late: a.late + (d.late || 0), fine: Math.round((a.fine + (d.fine || 0)) * 100) / 100, faultN: a.faultN + (d.faultN || 0), cipN: a.cipN + (d.cipN || 0) }; }, { finished: 0, settled: 0, late: 0, fine: 0, faultN: 0, cipN: 0 });
    addFile("shifts53.json", "json", rows58.length, JSON.stringify({ rows: rows58, totals: { finished: Math.round(sum58.finished * 100) / 100, settled: sum58.settled, late: sum58.late, fine: sum58.fine, faultN: sum58.faultN, cipN: sum58.cipN, histCount: (typeof SHIFT53 !== "undefined" ? SHIFT53.hist.length : 0), rebased: (typeof SHIFT53 !== "undefined" ? !!SHIFT53.rebased : false) } }, null, 1));
    var fcDays58 = (typeof FC55 !== "undefined") ? FC55.days : {};
    var fcTot58 = Object.keys(fcDays58).reduce(function(a, k){ var D = fcDays58[k]; return { n: a.n + (D.n || 0), bottles: a.bottles + (D.bottles || 0) }; }, { n: 0, bottles: 0 });
    var bt58 = (typeof fc55Backtest === "function") ? fc55Backtest() : { samples: 0, mape: null, bias: null };
    var fc58 = (typeof fc55Forecast === "function") ? fc55Forecast() : null;
    addFile("forecast55.json", "json", Object.keys(fcDays58).length, JSON.stringify({ days: fcDays58, totals: { orders: fcTot58.n, bottles: fcTot58.bottles, dayCount: Object.keys(fcDays58).length }, backtest: { samples: bt58.samples, mape: bt58.mape, bias: bt58.bias, biasDir: bt58.biasDir }, nextDayForecast: fc58 ? { dayIdx: fc58.dayIdx, orders: fc58.orders, bottles: fc58.bottles, corr: fc58.corr } : null, note: "预测值为模型推演、非承诺（R55 口径）；本文件落账的是到达台账与回测实绩" }, null, 1));
    var almItems58 = (typeof ALM56 !== "undefined") ? Object.keys(ALM56.items).map(function(k){ return ALM56.items[k]; }) : [];
    var almTot58 = almItems58.reduce(function(a, it){ a.raised += (it.count || 0); if(it.level === "crit") a.critRaised += (it.count || 0); return a; }, { raised: 0, critRaised: 0 });
    addFile("alarms56.json", "json", (typeof EV56 !== "undefined" ? EV56.stream.length : 0), JSON.stringify({ alarms: { items: (typeof ALM56 !== "undefined" ? ALM56.items : {}), active: (typeof ALM56 !== "undefined" ? ALM56.active : {}), recovered: (typeof ALM56 !== "undefined" ? ALM56.recovered : []), log77: (typeof ALM56 !== "undefined" ? (ALM56.log77 || []) : []), totals: { raised: almTot58.raised, critRaised: almTot58.critRaised, critUnacked: (typeof almCritUnacked56 === "function" ? almCritUnacked56() : 0), recoveredCount: (typeof ALM56 !== "undefined" ? ALM56.recovered.length : 0) } }, events: { stream: (typeof EV56 !== "undefined" ? EV56.stream : []), seq: (typeof EV56 !== "undefined" ? EV56.seq : 0) } }, null, 1));   /* R77：alarms 内嵌 log77 逐次触发日志（R77 起落账，洪水分析同源） */
  })();
  /* R66 三刷：纳入 R63 订单结构 / R64 换型矩阵 / R65 库龄分析——均与在页节读数同源同值（同一汇算函数现算），关键合计由 auditPackVerify35 新增三项对账复核 */
  (function(){
    var od66d = (typeof ord63Agg === "function") ? ord63Agg("day") : null;
    var od66w = (typeof ord63Agg === "function") ? ord63Agg("week") : null;
    addFile("orders.json", "json", (od66w ? od66w.arrivals : 0) + (od66d ? od66d.arrivals : 0), JSON.stringify({ note: "R63 订单结构四项（到达口径：单量分布/产品双占比/迟交交叉/均单与中位单），day = 当日档、week = 近 7 日档，与在页「订单结构」节 ord63Agg 同源同值", day: od66d, week: od66w }, null, 1));
    var co66 = (typeof co64Agg === "function") ? co64Agg() : { total: 0, matrix: {}, byLine: [], top: [], lossTotal: 0 };
    addFile("changeover.json", "json", co66.total, JSON.stringify({ note: "R64 换型成本矩阵（5×5 产品对：次数/平均排空分钟/平均损失，无样本格为 null 不填 0）与最贵换型对 Top " + CONFIG.r64.topN + "、按线汇总，与在页「换型分析」节 co64Agg 同源同值", total: co66.total, matrix: co66.matrix, byLine: co66.byLine, top: co66.top, lossTotal: co66.lossTotal, finishedTotal: co66.finishedTotal }, null, 1));
    var ag66 = (typeof age65Agg === "function") ? age65Agg() : { takenN: 0, dist: [], top: [], perProd: [] };
    addFile("age.json", "json", ag66.takenN, JSON.stringify({ note: "R65 成品库龄：四档分布与长尾托盘 Top " + CONFIG.r65.topN + "、分产品周转与全库汇总（库龄为仿真分钟换算），与在页「库龄分析」节 age65Agg 同源同值", age: ag66 }, null, 1));
  })();
  /* R76 四刷：纳入 R73 罐组运营 / R72 月度评审 / 挑战二三四季 / R76 批次档案——均与在页节同源同值（同一汇算函数现算），关键合计由 auditPackVerify35 新增四项对账复核；suppliers.json 已在上方升级内嵌 R74 记分卡（见 supDiff） */
  (function(){
    var tk76 = (typeof tk73Agg === "function") ? tk73Agg() : null;
    addFile("tanks.json", "json", tk76 ? tk76.tanks.length + 1 : 0, JSON.stringify({ note: "R73 罐组运营四格（分罐周转/产品驻留/分罐清洗/分罐利用率 + 调配代表罐），与在页「罐组运营」节 tk73Agg 同源同值；驻留超线为运营参考线、非质量判定（R73 口径）", agg: tk76 }, null, 1));
    var mo76 = (typeof monthly72Build === "function") ? monthly72Build() : null;
    addFile("monthly.json", "json", mo76 ? mo76.sections.length : 0, JSON.stringify({ note: "R72 月度经营评审十一节（自然月 = 每 30 个生产日一月、与 R50 月天数同值同界，非日历月），与在页「月度评审」节 monthly72Build 同源同值；月末投影为日均折算、非实测（R72 口径）", month: mo76 ? mo76.month : null, monthNo: mo76 ? mo76.monthNo : null, cur: mo76 ? mo76.cur : null, prev: mo76 ? mo76.prev : null, mom: mo76 ? mo76.mom : null, targets: mo76 ? mo76.targets : null, cash: mo76 ? mo76.cash : null, alm: mo76 ? mo76.alm : null, fc: mo76 ? mo76.fc : null, sections: mo76 ? mo76.sections : [] }, null, 1));
    var r32v = (typeof window.__r32 === "function") ? window.__r32() : null;
    var r64v = (typeof window.__r64 === "function") ? window.__r64() : null;
    var r75v = (typeof window.__r75 === "function") ? window.__r75() : null;
    var ch76 = { note: "挑战体系现存第二季（R32 · 7 条）/ 第三季（R64 · 4 条）/ 第四季（R75 · 4 条）；无独立「第一季」系统，R30 新手任务链非挑战季、不在此列——不编造。各季状态与进度直读其既有读数口（__r32/__r64/__r75），与在页挑战卡同源同值",
      season2: r32v ? { doneCount: r32v.chalDoneCount, total: r32v.chalTotal, challenges: r32v.challenges } : null,
      season3: r64v ? { doneCount: r64v.chal.doneCount, total: r64v.chal.total, done: r64v.chal.done, evals: r64v.chal.evals } : null,
      season4: r75v ? { doneCount: r75v.chal.doneCount, total: r75v.chal.total, done: r75v.chal.done, evals: r75v.chal.evals, fcBase: r75v.chal.fcBase } : null,
      totals: { done: (r32v ? r32v.chalDoneCount : 0) + (r64v ? r64v.chal.doneCount : 0) + (r75v ? r75v.chal.doneCount : 0),
                total: (r32v ? r32v.chalTotal : 0) + (r64v ? r64v.chal.total : 0) + (r75v ? r75v.chal.total : 0) } };
    addFile("challenges.json", "json", ch76.totals.total, JSON.stringify(ch76, null, 1));
    var ba76 = (typeof ba76Archive === "function") ? TRACE.records.map(function(r){ return ba76Archive(r.key); }) : [];
    addFile("batches76.json", "json", ba76.length, JSON.stringify({ note: "R76 批次全生命周期档案全量（每批直读 TRACE 谱系 / STER37 段账 / SLOTS 实存汇算）；源数据缺失字段为 null（渲染显「无落账」）：调配中间段起止时刻、已完成灭菌段链号、无菌罐罐号、逐托出库时刻、批次级归属订单（只有订单级 R68 FIFO 分摊口径、非逐批实测）", archives: ba76 }, null, 1));
  })();
  var envMeta = saveBuildEnvelope();
  addFile("saves.json", "json", 1, JSON.stringify({ currentEnvelope: { magic: envMeta.magic, version: envMeta.version, savedAt: envMeta.savedAt, simMin: envMeta.simMin, checksum: envMeta.checksum }, slots: SLOTS.length, dayrepDays: DAYREP.history.length }, null, 1));
  var fromMin = MARKET.buysLog.length ? MARKET.buysLog[0].t : S.simMin;
  var manifest = { format: "FSIM_AUDIT_PACK", version: CONFIG.r83.auditPackVersion, round: "R83",   /* R83：清单升版（文件仍 23 份、集合/文件名/结构不变，version 7 / round R83，新增 verification 块——导出流程在序列化后由 auditPackFinalize83 回填校验结果，未经导出流程的裸包此块为 null）；version 沿革 R35 v1 / R49 v2 / R58 v3 / R66 v4 / R76 v5 / R77 v6；各文件口径注随其 note 字段（罐组驻留参考线 / 月界 30 生产日 / 挑战无第一季系统 / 档案无落账字段） */
                   verification: null,
                   csvBundle: { tables: CONFIG.r77.csvTables, format: "六表合并单个 .csv 文件下载（表间注释行分隔），与审计包并行导出、不计入包内 23 份", sourcing: "cash/esg/water/procure 四表取同一次 buildAuditPack35 的包内文件内容生成（与 JSON 包同源同值构造）、oee 表直读 OEE52 日账、accuracy 表直读 FCA70 精度台账（均与在页节同源）；由 __r77Probe.csvRun77 抽 3 表各 3 值与 JSON 包逐值比对把关" },
                   excluded: [{ name: "whatif48-scenario-projection", reason: "R48 情景推演为纯读数推演（what-if），不产生任何落账数据，故不进审计包——审计包只收已落账台账（R49 交接文档 B 项口径）" }],
                   exportedAt: new Date().toISOString(), simMin: Math.round(S.simMin), simDay: Math.floor(S.simMin / 1440) + 1,
                   range: { fromMin: Math.round(fromMin), toMin: Math.round(S.simMin) },
                   supplierSel: SUP35.sel,
                   files: files.map(function(f){ return { name: f.name, kind: f.kind, rows: f.rows, sha: f.sha }; }) };
  return { manifest: manifest, files: files };
}
function auditPackVerify35(pack){
  var shaOk = true, procureSum = 0;
  pack.files.forEach(function(f){ if(saveChecksum(f.content) !== f.sha) shaOk = false; });
  var csv = pack.files.filter(function(f){ return f.name === "procure.csv"; })[0];
  if(csv){
    csv.content.split("\n").slice(1).forEach(function(ln){ if(!ln) return; var c = ln.split(","); var v = parseFloat(c[9]); if(isFinite(v)) procureSum += v; });
  }
  var ledgerProcure = PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].procure || 0); }, 0);
  var gene = pack.files.filter(function(f){ return f.name === "genealogy.json"; })[0];
  /* R49：新增两项对账——包内台账合计利润 vs 页面 totalProfit；ESG 光伏三行恒等（自用 + 净外购 = 总用电） */
  var profitDiff = null, esgIdentDiff = null;
  var ledF = pack.files.filter(function(f){ return f.name === "ledgers.json"; })[0];
  if(ledF){ try { profitDiff = Math.round(Math.abs(JSON.parse(ledF.content).totals.profit - totalProfit()) * 100) / 100; } catch(eV1){} }
  var esgF = pack.files.filter(function(f){ return f.name === "esg.json"; })[0];
  if(esgF){ try { var et = JSON.parse(esgF.content).totals; esgIdentDiff = Math.round(Math.abs((et.pvSelfUseKwh + et.netGridKwh) - et.powerKwh) * 100) / 100; } catch(eV2){} }
  /* R58：三份新文件的关键合计与源台账逐份对账（差应 = 0） */
  var shiftDiff = null, forecastDiff = null, almDiff = null, evDiff = null;
  var shF = pack.files.filter(function(f){ return f.name === "shifts53.json"; })[0];
  if(shF && typeof shift53Rows === "function"){ try {
    var st58 = JSON.parse(shF.content).totals, rows58v = shift53Rows();
    var s58 = rows58v.reduce(function(a, r){ var d = r.delta || {}; return { finished: a.finished + (d.finished || 0), settled: a.settled + (d.settled || 0), fine: a.fine + (d.fine || 0) }; }, { finished: 0, settled: 0, fine: 0 });
    shiftDiff = Math.round(Math.max(Math.abs(st58.finished - Math.round(s58.finished * 100) / 100), Math.abs(st58.settled - s58.settled), Math.abs(st58.fine - Math.round(s58.fine * 100) / 100)) * 100) / 100;
  } catch(eV3){} }
  var fcF = pack.files.filter(function(f){ return f.name === "forecast55.json"; })[0];
  if(fcF && typeof FC55 !== "undefined"){ try {
    var ft58 = JSON.parse(fcF.content).totals;
    var f58 = Object.keys(FC55.days).reduce(function(a, k){ var D = FC55.days[k]; return { n: a.n + (D.n || 0), bottles: a.bottles + (D.bottles || 0) }; }, { n: 0, bottles: 0 });
    forecastDiff = Math.max(Math.abs(ft58.orders - f58.n), Math.abs(ft58.bottles - f58.bottles), Math.abs(ft58.dayCount - Object.keys(FC55.days).length));
  } catch(eV4){} }
  var alF = pack.files.filter(function(f){ return f.name === "alarms56.json"; })[0];
  if(alF && typeof ALM56 !== "undefined" && typeof EV56 !== "undefined"){ try {
    var ac58 = JSON.parse(alF.content);
    almDiff = Math.max(Math.abs(ac58.alarms.totals.critUnacked - almCritUnacked56()), Math.abs(ac58.alarms.totals.recoveredCount - ALM56.recovered.length));
    evDiff = Math.abs(ac58.events.stream.length - EV56.stream.length) + Math.abs((ac58.events.seq || 0) - EV56.seq);
  } catch(eV5){} }
  /* R66：三份新文件的关键合计与在页节读数（同一汇算函数现读）逐份对账（差应 = 0） */
  var ordDiff = null, coDiff = null, ageDiff = null;
  var oF66 = pack.files.filter(function(f){ return f.name === "orders.json"; })[0];
  if(oF66 && typeof ord63Agg === "function"){ try {
    var oc66 = JSON.parse(oF66.content), od66v = ord63Agg("day"), ow66v = ord63Agg("week");
    ordDiff = Math.max(Math.abs(oc66.day.arrivals - od66v.arrivals), Math.abs(oc66.day.bottles - od66v.bottles),
                       Math.abs(oc66.week.arrivals - ow66v.arrivals), Math.abs(oc66.week.bottles - ow66v.bottles),
                       Math.abs(oc66.week.lateTotal - ow66v.lateTotal), Math.abs(oc66.week.settled - ow66v.settled));
  } catch(eV6){} }
  var cF66 = pack.files.filter(function(f){ return f.name === "changeover.json"; })[0];
  if(cF66 && typeof co64Agg === "function"){ try {
    var cc66 = JSON.parse(cF66.content), ca66v = co64Agg();
    coDiff = Math.max(Math.abs(cc66.total - ca66v.total), Math.abs(cc66.lossTotal - ca66v.lossTotal), Math.abs(cc66.top.length - ca66v.top.length),
                      (cc66.top.length && ca66v.top.length) ? Math.abs(cc66.top[0].avgLoss - ca66v.top[0].avgLoss) : 0);
  } catch(eV7){} }
  var aF66 = pack.files.filter(function(f){ return f.name === "age.json"; })[0];
  if(aF66 && typeof age65Agg === "function"){ try {
    var ac66 = JSON.parse(aF66.content).age, aa66v = age65Agg();
    var acDist = ac66.dist.reduce(function(x, d){ return x + d.n; }, 0), aaDist = aa66v.dist.reduce(function(x, d){ return x + d.n; }, 0);
    ageDiff = Math.max(Math.abs(ac66.takenN - aa66v.takenN), Math.abs(ac66.bottles - aa66v.bottles),
                       Math.abs(acDist - aaDist), Math.abs(ac66.top.length - aa66v.top.length), Math.abs(ac66.outWinTotal - aa66v.outWinTotal));
  } catch(eV8){} }
  /* R76：四份新/升级文件的关键合计与在页节读数（同一汇算函数现读）逐份对账（差应 = 0） */
  var tankDiff = null, supDiff = null, monthDiff = null, chalDiff = null;
  var tF76 = pack.files.filter(function(f){ return f.name === "tanks.json"; })[0];
  if(tF76 && typeof tk73Agg === "function"){ try {
    var tc76 = JSON.parse(tF76.content).agg, ta76v = tk73Agg();
    tankDiff = Math.max(Math.abs(tc76.totalCycles - ta76v.totalCycles), Math.abs(tc76.dwell.n - ta76v.dwell.n), Math.abs(tc76.batchDoneWin - ta76v.batchDoneWin),
                        Math.abs(tc76.tanks.reduce(function(x, t){ return x + t.fills; }, 0) - ta76v.tanks.reduce(function(x, t){ return x + t.fills; }, 0)));
  } catch(eV9){} }
  var sF76 = pack.files.filter(function(f){ return f.name === "suppliers.json"; })[0];
  if(sF76 && typeof sup74Agg === "function"){ try {
    var sc76 = JSON.parse(sF76.content).scorecard74, sd76v = sup74Agg("d30"), sa76v = sup74Agg("all");
    supDiff = Math.max(Math.abs(sc76.d30.totals.n - sd76v.totals.n), Math.abs(sc76.d30.totals.spent - sd76v.totals.spent),
                       Math.abs(sc76.all.totals.n - sa76v.totals.n), Math.abs(sc76.all.totals.spent - sa76v.totals.spent),
                       Math.abs(sc76.d30.a.onTimeN - sd76v.a.onTimeN), Math.abs(sc76.d30.b.onTimeN - sd76v.b.onTimeN));
  } catch(eV10){} }
  var mF76 = pack.files.filter(function(f){ return f.name === "monthly.json"; })[0];
  if(mF76 && typeof monthly72Build === "function"){ try {
    var mc76 = JSON.parse(mF76.content), mv76v = monthly72Build();
    monthDiff = Math.max(Math.abs(mc76.cur.finished - mv76v.cur.finished), Math.abs(mc76.cur.days - mv76v.cur.days),
                         Math.abs(mc76.sections.length - mv76v.sections.length), Math.abs((mc76.targets.finished || 0) - (mv76v.targets.finished || 0)));
  } catch(eV11){} }
  var cF76 = pack.files.filter(function(f){ return f.name === "challenges.json"; })[0];
  if(cF76){ try {
    var cc76 = JSON.parse(cF76.content);
    var cd76 = (typeof chalDoneCount32 === "function" ? chalDoneCount32() : 0) + (typeof chal64DoneCount === "function" ? chal64DoneCount() : 0) + (typeof chal75DoneCount === "function" ? chal75DoneCount() : 0);
    chalDiff = Math.abs(cc76.totals.done - cd76) + Math.abs((cc76.season4 ? cc76.season4.doneCount : 0) - (typeof chal75DoneCount === "function" ? chal75DoneCount() : 0));
  } catch(eV12){} }
  return { shaOk: shaOk, fileCount: pack.files.length,
           procureCsvSum: Math.round(procureSum * 100) / 100, procureLedger: Math.round(ledgerProcure * 100) / 100,
           procureDiff: Math.round(Math.abs(procureSum - ledgerProcure) * 100) / 100,
           profitDiff: profitDiff, esgIdentDiff: esgIdentDiff,
           shiftDiff: shiftDiff, forecastDiff: forecastDiff, almDiff: almDiff, evDiff: evDiff,
           ordDiff: ordDiff, coDiff: coDiff, ageDiff: ageDiff,
           tankDiff: tankDiff, supDiff: supDiff, monthDiff: monthDiff, chalDiff: chalDiff,
           genealogyRowsOk: !!gene && gene.rows === TRACE.records.length,
           buysRows: MARKET.buysLog.length };
}
