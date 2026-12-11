"use strict";
/* ================= R48 · 数字孪生：情景推演（what-if） + 昼夜节律 =================
 * 【A 情景推演】wi48Run(params) 纯读数推演：只读当前状态快照（当前单剩余 + ORDERQ
 * 队列 / 灭菌段账队列量 / 原料罐存与在途罐车 / MARKET 现价），用模拟自身公式按
 * 1 仿真分钟步长向前推演 CONFIG.r48.whatif.horizonMin（一生产日）：
 *  - 产能 = nominalCapPerMin（与交期核定同一函数，含班次系数/第二灭菌链口径）；
 *  - 新单到达 = 满意度到达模型的期望（间隔 arrivalBaseMin × satIntervalFactor ÷
 *    季节需求、规模均值 × satSizeFactor × 季节需求；随机抖动取期望、产品按目录
 *    轮转、队列满员在真实模型里丢弃——推演按期望连续流入，逐单 due 走 dueOffsetMin）；
 *  - 罚金 = settleOrderDue 同式（逾期分钟取整 0.1 后 × CONFIG.r12.penaltyPerMinute）；
 *  - 灭菌等待 = 段账队列量 ÷ 灭菌链吞吐（与 nominalCapPerMin 灭菌项同式：S.sterilize
 *    × flowFactor × 班次系数 × 链数），逐单在开工点采样、按量加权；
 *  - 补货 = 罐存跌至安全线（CONFIG.r13.raw.safetyFrac）即下单，补货供应商按情景
 *    口径走乙（CONFIG.r35.suppliers.b.leadMin + 延迟加码；已在途罐车若为乙单同加），
 *    到货按 fillTargetFor(RAW.orderMode) 补至本车目标液位，罐存见底的分钟按比例停产；
 *  - 成本 = 非原料变动（产品 cost − rawCostPerBottle）+ 原料 marketUnitPrice ×(1+波动)
 *    + 公用工程（CONFIG.utilities 三项 perFlow × 单价）+ 固定费 fixedCostPerHour × 时长；
 *    收入 = 完成瓶数 × 产品标价（PRODUCTS.price，与台账收入同口径；促销期让利未计，
 *    属推演近似、界面明示）。
 * 毛利区间：下限 = 含断料停产与罚金全额的推演口径；上限 = 同参数但假设供应不断
 * （ignoreStall）的顺畅口径——两端同源同式、只差断料一项。推演不写任何状态，
 * whatifRun 探针以状态指纹前后差 0 自证。近似如实：班次产能系数按当前值恒定外推、
 * 到达取期望不抽样、乙的延迟/少送概率不抽定（只建模提前期加码）、卸料 6 分钟并入到达点。
 * 【B 昼夜节律】dayPhase48 / dayNightMix48 / dayWarm48 全部由 R47 光伏曲线
 * pvDaylightFactor47（6–18 时正弦、正午 1、夜间 0）派生，与光伏出力同源对齐：
 * 夜混 = 1 − 日光因子；暖调带 = 日光因子落在 (0, warmBand) 的晨昏时段。
 * applyDayNight48 沿 R13 插值面写既有 3 盏基础光源（sun/hemi/amb）+ 曝光/雾/背景/
 * 窗光/灯带，并把 R44 灯面（LIGHT44.mats 登记）按夜混相对提亮（Andon 为自发光件、
 * 随场景压暗自然醒目）；零新增光源、零新增几何（DrawCall 不变）。班次/产能/人工
 * 口径仍走 R13 班次表（08:00/20:00 交接）不变，nightMixAt 保留为 __r13 班次读数；
 * 视觉入夜时点自 R48 起由班次交接改为日落（18 时，与光伏停发同刻），晨间 6 时回升。 */
