"use strict";
/* ================= R72 · 月度经营评审（自然月汇编 · 只搬运不造数） =================
 * 复盘区经营周报后新增「月度评审」节：R61 周报的月度姊妹篇。月界定义见
 * CONFIG.r72 注释（每 30 个生产日一个自然月、与 R50 月天数同值同界）。
 * 结构与 R71 校准同法：monthly72AggFor(monthIdx, ctx) 为纯汇算（实测传
 * monthly72Ctx() 现场组装的上下文、探针传构造上下文验两月环比与投影
 * 公式）；monthly72Build 组装目标达成（直读 monthAgg50、R50 同源同值）
 * + 当月/上月汇算 + 环比 + 展望。分节数据源与周报同路：产量/订单/利润/
 * 现金流/碳排 = 月窗内日报归档 data 求和 + 当日 dayrepDelta（仅当月）；
 * OEE = OEE52 日账按归档序位与 DAYREP 对齐汇算 + oee52Rates；班次 =
 * SHIFT53 已完成班次按 startMin 归属月份；单瓶成本 = UC55 日账同序位
 * 汇算 + uc55PerBottle；ESG 三行 = 月窗归档 pv 字段 + 当日 esgFromDelta；
 * 水平衡 = 月窗进水量（归档 waterM3 + 当日）+ 累计 waterBalance50（与
 * 水平衡节同式）；报警 = ALM56 在册全程（与周报同口径）；展望 =
 * fc55Forecast + R70 精度台账滚动读数 + R71 校准状态（只搬运）。
 * 页内版与下载版共用同一份分节行文本（monthly72Sections）；下载选自包
 * 含 HTML（CONFIG.r72.dlFormat，与 R61 同选型）。汇编纯只读零副作用
 * （探针指纹自证）；按 R59 懒渲染口径接入（lazySections59 登记
 * monthly72，renderKpis 懒构建门内同节奏刷新、签名守卫；「生成」钮强
 * 制重汇编 + 一条生产日志，与 R61 同纪律）。计时：无独立计时（生成动
 * 作当刻对既有台账的只读汇编，时间基准总表第 70 项）。 */
