"use strict";
/* ================= R29 · 现金流与贷款（CASH）+ 季节性需求（SEASON29） =================
 * 【现金账 = 汇总层，余额派生】cashBalance29() = 期初现金 + totalProfit()（全台账
 * 利润：收入/变动成本/公用/固定（含人工与固定费率）/换型/罚金/备件/采购全在内，
 * 促销让利已在收入净额中）+ 净借款（放款 − 已还本金）+ 应付未付利息。利息计提
 * 进当前产品 fixedCost（成本台账）使利润即时反映，但现金尚未流出，故派生式把
 * 应付利息加回；还款时本息同减、派生余额同额下降——恒等式由构造保证，探针以
 * dayrepDelta 的独立快照路径验「区间现金变动 = 区间利润 + 净借款变动 + 应付
 * 利息变动」（0 差）。各台账口径一分未动。
 * 【贷款】takeLoan29（确认弹窗后到账）→ stepCash29 在 step 内按仿真分钟计提
 * （本金 × 年化 ÷ 365 × 天数，逾期 ×overdueRateMult）→ 到期/逾期每步
 * attemptRepay29：可用额 = 余额 − cashFloor，先息后本；不足转 overdue（告警
 * 中心 bad 级 + 禁新贷），有可用现金即优先补还。自动还款绝不把余额压过
 * cashFloor——这是「不凭空扣成负无下限」的下限与处置，写明在此与 UI。
 * 【季节】seasonInfo29(simMin) 纯派生：日序 = floor(simMin/1440)，年内日对
 * yearDays 取模，需求/价格因子 = 1 + amp·cos(2π(doy − peakDoy)/yearDays)。
 * 接入点三处：satArrivalInterval（间隔 ÷ 需求因子）、satTickArrivals 规模
 * （× 需求因子）、stepMarket 均值回归目标（1 → 价格因子）。每单生成时把四路
 * 因子（满意度/促销/爆单/季节）记进 SEASON29.last*Factors 供抽屉与读数口拆查。 */