function wi48Clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }
function wi48Params(p){
  var C = CONFIG.r48.whatif; p = p || {};
  var otOpts = CONFIG.r69.overtimeHours;
  var ot = p.otHours == null ? CONFIG.r69.defOvertimeHours : Math.round(+p.otHours);
  if(otOpts.indexOf(ot) < 0) ot = CONFIG.r69.defOvertimeHours;
  return { mult: wi48Clamp(p.mult == null ? C.defMult : +p.mult, C.demandMultMin, C.demandMultMax),
           fluct: wi48Clamp(p.fluct == null ? C.defFluct : +p.fluct, C.rawFluctMin, C.rawFluctMax),
           delay: wi48Clamp(p.delay == null ? C.defDelay : +p.delay, 0, C.supDelayMaxMin),
           peak: !!p.peak,
           otHours: ot, ster2: !!p.ster2 };
}
/* ---------- R69 · 推演扩杠杆口径（全部复用模拟自身公式） ----------
 * wi69SterBuilt69：第二灭菌链是否已建成（建成则扩链杠杆无增量）。
 * wi69SterThru69：扩链开启且未建成时 = 单链吞吐 × CONFIG.r69.ster2Factor
 * （1.95× 实测口径）；其余情形与 R48 的 wi48SterThru 逐值一致（中立恒等）。
 * wi69CapPerMin69：nominalCapPerMin 同式重算，仅灭菌项换扩链口径——
 * nominalCapPerMin 本体一字不动（交期核定仍走原式）。
 * wi69OtLabor69：加班人力 = shiftSegments 逐段 minutes × laborPerMin ×
 * staffLaborFactor（accrueShiftLabor 工时账同式），自推演到达窗终点起算。 */
