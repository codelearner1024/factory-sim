"use strict";
/* ================= R82 · 交接班报告（本班汇编 · 交接班制度口径） =================
 * 复盘区月度评审后新增「交接班报告」节：ho82Build 以当前班次实例为窗
 * 口（ho82Window 沿 R13 shiftInfoAt 班次定义，与排班账 SHIFT53 快照链
 * 同一边界）汇编七节——口径全在 CONFIG.r82 头注：① 产量 = SHIFT53 本
 * 班做差（总量 + 双线良品）+ TRACE 在册批次 fillEnd 落窗分产品；② 订
 * 单 = FN68 同窗到达/结算/迟交 + 结算货值（target × 产品标价、未扣让
 * 利与罚金）+ ORD63 同窗罚金；③ 报警 = log77 同窗通过 + R81 抑制日志
 * 同窗被抑制 + R77 口径抖动 Top 源；④ 设备 = HEALTH 跌破预警线清单 +
 * lastMaintMin 落窗的完成保养；⑤ 物料 = buysLog 交付落账同窗到货 +
 * 当前库存对安全线；⑥ 资金 = 现金派生余额 − 班次快照在本班起点同点
 * 增记的现金基线（shift53Snap 的 cash/capMin 字段，R82 增记）；⑦ 待
 * 办 = 进行中召回（成品/上游两段）+ 已到期未结订单 + 周期中段的罐，
 * 逐项列示、无则显无。附上一班产量对照（hist 末班与本班起点紧邻才给
 * 增减、否则如实标注）。窗口过滤 ho82InWin：[班起点, 现时 + 0.01 量
 * 子]——边界分钟归新班（与排班账跨界口径一致），上界量子容差沿 R81
 * 修正。页内版与下载版共用同一份分节行文本（ho82Sections）；汇编纯
 * 只读零副作用（探针指纹自证）；按 R59 懒渲染口径接入（lazySections59
 * 登记 ho82、renderKpis 懒构建门内同节奏签名守卫刷新、「生成」钮强制
 * 重汇编 + 一条生产日志，与 R61 周报同纪律）。计时：无独立计时（时间
 * 基准总表第 80 项）。 */