var CASH = { loans: [], nextId: 1, disbursed: 0, repaidPrincipal: 0, interestPaid: 0, interestExpensed: 0 };
var SEASON29 = { lastIntervalFactors: null, lastSizeFactors: null, lastArrival: null };
var LOANSEL29 = { tier: 1 };
function seasonInfo29(simMin){
  var C = CONFIG.r29.season;
  var dayIdx = Math.floor(simMin / 1440);
  var doy = ((dayIdx % C.yearDays) + C.yearDays) % C.yearDays;
  var ph = 2 * Math.PI * (doy - C.peakDoy) / C.yearDays;
  return { dayIdx: dayIdx, doy: doy,
           name: doy < 90 ? "春季" : doy < 180 ? "夏季" : doy < 270 ? "秋季" : "冬季",
           demand: 1 + C.demandAmp * Math.cos(ph), price: 1 + C.priceAmp * Math.cos(ph) };
}
function seasonPriceTarget29(){ return seasonInfo29(S.simMin).price; }
function loanActive29(l){ return l.status === "active" || l.status === "overdue"; }
function interestPayable29(){ return CASH.loans.reduce(function(a, l){ return a + (loanActive29(l) ? l.accrued : 0); }, 0); }
function outstandingPrincipal29(){ return CASH.loans.reduce(function(a, l){ return a + (loanActive29(l) ? l.principal : 0); }, 0); }
function cashBalance29(){ return CONFIG.r29.initialCash + totalProfit() + (CASH.disbursed - CASH.repaidPrincipal) + interestPayable29(); }
function cashAudit29(){
  return { balance: Math.round(cashBalance29() * 100) / 100, initial: CONFIG.r29.initialCash,
           profit: Math.round(totalProfit() * 100) / 100,
           netBorrowed: Math.round((CASH.disbursed - CASH.repaidPrincipal) * 100) / 100,
           interestPayable: Math.round(interestPayable29() * 100) / 100,
           interestExpensed: Math.round(CASH.interestExpensed * 100) / 100,
           interestPaid: Math.round(CASH.interestPaid * 100) / 100,
           outstanding: Math.round(outstandingPrincipal29() * 100) / 100,
           floor: CONFIG.r29.cashFloor,
           loans: CASH.loans.map(function(l){ return { id: l.id, principal0: l.principal0, principal: Math.round(l.principal * 100) / 100,
             accrued: Math.round(l.accrued * 100) / 100, annualRate: l.annualRate, days: l.days, status: l.status,
             dueInMin: Math.round(l.dueMin - S.simMin) }; }) };
}
function takeLoan29(tierIdx){
  var C = CONFIG.r29, t = C.loanTiers[tierIdx];
  if(!t) return false;
  var act = CASH.loans.filter(loanActive29);
  if(act.some(function(l){ return l.status === "overdue"; })){ log("🏦 贷款被拒：有逾期贷款未清偿——先补还逾期（有可用现金会自动优先补还），再谈新贷。", "bad"); return false; }
  if(act.length >= C.maxLoans){ log("🏦 贷款被拒：未偿笔数已达上限 " + C.maxLoans + " 笔，先还清一笔再借。", "bad"); return false; }
  var loan = { id: CASH.nextId++, principal0: t.principal, principal: t.principal, annualRate: t.annualRate, days: t.days,
               startMin: S.simMin, dueMin: S.simMin + t.days * 1440, accrued: 0, status: "active" };
  CASH.loans.push(loan); CASH.disbursed += t.principal;
  log("🏦 贷款到账：第 " + loan.id + " 笔 ¥" + fmt(t.principal) + "（期限 " + t.days + " 仿真日 · 年化 " + (t.annualRate * 100).toFixed(1) + "% · 到期 " + fmtSimClock(loan.dueMin) + "）——现金余额 " + fmtMoney(cashBalance29()) + "。利息按仿真日计提进成本台账，到期自动还款（先息后本）。", "good");
  renderKpis();
  return true;
}
function attemptRepay29(loan){
  var C = CONFIG.r29;
  var due = loan.principal + loan.accrued;
  if(due <= 0.005){ loan.principal = 0; loan.accrued = 0; loan.status = "repaid"; return true; }
  var pay = Math.min(due, Math.max(cashBalance29() - C.cashFloor, 0));
  if(pay > 0.005){
    var payI = Math.min(pay, loan.accrued); loan.accrued -= payI; CASH.interestPaid += payI;
    var payP = pay - payI; loan.principal -= payP; CASH.repaidPrincipal += payP;
    due = loan.principal + loan.accrued;
  }
  if(due <= 0.005){
    loan.principal = 0; loan.accrued = 0; loan.status = "repaid";
    log("🏦 贷款结清：第 " + loan.id + " 笔本息还清（利息实付累计 " + fmtMoney(CASH.interestPaid) + "），现金余额 " + fmtMoney(cashBalance29()) + "。", "good");
    return true;
  }
  if(loan.status !== "overdue"){
    loan.status = "overdue";
    log("🏦⚠ 贷款逾期：第 " + loan.id + " 笔到期应还 " + fmtMoney(due) + "，但全额还款会把现金压过授信下限 " + fmtMoney(C.cashFloor) + "——已按可用额先息后本部分偿还，余款转逾期（利率 ×" + C.overdueRateMult + " 继续计提、期间禁新贷），后续每步有可用现金即优先补还，不会凭空扣成负无下限。", "bad");
  }
  return false;
}
function stepCash29(dtMin){
  if(!CASH.loans.length) return;
  var dayFrac = dtMin / 1440;
  CASH.loans.forEach(function(loan){
    if(!loanActive29(loan)) return;
    var rate = loan.annualRate * (loan.status === "overdue" ? CONFIG.r29.overdueRateMult : 1);
    var inc = loan.principal * rate / 365 * dayFrac;
    if(inc > 0){ loan.accrued += inc; CASH.interestExpensed += inc; S.fixedCost += inc; curL().fixedCost += inc; }
    if(loan.status === "overdue") attemptRepay29(loan);
    else if(S.simMin >= loan.dueMin) attemptRepay29(loan);
  });
}
function cashReset29(){
  CASH.loans = []; CASH.nextId = 1; CASH.disbursed = 0; CASH.repaidPrincipal = 0; CASH.interestPaid = 0; CASH.interestExpensed = 0;
  SEASON29.lastIntervalFactors = null; SEASON29.lastSizeFactors = null; SEASON29.lastArrival = null;
}
function renderR29(){
  var se = seasonInfo29(S.simMin);
  var so = $("seasonOut"); if(so) so.textContent = se.name + " · 年内第 " + (se.doy + 1) + " / " + CONFIG.r29.season.yearDays + " 天";
  var sf = $("seasonFactors"); if(sf) sf.textContent = "季节因子：需求 ×" + se.demand.toFixed(2) + "（客户单到达间隔 ÷此值、单规模 ×此值）· 价格回归目标 ×" + se.price.toFixed(2) + "（夏季旺季量价齐升、冬季回落；曲线参数 CONFIG.r29.season）。最近一单的四路因子明细（满意度/促销/爆单/季节）在数据抽屉「资金与现金流」区与 window.__r29().factors。";
  var bal = cashBalance29(), d = dayrepDelta();
  var co = $("cashOut"); if(co) co.textContent = fmtMoney(bal) + " · 未偿 " + fmtMoney(outstandingPrincipal29() + interestPayable29()) + (MIG36.line4Refund > 0 ? " · 含 R36 双线迁移退款 " + fmtMoney(MIG36.line4Refund) + "（旧档第 4 条线投资退回，已冲减成本台账）" : "");
  var cb = $("cashBal"); if(cb){ cb.textContent = fmtMoney(bal); cb.style.color = bal < 0 ? "var(--red)" : (bal < CONFIG.r29.cashWarnBelow ? "var(--amber)" : ""); }
  var cn = $("cashDayNet"); if(cn){ cn.textContent = fmtMoney(d.cashFlow || 0); cn.style.color = (d.cashFlow || 0) < 0 ? "var(--red)" : ""; }
  var ci = $("cashInterest"); if(ci) ci.textContent = fmtMoney(CASH.interestExpensed) + " / " + fmtMoney(CASH.interestPaid);
  var cd = $("cashDebt"); if(cd) cd.textContent = fmtMoney(outstandingPrincipal29()) + " + " + fmtMoney(interestPayable29());
  var cl = $("cashLoans");
  if(cl){
    var act = CASH.loans.filter(loanActive29);
    cl.innerHTML = act.length ? act.map(function(l){
      return "第 " + l.id + " 笔：本金 " + fmtMoney(l.principal) + "（原 " + fmtMoney(l.principal0) + "）· 年化 " + (l.annualRate * 100).toFixed(1) + "%" + (l.status === "overdue" ? "（逾期 ×" + CONFIG.r29.overdueRateMult + "）" : "") + " · 应付利息 " + fmtMoney(l.accrued) + " · " + (l.status === "overdue" ? "<b>已逾期</b>，有可用现金自动补还" : "到期 " + fmtSimClock(l.dueMin) + "（剩 " + Math.max(0, Math.ceil((l.dueMin - S.simMin) / 1440)) + " 仿真日）");
    }).join("<br>") : "暂无未偿贷款（已结清 " + CASH.loans.filter(function(l){ return l.status === "repaid"; }).length + " 笔）。";
  }
  var lf = $("seasonLastFactors");
  if(lf){
    var F = SEASON29;
    lf.textContent = F.lastArrival ? ("第 " + F.lastArrival.t + " 分到达「" + prodNameOf(F.lastArrival.pid) + "」" + F.lastArrival.target + " 瓶（" + F.lastArrival.season + " · 需求因子 ×" + F.lastArrival.demand + "）——间隔因子：满意度 ×" + (F.lastIntervalFactors ? F.lastIntervalFactors.sat : "—") + " · 促销 ×" + (F.lastIntervalFactors ? F.lastIntervalFactors.promo : "—") + " · 爆单 ×" + (F.lastIntervalFactors ? F.lastIntervalFactors.surge : "—") + " · 季节 ×" + (F.lastIntervalFactors ? F.lastIntervalFactors.season : "—") + "；规模因子：满意度 ×" + (F.lastSizeFactors ? F.lastSizeFactors.sat : "—") + " · 促销 ×" + (F.lastSizeFactors ? F.lastSizeFactors.promo : "—") + " · 爆单 ×" + (F.lastSizeFactors ? F.lastSizeFactors.surge : "—") + " · 季节 ×" + (F.lastSizeFactors ? F.lastSizeFactors.season : "—"))
      : "尚无客户单到达。";
  }
  var ln = $("loanNote");
  if(ln){
    var od = CASH.loans.some(function(l){ return l.status === "overdue"; });
    ln.textContent = od ? "⚠ 有逾期贷款未清：期间禁新贷，系统每步以可用现金（余额 − 下限 " + fmtMoney(CONFIG.r29.cashFloor) + "）优先补还，利息按 ×" + CONFIG.r29.overdueRateMult + " 计提。"
      : "现金账是汇总层：期初现金 + 累计利润 + 净借款 + 应付未付利息，全部收支仍走既有台账（口径不变）。利息按仿真日计提进成本台账；到期自动还款（先息后本），还款不把余额压过授信下限 " + fmtMoney(CONFIG.r29.cashFloor) + "，不足转逾期（利率 ×" + CONFIG.r29.overdueRateMult + "、禁新贷、有钱优先补还）。未偿 " + CASH.loans.filter(loanActive29).length + " / " + CONFIG.r29.maxLoans + " 笔。";
  }
  if(typeof renderCf80 === "function") renderCf80();   /* R80：现金流展望小节同节奏刷新（签名守卫，现金节非懒构建、随 renderR29 同步） */
}
/* R29 控件绑定：贷款档位段 + 申请钮 + 确认弹窗（与扩容系列同模式：点钮只弹确认、确认才到账） */
(function bindLoan29(){
  var seg = $("loanTierSeg");
  if(seg) seg.addEventListener("click", function(e){
    var b = e.target && e.target.closest ? e.target.closest("[data-tier]") : null;
    if(!b) return;
    LOANSEL29.tier = parseInt(b.getAttribute("data-tier"), 10) || 0;
    for(var i = 0; i < seg.children.length; i++) seg.children[i].classList.toggle("on", seg.children[i] === b);
    var t = CONFIG.r29.loanTiers[LOANSEL29.tier];
    var out = $("loanTierOut"); if(out) out.textContent = "¥" + fmt(t.principal) + " · " + t.days + " 天 · 年化 " + (t.annualRate * 100).toFixed(1) + "%";
  });
  var btn = $("loanBtn"); if(btn) btn.addEventListener("click", openLoanConfirm29);
  var cf = $("loanConfirm"); if(cf) cf.addEventListener("click", function(){ $("loanModal").classList.remove("show"); takeLoan29(LOANSEL29.tier); });
  var cc = $("loanCancel"); if(cc) cc.addEventListener("click", function(){ $("loanModal").classList.remove("show"); });
  var md = $("loanModal"); if(md) md.addEventListener("click", function(e){ if(e.target === this) this.classList.remove("show"); });
})();
function openLoanConfirm29(){
  var C = CONFIG.r29, t = C.loanTiers[LOANSEL29.tier];
  var act = CASH.loans.filter(loanActive29);
  var estInt = t.principal * t.annualRate * t.days / 365;
  var blocked = act.some(function(l){ return l.status === "overdue"; }) ? "当前有逾期贷款未清偿——须先补还逾期（有可用现金会自动优先补还），本次不能放款。"
    : (act.length >= C.maxLoans ? "未偿笔数已达上限 " + C.maxLoans + " 笔——先还清一笔再借。" : null);
  $("loanBody").innerHTML = "贷款金额 <b>" + fmtMoney(t.principal) + "</b> · 期限 <b>" + t.days + " 仿真日</b> · 年化利率 <b>" + (t.annualRate * 100).toFixed(1) + "%</b>（按仿真日计提：本金 × 年化 ÷ 365 × 天数，进当前产品成本台账）<br>预计到期利息约 <b>" + fmtMoney(estInt) + "</b> · 到期应还约 <b>" + fmtMoney(t.principal + estInt) + "</b>，到期自动还款（先息后本）。<br>当前现金 <b>" + fmtMoney(cashBalance29()) + "</b> · 未偿本金 " + fmtMoney(outstandingPrincipal29()) + "（" + act.length + " / " + C.maxLoans + " 笔）。<br>还款下限与逾期处置：自动还款最多把余额压到 <b>" + fmtMoney(C.cashFloor) + "</b>；不足部分转逾期（利率 ×" + C.overdueRateMult + " 继续计提、期间禁新贷），后续有可用现金每步优先补还——不会凭空扣成负无下限。" + (blocked ? "<br><b>⚠ " + blocked + "</b>" : "");
  var cfBtn = $("loanConfirm"); if(cfBtn) cfBtn.disabled = !!blocked;
  $("loanModal").classList.add("show");
  return !blocked;
}