function wi69SterBuilt69(){ return (typeof STER2 !== "undefined" && !!STER2.built); }
function wi69SterThru69(p, ster2On){
  if(!ster2On || wi69SterBuilt69()) return wi48SterThru(p);
  return S.sterilize * sterProcOf(p).flowFactor * shiftCapacityFactor() * CONFIG.r69.ster2Factor;
}
function wi69CapPerMin69(p, ster2On){
  if(!ster2On || wi69SterBuilt69()) return nominalCapPerMin(p);
  var cf = shiftCapacityFactor();
  var fill = Math.max(1, activeLines().length) * S.filler * p.fillFactor * cf;
  var blend = S.tanks * CONFIG.blendPerTank * p.blendFactor * cf;
  var ster = S.sterilize * sterProcOf(p).flowFactor * cf * CONFIG.r69.ster2Factor;
  return Math.max(60, Math.min(S.supply * cf, blend, ster, fill));
}
function wi69OtLabor69(t0, horizonMin, otMin){
  if(otMin <= 0) return 0;
  var segs = shiftSegments(t0 + horizonMin, otMin), cost = 0;
  segs.forEach(function(sg){ cost += sg.minutes * sg.laborPerMin * staffLaborFactor(sg.key); });
  return Math.round(cost * 100) / 100;
}
function wi48SterThru(p){ return S.sterilize * sterProcOf(p).flowFactor * shiftCapacityFactor() * ((typeof STER2 !== "undefined" && STER2.built) ? 2 : 1); }
function wi48UtilUnit(){
  var U = CONFIG.utilities;
  return U.water.perFlow * U.water.pricePerM3 + U.power.perFlow * U.power.pricePerKwh + U.steam.perFlow * U.steam.pricePerKg;
}
function wi48UnitCost(pid, fluct){
  var p = prodById(pid) || product;
  return (p.cost - rawCostPerBottle(p)) + rawCostPerBottle(p) * MARKET.idx * (1 + fluct) + wi48UtilUnit();
}
function wi48Simulate(prm, ignoreStall){
  var H = CONFIG.r48.whatif.horizonMin, t0 = S.simMin;
  var otMin69 = (prm.otHours || 0) * 60, loopH69 = H + otMin69;   /* R69：加班分钟只续产、不再新增到达 */
  var FULL = CONFIG.r2.rawTankBottlesPerFull;
  var work = [];
  var rem0 = Math.max(0, S.orderTarget - S.orderDone);
  if(rem0 > 0) work.push({ pid: product.id, qty: rem0, due: (S.orderDueMin || t0) - t0, started: false });
  ORDERQ.forEach(function(q){ work.push({ pid: q.pid, qty: q.target, due: q.dueMin - t0, started: false }); });
  var se = seasonInfo29(t0);
  var demandF = prm.peak ? se.demand : 1;
  var expInterval = CONFIG.r18.sat.arrivalBaseMin * satIntervalFactor() / demandF;
  var expSize = (CONFIG.r18.sat.sizeMin + CONFIG.r18.sat.sizeMax) / 2 * satSizeFactor() * demandF;
  var stock = RAW.level * FULL, safetyQty = CONFIG.r13.raw.safetyFrac * FULL;
  var tankerEta = null;
  if(RAW.tanker === "ordered") tankerEta = Math.max(0, RAW.tankerLeft) + ((RAW.curSupplier === "b") ? prm.delay : 0);
  if(RAW.tanker === "unloading") tankerEta = 0;
  var supB = CONFIG.r35.suppliers.b;
  var sterBacklog = Math.max(0, stations[2].queue || 0);
  var arrAcc = 0, arrIdx = 0, arrived = 0, done = 0, fine = 0, stallMin = 0, firstStall = null;
  var waitWeighted = 0, waitBottles = 0, firstDoneMin = null;
  var producedBy = {};
  for(var m = 1; m <= loopH69; m++){
    if(m <= H) arrAcc += (expSize / expInterval) * prm.mult;   /* R69：加班段（m > H）到达停止累积 */
    while(arrAcc >= expSize){
      arrAcc -= expSize;
      var ap = PRODUCTS[arrIdx % PRODUCTS.length]; arrIdx++;
      var ahead = work.reduce(function(a, w){ return a + w.qty; }, 0), sz = Math.round(expSize);
      work.push({ pid: ap.id, qty: sz, due: m + dueOffsetMin(sz, ahead, ap), started: false });
      arrived++;
    }
    if(tankerEta !== null && m >= tankerEta){ stock = Math.max(stock, fillTargetFor(RAW.orderMode, stock / FULL) * FULL); tankerEta = null; }
    if(tankerEta === null && stock <= safetyQty) tankerEta = m + supB.leadMin + prm.delay;
    var head = work[0];
    if(head){
      var hp = prodById(head.pid) || product;
      if(!head.started){ head.started = true; var w0 = sterBacklog / Math.max(1, wi69SterThru69(hp, prm.ster2)); waitWeighted += w0 * head.qty; waitBottles += head.qty; }
      var rate = wi69CapPerMin69(hp, prm.ster2), thru = wi69SterThru69(hp, prm.ster2);
      var want = Math.min(rate, head.qty);
      var got = ignoreStall ? want : Math.min(want, Math.max(0, stock));
      if(got < want - 1e-9){ stallMin += (want - got) / rate; if(firstStall === null) firstStall = m; }
      stock -= got;
      sterBacklog = Math.max(0, sterBacklog + got - thru);
      head.qty -= got;
      producedBy[head.pid] = (producedBy[head.pid] || 0) + got;
      if(head.qty <= 1e-9){
        work.shift(); done++;
        var over = Math.max(0, m - head.due);
        if(over > 0) fine += Math.round(Math.round(over * 10) / 10 * CONFIG.r12.penaltyPerMinute);
        if(firstDoneMin === null) firstDoneMin = m;
      }
    } else {
      sterBacklog = Math.max(0, sterBacklog - wi69SterThru69(product, prm.ster2));
    }
  }
  var revenue = 0, varCost = 0, producedTotal = 0;
  Object.keys(producedBy).forEach(function(pid){
    var p = prodById(pid); if(!p) return;
    revenue += producedBy[pid] * p.price;
    varCost += producedBy[pid] * wi48UnitCost(pid, prm.fluct);
    producedTotal += producedBy[pid];
  });
  var otLabor69 = wi69OtLabor69(t0, H, otMin69);
  var fixed = CONFIG.fixedCostPerHour * (loopH69 / 60) + otLabor69;   /* R69：固定费按含加班的总时长续延 + 加班人力（工时账口径）；ot=0 时与 R48 基线逐值一致 */
  return { doneOrders: done, arrivedOrders: arrived, fine: fine, profit: revenue - varCost - fixed - fine,
           revenue: revenue, varCost: varCost, fixedCost: fixed, otHours: prm.otHours || 0, otLaborCost: otLabor69, ster2On: !!prm.ster2, producedTotal: Math.round(producedTotal),
           stallMin: Math.round(stallMin * 10) / 10, firstStallMin: firstStall,
           sterWaitAvg: waitBottles > 0 ? Math.round(waitWeighted / waitBottles * 10) / 10 : 0,
           sterBacklogEnd: Math.round(sterBacklog),
           backlogLeft: Math.round(work.reduce(function(a, w){ return a + w.qty; }, 0)), firstDoneMin: firstDoneMin };
}
function wi48Run(p){
  var prm = wi48Params(p);
  var main = wi48Simulate(prm, false), smooth = wi48Simulate(prm, true);
  var base = wi48Simulate(wi48Params({}), false);
  return { params: prm, horizonMin: CONFIG.r48.whatif.horizonMin, scenario: main, smooth: smooth, baseline: base,
           profitLo: main.profit, profitHi: smooth.profit,
           marginal69: Math.round((main.profit - base.profit) * 100) / 100,   /* R69：边际收益 = 杠杆情景利润 − 中立基线利润（单列） */
           sterThruBase69: Math.round(wi69SterThru69(product, false) * 10) / 10, sterThruLever69: Math.round(wi69SterThru69(product, prm.ster2) * 10) / 10, sterBuilt69: wi69SterBuilt69(),
           capRateNow: nominalCapPerMin(product), rawUnitNow: marketUnitPrice(product),
           queueNow: ORDERQ.length, sterQueueNow: Math.round(stations[2].queue || 0),
           seasonDemand: Math.round(seasonInfo29(S.simMin).demand * 1000) / 1000,
           rawLevel: Math.round(RAW.level * 1000) / 1000, tanker: RAW.tanker, curSupplier: RAW.curSupplier || "a" };
}
/* ---------- B · 昼夜节律 ---------- */
function dayPhase48(min){
  var f = pvDaylightFactor47(min), h = ((min / 60) % 24 + 24) % 24;
  if(f <= 0) return { key: "night", label: "夜间", short: "夜" };
  if(f >= 0.85) return { key: "day", label: "昼间", short: "昼" };
  if(h < 12) return { key: "dawn", label: "晨间回升", short: "晨" };
  return { key: "dusk", label: "黄昏", short: "昏" };
}
function dayNightMix48(min){ return 1 - pvDaylightFactor47(min); }
function dayWarm48(min){
  var f = pvDaylightFactor47(min), B = CONFIG.r48.daynight.warmBand;
  if(f <= 0 || f >= B) return 0;
  return 1 - f / B;
}
var _duskSunC48 = null;
function applyDayNight48(min){
  if(!_dayFogC){ _dayFogC = new THREE.Color(CONFIG.light.fogColor); _nightFogC = new THREE.Color(CONFIG.r13.night.fogColor); _daySunC = new THREE.Color(CONFIG.light.sunColor); _nightSunC = new THREE.Color(0x8fb4ff); _dayWinC = new THREE.Color(0x39525e); _nightWinC = new THREE.Color(0xffca7a); }
  if(!_duskSunC48) _duskSunC48 = new THREE.Color(CONFIG.r48.daynight.duskWarm);
  var nmix = dayNightMix48(min), NL = CONFIG.r13.night, LL = CONFIG.light;
  D.shiftLights.sun.intensity = LL.sunIntensity + (NL.sunIntensity - LL.sunIntensity) * nmix;
  D.shiftLights.sun.color.copy(_daySunC).lerp(_nightSunC, nmix);
  var warm = dayWarm48(min);
  if(warm > 0) D.shiftLights.sun.color.lerp(_duskSunC48, warm * CONFIG.r48.daynight.warmLerp);   /* R48：晨昏暖调 */
  D.shiftLights.hemi.intensity = LL.hemiIntensity + (NL.hemiIntensity - LL.hemiIntensity) * nmix;
  D.shiftLights.amb.intensity = LL.ambientIntensity + (NL.ambientIntensity - LL.ambientIntensity) * nmix;
  renderer.toneMappingExposure = LL.exposure + (NL.exposure - LL.exposure) * nmix;
  if(scene.fog) scene.fog.color.copy(_dayFogC).lerp(_nightFogC, nmix);
  var wantNightBg = nmix > 0.5;
  if(D.dayBg && D.nightBg && wantNightBg !== D.nightBgOn){ D.nightBgOn = wantNightBg; scene.background = wantNightBg ? D.nightBg : D.dayBg; }
  for(var nwi = 0; nwi < D.nightWindowMats.length; nwi++){
    var wm = D.nightWindowMats[nwi];
    wm.emissive.copy(_dayWinC).lerp(_nightWinC, nmix);
    wm.emissiveIntensity = 0.5 + (NL.windowEmissive - 0.5) * nmix;
  }
  if(D.nightStripMat) D.nightStripMat.emissiveIntensity = 0.05 + (NL.stripEmissive - 0.05) * nmix;
  if(typeof LIGHT44 !== "undefined" && LIGHT44.mats){   /* R48：R44 冷白/暖黄灯面按夜混相对提亮，夜间更醒目 */
    var boost = 1 + CONFIG.r48.daynight.lampBoost * nmix;
    for(var lmi = 0; lmi < LIGHT44.mats.length; lmi++){ var pm48 = LIGHT44.mats[lmi]; pm48.mat.color.copy(pm48.base).multiplyScalar(boost); }
  }
}
/* ---------- A · 面板 ---------- */
var WI48 = { peak: false, ster2: false, last: null };   /* R69：ster2 = 灭菌扩链杠杆开关（面板态、不进存档，与 peak 同纪律） */
function wi48BaseLine(){
  var el = document.getElementById("wiBase48"); if(!el) return;
  el.textContent = "基线（当前台账）：当前产品「" + product.name + "」名义产能 " + Math.round(nominalCapPerMin(product)) + " 瓶/分（nominalCapPerMin）· 原料现价 ¥" + marketUnitPrice(product).toFixed(3) + "/瓶（marketUnitPrice，指数 " + MARKET.idx.toFixed(2) + "）· 当前单剩余 " + fmt(Math.max(0, S.orderTarget - S.orderDone)) + " 瓶 + 队列 " + ORDERQ.length + " 单 · 灭菌队列 " + fmt(Math.round(stations[2].queue || 0)) + " 瓶 · 罐存 " + Math.round(RAW.level * 100) + "%（在途：" + (RAW.tanker === "ordered" ? (RAW.curSupplier === "b" ? "乙" : "甲") + "单余 " + Math.ceil(RAW.tankerLeft) + " 分" : RAW.tanker) + "）· 当前季节需求 ×" + seasonInfo29(S.simMin).demand.toFixed(2) + "（" + seasonInfo29(S.simMin).name + "）";
}
function wi48Money(v){ return (v < 0 ? "−¥" : "¥") + fmt(Math.round(Math.abs(v))); }
function wi48Delta(cur, base, money){
  var d = cur - base;
  if(Math.abs(d) < (money ? 0.5 : 0.05)) return "（与基线持平）";
  var s = money ? wi48Money(Math.abs(d)) : (Math.round(Math.abs(d) * 10) / 10);
  return "（基线 " + (money ? wi48Money(base) : (Math.round(base * 10) / 10)) + "，" + (d > 0 ? "+" : "−") + s + "）";
}
function wi48Render(){
  var out = document.getElementById("wiOut48"); if(!out) return;
  if(typeof taskMark30 === "function") taskMark30("whatif57");   /* R57：新手任务「做一次情景推演」挂推演执行同点（按钮与探针同路） */
  var g = function(id){ var e = document.getElementById(id); return e ? parseFloat(e.value) : 0; };
  var prm = { mult: g("wiMult48"), fluct: g("wiFluct48") / 100, delay: g("wiDelay48"), peak: WI48.peak, otHours: g("wiOt69"), ster2: WI48.ster2 };
  var r = wi48Run(prm); WI48.last = r;
  var s = r.scenario, b = r.baseline;
  var lines = [];
  lines.push("推演周期：未来 " + fmt(r.horizonMin) + " 仿真分钟（1 个生产日）· 参数：需求 ×" + r.params.mult.toFixed(2) + " / 原料价 " + (r.params.fluct >= 0 ? "+" : "") + Math.round(r.params.fluct * 100) + "% / 乙延迟 +" + r.params.delay + " 分 / 旺季" + (r.params.peak ? "开（季节需求 ×" + r.seasonDemand + "，seasonInfo29）" : "关") + " / 加班 +" + r.params.otHours + " 小时 / 灭菌扩链" + (r.params.ster2 ? "开" : "关"));
  lines.push("预计完成订单：" + s.doneOrders + " 单 " + wi48Delta(s.doneOrders, b.doneOrders) + " · 推演期新到达 " + s.arrivedOrders + " 单 · 期末未完 " + fmt(s.backlogLeft) + " 瓶");
  lines.push("　假设：当前单剩余 + 队列逐单 FIFO；产能 = nominalCapPerMin（交期核定同式）；新单到达 = 到达模型期望（间隔 " + CONFIG.r18.sat.arrivalBaseMin + " 分 × 满意度间隔因子 ÷ 季节、规模均值 × 满意度规模因子 × 季节、产品按目录轮转，逐单交期 dueOffsetMin 核定）");
  lines.push("预计迟交罚金：" + wi48Money(s.fine) + " " + wi48Delta(s.fine, b.fine, true));
  lines.push("　假设：settleOrderDue 同式——每单逾期分钟（0.1 取整）× ¥" + CONFIG.r12.penaltyPerMinute + "/分（CONFIG.r12.penaltyPerMinute）");
  lines.push("灭菌瓶颈等待：平均 " + s.sterWaitAvg + " 分/单 " + wi48Delta(s.sterWaitAvg, b.sterWaitAvg) + " · 期末灭菌队列 " + fmt(s.sterBacklogEnd) + " 瓶");
  lines.push("　假设：等待 = 灭菌段账队列量 ÷ 灭菌链吞吐（S.sterilize × 产品 flowFactor × 班次系数 × 链数，与 nominalCapPerMin 灭菌项同式），逐单开工点采样按量加权");
  lines.push("预计毛利区间：" + wi48Money(r.profitLo) + " ~ " + wi48Money(r.profitHi) + "（基线点估计 " + wi48Money(b.profit) + "）");
  lines.push("　假设：收入 = 完成瓶数 × 产品标价；成本 = 非原料变动（cost − 原料基准价）+ 原料 marketUnitPrice × (1 + 波动) + 公用工程 perFlow 口径（¥" + wi48UtilUnit().toFixed(4) + "/瓶）+ 固定费 ¥" + fmt(CONFIG.fixedCostPerHour) + "/时 × 24 时 − 罚金；下限含断料停产 " + s.stallMin + " 分与罚金全额、上限为供应不断的顺畅口径（两端同式、只差断料）");
  lines.push("断料推演：预计断料停产 " + s.stallMin + " 分" + (s.firstStallMin !== null ? "（首次约在推演第 " + s.firstStallMin + " 分）" : "") + "——补货口径：罐存跌至安全线 " + Math.round(CONFIG.r13.raw.safetyFrac * 100) + "% 即按乙提前期 " + CONFIG.r35.suppliers.b.leadMin + " 分 + 加码 " + r.params.delay + " 分下单，到货按补料模式补至目标液位");
  lines.push("加班杠杆（R69）：延长 " + s.otHours + " 小时" + (s.otHours > 0 ? "——到达窗（" + fmt(r.horizonMin) + " 分）后按名义产能（nominalCapPerMin 同式 + 扩链口径）续产 " + (s.otHours * 60) + " 分钟清队列、不再新增到达；额外人力 " + wi48Money(s.otLaborCost) + "（工时账口径：shiftSegments 逐段 minutes × laborPerMin × 排班系数，与 accrueShiftLabor 同式）+ 固定费续延 ¥" + fmt(CONFIG.fixedCostPerHour * s.otHours) + " 已计入上方毛利" : "（中立位：无额外成本）"));
  lines.push("灭菌扩链杠杆（R69）：" + (r.params.ster2 ? (r.sterBuilt69 ? "已开启，但第二条灭菌链已建成——吞吐维持既有双链口径 " + r.sterThruLever69 + " 瓶/分、无增量" : "已开启——灭菌吞吐 " + r.sterThruBase69 + " → " + r.sterThruLever69 + " 瓶/分（×" + CONFIG.r69.ster2Factor + " 实测折算，R26 定案：单链总完工 " + CONFIG.r69.ster2SingleMin + " 分 → 双链 " + CONFIG.r69.ster2DualMin + " 分）；上方灭菌等待与迟交罚金已按扩链口径重算") : "关（单链口径：灭菌吞吐 " + r.sterThruBase69 + " 瓶/分）") + "；投资 ¥" + fmt(CONFIG.r69.ster2CostYuan) + " / 工期 " + CONFIG.r69.ster2BuildMin + " 分钟（CONFIG.r37.ster2 既有投资口径）仅作参考标注、不计入当日推演成本");
  lines.push("边际收益（R69 单列）：杠杆情景毛利 − 中立基线毛利 = " + wi48Money(r.marginal69) + "（已扣加班额外人力与固定费续延；扩链投资不在当日成本内，见上行）");
  lines.push("※ 以上全部为推演值、非实测；近似：班次产能系数按当前值恒定外推、到达取期望不抽样、乙的延迟/少送概率不抽定、促销让利未计入收入。");
  out.textContent = lines.join("\n");
  wi48BaseLine();
}
document.addEventListener("click", function(ev){
  if(!ev.target) return;
  if(ev.target.id === "wiRunBtn48") wi48Render();
  if(ev.target.id === "wiPeakBtn48"){
    WI48.peak = !WI48.peak;
    ev.target.classList.toggle("on", WI48.peak);
    ev.target.setAttribute("aria-pressed", WI48.peak ? "true" : "false");
    ev.target.textContent = WI48.peak ? "旺季：开（季节需求因子计入）" : "旺季：关（季节需求因子不计）";
  }
  if(ev.target.id === "wiSterBtn69"){
    WI48.ster2 = !WI48.ster2;
    ev.target.classList.toggle("on", WI48.ster2);
    ev.target.setAttribute("aria-pressed", WI48.ster2 ? "true" : "false");
    ev.target.textContent = WI48.ster2 ? "灭菌扩链：开（吞吐 ×1.95 推演）" : "灭菌扩链：关（单链口径）";
  }
});
document.addEventListener("input", function(ev){
  if(!ev.target) return;
  if(ev.target.id === "wiMult48"){ var o1 = document.getElementById("wiMultOut48"); if(o1) o1.textContent = "×" + parseFloat(ev.target.value).toFixed(2); }
  if(ev.target.id === "wiFluct48"){ var o2 = document.getElementById("wiFluctOut48"); if(o2) o2.textContent = (parseFloat(ev.target.value) > 0 ? "+" : "") + ev.target.value + "%"; }
  if(ev.target.id === "wiDelay48"){ var o3 = document.getElementById("wiDelayOut48"); if(o3) o3.textContent = "+" + ev.target.value + " 分"; }
  if(ev.target.id === "wiOt69"){ var o4 = document.getElementById("wiOtOut69"); if(o4) o4.textContent = "+" + ev.target.value + " 小时"; }
});
window.__r48 = function(){
  return { cfg: CONFIG.r48,
           daynight: { phase: dayPhase48(S.simMin), mix: Math.round(dayNightMix48(S.simMin) * 1000) / 1000, warm: Math.round(dayWarm48(S.simMin) * 1000) / 1000,
                       daylight: Math.round(pvDaylightFactor47(S.simMin) * 1000) / 1000, tou: touTierAt(S.simMin),
                       lampMats: (typeof LIGHT44 !== "undefined" && LIGHT44.mats) ? LIGHT44.mats.length : 0 },
           whatif: WI48.last ? { params: WI48.last.params, scenario: WI48.last.scenario, baseline: WI48.last.baseline, profitLo: WI48.last.profitLo, profitHi: WI48.last.profitHi } : null,
           baselineNow: { capRate: Math.round(nominalCapPerMin(product)), rawUnit: Math.round(marketUnitPrice(product) * 1000) / 1000, queue: ORDERQ.length, sterQueue: Math.round(stations[2].queue || 0) } };
};
function wi48Fingerprint(){
  return { simMin: S.simMin, profit: Math.round(totalProfit() * 100) / 100, fine: totalFine(), q: ORDERQ.length,
           raw: Math.round(RAW.level * 1e6) / 1e6, fin: S.finished, done: ORDERS_DONE,
           pv: Math.round((ESG.pvGenKwh || 0) * 1000) / 1000 };
}
window.__r48Probe = {
  whatifRun: function(){
    var f0 = wi48Fingerprint();
    var base = wi48Run({});
    var pure = JSON.stringify(f0) === JSON.stringify(wi48Fingerprint());
    var capDiff = Math.abs(base.capRateNow - nominalCapPerMin(product));
    var rawDiff = Math.abs(base.rawUnitNow - marketUnitPrice(product));
    /* 独立 FIFO 排空交叉验：探针侧用独立算式重算当前单在基线下的完成分钟——
       剩余 ÷ nominalCapPerMin，断料窗按「罐存耗尽点 vs 在途/触发补货到达点」独立插入
       （触发补货：罐存跌至安全线即按乙基线提前期 34 分下单，与推演同口径但独立实现）。 */
    var drainDiff = 0, drainNote = "无当前单或推演未完成首单，跳过";
    var rem = Math.max(0, S.orderTarget - S.orderDone);
    if(rem > 0 && base.scenario.firstDoneMin !== null){
      var rate = nominalCapPerMin(product), FULL = CONFIG.r2.rawTankBottlesPerFull;
      var eta = rem / rate, stock0 = RAW.level * FULL, safety = CONFIG.r13.raw.safetyFrac * FULL;
      var empty = stock0 / rate, arr = null;
      if(RAW.tanker === "ordered") arr = Math.max(0, RAW.tankerLeft);
      else arr = Math.max(0, (stock0 - safety) / rate) + CONFIG.r35.suppliers.b.leadMin;
      if(arr !== null && arr > empty && empty < eta) eta += (arr - empty);
      drainDiff = Math.abs(eta - base.scenario.firstDoneMin);
      drainNote = "探针独立排空 " + (Math.round(eta * 10) / 10) + " 分 vs 推演首单完成 " + base.scenario.firstDoneMin + " 分";
    }
    var fine1 = wi48Run({ mult: 1 }).scenario.fine;
    var fine12 = wi48Run({ mult: 1.2 }).scenario.fine;
    var fine15 = wi48Run({ mult: 1.5 }).scenario.fine;
    var mono = fine15 >= fine12 && fine12 >= fine1;
    var pure2 = JSON.stringify(f0) === JSON.stringify(wi48Fingerprint());
    return { pure: pure && pure2, capDiff: capDiff, rawDiff: rawDiff, drainDiff: Math.round(drainDiff * 10) / 10, drainNote: drainNote,
             fineByMult: { m10: fine1, m12: fine12, m15: fine15 }, mono: mono,
             baseDone: base.scenario.doneOrders, baseFine: base.scenario.fine, baseStall: base.scenario.stallMin,
             ok: pure && pure2 && capDiff === 0 && rawDiff < 1e-9 && drainDiff <= 1.5 && mono };
  },
  dayNightRun: function(){
    function sample(min){
      applyDayNight48(min);
      var f = pvDaylightFactor47(min);
      return { min: min, f: Math.round(f * 1000) / 1000, mix: Math.round(dayNightMix48(min) * 1000) / 1000,
               phase: dayPhase48(min).key, warm: Math.round(dayWarm48(min) * 1000) / 1000,
               sun: Math.round(D.shiftLights.sun.intensity * 1000) / 1000,
               sunR: Math.round(D.shiftLights.sun.color.r * 1000) / 1000, sunB: Math.round(D.shiftLights.sun.color.b * 1000) / 1000,
               pvKw: Math.round(CONFIG.r47.pv.capacityKw * f * CONFIG.r47.pv.derate * 10) / 10 };
    }
    var noon = sample(720), dusk = sample(1050), mid = sample(0), dawn = sample(390);
    applyDayNight48(S.simMin);   /* 恢复当前仿真时刻氛围 */
    var lc = 0; scene.traverse(function(o){ if(o.isLight) lc++; });
    var LL = CONFIG.light, NL = CONFIG.r13.night;
    var checks = {
      noonDay: noon.f === 1 && noon.mix === 0 && noon.phase === "day" && Math.abs(noon.sun - LL.sunIntensity) < 1e-6 && noon.pvKw === Math.round(CONFIG.r47.pv.capacityKw * CONFIG.r47.pv.derate * 10) / 10,
      midnightNight: mid.f === 0 && mid.mix === 1 && mid.phase === "night" && Math.abs(mid.sun - NL.sunIntensity) < 1e-6 && mid.pvKw === 0,
      duskWarm: dusk.phase === "dusk" && dusk.warm > 0.3 && dusk.sunR > dusk.sunB,
      dawnRise: dawn.f > 0 && dawn.f < 1 && dawn.phase === "dawn" && dawn.sun > NL.sunIntensity && dawn.sun < LL.sunIntensity,
      aligned: [noon, dusk, mid, dawn].every(function(s2){ return Math.abs(s2.mix - (1 - s2.f)) < 0.002; }),
      lightsSame: lc === LIGHT44.baseLights && lc === 3
    };
    return { noon: noon, dusk: dusk, midnight: mid, dawn: dawn, checks: checks,
             ok: checks.noonDay && checks.midnightNight && checks.duskWarm && checks.dawnRise && checks.aligned && checks.lightsSame };
  }
};
window.__r48Check = function(){
  var c47 = window.__r47Check();
  var out = {}; Object.keys(c47).forEach(function(k){ out[k] = c47[k]; });
  out.r48 = window.__r48();
  var wi = window.__r48Probe.whatifRun(), dn = window.__r48Probe.dayNightRun();
  out.r48assert = { whatifOk: wi.ok, dayNightOk: dn.ok, panel: !!document.getElementById("wiOut48") && !!document.getElementById("wiRunBtn48") && !!document.getElementById("wiMult48"),
                    pure: wi.pure, capDiff: wi.capDiff, rawDiff: wi.rawDiff, drainDiff: wi.drainDiff, mono: wi.mono, whOk: window.__whCheck().ok };
  out.r48assert.ok = out.r48assert.whatifOk && out.r48assert.dayNightOk && out.r48assert.panel && out.r48assert.whOk;
  return out;
};
try { wi48BaseLine(); } catch(e48){}