var MONTHLY72 = { last: null };
function monthly72MonthOfDay(dayIdx){ return Math.floor(dayIdx / CONFIG.r72.daysPerMonth); }
function monthly72Ctx(){
  var curDay = Math.floor(S.simMin / 1440);
  var entries = [];
  DAYREP.history.forEach(function(h, i){
    if(!h.data) return;
    var dIdx = (typeof h.dayIdx === "number") ? h.dayIdx : (curDay - 1 - i);   /* R72 前旧归档按序位推定（与各日账对齐口径一致） */
    entries.push({ dayIdx: dIdx, data: h.data,
      oeeLines: (OEE52.hist[i] && OEE52.hist[i].lines) || null,
      ucCats: (UC55.hist[i] && UC55.hist[i].cats) || null,
      ucGood: (UC55.hist[i] && UC55.hist[i].good) || 0 });
  });
  var td = dayrepDelta();
  var esgT = esgFromDelta(td);
  var ucD = uc55Agg("day");
  return { curDay: curDay, entries: entries,
    today: { finished: td.finished, profit: td.profit, cashFlow: td.cashFlow, fine: td.fine,
      ordSettled: td.ordSettled || 0, ordLate: td.ordLate || 0, rev: td.rev || 0,
      carbonKg: esgT.carbonKg, pvGen: esgT.pvGenKwh, pvSelf: esgT.pvSelfUseKwh, pvNet: esgT.netGridKwh,
      water: td.water, power: td.power, steam: td.steam,
      frac: DAYREP.base ? Math.max(0, Math.min(1, (S.simMin - DAYREP.base.simMin) / 1440)) : 0,
      oeeToday: oee52Today(), ucCats: ucD.cats, ucGood: ucD.good } };
}
function monthly72AggFor(m, ctx){
  var DPM = CONFIG.r72.daysPerMonth;
  var isCur = (m === monthly72MonthOfDay(ctx.curDay));
  var es = ctx.entries.filter(function(e){ return monthly72MonthOfDay(e.dayIdx) === m; });
  var a = { month: m, isCur: isCur, days: es.length, finished: 0, profit: 0, cashFlow: 0, fine: 0, carbonKg: 0,
    ordSettled: 0, ordLate: 0, ordCover: 0, revenue: 0, pvGen: 0, pvSelf: 0, pvNet: 0, pvCover: 0,
    water: 0, power: 0, steam: 0, oeeDays: 0, ucDays: 0, ucGood: 0,
    oeeSums: lines.map(function(){ return oee52Blank(); }), ucCats: {} };
  UC55CATS.forEach(function(c){ a.ucCats[c[0]] = 0; }); a.ucCats.total = 0;
  function addOee(rows){ if(!rows) return; rows.forEach(function(r, i){ if(a.oeeSums[i] && r) Object.keys(a.oeeSums[i]).forEach(function(k){ a.oeeSums[i][k] += r[k] || 0; }); }); a.oeeDays++; }
  function addUc(cats, good){ if(!cats) return; UC55CATS.forEach(function(c){ a.ucCats[c[0]] += cats[c[0]] || 0; }); a.ucCats.total += cats.total || 0; a.ucGood += good || 0; a.ucDays++; }
  es.forEach(function(e){
    var d = e.data;
    a.finished += d.finished || 0; a.profit += d.profit || 0; a.cashFlow += d.cashFlow || 0;
    a.fine += d.fine || 0; a.carbonKg += d.carbonKg || 0; a.revenue += d.revenue || 0;
    if(d.ordersSettled != null){ a.ordSettled += d.ordersSettled; a.ordLate += d.ordersLate || 0; a.ordCover++; }
    if(d.pvGenKwh != null){ a.pvGen += d.pvGenKwh; a.pvSelf += d.pvSelfUseKwh || 0; a.pvNet += d.netGridKwh || 0; a.pvCover++; }
    a.water += d.waterM3 || 0; a.power += d.powerKwh || 0; a.steam += d.steamKg || 0;
    addOee(e.oeeLines); addUc(e.ucCats, e.ucGood);
  });
  if(isCur){
    var t = ctx.today;
    a.finished += t.finished; a.profit += t.profit; a.cashFlow += t.cashFlow; a.fine += t.fine;
    a.carbonKg += t.carbonKg; a.revenue += t.rev; a.ordSettled += t.ordSettled; a.ordLate += t.ordLate;
    a.pvGen += t.pvGen; a.pvSelf += t.pvSelf; a.pvNet += t.pvNet;
    a.water += t.water; a.power += t.power; a.steam += t.steam;
    addOee(t.oeeToday); addUc(t.ucCats, t.ucGood);
    a.todayFrac = t.frac;
  }
  a.daysElapsed = Math.round((a.days + (isCur ? (a.todayFrac || 0) : 0)) * 100) / 100;
  a.oee = a.oeeSums.map(function(c, i){ var r = oee52Rates(c); return { line: lines[i].name, avail: r.avail, perf: r.perf, qual: r.qual, oee: r.oee, good: Math.round(c.good) }; });
  var buckets = [["故障", 0], ["保养", 0], ["换型", 0], ["停电", 0]];
  a.oeeSums.forEach(function(c){ buckets[0][1] += c.fault; buckets[1][1] += c.maint; buckets[2][1] += c.co; buckets[3][1] += c.outage; });
  var tb = buckets.slice().sort(function(x, y){ return y[1] - x[1]; })[0];
  a.topBucket = { name: tb[0], min: Math.round(tb[1] * 100) / 100 };
  a.ucPer = uc55PerBottle(a.ucCats, a.ucGood);
  a.ucTop = UC55CATS.map(function(c){ return { label: c[1], yuan: Math.round((a.ucCats[c[0]] || 0) * 100) / 100, per: a.ucPer[c[0]] }; })
    .sort(function(x, y){ return y.yuan - x.yuan; }).slice(0, CONFIG.r72.ucTopN);
  var denom = Math.max(a.daysElapsed, 0.05);
  a.projFinished = isCur ? Math.round(a.finished / denom * DPM) : null;   /* 月末投影 = 月累计 ÷ 本月已过天数 × 当月天数（投影口径、非实测） */
  a.projRevenue = isCur ? Math.round(a.revenue / denom * DPM * 100) / 100 : null;
  return a;
}
function monthly72Mom(cur, prev){
  if(!prev || !(prev.days > 0)) return null;
  return { finished: momPct31(cur.finished, prev.finished), profit: momPct31(cur.profit, prev.profit),
           fine: momPct31(cur.fine, prev.fine), carbon: momPct31(cur.carbonKg, prev.carbonKg),
           revenue: momPct31(cur.revenue, prev.revenue), ucTotal: momPct31(cur.ucCats.total, prev.ucCats.total) };
}
function monthly72Build(){
  var ctx = monthly72Ctx();
  var mCur = monthly72MonthOfDay(ctx.curDay);
  var cur = monthly72AggFor(mCur, ctx);
  var prev = mCur > 0 ? monthly72AggFor(mCur - 1, ctx) : null;
  var tg = monthAgg50();
  var wb = waterBalance50();
  var srows = shift53Rows().filter(function(r){ return !r.live && monthly72MonthOfDay(Math.floor(r.startMin / 1440)) === mCur; });
  function shAgg(re){ var g = { n: 0, fin: 0, faultMin: 0, settled: 0, late: 0 };
    srows.forEach(function(r){ if(re.test(r.name)){ g.n++; g.fin += r.delta.finished; g.faultMin += r.delta.faultMin; g.settled += r.delta.settled; g.late += r.delta.late; } }); return g; }
  var almTrig = 0, almAcked = 0;
  Object.keys(ALM56.items).forEach(function(k){ var it = ALM56.items[k]; almTrig += it.count || 0; if(it.ackMin != null) almAcked++; });
  var fc = fc55Forecast(), bt = fc55Backtest();
  var fca = (typeof fca70Agg === "function") ? fca70Agg() : null;
  var cal = (typeof fcal71 === "function") ? fcal71() : null;
  var r2 = function(x){ return Math.round(x * 100) / 100; };
  [cur, prev].forEach(function(a){ if(!a) return;
    ["profit", "cashFlow", "fine", "carbonKg", "revenue", "pvGen", "pvSelf", "pvNet", "water"].forEach(function(k){ a[k] = r2(a[k]); });
    a.ucCats.total = r2(a.ucCats.total);
  });
  var DPM = CONFIG.r72.daysPerMonth;
  var data = {
    genDay: Math.floor(S.simMin / 1440) + 1, genClock: fmtSimClock(S.simMin),
    month: mCur, monthNo: mCur + 1, dayFrom: mCur * DPM + 1, dayTo: (mCur + 1) * DPM,
    cur: cur, prev: (prev && prev.days > 0) ? prev : null, mom: monthly72Mom(cur, prev),
    targets: { finished: tg.finished, finishedTarget: tg.finishedTarget, finishedPct: tg.finishedPct,
               revenue: tg.revenue, revenueTarget: tg.revenueTarget, revenuePct: tg.revenuePct,
               ordSettled: tg.ordSettled, ordLate: tg.ordLate, lateRate: tg.lateRate, lateMax: tg.lateMax, lateOk: tg.lateOk,
               unitEnergy: tg.unitEnergy, unitEnergyMax: tg.unitEnergyMax, energyOk: tg.energyOk,
               projFinished: tg.projFinished, projRevenue: tg.projRevenue, daysElapsed50: tg.daysElapsed, daysArchived50: tg.daysArchived },
    shifts: { rows: srows.length, day: shAgg(/白/), night: shAgg(/夜/) },
    cash: r2(cashBalance29()), cumProfit: r2(totalProfit()),
    waterCum: { total: r2(wb.total), waste: r2(wb.waste), ident: Math.round(wb.identDiff * 1000) / 1000 },
    alm: { trig: almTrig, acked: almAcked, recovered: ALM56.recovered.length, active: Object.keys(ALM56.active).length, crit: almCritUnacked56() },
    fc: { dayIdx: fc.dayIdx, orders: fc.orders, bottles: fc.bottles, mape: bt.mape, bias: bt.bias, samples: bt.samples },
    fca: fca ? { n: fca.n, mape: fca.roll ? fca.roll.mape : null, bias: fca.roll ? fca.roll.bias : null } : null,
    cal: cal ? { state: cal.state, coef: cal.coef } : null
  };
  data.sections = monthly72Sections(data);
  return data;
}
function monthly72Sections(d){
  var out = [];
  var C = CONFIG.r72, cur = d.cur;
  var winCur = "第 " + d.monthNo + " 月（生产日 " + d.dayFrom + "–" + d.dayTo + " · 已归档 " + cur.days + " 日 + 当日进行中）";
  function p72(x){ return x === null || x === undefined ? "—" : (x * 100).toFixed(1) + "%"; }
  function pct0(x){ return x === null || x === undefined ? "—" : Math.round(x * 100) + "%"; }
  var t = d.targets;
  var l0 = ["本月状态：本月进行中（已落账 " + cur.days + " 日 · 已过 " + cur.daysElapsed + " / " + C.daysPerMonth + " 天）。",
    "月产量 " + fmt(t.finished) + " / " + fmt(t.finishedTarget) + " 瓶 · 达成 " + pct0(t.finishedPct) + "；月营收 " + fmtMoney(t.revenue) + " / " + fmtMoney(t.revenueTarget) + " · 达成 " + pct0(t.revenuePct) + "。",
    "迟交率 " + (t.lateRate === null ? "—（尚无已结算单）" : (Math.round(t.lateRate * 1000) / 10) + "%（" + t.ordLate + " / " + t.ordSettled + " 单）") + " · 上限 " + Math.round(t.lateMax * 100) + "% · " + (t.lateOk === null ? "暂无判定" : (t.lateOk ? "达标" : "超标")) + "；单位能耗 " + (t.unitEnergy === null ? "—（尚无产量）" : t.unitEnergy.toFixed(1) + " kWh/千瓶") + " · 上限 " + t.unitEnergyMax + " · " + (t.energyOk === null ? "暂无判定" : (t.energyOk ? "达标" : "超标")) + "。",
    "月底预计（R50 同口径）：产量 " + fmt(t.projFinished) + " 瓶 · 营收 " + fmtMoney(t.projRevenue) + "（累计 ÷ 已过天数 × " + C.daysPerMonth + " 天）。"];
  out.push({ title: "一、月度目标达成", src: "月度目标汇算 monthAgg50（与 R50「月度经营目标」节同源同值，只搬运不重算）", win: winCur, lines: l0 });
  var l1 = [];
  if(!cur.days && !(cur.finished > 0)) l1.push("数据积累中——本月尚无已归档生产日且当日暂无产出，先点「新的一天」归档日报后本节出数。");
  else {
    l1.push("产量 " + fmt(Math.round(cur.finished)) + " 瓶 · 完成订单 " + cur.ordSettled + " 单 · 迟交 " + cur.ordLate + " 单（迟交率 " + (cur.ordSettled > 0 ? (Math.round(cur.ordLate / cur.ordSettled * 1000) / 10) + "%" : "—") + "）· 迟交罚金 " + fmtMoney(cur.fine) + " · 营收 " + fmtMoney(cur.revenue));
    if(cur.ordCover < cur.days) l1.push("注：完成/迟交单为 R50 起归档字段，覆盖 " + cur.ordCover + "/" + cur.days + " 个已归档日，余为旧归档无此字段、不计入（产量与罚金覆盖全部已归档日 + 当日）。");
    l1.push("月末投影（投影口径、非实测）：按当前日均折算，月产量约 " + fmt(cur.projFinished) + " 瓶 · 月营收约 " + fmtMoney(cur.projRevenue) + "（= 月累计 ÷ 已过 " + cur.daysElapsed + " 天 × " + C.daysPerMonth + " 天）。");
  }
  out.push({ title: "二、产量与订单（月窗口）", src: "日报归档汇算（月窗内 data 求和）+ 当日 dayrepDelta（与经营复盘同源）", win: winCur, lines: l1 });
  var l2 = [];
  if(cur.oee.every(function(o){ return o.oee === null; })) l2.push("数据积累中——双线尚无计划生产分钟，OEE 三率无从汇算。");
  else {
    cur.oee.forEach(function(o){ l2.push(o.line + "：OEE " + p72(o.oee) + "（可用 " + p72(o.avail) + " · 性能 " + p72(o.perf) + " · 合格 " + p72(o.qual) + "）· 良品 " + fmt(o.good) + " 瓶"); });
    l2.push("主要停机桶（双线合计）：「" + cur.topBucket.name + "」" + cur.topBucket.min.toFixed(1) + " 分钟，为四桶（故障 / 保养 / 换型 / 停电）中的最大项。");
  }
  out.push({ title: "三、设备综合效率 OEE（月窗口）", src: "OEE52 子账月窗汇算 + oee52Rates（与 OEE 节同路、日账按归档序位对齐）", win: winCur + "（OEE 覆盖 " + cur.oeeDays + " 天）", lines: l2 });
  var l3 = [];
  if(!d.shifts.rows) l3.push("数据积累中——本月尚无已完成班次（班次按开始时刻归属月份）。");
  else {
    function shLine(nm, g){ return g.n ? (nm + " " + g.n + " 班 · 班均产量 " + fmt(Math.round(g.fin / g.n)) + " 瓶 · 完成 " + g.settled + " 单（迟交 " + g.late + "）· 故障停机合计 " + g.faultMin.toFixed(1) + " 分") : (nm + "：本月尚无已完成班次"); }
    l3.push(shLine("白班", d.shifts.day)); l3.push(shLine("夜班", d.shifts.night));
  }
  out.push({ title: "四、班次对比要点（月窗口）", src: "SHIFT53 快照链 shift53Rows（与班次绩效节同源，按班次开始时刻归月）", win: winCur, lines: l3 });
  var l4 = [];
  if(!(cur.ucGood > 0)) l4.push("数据积累中——本月尚无良品产量，单瓶成本无分母。");
  else {
    l4.push("总成本 " + fmtMoney(cur.ucCats.total) + " · 良品 " + fmt(cur.ucGood) + " 瓶 · 单瓶合计 " + (cur.ucPer.total === null ? "—" : "¥" + cur.ucPer.total.toFixed(4)));
    l4.push("构成前三：" + cur.ucTop.map(function(x, i){ return (i + 1) + ". " + x.label + " " + fmtMoney(x.yuan) + (x.per === null ? "" : "（¥" + x.per.toFixed(4) + "/瓶）"); }).join("；"));
  }
  out.push({ title: "五、单瓶成本（月窗口）", src: "成本台账 UC55 日账月窗汇算（与单瓶成本节同路、日账按归档序位对齐）", win: winCur + "（成本覆盖 " + cur.ucDays + " 天）", lines: l4 });
  out.push({ title: "六、现金与利润（月窗口）", src: "现金账 cashBalance29 / 累计利润 totalProfit / 日报归档汇算", win: winCur + "（余额与累计为生成时点）",
    lines: ["本月利润 " + fmtMoney(cur.profit) + " · 本月现金净流量 " + fmtMoney(cur.cashFlow) + " · 当前现金余额 " + fmtMoney(d.cash) + " · 累计利润 " + fmtMoney(d.cumProfit)] });
  var l6 = [];
  if(!cur.days && !(cur.pvGen > 0)) l6.push("数据积累中——本月尚无已归档生产日。");
  else {
    l6.push("光伏发电（估算）" + fmt(Math.round(cur.pvGen)) + " kWh · 自用抵减 " + fmt(Math.round(cur.pvSelf)) + " kWh · 净外购 " + fmt(Math.round(cur.pvNet)) + " kWh（三行口径：自用 + 净外购 = 用电；发电为 R47 模型估算、非实测" + (cur.pvCover < cur.days ? "；三行字段覆盖 " + cur.pvCover + "/" + cur.days + " 个已归档日，余为 R47 前旧归档不计入" : "") + "）");
    l6.push("净碳排 " + cur.carbonKg.toFixed(1) + " kg CO₂（净外购口径，与 ESG 三行对账同源）。");
  }
  out.push({ title: "七、ESG 与光伏自发电（月窗口）", src: "日报归档三行字段 + 当日 esgFromDelta（R47 净外购口径）", win: winCur, lines: l6 });
  out.push({ title: "八、水平衡摘要", src: "水平衡台账 waterBalance50（与水平衡节同式）+ 月窗归档进水量", win: winCur + " + 累计全程",
    lines: ["本月进水 " + cur.water.toFixed(2) + " m³（月窗归档 waterM3 + 当日做差）。",
            "累计进水 " + d.waterCum.total.toFixed(2) + " m³ · 累计废水 " + d.waterCum.waste.toFixed(2) + " m³（恒等差 " + d.waterCum.ident.toFixed(3) + " m³；分项分摊为建模口径、非实测分表，与水平衡节同注）"] });
  out.push({ title: "九、报警统计", src: "分级报警 ALM56（与报警管理节同源）", win: "报警在册全程（恢复留痕保留最近 " + CONFIG.r56.keepRecovered + " 条）",
    lines: ["累计触发 " + d.alm.trig + " 次 · 已确认 " + d.alm.acked + " 条 · 已恢复留痕 " + d.alm.recovered + " 条 · 当前活跃 " + d.alm.active + " 条（未确认紧急 " + d.alm.crit + " 条）"] });
  var l9 = ["下一生产日（第 " + (d.fc.dayIdx + 1) + " 天）预测：约 " + d.fc.orders + " 单 · " + fmt(d.fc.bottles) + " 瓶——预测值，非承诺。"];
  l9.push(d.fca && d.fca.n ? ("预测精度台账（R70）：已落账 " + d.fca.n + " 日 · 滚动 MAPE " + (d.fca.mape === null ? "—" : (d.fca.mape * 100).toFixed(1) + "%") + " · 偏差 " + (d.fca.bias === null ? "—" : (d.fca.bias >= 0 ? "+" : "") + (d.fca.bias * 100).toFixed(1) + "%") + (d.fca.n < CONFIG.r70.minSamples ? "（样本积累中，精度读数仅供参考）" : "") + "；校准建议（R71）：" + (d.cal ? (d.cal.state === "advise" ? "建议系数 ×" + d.cal.coef + "（顾问式、未自动应用）" : (d.cal.state === "tolerated" ? "偏差在容差内，无需校准" : "样本不足，暂不给校准建议")) : "—") + "。")
                            : "预测精度台账（R70）：数据积累中——尚无已落账精度日，精度与校准建议随落账日积累。");
  out.push({ title: "十、下月展望 · 需求预测与精度", src: "需求预测 fc55Forecast / 回测 fc55Backtest / 精度台账 fca70Agg / 校准 fcal71（与需求预测节同路）", win: "下一生产日（R55 预测口径）", lines: l9 });
  var l10 = [];
  if(!d.prev || !d.mom) l10.push("首月无环比——上一自然月无已落账数据，不编造对比（归档上限 30 日，环比基于现存归档）。");
  else {
    function momTxt(nm, v, f){ return nm + " " + f + "（环比 " + (v === null ? "上月为 0、不计增幅" : ((v >= 0 ? "+" : "") + v.toFixed(1) + "%")) + "）"; }
    l10.push("上月（第 " + (d.monthNo - 1) + " 月）已落账 " + d.prev.days + " 日：" + [
      momTxt("产量", d.mom.finished, fmt(Math.round(cur.finished)) + " 瓶 vs 上月 " + fmt(Math.round(d.prev.finished)) + " 瓶"),
      momTxt("利润", d.mom.profit, fmtMoney(cur.profit) + " vs " + fmtMoney(d.prev.profit)),
      momTxt("罚金", d.mom.fine, fmtMoney(cur.fine) + " vs " + fmtMoney(d.prev.fine)),
      momTxt("营收", d.mom.revenue, fmtMoney(cur.revenue) + " vs " + fmtMoney(d.prev.revenue)),
      momTxt("单瓶成本总成本", d.mom.ucTotal, fmtMoney(cur.ucCats.total) + " vs " + fmtMoney(d.prev.ucCats.total)),
      momTxt("净碳排", d.mom.carbon, cur.carbonKg.toFixed(1) + " kg vs " + d.prev.carbonKg.toFixed(1) + " kg")
    ].join(" · ") + "。");
  }
  out.push({ title: "十一、环比（与上一自然月对比）", src: "本节汇算 monthly72AggFor 两月同式对比（momPct31 同源公式）", win: "第 " + (d.monthNo - 1) + " 月 vs 第 " + d.monthNo + " 月", lines: l10 });
  return out;
}
var __monthly72Sig = "";
function renderMonthly72(){
  var out = document.getElementById("monthly72Out"); if(!out) return;
  var d = monthly72Build();
  var sig = [d.month, d.cur.days, Math.round(d.cur.finished), Math.round(d.cash), d.alm.trig, d.alm.active, Math.floor(S.simMin / 60)].join("|");
  if(sig === __monthly72Sig && MONTHLY72.last) return;
  MONTHLY72.last = d; __monthly72Sig = sig;
  out.innerHTML = d.sections.map(function(s){
    return '<div style="margin:0 0 10px"><div style="font-weight:700;font-size:13px">' + s.title + '</div>'
      + '<div style="opacity:.65;font-size:11.5px;margin:1px 0 3px">数据来源：' + s.src + ' · 统计窗口：' + s.win + '</div>'
      + s.lines.map(function(x){ return '<div style="font-size:12.5px;line-height:1.7">' + x + '</div>'; }).join("") + '</div>';
  }).join("");
  var dl = document.getElementById("monthly72DlBtn"); if(dl) dl.disabled = false;
}
function monthly72Generate(){
  __monthly72Sig = ""; renderMonthly72();
  var d = MONTHLY72.last;
  if(d) log("🗓 月度评审已生成（第 " + d.monthNo + " 月 · 已落账 " + d.cur.days + " 日）：产量 " + fmt(Math.round(d.cur.finished)) + " 瓶 · 本月利润 " + fmtMoney(d.cur.profit) + " · 现金余额 " + fmtMoney(d.cash) + "——全文在数据抽屉「月度评审」，可下载 HTML。", "good");
  return d;
}
function monthly72Html(d){
  d = d || MONTHLY72.last || monthly72Build();
  function esc(s){ return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  var body = d.sections.map(function(s){
    return "<h2>" + esc(s.title) + "</h2><p class=\"src\">数据来源：" + esc(s.src) + " · 统计窗口：" + esc(s.win) + "</p>" + s.lines.map(function(x){ return "<p>" + esc(x) + "</p>"; }).join("");
  }).join("\n");
  return "<!DOCTYPE html>\n<html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>月度经营评审 · 第 " + d.monthNo + " 月</title><style>body{font-family:-apple-system,\"PingFang SC\",\"Microsoft YaHei\",sans-serif;max-width:820px;margin:24px auto;padding:0 16px;line-height:1.7;color:#1c2430}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 4px;border-bottom:1px solid #c9ced6;padding-bottom:2px}.src{color:#6b7280;font-size:12px;margin:0 0 6px}p{margin:2px 0;font-size:13.5px}</style></head><body>"
    + "<h1>月度经营评审（第 " + d.monthNo + " 月 · 生产日 " + d.dayFrom + "–" + d.dayTo + " · 已落账 " + d.cur.days + " 日）</h1><p class=\"src\">生成于第 " + d.genDay + " 天 " + d.genClock + "（仿真时钟）· 月界 = 每 30 个生产日一个自然月（与 R50 月度目标同界）；本评审全部数字汇编自厂内既有台账与各分析节同一函数，只搬运不重算；投影与预测为推算值、非实测/非承诺。</p>"
    + body + "</body></html>";
}
function monthly72Download(){
  var d = MONTHLY72.last || monthly72Generate();
  if(!d) return;
  var blob = new Blob([monthly72Html(d)], { type: "text/html;charset=utf-8" });
  var a2 = document.createElement("a"); a2.href = URL.createObjectURL(blob);
  a2.download = "月度评审-第" + d.monthNo + "月-day" + d.genDay + ".html";
  document.body.appendChild(a2); a2.click();
  setTimeout(function(){ URL.revokeObjectURL(a2.href); a2.remove(); }, 400);
}
document.addEventListener("click", function(ev){
  if(ev.target && ev.target.id === "monthly72GenBtn") monthly72Generate();
  if(ev.target && ev.target.id === "monthly72DlBtn") monthly72Download();
});
function monthly72Fp(){
  return [Math.round(S.simMin * 100) / 100, S.finished, Math.round(totalProfit() * 100) / 100,
          DAYREP.history.length, OEE52.hist.length, UC55.hist.length,
          Math.round(S.waterM3 * 1000) / 1000, Object.keys(ALM56.items).length,
          Math.round(RAW.level * 10000) / 10000, Math.round(cashBalance29() * 100) / 100].join("|");
}
window.__r72 = function(){
  var d = MONTHLY72.last || monthly72Build();
  return { cfg: CONFIG.r72, month: d.month, monthNo: d.monthNo, curDays: d.cur.days, curFinished: Math.round(d.cur.finished),
           curProfit: d.cur.profit, prevDays: d.prev ? d.prev.days : 0, hasMom: !!d.mom,
           targets: d.targets, cash: d.cash, ucTotal: d.cur.ucCats.total, sections: d.sections.length };
};
window.__r72Probe = {
  /* A 项探针：① 汇编零副作用——预热后指纹前后逐字相等；② 8 个数字与源
   * 台账/源节独立读数对账（目标四项直读 monthAgg50；分节四项探针侧自遍历
   * 月窗归档 + 当日做差 / UC55 日账序位汇算 / cashBalance29 / fc55Forecast，
   * 不走 monthly72Build 汇编路径）差全 = 0；③ 环比与投影构造验证——纯函数
   * monthly72AggFor 在构造两月上下文上汇算：两月产量和、环比 +100%、投影
   * = 日均 × 30 公式逐值重算差 = 0，上月为空时 mom = null（首月无环比）；
   * ④ 下载一致性——monthly72Html 与页内版同含 3 个关键数字；⑤ 懒渲染口径
   * ——lazySections59 在册、激活后页内版十一节齐备。样本不足时先真实泵送
   * + archiveDay 落账攒至 ≥2 归档日（与 weeklyRun61 同法）。 */
  monthlyRun72: function(){
    function dataDays(){ return DAYREP.history.filter(function(h){ return !!h.data; }).length; }
    var archived0 = dataDays(), guard = 0;
    if(archived0 < 2 && typeof window.__pumpSim === "function"){
      if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
      var keepSpeed = S.speed; S.speed = 4;
      while(dataDays() < 2 && guard++ < 40){
        var m0 = S.simMin, g2 = 0;
        while(S.simMin - m0 < 420 && g2++ < 60) window.__pumpSim(120);
        archiveDay();
      }
      S.speed = keepSpeed;
    }
    monthly72Build();   /* 预热：各源 ensure 首次落位后再取指纹 */
    var fpA = monthly72Fp();
    var d = monthly72Build();
    var pure = monthly72Fp() === fpA;
    function df(a, b){ if(a === null && b === null) return 0; if(a === null || b === null) return 999; return Math.abs(a - b); }
    var tg = monthAgg50();
    /* 分节独立重算：月窗归档（dayIdx 归属、旧档序位推定与 ctx 同规）+ 当日做差 */
    var ctx = monthly72Ctx(), mCur = monthly72MonthOfDay(ctx.curDay);
    var finInd = ctx.today.finished, ucInd = ctx.today.ucCats.total;
    ctx.entries.forEach(function(e){
      if(monthly72MonthOfDay(e.dayIdx) !== mCur) return;
      finInd += e.data.finished || 0;
      ucInd += (e.ucCats ? (e.ucCats.total || 0) : 0);   /* e.ucCats 即 UC55 日账同序位条目（ctx 组装口径），探针侧独立按月过滤重加总 */
    });
    var fcI = fc55Forecast();
    var diffs = { tgFinished: df(d.targets.finished, tg.finished),
                  tgRevenue: df(d.targets.revenue, tg.revenue),
                  tgLateRate: df(d.targets.lateRate, tg.lateRate),
                  tgUnitEnergy: df(d.targets.unitEnergy, tg.unitEnergy),
                  secFinished: df(Math.round(d.cur.finished), Math.round(finInd)),
                  secUcTotal: df(d.cur.ucCats.total, Math.round(ucInd * 100) / 100),
                  secCash: df(d.cash, Math.round(cashBalance29() * 100) / 100),
                  secFcBottles: df(d.fc.bottles, fcI.bottles) };
    var maxDiff = Math.max.apply(null, Object.keys(diffs).map(function(k){ return diffs[k]; }));
    /* 构造两月验证（纯函数、不碰生产状态） */
    function mkData(fin, ucTotal){ return { finished: fin, profit: fin / 10, cashFlow: 0, fine: 0, carbonKg: fin / 100, revenue: fin * 2,
      ordersSettled: 1, ordersLate: 0, pvGenKwh: 10, pvSelfUseKwh: 8, netGridKwh: 100, waterM3: 3, powerKwh: 50, steamKg: 40 }; }
    function mkUc(total){ var c = {}; UC55CATS.forEach(function(x){ c[x[0]] = 0; }); c.total = total; return c; }
    function mkEntry(dayIdx, fin, ucTotal){ return { dayIdx: dayIdx, data: mkData(fin, ucTotal), oeeLines: null, ucCats: mkUc(ucTotal), ucGood: fin }; }
    var zeroToday = { finished: 0, profit: 0, cashFlow: 0, fine: 0, ordSettled: 0, ordLate: 0, rev: 0, carbonKg: 0,
      pvGen: 0, pvSelf: 0, pvNet: 0, water: 0, power: 0, steam: 0, frac: 0.5, oeeToday: lines.map(function(){ return oee52Blank(); }), ucCats: mkUc(0), ucGood: 0 };
    var synCtx = { curDay: 65, entries: [mkEntry(61, 3000, 900), mkEntry(60, 1000, 300), mkEntry(45, 1000, 400), mkEntry(30, 1000, 400)], today: zeroToday };
    var synCur = monthly72AggFor(2, synCtx), synPrev = monthly72AggFor(1, synCtx);
    var synMom = monthly72Mom(synCur, synPrev);
    var synProjExp = Math.round(4000 / 2.5 * CONFIG.r72.daysPerMonth);
    var syn = { curFin: synCur.finished, prevFin: synPrev.finished, momFin: synMom ? synMom.finished : null,
                proj: synCur.projFinished, projExp: synProjExp,
                ok: synCur.finished === 4000 && synPrev.finished === 2000 && synMom !== null && Math.abs(synMom.finished - 100) < 1e-9 && synCur.projFinished === synProjExp };
    var synEmpty = monthly72Mom(monthly72AggFor(0, { curDay: 5, entries: [], today: zeroToday }), null);
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe72");
    __monthly72Sig = ""; renderMonthly72();
    var outEl = document.getElementById("monthly72Out");
    var pageTxt = outEl ? outEl.textContent : "";
    var html = monthly72Html(MONTHLY72.last || d);
    var key1 = fmt(Math.round(d.cur.finished)) + " 瓶", key2 = fmtMoney(d.cash), key3 = fmtMoney(d.cur.ucCats.total);
    var dlChecks = { finished: pageTxt.indexOf(key1) >= 0 && html.indexOf(key1) >= 0,
                     cash: pageTxt.indexOf(key2) >= 0 && html.indexOf(key2) >= 0,
                     ucTotal: pageTxt.indexOf(key3) >= 0 && html.indexOf(key3) >= 0 };
    var dlOk = dlChecks.finished && dlChecks.cash && dlChecks.ucTotal;
    return { archivedBefore: archived0, archivedDays: dataDays(), month: d.monthNo, curDays: d.cur.days, prevDays: d.prev ? d.prev.days : 0,
             diffs: diffs, maxDiff: maxDiff, pure: pure, syn: syn, firstMonthMomNull: synEmpty === null,
             sections: d.sections.length, secTitles: d.sections.map(function(s){ return s.title; }),
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("monthly72") >= 0 },
             dl: dlChecks, dlOk: dlOk, htmlLen: html.length,
             ok: maxDiff < 1e-9 && pure && syn.ok && synEmpty === null && dlOk && d.sections.length === 11 && LAZY59.active && CONFIG.r59.lazySections59.indexOf("monthly72") >= 0 };
  }
};
window.__r72Check = function(){
  var c71 = window.__r71Check();
  var out = {}; Object.keys(c71).forEach(function(k){ out[k] = c71[k]; });
  var d = monthly72Build();
  var tg = monthAgg50();
  out.r72 = window.__r72();
  out.r72assert = {
    configOk: !!(CONFIG.r72 && CONFIG.r72.daysPerMonth === CONFIG.r50.targets.monthDays && CONFIG.r72.ucTopN === 3 && CONFIG.r72.dlFormat === "html"),
    panelOk: !!document.getElementById("monthly72Out") && !!document.getElementById("monthly72GenBtn") && !!document.getElementById("monthly72DlBtn"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("monthly72") >= 0,
    sectionsOk: d.sections.length === 11 && d.sections.every(function(s){ return !!s.title && !!s.src && !!s.win && s.lines.length >= 1; }),
    targetsSrcOk: d.targets.finished === tg.finished && d.targets.revenue === tg.revenue && d.targets.lateRate === tg.lateRate && d.targets.unitEnergy === tg.unitEnergy,
    whOk: window.__whCheck().ok
  };
  out.r72assert.ok = out.r72assert.configOk && out.r72assert.panelOk && out.r72assert.lazyListedOk && out.r72assert.sectionsOk && out.r72assert.targetsSrcOk && out.r72assert.whOk;
  return out;
};

