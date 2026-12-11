"use strict";
/* ================= R80 · 七日现金流展望（司库口径 · 只读推演既有台账） =================
 * 口径见 CONFIG.r80 头注与抽屉现金节小注：起点 = cashBalance29() 既有派生
 * 余额；逐日 7 个滚动 24 小时桶（桶 d = [now+(d−1)·1440, now+d·1440)）；
 * 五分项各自标注来源、贷款分项逐笔与 CASH.loans 台账计划同源（本金余额 +
 * 读数时已计提应付利息 + dueMin 原值，不估算）。汇算 cf80Agg 纯只读零副
 * 作用（探针指纹自证）；无新增落账、无新增存档字段；计时走仿真分钟
 * （总表第 78 项）。整节推演值、非实测/非承诺。 */
function cf80R2(x){ return Math.round(x * 100) / 100; }
function cf80BucketOf(t, now){ if(t <= now) return 1; var d = Math.floor((t - now) / 1440) + 1; return Math.max(1, Math.min(CONFIG.r80.horizonDays, d)); }
function cf80Agg(){
  var C = CONFIG.r80, now = S.simMin, H = C.horizonDays, winEnd = now + H * 1440;
  var startBal = cf80R2(cashBalance29());
  var floor = CONFIG.r29.cashFloor;
  /* ① 流入：FIFO + nominalCapPerMin 排时（R48 推演同式）——全队列推进游标，
   * 只有 dueMin ≤ 窗口末的人口单计收入；预计瓶数 = 窗口内可完成部分。 */
  var work = [];
  var rem0 = Math.max(0, S.orderTarget - S.orderDone);
  if(rem0 > 0) work.push({ pid: product.id, qty: rem0, dueMin: (S.orderDueMin ? S.orderDueMin : null), src: "当前单" });
  ORDERQ.forEach(function(q){ work.push({ pid: q.pid, qty: q.target, dueMin: (q.dueMin != null ? q.dueMin : null), src: "队列单" }); });
  var inflowByDay = [], inflowOrders = [];
  for(var i0 = 0; i0 < H; i0++) inflowByDay.push(0);
  var cursor = now;
  work.forEach(function(w){
    var p = prodById(w.pid) || product;
    var rate = Math.max(1, nominalCapPerMin(p));
    var need = w.qty / rate, start = cursor, finish = start + need;
    cursor = finish;
    if(w.dueMin == null || w.dueMin > winEnd) return;
    var bottles = finish <= winEnd ? w.qty : Math.max(0, Math.min(w.qty, (winEnd - start) * rate));
    var revenue = bottles * p.price;
    var bucket = cf80BucketOf(Math.min(finish, winEnd), now);
    inflowByDay[bucket - 1] += revenue;
    inflowOrders.push({ pid: w.pid, src: w.src, qty: w.qty, dueMin: cf80R2(w.dueMin), finishMin: cf80R2(finish),
                        bottles: Math.round(bottles), ratio: w.qty > 0 ? Math.round((bottles / w.qty) * 10000) / 10000 : 0,
                        revenue: cf80R2(revenue), bucket: bucket });
  });
  /* ② 采购 / ⑤ 罚金：近 lookbackDays 日（simMin 日界）台账日均 */
  var dayIdxNow = Math.floor(now / 1440), fromMin = (dayIdxNow - (C.lookbackDays - 1)) * 1440;
  var buyWin = 0; MARKET.buysLog.forEach(function(b){ if(b.t >= fromMin && b.t <= now) buyWin += b.spent || 0; });
  var buyDaily = buyWin / C.lookbackDays;
  var fineWin = 0; ORD63.settled.forEach(function(r){ if(r.t >= fromMin && r.t <= now) fineWin += r.fine || 0; });
  var fineDaily = fineWin / C.lookbackDays;
  /* ③ 人力：逐推演日 shiftSegments 逐段同式（accrueShiftLabor） */
  var laborByDay = [];
  for(var d0 = 0; d0 < H; d0++){
    var segs = shiftSegments(now + d0 * 1440, 1440), lab = 0;
    segs.forEach(function(sg){ lab += sg.minutes * sg.laborPerMin * staffLaborFactor(sg.key); });
    laborByDay.push(lab);
  }
  /* ④ 贷款：逐笔台账计划原值（本金 + 已计提应付利息、dueMin 同源、不估算） */
  var loanByDay = [], loanRows = [];
  for(var i1 = 0; i1 < H; i1++) loanByDay.push(0);
  CASH.loans.filter(loanActive29).forEach(function(l){
    var amount = cf80R2(l.principal + l.accrued);
    var inWin = l.dueMin <= winEnd;
    var bucket = inWin ? cf80BucketOf(l.dueMin, now) : null;
    if(bucket) loanByDay[bucket - 1] += amount;
    loanRows.push({ id: l.id, principal: cf80R2(l.principal), accrued: cf80R2(l.accrued), amount: amount,
                    dueMin: cf80R2(l.dueMin), status: l.status, inWindow: inWin, bucket: bucket });
  });
  /* 逐日余额线 + 最低点 + 破线判定（恒等由构造：endBal = 前日 endBal + 当日净额） */
  var days = [], bal = startBal, minBal = null, minDay = 0;
  for(var d1 = 0; d1 < H; d1++){
    var inflow = inflowByDay[d1], buy = buyDaily, labor = laborByDay[d1], loan = loanByDay[d1], fine = fineDaily;
    var net = inflow - buy - labor - loan - fine;
    bal = cf80R2(bal + net);
    days.push({ d: d1 + 1, startMin: cf80R2(now + d1 * 1440), endMin: cf80R2(now + (d1 + 1) * 1440),
                inflow: cf80R2(inflow), buy: cf80R2(buy), labor: cf80R2(labor), loan: cf80R2(loan), fine: cf80R2(fine),
                net: cf80R2(net), endBal: bal });
    if(minBal === null || bal < minBal){ minBal = bal; minDay = d1 + 1; }
  }
  var breachDays = days.filter(function(x){ return x.endBal < floor; }).map(function(x){ return x.d; });
  var totIn = 0, totLoan = 0; days.forEach(function(x){ totIn += x.inflow; totLoan += x.loan; });
  return { now: cf80R2(now), startBal: startBal, floor: floor, horizonDays: H, lookbackDays: C.lookbackDays,
           fromMin: fromMin, winEnd: cf80R2(winEnd), days: days,
           inflowOrders: inflowOrders, inflowTotal: cf80R2(totIn),
           buyWindowTotal: cf80R2(buyWin), buyDaily: cf80R2(buyDaily),
           fineWindowTotal: cf80R2(fineWin), fineDaily: cf80R2(fineDaily),
           loanRows: loanRows, loanTotalInWindow: cf80R2(totLoan),
           minBal: minBal, minDay: minDay, breach: breachDays.length > 0, breachDays: breachDays,
           finalBal: days.length ? days[days.length - 1].endBal : startBal };
}
function cf80Fp(){
  return [S.finished, Math.round(S.simMin * 100) / 100, Math.round(cashBalance29() * 100) / 100,
          CASH.loans.length, Math.round(CASH.disbursed * 100) / 100, Math.round(CASH.repaidPrincipal * 100) / 100,
          MARKET.buysLog.length, ORD63.settled.length, ORDERQ.length,
          Math.round(S.orderTarget), Math.round(S.orderDone), Math.round(S.orderDueMin || 0)].join("|");
}
var __cf80Sig = "";
function renderCf80(){
  var elD = document.getElementById("cf80Daily"); if(!elD) return;
  var a = cf80Agg();
  var sig = [a.startBal, a.inflowTotal, a.buyDaily, a.fineDaily, a.loanTotalInWindow, a.minBal, a.minDay,
             a.inflowOrders.length, a.loanRows.length, Math.floor(S.simMin / 60)].join("|");
  if(sig === __cf80Sig) return; __cf80Sig = sig;
  var elT = document.getElementById("cf80Detail"), elW = document.getElementById("cf80Warn");
  function mny(x){ return (x < 0 ? "−¥" : "¥") + fmt(Math.round(Math.abs(x))); }
  function mny2(x){ return (x < 0 ? "−¥" : "¥") + (Math.round(Math.abs(x) * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  var lines = ["起点（当前现金余额 · 现金账既有派生读数）： " + mny2(a.startBal) + " —— 以下为推演值，非实测/非承诺"];
  function mnyOut(x){ return "−¥" + fmt(Math.round(Math.abs(x))); }
  a.days.forEach(function(x){
    lines.push("第 " + x.d + " 日（" + fmtSimClock(x.startMin) + " 起 24 小时）：流入 " + mny(x.inflow) + " · 采购 " + mnyOut(x.buy) + " · 人力 " + mnyOut(x.labor) + " · 贷款 " + mnyOut(x.loan) + " · 罚金 " + mnyOut(x.fine) + " → 日末余额 " + mny2(x.endBal));
  });
  elD.textContent = lines.join("\n");
  if(elT){
    var tl = [];
    tl.push("① 流入·预计结算收入 " + mny2(a.inflowTotal) + "（来源：订单台账——当前单剩余 + 队列单中交期 ≤ 窗口末的 " + a.inflowOrders.length + " 单；口径：沿 R48 推演同式 FIFO × nominalCapPerMin 折算完成比例 × 产品标价，未扣促销让利与迟交罚金）");
    a.inflowOrders.forEach(function(o){
      tl.push("　· " + o.src + "「" + prodNameOf(o.pid) + "」" + fmt(o.qty) + " 瓶 · 交期 " + fmtSimClock(o.dueMin) + " · 预计完成比例 " + (o.ratio * 100).toFixed(1) + "%（" + fmt(o.bottles) + " 瓶）· 收入 " + mny2(o.revenue) + " 计入第 " + o.bucket + " 日");
    });
    if(!a.inflowOrders.length) tl.push("　· 窗口内无到期订单（当前单/队列单交期均在窗口外或暂无订单），流入如实为 0。");
    tl.push("② 流出·采购 " + mny2(a.buyDaily) + "/日（来源：采购台账 buysLog 近 " + a.lookbackDays + " 日成交额合计 " + mny2(a.buyWindowTotal) + " ÷ " + a.lookbackDays + " 日均、逐日平摊；窗口内无采购落账时如实为 0）");
    tl.push("③ 流出·人力 逐日按排班工时账同式（来源：shiftSegments 逐段 minutes × laborPerMin × 排班系数，与 accrueShiftLabor 同式；各日金额见余额线分项）");
    if(a.loanRows.length){
      tl.push("④ 流出·贷款还本付息 窗口内合计 " + mny2(a.loanTotalInWindow) + "（来源：贷款台账逐笔还款计划原值——本金余额 + 读数时已计提应付利息、到期日逐笔同源，不估算到期前新增计提）");
      a.loanRows.forEach(function(l){
        tl.push("　· 第 " + l.id + " 笔（" + (l.status === "overdue" ? "已逾期" : "未到期") + "）：本金 " + mny2(l.principal) + " + 应付利息 " + mny2(l.accrued) + " = " + mny2(l.amount) + " · 到期 " + fmtSimClock(l.dueMin) + (l.inWindow ? " · 计入第 " + l.bucket + " 日" : " · 到期在窗口外、本展望不计"));
      });
    } else {
      tl.push("④ 流出·贷款还本付息 0（无未偿贷款——贷款台账当前无进行中/逾期笔，本行如实为 0）");
    }
    tl.push("⑤ 流出·罚金 " + mny2(a.fineDaily) + "/日（来源：结算罚金台账 ORD63.settled 近 " + a.lookbackDays + " 日罚金合计 " + mny2(a.fineWindowTotal) + " ÷ " + a.lookbackDays + " 日均、逐日平摊；窗口内无罚金落账时如实为 0）");
    tl.push("范围声明：展望仅含以上五分项，未含能耗 / 备件 / 固定费 / 投资等其他收支，余额线为五分项口径的推演走势。");
    elT.textContent = tl.join("\n");
  }
  if(elW){
    elW.textContent = a.breach
      ? "⚠ 预警（推演）：窗口内最低点 = 第 " + a.minDay + " 日日末 " + mny2(a.minBal) + "，且第 " + a.breachDays.join("、") + " 日日末余额跌破现金下限 " + mny2(a.floor) + "（既有授信下限口径）——请提前安排回款/融资/控支。此为推演值，非实测/非承诺。"
      : "窗口内最低点 = 第 " + a.minDay + " 日日末 " + mny2(a.minBal) + "，未跌破现金下限 " + mny2(a.floor) + "（既有授信下限口径）。此为推演值，非实测/非承诺。";
    elW.style.color = a.breach ? "var(--red)" : "";
  }
}
window.__r80 = function(){
  return { cfg: CONFIG.r80, fc: cf80Agg() };
};
window.__r80Probe = {
  /* A 项探针：五分项各自与源台账/源公式独立重算差 = 0——
   * ① 流入：探针自带 FIFO 排时实现（自遍历当前单剩余 + ORDERQ 原始队列、
   * nominalCapPerMin/产品标价直读，不走 cf80Agg 内部）；② 采购：自遍历
   * MARKET.buysLog 原始逐笔按日界窗求和 ÷ 回看天数；③ 人力：自遍历
   * shiftInfoAt 按班次段边界逐段求和（不走 shiftSegments/cf80Agg）；
   * ④ 贷款（硬断言）：逐笔与 CASH.loans 原始台账比对——笔数、本金、已计提
   * 利息、应还金额、到期日 dueMin 全对，窗口内合计与逐日线贷款列求和一致；
   * ⑤ 罚金：自遍历 ORD63.settled 原始台账同窗求和 ÷ 回看天数。
   * 另验：逐日余额恒等（日末 = 期初 + 分项累计、逐日递推）差 = 0；最低点
   * 与逐日线人工核对一致（探针自扫 days 取 argmin）；无贷款时贷款行 = 0；
   * 指纹 pure（汇算+渲染前后状态指纹不变）+ DOM 同源（明细含推演标注、
   * 无贷款时含「无未偿贷款」）。 */
  cfRun80: function(){
    var C = CONFIG.r80, now = S.simMin, H = C.horizonDays, winEnd = now + H * 1440;
    var agg = cf80Agg();
    function r2(x){ return Math.round(x * 100) / 100; }
    /* ① 独立 FIFO */
    var work = [];
    var rem0 = Math.max(0, S.orderTarget - S.orderDone);
    if(rem0 > 0) work.push({ pid: product.id, qty: rem0, dueMin: (S.orderDueMin ? S.orderDueMin : null) });
    ORDERQ.forEach(function(q){ work.push({ pid: q.pid, qty: q.target, dueMin: (q.dueMin != null ? q.dueMin : null) }); });
    var indInByDay = []; for(var i = 0; i < H; i++) indInByDay.push(0);
    var cur = now, indOrders = 0, indInTot = 0;
    work.forEach(function(w){
      var p = null; PRODUCTS.forEach(function(x){ if(x.id === w.pid) p = x; }); if(!p) p = product;
      var rate = Math.max(1, nominalCapPerMin(p));
      var need = w.qty / rate, st = cur, fin = st + need; cur = fin;
      if(w.dueMin == null || w.dueMin > winEnd) return;
      var bot = fin <= winEnd ? w.qty : Math.max(0, Math.min(w.qty, (winEnd - st) * rate));
      var rev = bot * p.price, bk = fin <= now ? 1 : Math.max(1, Math.min(H, Math.floor((Math.min(fin, winEnd) - now) / 1440) + 1));
      if(fin > now && Math.min(fin, winEnd) <= now) bk = 1;
      indInByDay[bk - 1] += rev; indOrders++; indInTot += rev;
    });
    var inDiff = 0; for(var d = 0; d < H; d++) inDiff = Math.max(inDiff, Math.abs(r2(indInByDay[d]) - agg.days[d].inflow));
    inDiff = Math.max(inDiff, Math.abs(r2(indInTot) - agg.inflowTotal), Math.abs(indOrders - agg.inflowOrders.length));
    /* ② 采购独立重算 */
    var dayIdxNow = Math.floor(now / 1440), fromMin = (dayIdxNow - (C.lookbackDays - 1)) * 1440;
    var buySum = 0; for(var bi = 0; bi < MARKET.buysLog.length; bi++){ var b = MARKET.buysLog[bi]; if(b.t >= fromMin && b.t <= now) buySum += b.spent || 0; }
    var buyDiff = Math.max(Math.abs(r2(buySum) - agg.buyWindowTotal), Math.abs(r2(buySum / C.lookbackDays) - agg.buyDaily));
    /* ③ 人力独立重算：按班次边界逐段（shiftInfoAt 直读、手工分段） */
    var labDiff = 0;
    for(var ld = 0; ld < H; ld++){
      var t = now + ld * 1440, left = 1440, tot = 0, guard = 0;
      while(left > 1e-9 && guard++ < 8){ var inf = shiftInfoAt(t); var take = Math.min(left, Math.max(1e-9, inf.remain)); tot += take * inf.laborPerMin * staffLaborFactor(inf.key); left -= take; t += take; }
      labDiff = Math.max(labDiff, Math.abs(r2(tot) - agg.days[ld].labor));
    }
    /* ④ 贷款逐笔硬断言 */
    var act = CASH.loans.filter(function(l){ return l.status === "active" || l.status === "overdue"; });
    var loanDiff = Math.abs(act.length - agg.loanRows.length), loanSumWin = 0;
    act.forEach(function(l){
      var row = null; agg.loanRows.forEach(function(r){ if(r.id === l.id) row = r; });
      if(!row){ loanDiff = 999; return; }
      loanDiff = Math.max(loanDiff, Math.abs(row.principal - r2(l.principal)), Math.abs(row.accrued - r2(l.accrued)),
                          Math.abs(row.amount - r2(l.principal + l.accrued)), Math.abs(row.dueMin - r2(l.dueMin)));
      if(l.dueMin <= winEnd) loanSumWin += r2(l.principal + l.accrued);
    });
    var loanDaySum = 0; agg.days.forEach(function(x){ loanDaySum += x.loan; });
    loanDiff = Math.max(loanDiff, Math.abs(r2(loanSumWin) - agg.loanTotalInWindow), Math.abs(r2(loanDaySum) - agg.loanTotalInWindow));
    var noLoanOk = act.length > 0 ? true : (agg.loanTotalInWindow === 0 && agg.loanRows.length === 0);
    /* ⑤ 罚金独立重算 */
    var fineSum = 0; for(var fi = 0; fi < ORD63.settled.length; fi++){ var r0 = ORD63.settled[fi]; if(r0.t >= fromMin && r0.t <= now) fineSum += r0.fine || 0; }
    var fineDiff = Math.max(Math.abs(r2(fineSum) - agg.fineWindowTotal), Math.abs(r2(fineSum / C.lookbackDays) - agg.fineDaily));
    /* 余额恒等 + 最低点核对 */
    var identDiff = 0, run = agg.startBal;
    agg.days.forEach(function(x){
      var net = r2(x.inflow - x.buy - x.labor - x.loan - x.fine);
      identDiff = Math.max(identDiff, Math.abs(net - x.net), Math.abs(r2(run + net) - x.endBal));
      run = x.endBal;
    });
    identDiff = Math.max(identDiff, Math.abs(run - agg.finalBal));
    var mn = null, mnD = 0; agg.days.forEach(function(x){ if(mn === null || x.endBal < mn){ mn = x.endBal; mnD = x.d; } });
    var minOk = (mn === agg.minBal && mnD === agg.minDay);
    var breachOk = agg.breach === agg.days.some(function(x){ return x.endBal < agg.floor; });
    /* 指纹 pure + DOM */
    var fpA = cf80Fp(); cf80Agg(); var fpB = cf80Fp();
    __cf80Sig = ""; renderCf80();
    var pure = (fpA === fpB) && (cf80Fp() === fpA);
    var elD = document.getElementById("cf80Daily"), elT = document.getElementById("cf80Detail"), elW = document.getElementById("cf80Warn");
    var domOk = !!elD && !!elT && !!elW && elD.textContent.indexOf("推演值") >= 0 && elT.textContent.indexOf("贷款台账") >= 0
      && (act.length > 0 || elT.textContent.indexOf("无未偿贷款") >= 0)
      && elW.textContent.indexOf("最低点") >= 0;
    var maxDiff = Math.max(inDiff, buyDiff, labDiff, loanDiff, fineDiff);
    var ok = maxDiff < 0.011 && identDiff < 0.011 && minOk && breachOk && noLoanOk && pure && domOk;
    return { inflowDiff: inDiff, buyDiff: buyDiff, laborDiff: labDiff, loanDiff: loanDiff, fineDiff: fineDiff,
             maxDiff: maxDiff, identDiff: identDiff, minOk: minOk, breachOk: breachOk, noLoanOk: noLoanOk,
             pure: pure, domOk: domOk,
             sample: { startBal: agg.startBal, inflowTotal: agg.inflowTotal, orders: agg.inflowOrders.length,
                       buyDaily: agg.buyDaily, fineDaily: agg.fineDaily, loans: agg.loanRows.length,
                       loanTotalInWindow: agg.loanTotalInWindow, minBal: agg.minBal, minDay: agg.minDay, breach: agg.breach },
             ok: ok };
  }
};
window.__r80Check = function(){
  var c79 = window.__r79Check();
  var out = {}; Object.keys(c79).forEach(function(k){ out[k] = c79[k]; });
  var a = cf80Agg();
  var fpA = cf80Fp(); cf80Agg(); var pureOk = cf80Fp() === fpA;
  var identDiff = 0, run = a.startBal;
  a.days.forEach(function(x){ var net = cf80R2(x.inflow - x.buy - x.labor - x.loan - x.fine); identDiff = Math.max(identDiff, Math.abs(net - x.net), Math.abs(cf80R2(run + net) - x.endBal)); run = x.endBal; });
  var loanOk = (function(){
    var act = CASH.loans.filter(loanActive29);
    if(act.length !== a.loanRows.length) return false;
    return act.every(function(l){
      var row = null; a.loanRows.forEach(function(r){ if(r.id === l.id) row = r; });
      return !!row && Math.abs(row.amount - cf80R2(l.principal + l.accrued)) < 0.011 && Math.abs(row.dueMin - cf80R2(l.dueMin)) < 0.011;
    });
  })();
  var mn = null, mnD = 0; a.days.forEach(function(x){ if(mn === null || x.endBal < mn){ mn = x.endBal; mnD = x.d; } });
  out.r80 = window.__r80();
  out.r80assert = {
    configOk: !!(CONFIG.r80 && CONFIG.r80.horizonDays === 7 && CONFIG.r80.lookbackDays === 7),
    panelOk: !!document.getElementById("cf80Daily") && !!document.getElementById("cf80Detail") && !!document.getElementById("cf80Warn"),
    identOk: identDiff < 0.011 && a.days.length === CONFIG.r80.horizonDays,
    loanOk: loanOk,
    minOk: mn === a.minBal && mnD === a.minDay && a.breach === a.days.some(function(x){ return x.endBal < a.floor; }),
    pureOk: pureOk,
    whOk: window.__whCheck().ok
  };
  out.r80assert.ok = out.r80assert.configOk && out.r80assert.panelOk && out.r80assert.identOk && out.r80assert.loanOk && out.r80assert.minOk && out.r80assert.pureOk && out.r80assert.whOk;
  return out;
};

