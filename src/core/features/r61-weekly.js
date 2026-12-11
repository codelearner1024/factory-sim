"use strict";
/* ================= R61 · 一键经营周报（汇编不造数） =================
 * 复盘区 KPI 趋势后新增「经营周报」节：weekly61Build 只搬运既有各节同一
 * 函数的读数，汇编成近 7 日周报——产量/罚金/利润/现金净流量/净碳排 =
 * reviewAggFromArchives(CONFIG.r61.days)（与 R30 复盘近 7 天同一汇算）；
 * 完成/迟交单与光伏三行 = 同窗归档条目的 ordersSettled/ordersLate 与
 * pvGenKwh/pvSelfUseKwh/netGridKwh 字段求和（R50/R47 起归档字段，缺字段
 * 天数按覆盖数标注，与 R30 让利覆盖同口径）；双线 OEE 与主要停机桶 =
 * oee52Agg("week") + oee52Rates（R52 同路）；班次对比 = shift53Rows 已
 * 完成班次按白/夜聚合（R53 同源）；单瓶成本 = uc55Agg("week")（R55 同
 * 路）取构成前三；现金余额/累计利润 = cashBalance29 / totalProfit（现金
 * 账同源）；水平衡 = waterBalance50 累计 + 当日做差（R50 节同式）；报警
 * 统计 = ALM56 在册 count/ackMin/recovered/活跃数（R56 同源，在册全程
 * 口径、恢复留痕上限 CONFIG.r56.keepRecovered）；下周展望 = fc55Forecast
 * 下一生产日预测 + fc55Backtest 精度（R55 同路，预测值非承诺）。每节标
 * 注数据来源与统计窗口；样本不足的节如实写「数据积累中」不编造。页内版
 * 与下载版共用同一份分节行文本（weekly61Sections），数字天然同源同值；
 * 下载选自包含 HTML（CONFIG.r61.dlFormat，理由见 CONFIG.r61 注释与交接
 * 文档 R61 节）。汇编纯只读零副作用（探针指纹自证）；按 R59 懒渲染口径
 * 接入（lazySections59 登记 weekly61，renderKpis 懒构建门内同节奏刷新、
 * 签名守卫；「生成」钮强制重汇编 + 一条生产日志，与 R30 复盘同纪律）。
 * 计时：无独立计时（生成动作当刻对既有台账/汇算的只读汇编，与第 31/37
 * 项同类，时间基准总表第 59 项）。 */