var HO82 = { last: null };
function ho82R2(x){ return Math.round(x * 100) / 100; }
function ho82Window(){
  var inf = shiftInfoAt(S.simMin);
  var start = ho82R2(S.simMin - inf.pos);
  return { key: inf.key, name: inf.name, startMin: start, endMin: ho82R2(start + inf.len),
           now: ho82R2(S.simMin), len: inf.len, elapsed: ho82R2(inf.pos), remain: ho82R2(inf.remain) };
}
function ho82InWin(t, w){ return t != null && t >= w.startMin - 1e-9 && t <= w.now + 0.01; }
function ho82Jitter82(evs){
  var by = {};
  evs.forEach(function(e){ (by[e.source] = by[e.source] || []).push(e.min); });
  var best = null;
  Object.keys(by).forEach(function(src){
    var ts = by[src].slice().sort(function(a, b){ return a - b; });
    var rep = 0, minGap = null;
    for(var i = 1; i < ts.length; i++){ var g = ts[i] - ts[i - 1]; if(g < CONFIG.r77.chatterGapMin){ rep++; if(minGap === null || g < minGap) minGap = g; } }
    if(rep > 0 && (!best || rep > best.repeats || (rep === best.repeats && ts.length > best.trig)))
      best = { source: src, trig: ts.length, repeats: rep, minGap: ho82R2(minGap) };
  });
  return best;
}
function ho82Build(){
  var w = ho82Window();
  var price = function(pid){ var p = prodById(pid); return p ? p.price : 0; };
  var pname = function(pid){ var p = prodById(pid); return p ? p.name : String(pid); };
  /* ① 产量：班次快照链本班做差 + 谱系在册批次分产品 + 上一班对照 */
  var cur53 = shift53Current();
  var linesGood = cur53.delta.linesGood.map(function(v){ return ho82R2(v); });
  var finished = ho82R2(cur53.delta.finished);
  var byProdMap = {};
  (TRACE.records || []).forEach(function(r){ if(r && r.fillEnd != null && r.bottles > 0 && ho82InWin(r.fillEnd, w)) byProdMap[r.productId] = (byProdMap[r.productId] || 0) + r.bottles; });
  var byProd = Object.keys(byProdMap).map(function(pid){ return { pid: pid, name: pname(pid), bottles: Math.round(byProdMap[pid]) }; })
    .sort(function(a, b){ return b.bottles - a.bottles; });
  var prev = { ok: false, finished: null, diff: null, pct: null, name: null };
  var hist = SHIFT53.hist;
  if(hist.length){
    var lastH = hist[hist.length - 1];
    if(Math.abs(lastH.endMin - w.startMin) <= 0.011){
      prev.ok = true; prev.name = lastH.name; prev.finished = ho82R2(lastH.delta.finished);
      prev.diff = ho82R2(finished - prev.finished);
      prev.pct = prev.finished > 0 ? Math.round(prev.diff / prev.finished * 1000) / 10 : null;
    }
  }
  /* ② 订单：FN68 同窗到达/结算/迟交 + 货值 + ORD63 罚金 */
  var arr = [], set = [], lateN = 0, arrBot = 0, setAmt = 0;
  FN68.recs.forEach(function(r){
    if(r.cancelled) return;
    if(ho82InWin(r.tArr, w)){ arr.push(r); arrBot += r.target || 0; }
    if(r.tDone != null && ho82InWin(r.tDone, w)){ set.push(r); if(r.late) lateN++; setAmt += (r.target || 0) * price(r.pid); }
  });
  var fine = 0;
  (ORD63.settled || []).forEach(function(r){ if(ho82InWin(r.t, w)) fine += r.fine || 0; });
  /* ③ 报警：log77 通过 + 抑制日志 + 抖动 Top 源（R77 口径） */
  var evs = (ALM56.log77 || []).filter(function(e){ return ho82InWin(e.min, w); });
  var supEvs = (supp81State().log || []).filter(function(e){ return ho82InWin(e.min, w); });
  var jit = ho82Jitter82(evs);
  /* ④ 设备：跌破预警线 + 窗口内完成保养（lastMaintMin 落窗） */
  var warnT = CONFIG.r15.warnThreshold;
  var below = [], maint = [];
  HEALTH.forEach(function(e){
    if(e.health <= warnT) below.push({ name: e.name, health: Math.round(e.health * 10) / 10 });
    if(e.lastMaintMin != null && ho82InWin(e.lastMaintMin, w)) maint.push({ name: e.name, atMin: ho82R2(e.lastMaintMin) });
  });
  below.sort(function(a, b){ return a.health - b.health; });
  /* ⑤ 物料：buysLog 交付落账同窗 + 当前库存对安全线 */
  var buys = (MARKET.buysLog || []).filter(function(b){ return ho82InWin(b.t, w); });
  var buyQty = 0, buySpent = 0;
  buys.forEach(function(b){ buyQty += b.qty || 0; buySpent += b.spent || 0; });
  var safetyFrac = CONFIG.r13.raw.safetyFrac;
  var mat = { n: buys.length, qty: Math.round(buyQty), spent: ho82R2(buySpent),
              level: ho82R2(RAW.level), bottles: Math.round(RAW.level * CONFIG.r2.rawTankBottlesPerFull),
              safetyFrac: safetyFrac, safetyBottles: Math.round(safetyFrac * CONFIG.r2.rawTankBottlesPerFull),
              belowSafety: RAW.level < safetyFrac };
  /* ⑥ 资金：现金派生现值 − 班次快照本班起点现金基线（同窗首尾差） */
  var cashNow = ho82R2(cashBalance29());
  var baseSnap = SHIFT53.snaps[SHIFT53.snaps.length - 1] || null;
  var cash = { now: cashNow, base: null, delta: null, baseMin: null, baseLate: false, baseBoot: false, hasBase: false };
  if(baseSnap && baseSnap.cash != null){
    cash.hasBase = true; cash.base = ho82R2(baseSnap.cash); cash.delta = ho82R2(cashNow - baseSnap.cash);
    cash.baseMin = baseSnap.atMin;
    cash.baseLate = (baseSnap.capMin != null && baseSnap.capMin > baseSnap.atMin + 0.011);
    cash.baseCapMin = (baseSnap.capMin != null ? baseSnap.capMin : null);
  } else if(baseSnap && baseSnap.capMin != null && SHIFT53.snaps.length === 1 && !SHIFT53.rebased
      && Math.abs(baseSnap.atMin - w.startMin) < 0.011 && baseSnap.capMin <= w.startMin + 0.011){
    /* 开局首班特例：首班基线在脚本装载期确立（CASH 尚未装配、cash 字段为空），但基线点 = 开局同点、其前无任何经营活动
       → 班初现金 = 期初现金（CONFIG.r29.initialCash），构造可知，不回溯伪造。 */
    cash.hasBase = true; cash.baseBoot = true; cash.base = ho82R2(CONFIG.r29.initialCash); cash.delta = ho82R2(cashNow - cash.base);
    cash.baseMin = baseSnap.atMin; cash.baseCapMin = baseSnap.capMin;
  }
  /* ⑦ 待办交接：召回 / 已到期未结订单 / 周期中段的罐 */
  var recalls = [];
  if(typeof RECALL !== "undefined" && RECALL.active){
    var ra = RECALL.active;
    recalls.push({ kind: "成品批次召回", label: "「" + ra.productName + "」批次 #" + ra.num, detail: "在库隔离 " + (ra.inStockSeqs || []).length + " 托 · 已流出 " + (ra.shipped || []).length + " 托 · 在途 " + (ra.transitSeqs || []).length + " 托 · 自 " + fmtSimClock(ra.startMin) + " 起进行中" });
  }
  if(typeof RAWREC34 !== "undefined" && RAWREC34.active){
    var rb = RAWREC34.active;
    recalls.push({ kind: "原料批次上游召回", label: "原料批 " + (rb.lotLabel || rb.lotName || ("#" + (rb.lotId != null ? rb.lotId : "?"))), detail: "冻结批次 " + Object.keys(RAWREC34.frozen || {}).length + " 批 · 自 " + fmtSimClock(rb.startMin != null ? rb.startMin : S.simMin) + " 起进行中" });
  }
  var overdue = [];
  FN68.recs.forEach(function(r){
    if(r.cancelled || r.tDone != null || r.dueMin == null) return;
    if(r.dueMin < S.simMin - 1e-9) overdue.push({ seq: r.seq, name: pname(r.pid), target: Math.round(r.target || 0), dueMin: ho82R2(r.dueMin), overMin: ho82R2(S.simMin - r.dueMin) });
  });
  overdue.sort(function(a, b){ return a.dueMin - b.dueMin; });
  var tanks = [];
  ASEPTIC_TANKS36.forEach(function(tk, i){
    if(tk.qty > 0) tanks.push({ idx: i + 1, name: tk.pid ? pname(tk.pid) : "—", qty: Math.round(tk.qty), pct: Math.round(tk.qty / tankCap36() * 1000) / 10 });
  });
  var stgL = activeStages(product), stgC = curBlendStage();
  var blend = { num: BP.batch, name: product.name, stageName: stgC.name, stageIdx: Math.min(BP.idx, stgL.length - 1) + 1, stageCount: stgL.length, leftMin: ho82R2(Math.max(0, BP.left)) };
  var data = {
    genDay: Math.floor(S.simMin / 1440) + 1, genClock: fmtSimClock(S.simMin), win: w,
    prod: { finished: finished, linesGood: linesGood, settled: cur53.delta.settled, late: cur53.delta.late, byProd: byProd, prev: prev },
    ord: { arr: arr.length, arrBottles: Math.round(arrBot), settled: set.length, late: lateN, setAmt: ho82R2(setAmt), fine: ho82R2(fine) },
    alm: { passed: evs.length, suppressed: supEvs.length, top: jit },
    equip: { below: below, maint: maint, warnT: warnT },
    mat: mat, cash: cash,
    todos: { recalls: recalls, overdue: overdue, overdueShown: overdue.slice(0, CONFIG.r82.todoCap), tanks: tanks, blend: blend,
             total: recalls.length + overdue.length + tanks.length + 1 }
  };
  data.sections = ho82Sections(data);
  return data;
}
function ho82Sections(d){
  var w = d.win;
  var winTxt = w.name + " " + fmtSimClock(w.startMin) + " → " + fmtSimClock(w.endMin) + "（本班已进行 " + Math.round(w.elapsed) + " 分 · 余 " + Math.round(w.remain) + " 分）";
  var out = [];
  var l1 = [];
  l1.push("本班产量 " + fmt(Math.round(d.prod.finished)) + " 瓶（良品口径与班次绩效节同源：双线分列 " + d.prod.linesGood.map(function(v, i){ return ((lines[i] && lines[i].name) || ("灌装线 " + (i + 1))) + " " + fmt(Math.round(v)); }).join(" / ") + "）· 本班结算订单 " + d.prod.settled + " 单（迟交 " + d.prod.late + " 单，与订单节 FN68 口径分工：此处为班次台账 ORD50 计数）");
  if(d.prod.byProd.length) l1.push("分产品产量（谱系在册批次按灌装完成时刻落窗）：" + d.prod.byProd.map(function(x){ return x.name + " " + fmt(x.bottles) + " 瓶"; }).join(" · ") + "——谱系滚动上限外的老批次不在册，此行只计在册批次、与上行班次台账总量口径不同不强行对齐。");
  else l1.push("分产品产量：本班窗口内尚无在册批次灌装完成落账。");
  if(d.prod.prev.ok) l1.push("上一班（" + d.prod.prev.name + "）产量 " + fmt(Math.round(d.prod.prev.finished)) + " 瓶 · 本班增减 " + (d.prod.prev.diff >= 0 ? "+" : "") + fmt(Math.round(d.prod.prev.diff)) + " 瓶" + (d.prod.prev.pct != null ? "（" + (d.prod.prev.pct >= 0 ? "+" : "") + d.prod.prev.pct + "%）" : "（上一班产量为 0、不计百分比）") + "——上一班为未走完的班次实例时增减只作量级对照。");
  else l1.push("上一班产量对照：无与本班起点紧邻的完整上一班记录（首个班次或基线重起算后），不做对照、不编造。");
  out.push({ title: "一、本班产量", src: "班次快照链 SHIFT53 本班做差（与班次绩效节同源）+ 批次谱系 TRACE 在册批次", win: winTxt, lines: l1 });
  var l2 = [];
  l2.push("本班到达 " + d.ord.arr + " 单（订购 " + fmt(d.ord.arrBottles) + " 瓶）· 结算 " + d.ord.settled + " 单 · 其中迟交 " + d.ord.late + " 单（迟交率 " + (d.ord.settled > 0 ? (Math.round(d.ord.late / d.ord.settled * 1000) / 10) + "%" : "—") + "）");
  l2.push("结算货值 " + fmtMoney(d.ord.setAmt) + "（逐单单量 × 产品标价，未扣促销让利与迟交罚金）· 本班迟交罚金 " + fmtMoney(d.ord.fine) + "（结算台账同窗）");
  out.push({ title: "二、本班订单", src: "履约台账 FN68（到达 tArr / 结算 tDone / 迟交 late 标）+ 结算台账 ORD63 罚金", win: winTxt, lines: l2 });
  var l3 = [];
  l3.push("本班报警通过触发 " + d.alm.passed + " 次 · 被抑制 " + d.alm.suppressed + " 次（R81 同源重复抑制" + (supp81State().enabled ? "开启中" : "未开启") + "；尝试合计 " + (d.alm.passed + d.alm.suppressed) + " 次）");
  if(d.alm.top) l3.push("抖动 Top 源：「" + d.alm.top.source + "」本班触发 " + d.alm.top.trig + " 次、其中抖动重复 " + d.alm.top.repeats + " 次、最短重复间隔 " + d.alm.top.minGap + " 分（同源相邻触发间隔 < " + CONFIG.r77.chatterGapMin + " 分计一次重复，R77 口径）——接班后优先盯此源。");
  else l3.push("本班无抖动重复源（无同源相邻触发间隔 < " + CONFIG.r77.chatterGapMin + " 分的来源）。");
  out.push({ title: "三、本班报警", src: "逐次触发日志 ALM56.log77 + R81 抑制日志（均触发同点落账）", win: winTxt, lines: l3 });
  var l4 = [];
  if(d.equip.below.length) l4.push("健康度跌破预警线（≤ " + d.equip.warnT + "）：" + d.equip.below.map(function(x){ return x.name + " " + x.health; }).join(" · ") + "——接班后按保养计划节优先级处置。");
  else l4.push("健康度跌破预警线（≤ " + d.equip.warnT + "）：无，全部设备在预警线以上。");
  if(d.equip.maint.length) l4.push("本班完成保养：" + d.equip.maint.map(function(x){ return x.name + "（" + fmtSimClock(x.atMin) + " 完成）"; }).join(" · ") + "（逐设备最近一次保养时刻落窗，TPM 台账同源）。");
  else l4.push("本班完成保养：无（窗口内无设备保养完成时刻落账）。");
  out.push({ title: "四、本班设备", src: "设备健康台账 HEALTH（R15 健康度 / R54 保养时刻）", win: winTxt, lines: l4 });
  var l5 = [];
  if(d.mat.n) l5.push("本班到货 " + d.mat.n + " 笔 · 到货量 " + fmt(d.mat.qty) + " 瓶当量 · 成交额 " + fmtMoney(d.mat.spent) + "（采购事件流按交付落账时刻入窗）。");
  else l5.push("本班到货：无（窗口内无采购交付落账）。");
  l5.push("当前原料库存 " + fmt(d.mat.bottles) + " 瓶当量（液位 " + (d.mat.level * 100).toFixed(1) + "%）· 安全线 " + Math.round(d.mat.safetyFrac * 100) + "% = " + fmt(d.mat.safetyBottles) + " 瓶当量——" + (d.mat.belowSafety ? "⚠ 已跌破安全线，接班后盯到货与覆盖天数节。" : "在安全线以上。"));
  out.push({ title: "五、本班物料", src: "采购事件流 MARKET.buysLog + 原料罐区现态（R54 覆盖节同源）", win: winTxt, lines: l5 });
  var l6 = [];
  if(d.cash.hasBase){
    l6.push("本班现金净变动 " + fmtMoney(d.cash.delta) + "（班初基线 " + fmtMoney(d.cash.base) + " → 当前余额 " + fmtMoney(d.cash.now) + "，现金账派生口径同窗首尾差）");
    if(d.cash.baseLate) l6.push("注：现金基线于本班 " + fmtSimClock(d.cash.baseCapMin) + " 首次汇编时建立（晚于班起点），净变动自基线时刻起算、班初至基线间的变动未入此数——下个班次起基线在交接同点落账、窗口完整。");
    if(d.cash.baseBoot) l6.push("注：班初基线 = 期初现金——本会话开局首班，基线于开局同点确立、其前无任何经营活动，构造可知。");
  } else l6.push("本班现金净变动：班次基线无现金字段（旧存档快照或基线未落账），本节不回溯编造——当前现金余额 " + fmtMoney(d.cash.now) + "，净变动自下个交接（基线同点落账）起算。");
  out.push({ title: "六、本班资金", src: "现金账 cashBalance29 派生余额 + 班次快照链现金基线（R82 同点增记）", win: winTxt, lines: l6 });
  var l7 = [];
  if(d.todos.recalls.length) d.todos.recalls.forEach(function(r){ l7.push("进行中召回 · " + r.kind + "：" + r.label + "——" + r.detail); });
  else l7.push("进行中召回：无。");
  if(d.todos.overdue.length){
    l7.push("已到期未结订单 " + d.todos.overdue.length + " 单（逐项列示前 " + d.todos.overdueShown.length + " 单）：" + d.todos.overdueShown.map(function(o){ return "#" + o.seq + " " + o.name + " " + fmt(o.target) + " 瓶 · 交期 " + fmtSimClock(o.dueMin) + " 已过 " + Math.round(o.overMin) + " 分"; }).join("；") + "——接班后优先排产。");
  } else l7.push("已到期未结订单：无。");
  if(d.todos.tanks.length) l7.push("周期中段的罐（无菌罐有料待灌/灌装中）：" + d.todos.tanks.map(function(t){ return t.idx + " 号罐 " + t.name + " " + fmt(t.qty) + " 瓶（" + t.pct + "%）"; }).join(" · "));
  else l7.push("周期中段的罐：无菌罐全空。");
  l7.push("调配在制批次：#" + d.todos.blend.num + " " + d.todos.blend.name + " · 阶段 " + d.todos.blend.stageIdx + "/" + d.todos.blend.stageCount + "「" + d.todos.blend.stageName + "」余 " + d.todos.blend.leftMin.toFixed(1) + " 分——交接不重置在制批次（与班次派生口径一致）。");
  out.push({ title: "七、待办交接", src: "召回状态 RECALL / RAWREC34 · 履约台账 FN68 未结项 · 无菌罐组 ASEPTIC_TANKS36 与在制批次现态", win: "生成时点现态（未结项逐项列示）", lines: l7 });
  return out;
}
var __ho82Sig = "";
function renderHo82(){
  var out = document.getElementById("ho82Out"); if(!out) return;
  var d = ho82Build();
  var sig = [d.win.startMin, Math.round(d.prod.finished), d.ord.settled, d.ord.arr, d.alm.passed, d.alm.suppressed, Math.round(d.cash.now), d.todos.recalls.length, d.todos.overdue.length, d.todos.tanks.length, Math.floor(S.simMin / 60)].join("|");
  if(sig === __ho82Sig && HO82.last) return;
  HO82.last = d; __ho82Sig = sig;
  out.innerHTML = d.sections.map(function(s){
    return '<div style="margin:0 0 10px"><div style="font-weight:700;font-size:13px">' + s.title + '</div>'
      + '<div style="opacity:.65;font-size:11.5px;margin:1px 0 3px">数据来源：' + s.src + ' · 统计窗口：' + s.win + '</div>'
      + s.lines.map(function(x){ return '<div style="font-size:12.5px;line-height:1.7">' + x + '</div>'; }).join("") + '</div>';
  }).join("");
  var dl = document.getElementById("ho82DlBtn"); if(dl) dl.disabled = false;
}
function ho82Generate(){
  __ho82Sig = ""; renderHo82();
  var d = HO82.last;
  if(d) log("📋 交接班报告已生成（" + d.win.name + " " + fmtSimClock(d.win.startMin) + " 起 · 本班进行 " + Math.round(d.win.elapsed) + " 分）：产量 " + fmt(Math.round(d.prod.finished)) + " 瓶 · 结算 " + d.ord.settled + " 单 · 报警通过 " + d.alm.passed + " / 抑制 " + d.alm.suppressed + " · 待办 " + d.todos.total + " 项——全文在数据抽屉「交接班报告」，可下载 HTML。", "good");
  return d;
}
function ho82Html(d){
  d = d || HO82.last || ho82Build();
  function esc(s){ return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  var body = d.sections.map(function(s){
    return "<h2>" + esc(s.title) + "</h2><p class=\"src\">数据来源：" + esc(s.src) + " · 统计窗口：" + esc(s.win) + "</p>" + s.lines.map(function(x){ return "<p>" + esc(x) + "</p>"; }).join("");
  }).join("\n");
  return "<!DOCTYPE html>\n<html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>交接班报告 · " + esc(d.win.name) + " · 第 " + d.genDay + " 天</title><style>body{font-family:-apple-system,\"PingFang SC\",\"Microsoft YaHei\",sans-serif;max-width:820px;margin:24px auto;padding:0 16px;line-height:1.7;color:#1c2430}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 4px;border-bottom:1px solid #c9ced6;padding-bottom:2px}.src{color:#6b7280;font-size:12px;margin:0 0 6px}p{margin:2px 0;font-size:13.5px}</style></head><body>"
    + "<h1>交接班报告（" + esc(d.win.name) + " · " + esc(fmtSimClock(d.win.startMin)) + " → " + esc(fmtSimClock(d.win.endMin)) + "）</h1><p class=\"src\">生成于第 " + d.genDay + " 天 " + esc(d.genClock) + "（仿真时钟，本班已进行 " + Math.round(d.win.elapsed) + " 分）· 本报告全部数字汇编自厂内既有台账按本班窗口同窗截取，只搬运不重算；窗口归属与排班账同界。</p>"
    + body + "</body></html>";
}
function ho82Download(){
  var d = HO82.last || ho82Generate();
  if(!d) return;
  var blob = new Blob([ho82Html(d)], { type: "text/html;charset=utf-8" });
  var a2 = document.createElement("a"); a2.href = URL.createObjectURL(blob);
  a2.download = "交接班报告-" + d.win.name + "-day" + d.genDay + ".html";
  document.body.appendChild(a2); a2.click();
  setTimeout(function(){ URL.revokeObjectURL(a2.href); a2.remove(); }, 400);
}
document.addEventListener("click", function(ev){
  if(ev.target && ev.target.id === "ho82GenBtn") ho82Generate();
  if(ev.target && ev.target.id === "ho82DlBtn") ho82Download();
});
function ho82Fp(){
  return [Math.round(S.simMin * 100) / 100, Math.round(S.finished * 100) / 100, Math.round(totalProfit() * 100) / 100,
          FN68.recs.length, (ALM56.log77 || []).length, (supp81State().log || []).length,
          SHIFT53.snaps.length, SHIFT53.hist.length, (MARKET.buysLog || []).length, (TRACE.records || []).length,
          Math.round(RAW.level * 10000) / 10000, Math.round(cashBalance29() * 100) / 100].join("|");
}
window.__r82 = function(){
  var d = HO82.last || ho82Build();
  return { cfg: CONFIG.r82, win: d.win, prod: d.prod, ord: d.ord, alm: d.alm, equip: d.equip, mat: d.mat, cash: d.cash,
           todos: { recalls: d.todos.recalls.length, overdue: d.todos.overdue.length, tanks: d.todos.tanks.length, total: d.todos.total },
           sections: d.sections.length };
};
window.__r82Probe = {
  /* A 项探针：① 汇编零副作用——预热（班次快照 ensure 落位）后指纹前后
   * 逐字相等；② 七节每个数字与源台账同窗独立重算（探针自遍历
   * SHIFT53 快照链原始快照 / TRACE / FN68 / ORD63 / log77 / 抑制日志 /
   * HEALTH / buysLog 原始记录 + 现金派生现读，不走 ho82Build 汇编路
   * 径）差全 = 0；③ 边界分钟归属——构造 tArr / 触发时刻恰 = 班起点与
   * 班起点 −0.01 两条合成记录，本班计数只收前者（验毕逐条摘除、台账
   * 逐字还原）；④ HTML 下载件与抽屉内渲染同源同值（关键数字双含）；
   * ⑤ 懒渲染口径——lazySections59 在册、激活后页内版七节齐备。 */
  handRun82: function(){
    ho82Build();   /* 预热：班次快照链 ensure 首次落位后再取指纹 */
    var fpA = ho82Fp();
    var d = ho82Build();
    var pure = ho82Fp() === fpA;
    var w = d.win, now = S.simMin;
    function inW(t){ return t != null && t >= w.startMin - 1e-9 && t <= now + 0.01; }
    function r2(x){ return Math.round(x * 100) / 100; }
    function df(a, b){ if(a === null && b === null) return 0; if(a === null || b === null) return 999; return Math.abs(a - b); }
    /* 独立重算（探针侧自遍历原始台账） */
    var snap = shift53Snap(), base = SHIFT53.snaps[SHIFT53.snaps.length - 1];
    var indFin = r2(snap.finished - base.finished);
    var indLines = snap.linesGood.map(function(v, i){ return r2(v - (base.linesGood[i] || 0)); });
    var bpMap = {};
    (TRACE.records || []).forEach(function(r){ if(r && r.fillEnd != null && r.bottles > 0 && inW(r.fillEnd)) bpMap[r.productId] = (bpMap[r.productId] || 0) + r.bottles; });
    var indBpSum = Object.keys(bpMap).reduce(function(a, k){ return a + Math.round(bpMap[k]); }, 0);
    var dBpSum = d.prod.byProd.reduce(function(a, x){ return a + x.bottles; }, 0);
    var iArr = 0, iSet = 0, iLate = 0, iAmt = 0;
    FN68.recs.forEach(function(r){
      if(r.cancelled) return;
      if(inW(r.tArr)) iArr++;
      if(r.tDone != null && inW(r.tDone)){ iSet++; if(r.late) iLate++; var p = prodById(r.pid); iAmt += (r.target || 0) * (p ? p.price : 0); }
    });
    var iFine = 0; (ORD63.settled || []).forEach(function(r){ if(inW(r.t)) iFine += r.fine || 0; });
    var iPass = (ALM56.log77 || []).filter(function(e){ return inW(e.min); });
    var iSupp = (supp81State().log || []).filter(function(e){ return inW(e.min); }).length;
    var by = {}; iPass.forEach(function(e){ (by[e.source] = by[e.source] || []).push(e.min); });
    var iTop = null;
    Object.keys(by).forEach(function(src){
      var ts = by[src].slice().sort(function(a, b){ return a - b; }), rep = 0, mg = null;
      for(var i = 1; i < ts.length; i++){ var g = ts[i] - ts[i - 1]; if(g < CONFIG.r77.chatterGapMin){ rep++; if(mg === null || g < mg) mg = g; } }
      if(rep > 0 && (!iTop || rep > iTop.repeats || (rep === iTop.repeats && ts.length > iTop.trig))) iTop = { source: src, trig: ts.length, repeats: rep, minGap: r2(mg) };
    });
    var iBelow = HEALTH.filter(function(e){ return e.health <= CONFIG.r15.warnThreshold; }).length;
    var iMaint = HEALTH.filter(function(e){ return e.lastMaintMin != null && inW(e.lastMaintMin); }).length;
    var iBuys = (MARKET.buysLog || []).filter(function(b){ return inW(b.t); });
    var iBuyQty = Math.round(iBuys.reduce(function(a, b){ return a + (b.qty || 0); }, 0));
    var iBuySpent = r2(iBuys.reduce(function(a, b){ return a + (b.spent || 0); }, 0));
    var iBase82 = null;
    if(base && base.cash != null) iBase82 = base.cash;
    else if(base && base.capMin != null && SHIFT53.snaps.length === 1 && !SHIFT53.rebased && Math.abs(base.atMin - w.startMin) < 0.011 && base.capMin <= w.startMin + 0.011) iBase82 = CONFIG.r29.initialCash;
    var iCashDelta = (iBase82 != null) ? r2(r2(cashBalance29()) - iBase82) : null;
    var iOver = FN68.recs.filter(function(r){ return !r.cancelled && r.tDone == null && r.dueMin != null && r.dueMin < now - 1e-9; }).length;
    var iTanks = ASEPTIC_TANKS36.filter(function(t){ return t.qty > 0; }).length;
    var diffs = { finished: df(d.prod.finished, indFin),
                  line0: df(d.prod.linesGood[0] || 0, indLines[0] || 0), line1: df(d.prod.linesGood[1] || 0, indLines[1] || 0),
                  byProdSum: df(dBpSum, indBpSum),
                  ordArr: df(d.ord.arr, iArr), ordSettled: df(d.ord.settled, iSet), ordLate: df(d.ord.late, iLate),
                  ordAmt: df(d.ord.setAmt, r2(iAmt)), ordFine: df(d.ord.fine, r2(iFine)),
                  almPassed: df(d.alm.passed, iPass.length), almSupp: df(d.alm.suppressed, iSupp),
                  topRep: df(d.alm.top ? d.alm.top.repeats : 0, iTop ? iTop.repeats : 0),
                  topSrc: (d.alm.top ? d.alm.top.source : null) === (iTop ? iTop.source : null) ? 0 : 999,
                  below: df(d.equip.below.length, iBelow), maint: df(d.equip.maint.length, iMaint),
                  buyN: df(d.mat.n, iBuys.length), buyQty: df(d.mat.qty, iBuyQty), buySpent: df(d.mat.spent, iBuySpent),
                  cashDelta: df(d.cash.delta, iCashDelta),
                  overdue: df(d.todos.overdue.length, iOver), tanks: df(d.todos.tanks.length, iTanks) };
    var maxDiff = Math.max.apply(null, Object.keys(diffs).map(function(k){ return diffs[k]; }));
    /* 边界分钟归属：合成记录恰落班起点（入）与班起点 −0.01（不入） */
    var fakeA = { seq: -8201, pid: product.id, target: 1000, dueMin: null, tArr: w.startMin, tSched: null, tDone: null, late: false, cancelled: false };
    var fakeB = { seq: -8202, pid: product.id, target: 1000, dueMin: null, tArr: r2(w.startMin - 0.01), tSched: null, tDone: null, late: false, cancelled: false };
    var fakeE = { min: w.startMin, key: "__probe82", source: "__探针源82", level: "warn" };
    var fakeF = { min: r2(w.startMin - 0.01), key: "__probe82", source: "__探针源82", level: "warn" };
    FN68.recs.push(fakeA); FN68.recs.push(fakeB);
    if(!ALM56.log77) ALM56.log77 = [];
    ALM56.log77.push(fakeE); ALM56.log77.push(fakeF);
    var dB = ho82Build();
    var bArr = dB.ord.arr - d.ord.arr, bPass = dB.alm.passed - d.alm.passed;
    FN68.recs.splice(FN68.recs.indexOf(fakeA), 1); FN68.recs.splice(FN68.recs.indexOf(fakeB), 1);
    ALM56.log77.splice(ALM56.log77.indexOf(fakeE), 1); ALM56.log77.splice(ALM56.log77.indexOf(fakeF), 1);
    var dC = ho82Build();
    var restored = (dC.ord.arr === d.ord.arr && dC.alm.passed === d.alm.passed);
    var boundaryOk = (bArr === 1 && bPass === 1 && restored);
    /* HTML 同源同值 */
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe82");
    __ho82Sig = ""; renderHo82();
    var outEl = document.getElementById("ho82Out");
    var pageTxt = outEl ? outEl.textContent : "";
    var html = ho82Html(HO82.last || d);
    var key1 = fmt(Math.round(d.prod.finished)) + " 瓶", key2 = fmtMoney(d.cash.now), key3 = fmtMoney(d.ord.setAmt);
    var dlChecks = { finished: pageTxt.indexOf(key1) >= 0 && html.indexOf(key1) >= 0,
                     cash: pageTxt.indexOf(key2) >= 0 && html.indexOf(key2) >= 0,
                     setAmt: pageTxt.indexOf(key3) >= 0 && html.indexOf(key3) >= 0 };
    var dlOk = dlChecks.finished && dlChecks.cash && dlChecks.setAmt;
    return { win: { name: w.name, startMin: w.startMin, endMin: w.endMin, elapsed: w.elapsed },
             diffs: diffs, maxDiff: maxDiff, pure: pure, boundary: { arrDelta: bArr, passDelta: bPass, restored: restored, ok: boundaryOk },
             sections: d.sections.length, secTitles: d.sections.map(function(s){ return s.title; }),
             prevOk: d.prod.prev.ok, cashHasBase: d.cash.hasBase,
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("ho82") >= 0 },
             dl: dlChecks, dlOk: dlOk, htmlLen: html.length,
             ok: maxDiff < 1e-9 && pure && boundaryOk && dlOk && d.sections.length === 7 && LAZY59.active && CONFIG.r59.lazySections59.indexOf("ho82") >= 0 };
  }
};
window.__r82Check = function(){
  var c81 = window.__r81Check();
  var out = {}; Object.keys(c81).forEach(function(k){ out[k] = c81[k]; });
  ho82Build();   /* 预热后取指纹（与探针同纪律） */
  var fpA = ho82Fp(); ho82Build(); var pureOk = ho82Fp() === fpA;
  var d = ho82Build();
  var base = SHIFT53.snaps[SHIFT53.snaps.length - 1];
  var baseVal82 = null;
  if(base && base.cash != null) baseVal82 = base.cash;
  else if(base && base.capMin != null && SHIFT53.snaps.length === 1 && !SHIFT53.rebased && Math.abs(base.atMin - d.win.startMin) < 0.011 && base.capMin <= d.win.startMin + 0.011) baseVal82 = CONFIG.r29.initialCash;
  var cashOk = (baseVal82 == null) ? (d.cash.hasBase === false) : (d.cash.hasBase === true && Math.abs(d.cash.delta - ho82R2(ho82R2(cashBalance29()) - baseVal82)) < 1e-9);
  out.r82 = window.__r82();
  out.r82assert = {
    configOk: !!(CONFIG.r82 && CONFIG.r82.dlFormat === "html" && CONFIG.r82.todoCap > 0),
    panelOk: !!document.getElementById("ho82Out") && !!document.getElementById("ho82GenBtn") && !!document.getElementById("ho82DlBtn"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("ho82") >= 0,
    sectionsOk: d.sections.length === 7 && d.sections.every(function(s){ return !!s.title && !!s.src && !!s.win && s.lines.length >= 1; }),
    winOk: Math.abs((d.win.endMin - d.win.startMin) - d.win.len) < 0.011 && d.win.key === shiftInfoAt(S.simMin).key && d.win.now >= d.win.startMin - 1e-9,
    cashOk: cashOk,
    pureOk: pureOk,
    whOk: window.__whCheck().ok
  };
  out.r82assert.ok = out.r82assert.configOk && out.r82assert.panelOk && out.r82assert.lazyListedOk && out.r82assert.sectionsOk && out.r82assert.winOk && out.r82assert.cashOk && out.r82assert.pureOk && out.r82assert.whOk;
  return out;
};

