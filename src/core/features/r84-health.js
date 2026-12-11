"use strict";
/* ================= R84 · 数据体检（七项只读自检面板） =================
 * 本体口径见 CONFIG.r84 头注：hc84Build 逐项直调常驻检查函数取数——
 * ① __whCheck 守恒恒等式 + 瓶账；② 罚金 / 现金 / 召回三路同口径只读
 * 汇算 + marketAudit / uc55Agg 常驻对账；③ traceAudit34 常驻自检结
 * 论直读；④ R63 同事件点三路落账互证；⑤ log77 落账率 + supp81Agg
 * 抑制恒等；⑥ saveBuildEnvelope 内存往返 + saveValidate；⑦
 * __r83Check 聚合 r36–r83 断言（结果按生产指纹缓存、同状态不重跑）。
 * 面板纯只读：hc84Build 不写任何台账（traceAudit34 / uc55Ensure 的自
 * 身基线记账为例外——那是被调常驻函数自身的既有行为，与各轮探针直
 * 调同口径）；指纹以 ho82Fp（R82/R83 探针同款生产指纹）自证。 */
var HC84 = { last: null, chainCache: null };
function hc84R2(x){ return Math.round((+x || 0) * 100) / 100; }
function hc84R3(x){ return Math.round((+x || 0) * 1000) / 1000; }
function hc84Cons(){
  var wh = window.__whCheck();
  var ledFin = PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].finished || 0); }, 0);
  var bottleResid = hc84R3(S.finished - ledFin);
  var resid = wh.stock - wh.expected;
  var pass = wh.ok && resid === 0 && Math.abs(bottleResid) <= CONFIG.r84.bottleTol;
  return { id: "cons", name: "① 守恒残差", pass: pass,
           data: { stock: wh.stock, expected: wh.expected, resid: resid, slotsTaken: wh.slotsTaken,
                   finished: hc84R2(S.finished), ledFin: hc84R2(ledFin), bottleResid: bottleResid },
           text: "仓库库存 " + wh.stock + " 托 = 期初 " + CONFIG.whBaseCases + " + 入库 " + wh.inCases + " − 出库 " + wh.outCases + "（期望 " + wh.expected + " · 残差 " + resid + " · 在架 " + wh.slotsTaken + " 托）\n瓶账：累计成品 " + fmt(Math.round(S.finished)) + " 瓶 vs 分产品台账 Σ " + fmt(Math.round(ledFin)) + " 瓶（残差 " + bottleResid + " 瓶 · 容差 " + CONFIG.r84.bottleTol + "）" };
}
function hc84Ledgers(){
  var tol = CONFIG.r84.tol;
  var fineLed = totalFine();
  var fineSet = (ORD63.settled || []).reduce(function(a, r){ return a + (r.fine || 0); }, 0);
  var fineResid = hc84R2(fineLed - fineSet);
  var profSum = PRODUCTS.reduce(function(a, p){ return a + ledgerProfit(ledger[p.id]); }, 0);
  var intPay = (typeof CASH !== "undefined" && CASH ? CASH.loans : []).reduce(function(a, l){ return a + ((l.status === "active" || l.status === "overdue") ? (l.accrued || 0) : 0); }, 0);
  var cashRhs = CONFIG.r29.initialCash + profSum + ((CASH.disbursed || 0) - (CASH.repaidPrincipal || 0)) + intPay;
  var cashResid = hc84R2(cashBalance29() - cashRhs);
  var ma = marketAudit();
  var procResid = Math.max(Math.abs(ma.checks.procureVsLedger), Math.abs(ma.checks.procureVsMarket), Math.abs(ma.checks.varCostResidual));
  var recLed = totalRecallLoss(), recEv = (RECALL.events || []).reduce(function(a, e){ return a + (e.loss || 0); }, 0);
  var rawLed = totalRawRecallLoss34(), rawEv = (RAWREC34.events || []).reduce(function(a, e){ return a + (e.lossUpstream || 0); }, 0);
  var recResid = Math.max(Math.abs(hc84R2(recLed - recEv)), Math.abs(hc84R2(rawLed - rawEv)));
  var uc = uc55Agg("day");
  var rows = [
    { book: "罚金账", resid: Math.abs(fineResid), pass: Math.abs(fineResid) <= tol, note: "产品台账 Σ " + fmtMoney(fineLed) + " vs 结算台账逐单 Σ " + fmtMoney(fineSet) + "（同结算事件点两路落账）" },
    { book: "现金账", resid: Math.abs(cashResid), pass: Math.abs(cashResid) <= tol, note: "派生余额 " + fmtMoney(cashBalance29()) + " vs 期初 + Σ产品利润 + 净借款 + 应付利息逐项重算 " + fmtMoney(cashRhs) },
    { book: "采购账", resid: hc84R2(procResid), pass: ma.ok === true, note: "marketAudit 常驻对账：台账 / 逐笔重算 / 市场累计三方 + 变动成本残差（其容差 ¥" + ma.tolYuan + " · 交付 " + ma.deliveries + " 笔）" },
    { book: "召回账", resid: hc84R2(recResid), pass: recResid <= tol, note: "成品段台账 " + fmtMoney(recLed) + " vs 事件流 " + fmtMoney(recEv) + " · 上游段台账 " + fmtMoney(rawLed) + " vs 事件流 " + fmtMoney(rawEv) },
    { book: "成本账", resid: uc.sumDiff, pass: uc.sumDiff != null && uc.sumDiff <= tol, note: "R55 单瓶成本日账：分类合计 vs 台账成本总额做差（uc55Agg 当日段恒等口径）" }
  ];
  var pass = rows.every(function(r){ return r.pass; });
  var worst = rows.reduce(function(a, r){ return (r.resid || 0) > (a.resid || 0) ? r : a; }, rows[0]);
  return { id: "ledgers", name: "② 五本账交叉残差", pass: pass,
           data: { rows: rows, worst: worst.book, maxResid: worst.resid },
           text: rows.map(function(r){ return r.book + "：残差 ¥" + r.resid + (r.pass ? "" : " ✘ 超容差 " + tol) + " —— " + r.note; }).join("\n") };
}
function hc84Trace(){
  var ta = traceAudit34();
  var hardKeys = Object.keys(ta.checks);
  var hardPass = hardKeys.filter(function(k){ return ta.checks[k].pass; }).length;
  var fills = ta.fields.filter(function(f){ return f.pop > 0 && f.fillRate != null; });
  var minFill = fills.length ? fills.reduce(function(a, f){ return f.fillRate < a.fillRate ? f : a; }, fills[0]) : null;
  var badHard = hardKeys.filter(function(k){ return !ta.checks[k].pass; });
  return { id: "trace", name: "③ 谱系完整率", pass: ta.ok === true,
           data: { ok: ta.ok, hardPass: hardPass, hardTotal: hardKeys.length, badHard: badHard,
                   minFillField: minFill ? minFill.field : null, minFillRate: minFill ? minFill.fillRate : null, atMin: ta.atMin },
           text: "常驻自检 traceAudit34（R34 口径）直读：硬断言 " + hardPass + "/" + hardKeys.length + " 过" + (badHard.length ? " · 未过 ✘ " + badHard.join("、") : "") + " · " + ta.fields.length + " 字段填充率最低 = " + (minFill ? minFill.field + " " + minFill.fillRate + "%（" + minFill.ok + "/" + minFill.pop + "）" : "暂无样本") + " · 自检时刻 " + fmtSimClock(ta.atMin) };
}
function hc84Ord(){
  var arrN = SAT.arrivals.length;
  var arrB = SAT.arrivals.reduce(function(a, x){ return a + (x.target || 0); }, 0);
  var fcN = 0, fcB = 0;
  Object.keys(FC55.days).forEach(function(d){ fcN += FC55.days[d].n || 0; fcB += FC55.days[d].bottles || 0; });
  var st = ORD63.settled || [];
  var perPidDiff = 0;
  PRODUCTS.forEach(function(p){
    var c = st.filter(function(r){ return r.pid === p.id; }).length;
    perPidDiff = Math.max(perPidDiff, Math.abs(c - (MIXSTAT[p.id] ? MIXSTAT[p.id].orders : 0)));
  });
  var lateSt = st.filter(function(r){ return r.late; }).length;
  var lateMix = PRODUCTS.reduce(function(a, p){ var m = MIXSTAT[p.id]; return a + (m ? (m.orders - m.onTime) : 0); }, 0);
  var d = { arrDiff: arrN - fcN, arrBotDiff: arrB - fcB, setDiff: st.length - ORDERS_DONE,
            setDiff50: st.length - ORD50.settled, perPidDiff: perPidDiff,
            lateDiff: Math.max(Math.abs(lateSt - lateMix), Math.abs(lateSt - ORD50.late)) };
  var pass = d.arrDiff === 0 && d.arrBotDiff === 0 && d.setDiff === 0 && d.setDiff50 === 0 && d.perPidDiff === 0 && d.lateDiff === 0;
  return { id: "ord", name: "④ 订单台账一致", pass: pass,
           data: { arrDiff: d.arrDiff, arrBotDiff: d.arrBotDiff, setDiff: d.setDiff, setDiff50: d.setDiff50, perPidDiff: d.perPidDiff, lateDiff: d.lateDiff, arrivals: arrN, settled: st.length, late: lateSt },
           text: "到达口径：到达留痕 SAT.arrivals " + arrN + " 单 / " + fmt(arrB) + " 瓶 vs 到达台账 FC55 Σ " + fcN + " 单 / " + fmt(fcB) + " 瓶（差 " + d.arrDiff + " 单 / " + d.arrBotDiff + " 瓶）\n结算口径：结算台账 " + st.length + " 单 vs 完成计数差 " + d.setDiff + " · vs ORD50 计数差 " + d.setDiff50 + " · 逐产品 vs MIXSTAT 最大差 " + d.perPidDiff + " · 迟交 " + lateSt + " 单三路差 " + d.lateDiff + "（R63 同事件点三路落账互证）" };
}
function hc84Alm(){
  var log = ALM56.log77 || [];
  var withMin = log.filter(function(e){ return e && isFinite(e.min); }).length;
  var itemsCount = Object.keys(ALM56.items || {}).reduce(function(a, k){ return a + (ALM56.items[k].count || 0); }, 0);
  var rate = log.length ? Math.round(withMin / log.length * 1000) / 10 : 100;
  var sg = supp81Agg();
  var bySrcSum = (sg.bySrc || []).reduce(function(a, x){ return a + x.n; }, 0);
  var shSum = (sg.shelvedBySrc || []).reduce(function(a, x){ return a + x.n; }, 0);
  var identOk = sg.identOk && bySrcSum === sg.suppressed && shSum === (sg.shelved || 0);   /* R86：治理恒等扩三路后同步复核搁置逐源合计 */
  var pass = withMin === log.length && identOk;
  return { id: "alm", name: "⑤ 报警日志完整", pass: pass,
           data: { logLen: log.length, withMin: withMin, rate: rate, itemsCount: itemsCount,
                   attempts: sg.attempts, passed: sg.passed, suppressed: sg.suppressed, shelved: sg.shelved || 0, identOk: identOk },
           text: "逐次触发日志 " + log.length + " 条 · 带触发时刻 " + withMin + " 条（落账率 " + rate + "%）· 在册累计通过触发 " + itemsCount + " 次" + (itemsCount > log.length ? "（差额 " + (itemsCount - log.length) + " 次 = R77 逐次落账启用前的历史聚合计数与日志滚动截断、无逐次时刻不回溯伪造）" : "") + "\nR81/R86 治理恒等：尝试 " + sg.attempts + " = 通过 " + sg.passed + " + 被抑制 " + sg.suppressed + " + 搁置中 " + (sg.shelved || 0) + "（" + (identOk ? "成立 · 逐源合计 " + bySrcSum + " 一致" : "不成立 ✘ · 逐源合计 " + bySrcSum) + " · 抑制当前" + (sg.enabled ? "开" : "关") + "）" };
}
function hc84Save(){
  var env = saveBuildEnvelope();
  var back = JSON.parse(JSON.stringify(env));
  var err = saveValidate(back);
  var f0 = Object.keys(env.payload).length, f1 = Object.keys(back.payload).length;
  var keys = { simMin: back.payload.S.simMin === env.payload.S.simMin,
               finished: back.payload.S.finished === env.payload.S.finished,
               slots: (back.payload.slots || []).length === (env.payload.slots || []).length,
               traceRecs: ((back.payload.trace || {}).records || []).length === ((env.payload.trace || {}).records || []).length,
               checksum: back.checksum === env.checksum };
  var keyOk = Object.keys(keys).every(function(k){ return keys[k]; });
  var pass = !err && f0 === f1 && keyOk;
  return { id: "save", name: "⑥ 存档格式健全", pass: pass,
           data: { fields: f1, fieldsExpect: f0, validateErr: err, keys: keys },
           text: "FSIM_SAVE v" + env.version + " 内存信封 → JSON 序列化 → 重解析往返：顶层字段 " + f1 + "/" + f0 + " · saveValidate " + (err ? "拒绝 ✘ " + err : "通过（格式标识 / 版本 / 校验和 / 结构全口径）") + " · 关键值（simMin / 累计成品 / 货位数 / 谱系条数 / 校验和）" + (keyOk ? "全一致" : "不一致 ✘ " + Object.keys(keys).filter(function(k){ return !keys[k]; }).join("、")) };
}
function hc84Chain(){
  var key = S.simMin + "|" + ho82Fp();
  if(HC84.chainCache && HC84.chainCache.key === key) return HC84.chainCache.item;
  var chain = window.__r83Check();
  var names = Object.keys(chain).filter(function(k){ return /^r\d+assert$/.test(k); });
  var bad = names.filter(function(k){ return !(chain[k] && chain[k].ok === true); });
  var item = { id: "chain", name: "⑦ 断言链总状态", pass: bad.length === 0,
               data: { total: names.length, bad: bad },
               text: "断言链 r36–r83 聚合 " + names.length + " 键（__r83Check 全量回归包）：" + (bad.length ? "异常 " + bad.length + " 键 ✘ " + bad.join("、") : "全真") + "（本轮 r84assert 不自含、防自引用递归；同状态复检走缓存）" };
  HC84.chainCache = { key: key, item: item };
  return item;
}
function hc84Build(){
  var defs = [["cons", hc84Cons], ["ledgers", hc84Ledgers], ["trace", hc84Trace], ["ord", hc84Ord], ["alm", hc84Alm], ["save", hc84Save], ["chain", hc84Chain]];
  var items = defs.map(function(df){
    try { return df[1](); }
    catch(e){ return { id: df[0], name: df[0], pass: false, data: { error: String((e && e.message) || e) }, text: "自检执行异常 ✘ " + ((e && e.message) || e) }; }
  });
  var passN = items.filter(function(i){ return i.pass; }).length;
  var d = { atMin: Math.round(S.simMin * 100) / 100, items: items, passN: passN, allOk: passN === items.length };
  HC84.last = d;
  return d;
}
var __hc84Sig = "";
function renderHc84(){
  var sumEl = document.getElementById("hc84Summary"); if(!sumEl) return;
  var d = HC84.last;
  var sig = d ? [d.atMin, d.passN, d.allOk ? 1 : 0].join("|") : "none";
  if(sig === __hc84Sig) return; __hc84Sig = sig;
  if(!d) return;   /* 未运行时保留 HTML 占位文案 */
  sumEl.textContent = "最近运行：" + fmtSimClock(d.atMin) + " · " + d.passN + " / 7 项通过" + (d.allOk ? " · 全部通过 ✅" : " · 异常项：" + d.items.filter(function(i){ return !i.pass; }).map(function(i){ return i.name; }).join("、"));
  d.items.forEach(function(it, ix){
    var el = document.getElementById("hc84C" + (ix + 1)); if(!el) return;
    el.textContent = (it.pass ? "✅ 通过" : "✘ 异常") + " · " + it.text;
  });
}
function hc84Run(manual){
  var d = hc84Build();
  __hc84Sig = ""; renderHc84();
  if(manual) log("🩺 数据体检（R84）：" + d.passN + "/7 项通过" + (d.allOk ? "——七项全绿（守恒 / 五本账 / 谱系 / 订单 / 报警 / 存档 / 断言链）。" : "——异常项：" + d.items.filter(function(i){ return !i.pass; }).map(function(i){ return i.name; }).join("、") + "，明细见抽屉「数据体检」节。"), d.allOk ? "good" : "bad");
  return d;
}
document.addEventListener("click", function(ev){
  if(ev.target && ev.target.id === "hc84RunBtn") hc84Run(true);
});
window.__r84 = function(){
  var d = HC84.last;
  return { cfg: CONFIG.r84, last: d ? { atMin: d.atMin, passN: d.passN, allOk: d.allOk,
             items: d.items.map(function(i){ return { id: i.id, name: i.name, pass: i.pass, data: i.data }; }) } : null };
};
window.__r84Probe = {
  /* A 项探针（健康）：预热后取指纹 → 正式运行 → 七项逐项与外部独立
   * 重算（探针自遍历原始台账 / 常驻函数直读，不走 hc84* 汇算）同状态
   * 对齐差 = 0 → 指纹纯 → DOM 结论行与汇算同源。 */
  healthRun84: function(){
    hc84Build();   /* 预热：常驻自检与断言链缓存就位（与各轮探针预热纪律同） */
    var fp0 = ho82Fp();
    var d = hc84Run(false);
    var pure = ho82Fp() === fp0;
    var wh = window.__whCheck();
    var fineExt = hc84R2(totalFine() - (ORD63.settled || []).reduce(function(a, r){ return a + (r.fine || 0); }, 0));
    var ta = traceAudit34();
    var fcN = 0; Object.keys(FC55.days).forEach(function(k){ fcN += FC55.days[k].n || 0; });
    var log = ALM56.log77 || [];
    var sg = supp81Agg();
    var env = saveBuildEnvelope(); var back = JSON.parse(JSON.stringify(env));
    var chain = window.__r83Check();
    var names = Object.keys(chain).filter(function(k){ return /^r\d+assert$/.test(k); });
    var chainBad = names.filter(function(k){ return !(chain[k] && chain[k].ok === true); });
    var byId = {}; d.items.forEach(function(i){ byId[i.id] = i; });
    var align = {
      cons: byId.cons.data.resid === (wh.stock - wh.expected) && byId.cons.pass === wh.ok,
      fine: Math.abs(byId.ledgers.data.rows[0].resid - Math.abs(fineExt)) <= 1e-9,
      trace: byId.trace.pass === ta.ok,
      ord: byId.ord.data.arrDiff === (SAT.arrivals.length - fcN) && byId.ord.data.setDiff === ((ORD63.settled || []).length - ORDERS_DONE),
      alm: byId.alm.data.withMin === log.filter(function(e){ return e && isFinite(e.min); }).length
           && byId.alm.data.identOk === (sg.attempts === sg.passed + sg.suppressed + (sg.shelved || 0)),
      save: byId.save.pass === (saveValidate(back) === null && Object.keys(back.payload).length === Object.keys(env.payload).length),
      chain: byId.chain.data.total === names.length && byId.chain.data.bad.length === chainBad.length
    };
    var alignOk = Object.keys(align).every(function(k){ return align[k]; });
    var sumEl = document.getElementById("hc84Summary");
    var domOk = !!sumEl && sumEl.textContent.indexOf(d.passN + " / 7") >= 0;
    return { passN: d.passN, allOk: d.allOk, align: align, alignOk: alignOk, pure: pure, domOk: domOk,
             items: d.items.map(function(i){ return { id: i.id, pass: i.pass }; }),
             lazy: { active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("hc84") >= 0 },
             ok: d.allOk && alignOk && pure && domOk && LAZY59.active && CONFIG.r59.lazySections59.indexOf("hc84") >= 0 };
  },
  /* A 项探针（篡改）：沿 R80 既有路径——导出信封 → 改 payload.ledger
   * 一处台账值（罚金 +12,345）→ saveChecksum 重算 → saveValidate 过验
   * → saveRestore 真实恢复路径导入 → 体检必须只有 ② 五本账的罚金账
   * 转红且残差恰 12,345、其余六项保持绿；毕后以原信封恢复、复检全绿。 */
  mutRun84: function(){
    var env0 = saveBuildEnvelope();
    var mut = JSON.parse(JSON.stringify(env0));
    var pid = PRODUCTS[0].id;
    mut.payload.ledger[pid].fine = (mut.payload.ledger[pid].fine || 0) + 12345;
    mut.checksum = saveChecksum(saveStringify(mut.payload));
    var vErr = saveValidate(mut);
    saveRestore(mut.payload);
    var d1 = hc84Build();
    var byId = {}; d1.items.forEach(function(i){ byId[i.id] = i; });
    var fineRow = byId.ledgers.data.rows[0];
    var othersGreen = d1.items.every(function(i){ return i.id === "ledgers" ? true : i.pass; });
    var ledOnlyFine = byId.ledgers.pass === false && fineRow.pass === false
                   && Math.abs(fineRow.resid - 12345) <= CONFIG.r84.tol
                   && byId.ledgers.data.rows.slice(1).every(function(r){ return r.pass; });
    saveRestore(env0.payload);
    var d2 = hc84Build();
    __hc84Sig = ""; renderHc84();
    return { vErr: vErr, tamperedPassN: d1.passN, fineResid: fineRow.resid, ledOnlyFine: ledOnlyFine,
             othersGreen: othersGreen, restoredAllOk: d2.allOk, restoredPassN: d2.passN,
             ok: vErr === null && ledOnlyFine && othersGreen && d2.allOk };
  }
};
window.__r84Check = function(){
  var c83 = window.__r83Check();
  var out = {}; Object.keys(c83).forEach(function(k){ out[k] = c83[k]; });
  var d = hc84Build();
  var fpA = ho82Fp(); hc84Build(); var pureOk = ho82Fp() === fpA;
  out.r84 = window.__r84();
  out.r84assert = {
    configOk: !!(CONFIG.r84 && CONFIG.r84.tol > 0 && CONFIG.r84.bottleTol > 0 && CONFIG.r84.chainKeys === 45),
    panelOk: !!document.getElementById("hc84Out") && !!document.getElementById("hc84RunBtn") && !!document.getElementById("hc84Summary"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("hc84") >= 0,
    itemsOk: d.items.length === 7 && d.items.every(function(i){ return !!i.id && !!i.name && typeof i.pass === "boolean" && typeof i.text === "string" && i.text.length > 0; }),
    chainOk: d.items[6].data.total === CONFIG.r84.chainKeys,
    healthyOk: d.allOk === true,
    pureOk: pureOk,
    whOk: window.__whCheck().ok
  };
  out.r84assert.ok = out.r84assert.configOk && out.r84assert.panelOk && out.r84assert.lazyListedOk && out.r84assert.itemsOk
                  && out.r84assert.chainOk && out.r84assert.healthyOk && out.r84assert.pureOk && out.r84assert.whOk;
  return out;
};