var WEEKLY61 = { last: null };
function weekly61WinEntries(){
  return DAYREP.history.filter(function(h){ return !!h.data; }).slice(0, CONFIG.r61.days);
}
function weekly61Build(){
  var days = CONFIG.r61.days;
  var ra = reviewAggFromArchives(days);
  var es = weekly61WinEntries();
  var ordS = 0, ordL = 0, ordCover = 0, pvGen = 0, pvSelf = 0, pvNet = 0, pvCover = 0;
  es.forEach(function(h){
    var d = h.data;
    if(d.ordersSettled != null){ ordS += d.ordersSettled; ordL += d.ordersLate || 0; ordCover++; }
    if(d.pvGenKwh != null){ pvGen += d.pvGenKwh; pvSelf += d.pvSelfUseKwh || 0; pvNet += d.netGridKwh || 0; pvCover++; }
  });
  var oa = oee52Agg("week");
  var oeeLines = oa.sums.map(function(c, i){ var r = oee52Rates(c); return { line: lines[i].name, avail: r.avail, perf: r.perf, qual: r.qual, oee: r.oee, good: Math.round(c.good) }; });
  var buckets = [["故障", 0], ["保养", 0], ["换型", 0], ["停电", 0]];
  oa.sums.forEach(function(c){ buckets[0][1] += c.fault; buckets[1][1] += c.maint; buckets[2][1] += c.co; buckets[3][1] += c.outage; });
  var topBucket = buckets.slice().sort(function(a, b){ return b[1] - a[1]; })[0];
  var srows = shift53Rows().filter(function(r){ return !r.live; });
  function shAgg(re){ var g = { n: 0, fin: 0, faultMin: 0, settled: 0, late: 0 };
    srows.forEach(function(r){ if(re.test(r.name)){ g.n++; g.fin += r.delta.finished; g.faultMin += r.delta.faultMin; g.settled += r.delta.settled; g.late += r.delta.late; } }); return g; }
  var shDay = shAgg(/白/), shNight = shAgg(/夜/);
  var uc = uc55Agg("week");
  var ucTop = UC55CATS.map(function(c){ return { key: c[0], label: c[1], yuan: uc.cats[c[0]] || 0, per: uc.per[c[0]] }; })
    .sort(function(a, b){ return b.yuan - a.yuan; }).slice(0, CONFIG.r61.ucTopN);
  var wb = waterBalance50();
  var dd = dayrepDelta();
  var dw = waterBalanceFrom50({ water: dd.water, steam: dd.steam, waste: dd.waste, cip: dd.cipM3, coldMin: dd.coldMin, elMin: dd.elMin });
  var almTrig = 0, almAcked = 0;
  Object.keys(ALM56.items).forEach(function(k){ var it = ALM56.items[k]; almTrig += it.count || 0; if(it.ackMin != null) almAcked++; });
  var fc = fc55Forecast(), bt = fc55Backtest();
  var r2 = function(x){ return Math.round(x * 100) / 100; };
  var data = {
    genDay: Math.floor(S.simMin / 1440) + 1, genClock: fmtSimClock(S.simMin),
    days: ra.days, want: days,
    finished: ra.finished, fine: r2(ra.fine), profit: r2(ra.profit), cashFlow: r2(ra.cashFlow), carbonKg: r2(ra.carbonKg),
    ordSettled: ordS, ordLate: ordL, ordCover: ordCover,
    oeeDays: oa.days, oee: oeeLines, topBucket: { name: topBucket[0], min: r2(topBucket[1]) },
    shifts: { rows: srows.length, day: shDay, night: shNight },
    ucDays: uc.days, ucTotal: r2(uc.cats.total), ucGood: uc.good, ucPer: uc.per.total,
    ucTop: ucTop.map(function(t){ return { label: t.label, yuan: r2(t.yuan), per: t.per }; }),
    cash: r2(cashBalance29()), cumProfit: r2(totalProfit()),
    pvGen: r2(pvGen), pvSelf: r2(pvSelf), pvNet: r2(pvNet), pvCover: pvCover,
    water: { total: r2(wb.total), product: r2(wb.items.product), cip: r2(wb.items.cip), boiler: r2(wb.items.boiler), cool: r2(wb.items.cool), domestic: r2(wb.items.domestic), loss: r2(wb.loss), waste: r2(wb.waste), ident: Math.round(wb.identDiff * 1000) / 1000, dayTotal: r2(dw.total), dayWaste: r2(dw.waste) },
    alm: { trig: almTrig, acked: almAcked, recovered: ALM56.recovered.length, active: Object.keys(ALM56.active).length, crit: almCritUnacked56() },
    fc: { dayIdx: fc.dayIdx, orders: fc.orders, bottles: fc.bottles, corr: fc.corr, corrOk: !!(fc.corrInfo && fc.corrInfo.ok), mape: bt.mape, bias: bt.bias, biasDir: bt.biasDir, samples: bt.samples }
  };
  data.sections = weekly61Sections(data);
  return data;
}
function weekly61Sections(d){
  var out = [];
  var win = "近 " + d.want + " 个已归档生产日（实际 " + d.days + " 天）";
  function p61(x){ return x === null ? "—" : (x * 100).toFixed(1) + "%"; }
  var l1 = [];
  if(!d.days) l1.push("数据积累中——尚无已归档生产日，先点「新的一天」归档日报后本节出数（其余各节按各自窗口口径）。");
  else {
    l1.push("产量 " + fmt(d.finished) + " 瓶 · 完成订单 " + d.ordSettled + " 单 · 迟交 " + d.ordLate + " 单（迟交率 " + (d.ordSettled > 0 ? (Math.round(d.ordLate / d.ordSettled * 1000) / 10) + "%" : "—") + "）· 迟交罚金 " + fmtMoney(d.fine));
    if(d.ordCover < d.days) l1.push("注：完成/迟交单为 R50 起归档字段，覆盖 " + d.ordCover + "/" + d.days + " 天，余为旧归档无此字段、不计入（产量与罚金覆盖全部 " + d.days + " 天）。");
  }
  out.push({ title: "一、产量与订单", src: "日报归档汇算 reviewAggFromArchives（与经营复盘近 7 天同源）", win: win, lines: l1 });
  var l2 = [];
  if(d.oee.every(function(o){ return o.oee === null; })) l2.push("数据积累中——双线尚无计划生产分钟，OEE 三率无从汇算。");
  else {
    d.oee.forEach(function(o){ l2.push(o.line + "：OEE " + p61(o.oee) + "（可用 " + p61(o.avail) + " · 性能 " + p61(o.perf) + " · 合格 " + p61(o.qual) + "）· 良品 " + fmt(o.good) + " 瓶"); });
    l2.push("主要停机桶（双线合计）：「" + d.topBucket.name + "」" + d.topBucket.min.toFixed(1) + " 分钟，为四桶（故障 / 保养 / 换型 / 停电）中的最大项。");
  }
  out.push({ title: "二、设备综合效率 OEE", src: "OEE52 子账 oee52Agg(week) + oee52Rates（与 OEE 节同路）", win: "当日 + 近 6 归档日（覆盖 " + d.oeeDays + " 天）", lines: l2 });
  var l3 = [];
  if(!d.shifts.rows) l3.push("数据积累中——尚无已完成班次（跨过一次 08:00 / 20:00 交接后成行）。");
  else {
    function shLine(nm, g){ return g.n ? (nm + " " + g.n + " 班 · 班均产量 " + fmt(Math.round(g.fin / g.n)) + " 瓶 · 完成 " + g.settled + " 单（迟交 " + g.late + "）· 故障停机合计 " + g.faultMin.toFixed(1) + " 分") : (nm + "：窗口内尚无已完成班次"); }
    l3.push(shLine("白班", d.shifts.day)); l3.push(shLine("夜班", d.shifts.night));
  }
  out.push({ title: "三、班次对比要点", src: "SHIFT53 快照链 shift53Rows（与班次绩效节同源）", win: "最近 " + CONFIG.r53.shiftShow + " 班内已完成班次（共 " + d.shifts.rows + " 班）", lines: l3 });
  var l4 = [];
  if(!(d.ucGood > 0)) l4.push("数据积累中——窗口内尚无良品产量，单瓶成本无分母。");
  else {
    l4.push("总成本 " + fmtMoney(d.ucTotal) + " · 良品 " + fmt(d.ucGood) + " 瓶 · 单瓶合计 " + (d.ucPer === null ? "—" : "¥" + d.ucPer.toFixed(4)));
    l4.push("构成前三：" + d.ucTop.map(function(t, i){ return (i + 1) + ". " + t.label + " " + fmtMoney(t.yuan) + (t.per === null ? "" : "（¥" + t.per.toFixed(4) + "/瓶）"); }).join("；"));
  }
  out.push({ title: "四、单瓶成本", src: "成本台账 uc55Agg(week)（与单瓶成本节同路）", win: "当日 + 近 6 日日账（覆盖 " + d.ucDays + " 天）", lines: l4 });
  out.push({ title: "五、现金与利润", src: "现金账 cashBalance29 / 累计利润 totalProfit / 复盘汇算", win: win + "（余额与累计为生成时点）",
    lines: ["周利润 " + fmtMoney(d.profit) + " · 周现金净流量 " + fmtMoney(d.cashFlow) + " · 当前现金余额 " + fmtMoney(d.cash) + " · 累计利润 " + fmtMoney(d.cumProfit)] });
  var l6 = [];
  if(!d.days) l6.push("数据积累中——尚无已归档生产日。");
  else {
    l6.push("光伏发电（估算）" + fmt(Math.round(d.pvGen)) + " kWh · 自用抵减 " + fmt(Math.round(d.pvSelf)) + " kWh · 净外购 " + fmt(Math.round(d.pvNet)) + " kWh（三行口径：自用 + 净外购 = 用电；发电为 R47 模型估算、非实测" + (d.pvCover < d.days ? "；三行字段覆盖 " + d.pvCover + "/" + d.days + " 天，余为 R47 前旧归档、无发电字段不计入" : "") + "）");
    l6.push("净碳排 " + d.carbonKg.toFixed(1) + " kg CO₂（净外购口径，与 ESG 三行对账同源）。");
  }
  out.push({ title: "六、ESG 与光伏自发电", src: "日报归档三行字段 + 复盘碳排（R47 净外购口径）", win: win, lines: l6 });
  var w = d.water;
  out.push({ title: "七、水平衡摘要", src: "水平衡台账 waterBalance50（与水平衡节同式）", win: "累计全程 + 当日",
    lines: ["累计进水 " + w.total.toFixed(2) + " m³ = 配料/工艺 " + w.product.toFixed(2) + " + CIP " + w.cip.toFixed(2) + " + 锅炉补水 " + w.boiler.toFixed(2) + " + 冷却补水 " + w.cool.toFixed(2) + " + 生活清洗 " + w.domestic.toFixed(2) + " + 损耗 " + w.loss.toFixed(2) + "（恒等差 " + w.ident.toFixed(3) + " m³）· 累计废水 " + w.waste.toFixed(2) + " m³",
            "当日进水 " + w.dayTotal.toFixed(2) + " m³ · 当日废水 " + w.dayWaste.toFixed(2) + " m³（分项分摊为建模口径、非实测分表，与水平衡节同注）"] });
  out.push({ title: "八、报警统计", src: "分级报警 ALM56（与报警管理节同源）", win: "报警在册全程（恢复留痕保留最近 " + CONFIG.r56.keepRecovered + " 条）",
    lines: ["累计触发 " + d.alm.trig + " 次 · 已确认 " + d.alm.acked + " 条 · 已恢复留痕 " + d.alm.recovered + " 条 · 当前活跃 " + d.alm.active + " 条（未确认紧急 " + d.alm.crit + " 条）"] });
  var l9 = [];
  l9.push("下一生产日（第 " + (d.fc.dayIdx + 1) + " 天）预测：约 " + d.fc.orders + " 单 · " + fmt(d.fc.bottles) + " 瓶 · 到达率修正 ×" + d.fc.corr + (d.fc.corrOk ? "" : "（窗口样本不足、修正取 1 不硬算）") + "——预测值，非承诺。");
  l9.push(d.fc.samples ? ("回测精度：样本 " + d.fc.samples + " 个完整生产日 · MAPE " + (d.fc.mape === null ? "—" : (d.fc.mape * 100).toFixed(1) + "%") + " · 偏差 " + (d.fc.bias === null ? "—" : (d.fc.bias >= 0 ? "+" : "") + (d.fc.bias * 100).toFixed(1) + "%") + "（" + d.fc.biasDir + "）——样本仍薄，精度随台账天数积累。")
                       : "回测精度：数据积累中——尚无完整历史生产日可回测，不硬报精度。");
  out.push({ title: "九、下周展望 · 需求预测要点", src: "需求预测 fc55Forecast / 回测 fc55Backtest（与需求预测节同路）", win: "下一生产日（R55 预测口径）", lines: l9 });
  return out;
}
var __weekly61Sig = "";
function renderWeekly61(){
  var out = document.getElementById("weekly61Out"); if(!out) return;
  var d = weekly61Build();
  var sig = [d.days, d.finished, Math.round(d.cash), d.alm.trig, d.alm.active, d.alm.recovered, d.ucDays, Math.floor(S.simMin / 60)].join("|");
  if(sig === __weekly61Sig && WEEKLY61.last) return;
  WEEKLY61.last = d; __weekly61Sig = sig;
  out.innerHTML = d.sections.map(function(s){
    return '<div style="margin:0 0 10px"><div style="font-weight:700;font-size:13px">' + s.title + '</div>'
      + '<div style="opacity:.65;font-size:11.5px;margin:1px 0 3px">数据来源：' + s.src + ' · 统计窗口：' + s.win + '</div>'
      + s.lines.map(function(x){ return '<div style="font-size:12.5px;line-height:1.7">' + x + '</div>'; }).join("") + '</div>';
  }).join("");
  var dl = document.getElementById("weekly61DlBtn"); if(dl) dl.disabled = false;
}
function weekly61Generate(){
  __weekly61Sig = ""; renderWeekly61();
  var d = WEEKLY61.last;
  if(d) log("🧾 经营周报已生成（近 " + d.want + " 日 · 实际归档 " + d.days + " 天）：产量 " + fmt(d.finished) + " 瓶 · 周利润 " + fmtMoney(d.profit) + " · 现金余额 " + fmtMoney(d.cash) + "——全文在数据抽屉「经营周报」，可下载 HTML。", "good");
  return d;
}
function weekly61Html(d){
  d = d || WEEKLY61.last || weekly61Build();
  function esc(s){ return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  var body = d.sections.map(function(s){
    return "<h2>" + esc(s.title) + "</h2><p class=\"src\">数据来源：" + esc(s.src) + " · 统计窗口：" + esc(s.win) + "</p>" + s.lines.map(function(x){ return "<p>" + esc(x) + "</p>"; }).join("");
  }).join("\n");
  return "<!DOCTYPE html>\n<html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>经营周报 · 近 " + d.want + " 日 · 第 " + d.genDay + " 天</title><style>body{font-family:-apple-system,\"PingFang SC\",\"Microsoft YaHei\",sans-serif;max-width:820px;margin:24px auto;padding:0 16px;line-height:1.7;color:#1c2430}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 4px;border-bottom:1px solid #c9ced6;padding-bottom:2px}.src{color:#6b7280;font-size:12px;margin:0 0 6px}p{margin:2px 0;font-size:13.5px}</style></head><body>"
    + "<h1>经营周报（近 " + d.want + " 日 · 实际归档 " + d.days + " 天）</h1><p class=\"src\">生成于第 " + d.genDay + " 天 " + d.genClock + "（仿真时钟）· 本周报全部数字汇编自厂内既有台账与各分析节同一函数，只搬运不重算；预测一节为预测值、非承诺。</p>"
    + body + "</body></html>";
}
function weekly61Download(){
  var d = WEEKLY61.last || weekly61Generate();
  if(!d) return;
  var blob = new Blob([weekly61Html(d)], { type: "text/html;charset=utf-8" });
  var a2 = document.createElement("a"); a2.href = URL.createObjectURL(blob);
  a2.download = "经营周报-近" + d.want + "日-day" + d.genDay + ".html";
  document.body.appendChild(a2); a2.click();
  setTimeout(function(){ URL.revokeObjectURL(a2.href); a2.remove(); }, 400);
}
document.addEventListener("click", function(ev){
  if(ev.target && ev.target.id === "weekly61GenBtn") weekly61Generate();
  if(ev.target && ev.target.id === "weekly61DlBtn") weekly61Download();
});
function weekly61Fp(){
  return [Math.round(S.simMin * 100) / 100, S.finished, Math.round(totalProfit() * 100) / 100,
          DAYREP.history.length, OEE52.hist.length, UC55.hist.length,
          Math.round(S.waterM3 * 1000) / 1000, Object.keys(ALM56.items).length,
          Math.round(RAW.level * 10000) / 10000, Math.round(cashBalance29() * 100) / 100].join("|");
}
window.__r61 = function(){
  var d = WEEKLY61.last || weekly61Build();
  return { cfg: CONFIG.r61, days: d.days, finished: d.finished, fine: d.fine, profit: d.profit, cashFlow: d.cashFlow,
           ordSettled: d.ordSettled, ordLate: d.ordLate, oee: d.oee, ucTotal: d.ucTotal, ucPer: d.ucPer, ucTop: d.ucTop,
           cash: d.cash, waterTotal: d.water.total, alm: d.alm, fc: d.fc, sections: d.sections.length };
};
window.__r61Probe = {
  /* A 项探针：① 汇编零副作用——预热后指纹前后逐字相等；② 8 个数字与源
   * 台账/源节独立读数对账（探针侧直读 reviewAggFromArchives / oee52Agg+
   * oee52Rates / uc55Agg / cashBalance29 / waterBalance50 / ALM56 在册重数 /
   * fc55Forecast，不走 weekly61Build 汇编路径）差全 = 0；③ 下载一致性——
   * weekly61Html 序列化与页内版同含 3 个关键数字（产量/现金余额/单瓶成本）；
   * ④ 懒渲染口径——lazySections59 在册、激活后页内版九节齐备；⑤ PERF59
   * 打点复测在册（冷启动口径不回退的页内证据）。样本不足时先真实泵送 +
   * archiveDay 落账攒至 ≥2 归档日（与 trendRun60 同法）。 */
  weeklyRun61: function(){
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
    weekly61Build();   /* 预热：各源 ensure（shift53/uc55）首次落位后再取指纹 */
    var fpA = weekly61Fp();
    var d = weekly61Build();
    var pure = weekly61Fp() === fpA;
    var ra = reviewAggFromArchives(CONFIG.r61.days);
    var oa = oee52Agg("week");
    var oeeInd = oa.sums.length ? oee52Rates(oa.sums[0]).oee : null;
    var uc = uc55Agg("week");
    var trig = 0; Object.keys(ALM56.items).forEach(function(k){ trig += ALM56.items[k].count || 0; });
    var fcI = fc55Forecast();
    function df(a, b){ if(a === null && b === null) return 0; if(a === null || b === null) return 999; return Math.abs(a - b); }
    var diffs = { finished: df(d.finished, ra.finished),
                  fine: df(d.fine, Math.round(ra.fine * 100) / 100),
                  oeeLine1: df(d.oee.length ? d.oee[0].oee : null, oeeInd),
                  ucTotal: df(d.ucTotal, Math.round(uc.cats.total * 100) / 100),
                  cash: df(d.cash, Math.round(cashBalance29() * 100) / 100),
                  waterTotal: df(d.water.total, Math.round(waterBalance50().total * 100) / 100),
                  almTrig: df(d.alm.trig, trig),
                  fcBottles: df(d.fc.bottles, fcI.bottles) };
    var maxDiff = Math.max.apply(null, Object.keys(diffs).map(function(k){ return diffs[k]; }));
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe61");
    __weekly61Sig = ""; renderWeekly61();
    var outEl = document.getElementById("weekly61Out");
    var pageTxt = outEl ? outEl.textContent : "";
    var html = weekly61Html(WEEKLY61.last || d);
    var key1 = fmt(d.finished) + " 瓶", key2 = fmtMoney(d.cash), key3 = d.ucPer === null ? null : "¥" + d.ucPer.toFixed(4);
    var dlChecks = { finished: pageTxt.indexOf(key1) >= 0 && html.indexOf(key1) >= 0,
                     cash: pageTxt.indexOf(key2) >= 0 && html.indexOf(key2) >= 0,
                     unitCost: key3 === null ? pageTxt.indexOf("数据积累中") >= 0 : (pageTxt.indexOf(key3) >= 0 && html.indexOf(key3) >= 0) };
    var dlOk = dlChecks.finished && dlChecks.cash && dlChecks.unitCost;
    var perf = window.__r59().boot;
    return { archivedBefore: archived0, archivedDays: dataDays(), diffs: diffs, maxDiff: maxDiff, pure: pure,
             sections: d.sections.length, secTitles: d.sections.map(function(s){ return s.title; }),
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("weekly61") >= 0 },
             dl: dlChecks, dlOk: dlOk, htmlLen: html.length,
             perf59: perf, perfOk: perf.tInteractive !== null && perf.sceneMs !== null && perf.tEvalEnd !== null,
             ok: dataDays() >= 2 && maxDiff < 1e-9 && pure && dlOk && d.sections.length === 9 && LAZY59.active && CONFIG.r59.lazySections59.indexOf("weekly61") >= 0 && perf.tInteractive !== null };
  }
};
window.__r61Check = function(){
  var c60 = window.__r60Check();
  var out = {}; Object.keys(c60).forEach(function(k){ out[k] = c60[k]; });
  var d = weekly61Build();
  out.r61 = window.__r61();
  out.r61assert = {
    configOk: !!(CONFIG.r61 && CONFIG.r61.days === CONFIG.r30.reviewDays7 && CONFIG.r61.ucTopN === 3 && CONFIG.r61.dlFormat === "html"),
    panelOk: !!document.getElementById("weekly61Out") && !!document.getElementById("weekly61GenBtn") && !!document.getElementById("weekly61DlBtn"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("weekly61") >= 0,
    sectionsOk: d.sections.length === 9 && d.sections.every(function(s){ return !!s.title && !!s.src && !!s.win && s.lines.length >= 1; }),
    whOk: window.__whCheck().ok
  };
  out.r61assert.ok = out.r61assert.configOk && out.r61assert.panelOk && out.r61assert.lazyListedOk && out.r61assert.sectionsOk && out.r61assert.whOk;
  return out;
};

