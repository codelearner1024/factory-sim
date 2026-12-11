"use strict";
/* ================= [M1] R37 · 灭菌排队可视化 + 第二灭菌链（STER37 / STER2） =================
 * 段模型（STER37.segs）：灭菌队列池 stations[2].queue 之上的批次分段账——一段 = 一批
 * 调配料出料后进入灭菌队列的份额。入队归属：blendMove 流入记到「当前开放段」（归属
 * 当刻 STER_FEED 批次），出料完成点（advanceBlendBatch）关闭开放段；消耗按段推进。
 * 不变量：Σ seg.vol ≡ ster.queue（stepSterChains37 每步 sterSegReconcile37 对账，
 * 旧档恢复等造成的漂移按 STER_FEED 归属补段/裁尾，绝不静默丢量）。
 * 链模型：链 1 = 既有灭菌链（CIP 即 stations[2].cipLeft 旧口径）；STER2 建成后链 2
 * 上线（CIP 独立记 STER2.cipLeft，一链清洗另一链照常）。每条链同一时刻只处理一段，
 * 段内速率 = S.sterilize × 该段产品 flowFactor（与单链旧口径同式）；单链时一条链可
 * 在一步内跨段连续处理（与旧连续流口径一致），双链时两段并行。
 * 调度规则（CONFIG.r37.priority）：先到先服务；某段产品对应产线已等料或其无菌分区
 * 预计断供 ≤ starveEtaMin 分钟时，该段可越过队首上链——每次插队 log + STER37.jumps
 * 留痕（seg/被越段/原因/时刻），探针可逐条核对，不许静默插队。
 * 预计断供（lineEta37）：本产品分区余量 ÷ 本线当前灌装速率（满速口径）；线停/换型/
 * 故障/保养时不外推（返回 Infinity 并在卡上标「未在消耗」），分区已空返回 0。 */
var STER37 = { segs: [], open: null, doneSegs: [], jumps: [], injSeq: 0 };
var STER2 = { built: false, building: null, spent: 0, cipLeft: 0, sinceCip: 0 };
function sterSegTotal37(){ return STER37.segs.reduce(function(a, s){ return a + s.vol; }, 0); }
function sterSegEnsureOpen37(){
  if(STER37.open) return STER37.open;
  var seg = { key: traceFeedKey(), num: STER_FEED.num, pid: STER_FEED.productId, vol: 0, bornMin: S.simMin, startedMin: null, doneMin: null, chain: -1, open: true };
  STER37.segs.push(seg); STER37.open = seg;
  return seg;
}
function sterSegClose37(){ if(STER37.open){ STER37.open.open = false; if(STER37.open.volBorn37 == null) STER37.open.volBorn37 = STER37.open.vol; STER37.open = null; } }
function sterSegInflow37(v){ if(v > 0) sterSegEnsureOpen37().vol += v; }
function sterSegInject37(pid, vol, tagNum){
  var seg = { key: "inj37-" + pid + "-" + (++STER37.injSeq), num: tagNum, pid: pid, vol: vol, bornMin: S.simMin, startedMin: null, doneMin: null, chain: -1, open: false };
  STER37.segs.push(seg);
  stations[2].queue += vol;
  return seg;
}
function sterSegClear37(){ STER37.segs.length = 0; STER37.open = null; }
function sterSegReconcile37(){
  var pool = stations[2].queue, sum = sterSegTotal37();
  if(pool - sum > 0.5){
    var seg = { key: traceFeedKey(), num: STER_FEED.num, pid: STER_FEED.productId, vol: pool - sum, bornMin: S.simMin, startedMin: null, doneMin: null, chain: -1, open: false };
    STER37.segs.push(seg);
  } else if(sum - pool > 0.5){
    var excess = sum - pool;
    for(var i = STER37.segs.length - 1; i >= 0 && excess > 0.001; i--){
      var s = STER37.segs[i], cut = Math.min(s.vol, excess);
      s.vol -= cut; excess -= cut;
      if(s.vol <= 0.001){ STER37.segs.splice(i, 1); if(STER37.open === s) STER37.open = null; }
    }
  }
}
function lineEta37(l){
  var part = asepticOf36(l.pid);
  if(part <= 1) return 0;
  var active = l.on && S.running && l.faultLeft <= 0 && (l.maintLeft || 0) <= 0 && (l.coLeft || 0) <= 0 && !l.drainTo;
  if(!active) return Infinity;
  var rate = l.fillRate();
  return rate > 0 ? part / rate : Infinity;
}
function segPriority37(seg){
  return lines.some(function(l){
    if(l.pid !== seg.pid || !l.on) return false;
    var eta = lineEta37(l);
    return eta <= CONFIG.r37.priority.starveEtaMin;
  });
}
function sterChainCipLeft37(ci){ return ci === 0 ? stations[2].cipLeft : (STER2.built ? STER2.cipLeft : 0); }
function sterChainSeg37(ci){ for(var i = 0; i < STER37.segs.length; i++) if(STER37.segs[i].chain === ci) return STER37.segs[i]; return null; }
function sterPickNextSeg37(ci){
  var cands = STER37.segs.filter(function(s){ return s.chain < 0 && s.vol > 0.001; });
  if(!cands.length) return null;
  var head = cands[0], pick = head;
  for(var i = 0; i < cands.length; i++){
    if(segPriority37(cands[i])){ pick = cands[i]; break; }
  }
  if(pick !== head){
    var pn = (prodById(pick.pid) || {}).name || pick.pid;
    var hn = (prodById(head.pid) || {}).name || head.pid;
    var reason = "「" + pn + "」对应产线已等料或预计断供 ≤ " + CONFIG.r37.priority.starveEtaMin + " 分钟（断供优先规则 · CONFIG.r37.priority）";
    STER37.jumps.push({ min: Math.round(S.simMin * 10) / 10, segKey: pick.key, pid: pick.pid, overKey: head.key, overPid: head.pid, reason: reason });
    log("⏩ 灭菌插队：批次 #" + pick.num + "（" + pn + "）越过队首批次 #" + head.num + "（" + hn + "）优先上链 " + (ci + 1) + " 处理——" + reason + "。插队全程留痕（__r37().jumps），不静默。", "warn");
  }
  pick.chain = ci;
  if(pick.volBorn37 == null) pick.volBorn37 = pick.vol;
  return pick;
}
function stepSterChains37(dtMin, ster){
  sterSegReconcile37();
  var total = 0, capSum = 0;
  var nChains = STER2.built ? 2 : 1;
  for(var ci = 0; ci < nChains; ci++){
    var down = ster.faultLeft > 0 || (ster.maintLeft || 0) > 0 || sterChainCipLeft37(ci) > 0;
    if(down) continue;
    var seg = sterChainSeg37(ci);
    if(!seg) seg = sterPickNextSeg37(ci);
    if(!seg) continue;
    var rate = ster.rateFn() * sterProcOf(prodById(seg.pid) || product).flowFactor * rampF22();
    capSum += rate;
    var budget = rate * dtMin;
    while(budget > 0.001 && seg){
      var room = Math.max(0, asepticRoom36(seg.pid));
      var mv = Math.min(seg.vol, budget, room, ster.queue);
      if(mv <= 0) break;
      seg.vol -= mv; ster.queue -= mv; total += mv; budget -= mv;
      if(seg.startedMin == null) seg.startedMin = S.simMin;
      asepticSterIn36(seg.pid, mv);
      if(seg.vol <= 0.001){
        seg.vol = 0; seg.doneMin = S.simMin; seg.chain = -1;
        STER37.segs.splice(STER37.segs.indexOf(seg), 1);
        STER37.doneSegs.unshift(seg);
        if(STER37.doneSegs.length > CONFIG.r37.doneSegKeep) STER37.doneSegs.length = CONFIG.r37.doneSegKeep;
        seg = (ci === 0 && !STER2.built) ? sterPickNextSeg37(ci) : null;   /* 单链跨段连续（旧口径）；双链每链一段、不跨段抢料 */
      }
    }
  }
  ster.lastMove = total; ster.lastCap = capSum; ster.lastDt = dtMin;
  ASEPTIC.lastSterMove = total;
  return total;
}
function sterCipTick37(dtMin){
  if(!STER2.built) return;
  if(STER2.cipLeft > 0){ STER2.cipLeft = Math.max(0, STER2.cipLeft - dtMin); if(STER2.cipLeft === 0) log("第二灭菌链 CIP 清洗完成，恢复处理（第一链全程未受影响）。", "good"); }
  else if(S.cipOn && S.running){
    STER2.sinceCip += dtMin;
    if(STER2.sinceCip >= CONFIG.cipIntervalMinutes){
      STER2.sinceCip = 0; STER2.cipLeft = CONFIG.cipDurationMinutes; ESG.cipN = (ESG.cipN || 0) + 1; if(typeof tk73StationEvt73 === "function") tk73StationEvt73("cip");   /* R50：第二链 CIP 事件计数（水平衡事件源）；R73：TK73 站级事件同点落账 */
      var ce = CONFIG.utilities.cipEvent;
      chargeUtilities(curL(), ce.waterM3, ce.powerKwh, ce.steamKg, ce.waterM3 * CONFIG.r26.esg.wasteFactor);
      log("第二灭菌链到时强制 CIP 清洗，预计 " + CONFIG.cipDurationMinutes + " 分钟——第一灭菌链照常处理、队列继续推进（CIP 按链独立）。本次 CIP 消耗：水 " + ce.waterM3 + " m³ · 蒸汽 " + ce.steamKg + " kg · 电 " + ce.powerKwh + " kWh，已计入当前产品账本。");
    }
  }
}
function sterQueueCause37(pid){
  var pn = (prodById(pid) || {}).name || pid;
  var mine = STER37.segs.filter(function(s){ return s.pid === pid && s.vol > 0.001; });
  if(mine.length){
    var head = mine[0];
    if(head.chain >= 0){
      var rate = S.sterilize * sterProcOf(prodById(pid) || product).flowFactor;
      return "该产品批次 #" + head.num + " 正在灭菌链 " + (head.chain + 1) + " 处理中（剩 " + fmt(head.vol) + " 瓶 · 约 " + (rate > 0 ? Math.max(1, Math.ceil(head.vol / rate)) : "—") + " 分），处理后即入罐供料；同产品其后还有 " + (mine.length - 1) + " 批在队。";
    }
    var pos = STER37.segs.indexOf(head) + 1;
    return "该产品最近批次 #" + head.num + " 还在灭菌队列第 " + pos + " 位（前面 " + (pos - 1) + " 批 · 队列总量 " + fmt(sterSegTotal37()) + " 瓶），轮到它灭菌入罐后本线恢复供料。";
  }
  if(product.id === pid) return "该产品批次还在调配阶段（批次 #" + BP.batch + " · " + (curBlendStage() ? curBlendStage().name : "—") + "），出料后才进灭菌队列；当前队列 " + STER37.segs.length + " 批（" + fmt(sterSegTotal37()) + " 瓶）。";
  return "上游当前在产「" + product.name + "」，「" + pn + "」尚未排产——把上游切到「" + pn + "」出料灭菌后本线才有料（或把本线切到有库存的产品）。";
}
function sterStarveLogTick37(){
  lines.forEach(function(l){
    var starving = l.on && S.running && (l.coLeft || 0) <= 0 && !l.drainTo && asepticOf36(l.pid) <= 1 && l.queue <= 1 && (l.lastMove || 0) < (l.lastCap || 1) * CONFIG.starvedRatio;
    if(starving && !l._starve37){
      l._starve37 = true;
      log("⏳ " + l.name + "等料：「" + lineProd36(l).name + "」无菌分区已空 ← " + sterQueueCause37(l.pid), "bad");
    } else if(!starving && l._starve37) l._starve37 = false;
  });
}
function sterChainStates37(){
  var out = [];
  var n = STER2.built ? 2 : 1;
  for(var ci = 0; ci < n; ci++){
    var seg = sterChainSeg37(ci);
    var cip = sterChainCipLeft37(ci);
    out.push({ chain: ci + 1, cipLeft: Math.round(cip * 10) / 10,
               seg: seg ? { key: seg.key, num: seg.num, pid: seg.pid, product: (prodById(seg.pid) || {}).name || seg.pid, volLeft: Math.round(seg.vol), progress: seg.volBorn37 ? Math.round((1 - seg.vol / seg.volBorn37) * 100) : null } : null });
  }
  return out;
}
function sterChainTxt37(){
  var parts = sterChainStates37().map(function(cs){
    if(cs.cipLeft > 0) return "链 " + cs.chain + " CIP 中（剩 " + Math.ceil(cs.cipLeft) + " 分）";
    if(!cs.seg) return "链 " + cs.chain + " 空闲";
    var rate = S.sterilize * sterProcOf(prodById(cs.seg.pid) || product).flowFactor;
    return "链 " + cs.chain + " 处理批次 #" + cs.seg.num + " · " + cs.seg.product + "（剩 " + fmt(cs.seg.volLeft) + " 瓶 · 约 " + (rate > 0 ? Math.max(1, Math.ceil(cs.seg.volLeft / rate)) : "—") + " 分）";
  });
  if(!STER2.built) parts.push("链 2 未建（可投资第二灭菌链）");
  return parts.join("；");
}
function sterQueueTxt37(){
  var q = STER37.segs.filter(function(s){ return s.chain < 0 && s.vol > 0.001; });
  if(!q.length) return "无排队批次";
  return "排队 " + q.length + " 批 · 共 " + fmt(sterSegTotal37()) + " 瓶：" + q.map(function(s, i){ return "第 " + (i + 1) + " 位 #" + s.num + " " + ((prodById(s.pid) || {}).name || s.pid) + "（已等 " + Math.max(0, Math.round(S.simMin - s.bornMin)) + " 分）"; }).join("；");
}
var __ster37Sig = "";
function renderSterQueue37(){
  var el = $("sterQueue37");
  if(!el) return;
  var chains = sterChainStates37();
  var queued = STER37.segs.filter(function(s){ return s.chain < 0 && s.vol > 0.001; });
  var etaRows = lines.map(function(l){
    var part = Math.round(asepticOf36(l.pid)), eta = lineEta37(l);
    return { name: l.name, pn: lineProd36(l).name, part: part, eta: eta === Infinity ? null : Math.round(eta * 10) / 10, starving: part <= 1 };
  });
  var sig = JSON.stringify([chains, queued.map(function(s){ return [s.key, Math.round(s.vol / 50), Math.round(S.simMin - s.bornMin)]; }), etaRows, STER2.built, STER2.building ? Math.ceil(STER2.building.leftMin) : 0, STER37.jumps.length]);
  if(sig === __ster37Sig) return;
  __ster37Sig = sig;
  var html = "";
  chains.forEach(function(cs){
    html += '<div class="trow"><span>' + (cs.cipLeft > 0 ? "🧼" : cs.seg ? "🌡" : "💤") + '</span><span>灭菌链 ' + cs.chain + '</span><span class="tmeta">' + (cs.cipLeft > 0 ? "CIP 清洗中 · 剩 " + Math.ceil(cs.cipLeft) + " 分（另一链照常）" : cs.seg ? "处理批次 #" + cs.seg.num + " · " + cs.seg.product + " · 剩 " + fmt(cs.seg.volLeft) + " 瓶 · 约 " + Math.max(1, Math.ceil(cs.seg.volLeft / Math.max(1, S.sterilize * sterProcOf(prodById(cs.seg.pid) || product).flowFactor))) + " 分" : "空闲 · 等待批次") + '</span></div>';
  });
  if(!STER2.built) html += '<div class="trow"><span>🔒</span><span>灭菌链 2</span><span class="tmeta">' + (STER2.building ? "施工中 · 剩 " + Math.ceil(STER2.building.leftMin) + " 分" : "未建 · 见下方「灭菌能力扩容」投资") + '</span></div>';
  queued.forEach(function(s, i){
    html += '<div class="trow"><span>⏳</span><span>排队第 ' + (i + 1) + ' 位 · 批次 #' + s.num + '</span><span class="tmeta">' + ((prodById(s.pid) || {}).name || s.pid) + " · " + fmt(s.vol) + " 瓶 · 已等 " + Math.max(0, Math.round(S.simMin - s.bornMin)) + " 分</span></div>";
  });
  if(!queued.length && !chains.some(function(c){ return c.seg; })) html += '<div class="qempty">灭菌队列空：暂无在灭菌或排队的批次。</div>';
  etaRows.forEach(function(r){
    html += '<div class="trow"><span>' + (r.starving ? "🔴" : "🟢") + '</span><span>' + r.name + " · " + r.pn + '</span><span class="tmeta">分区 ' + fmt(r.part) + " 瓶 · " + (r.starving ? "已断供 · 等料中" : r.eta === null ? "未在消耗（线停/换型/故障）" : "预计断供约 " + r.eta + " 分后") + '</span></div>';
  });
  if(STER37.jumps.length) html += '<div class="qempty">断供优先插队累计 ' + STER37.jumps.length + " 次（每次已写生产日志并留痕 __r37().jumps）。</div>";
  el.innerHTML = html;
}
/* ---------- R37 · 第二灭菌链投资（STER2，与 PALUP 同模式） ---------- */
function buildSter2Site37(){
  removeSter2Site37();
  var X = CONFIG.layout.sterilizerSkidX, Z = CONFIG.layout.chainZ - 16, g = new THREE.Group(); scene.add(g);
  var oMat = M(0xe8641e, 0.7, 0), wMat = M(0xf5f2e8, 0.6, 0);
  function runZ(z0, z1, cx){ var n = 8; for(var i = 0; i < n; i++){ var seg = B(g, 0.1, 1.05, Math.abs(z1 - z0) / n - 0.08, i % 2 ? wMat : oMat, cx, 0, z0 + (z1 - z0) * (i + 0.5) / n); seg.castShadow = false; } }
  function runX(x0, x1, cz){ var n = 12; for(var i = 0; i < n; i++){ var seg = B(g, Math.abs(x1 - x0) / n - 0.08, 1.05, 0.1, i % 2 ? wMat : oMat, x0 + (x1 - x0) * (i + 0.5) / n, 0, cz); seg.castShadow = false; } }
  runX(X - 11, X + 11, Z - 5); runX(X - 11, X + 11, Z + 5);
  runZ(Z - 5, Z + 5, X - 11); runZ(Z - 5, Z + 5, X + 11);
  var crew = [];
  [[X - 4, Z - 1, 0.4], [X + 4.5, Z + 2, -0.5]].forEach(function(wp){
    var w = makeWorker(0xe8641e, 0xf5f2e8);
    w.g.position.set(wp[0], 0, wp[1]); w.g.rotation.y = wp[2];
    crew.push(w);
  });
  D.ster2Site = { g: g, crew: crew };
  return D.ster2Site;
}
function removeSter2Site37(){
  if(!D.ster2Site) return;
  scene.remove(D.ster2Site.g);
  D.ster2Site.crew.forEach(function(w){ scene.remove(w.g); });
  D.ster2Site = null;
}
function buildSter2Visual37(){
  removeSter2Visual37();
  var X = CONFIG.layout.sterilizerSkidX, Z = CONFIG.layout.chainZ - 16, g = new THREE.Group(); scene.add(g);
  var body = M(0xb9c6c0, 0.35, 0.9), hot = M(0xd96c4a, 0.5, 0.4);
  [[-8, body], [0, hot], [8, body]].forEach(function(col){
    var v = CY(g, 1.6, 1.6, 7, col[1], X + col[0], 3.5, Z, 14); v.castShadow = false;
  });
  var pipe = B(g, 19, 0.5, 0.5, body, X, 7.3, Z); pipe.castShadow = false;
  var base = B(g, 21, 0.4, 4.4, M(0x5a6a62, 0.8, 0), X, 0.2, Z); base.castShadow = false;
  var lamp = B(g, 0.5, 0.5, 0.5, M(0x2fbf8f, 0.4, 0), X + 10.2, 7.6, Z); lamp.castShadow = false;
  D.ster2Group = g;
  return g;
}
function removeSter2Visual37(){ if(D.ster2Group){ scene.remove(D.ster2Group); D.ster2Group = null; } }
function openSter2Confirm(){
  var C = CONFIG.r37.ster2;
  if(STER2.building){ log("🌡 第二灭菌链施工中（剩 " + Math.ceil(STER2.building.leftMin) + " 仿真分钟），完工后双链并行处理批次。", "warn"); return false; }
  if(STER2.built){ log("🌡 第二灭菌链已建成：两条链可同时各处理一个批次（只许建一次）。", "warn"); return false; }
  var body = $("ster2Body");
  if(body) body.innerHTML = "在现有灭菌区旁新建一条同规格灭菌链（预热 → 均质 → UHT 灭菌 → 冷却，工艺参数仍按产品走既有 CONFIG.sterilizeProcess）：建成后灭菌环节可<b>同时处理两个批次</b>，排队按先到先服务 + 断供优先规则调度（插队必写日志留痕），CIP 按链独立（一链清洗、另一链照常）。<br>费用 <b>¥" + fmt(C.costYuan) + "</b>：确认后立即计入当前产品（" + product.name + "）成本台账，并进当日生产日报与现金账。<br>工期 <b>" + C.buildMinutes + " 仿真分钟</b>（走仿真时钟）：期间施工区围挡 + 施工人员在场，第一灭菌链<b>照常生产不中断</b>；完工后第二链自动上线。只许建一次，重置模拟恢复未建状态。";
  var m = $("ster2Modal"); if(m) m.classList.add("show");
  return true;
}
function startSter2Build37(){
  var C = CONFIG.r37.ster2;
  var m = $("ster2Modal"); if(m) m.classList.remove("show");
  if(STER2.building || STER2.built) return false;
  curL().fixedCost += C.costYuan; S.fixedCost += C.costYuan; STER2.spent += C.costYuan;
  STER2.building = { leftMin: C.buildMinutes };
  buildSter2Site37();
  log("🌡 第二灭菌链开工：费用 ¥" + fmt(C.costYuan) + " 已计入「" + product.name + "」成本台账；灭菌区旁围挡施工 " + C.buildMinutes + " 仿真分钟，期间第一链照常生产。", "warn");
  renderKpis();
  return true;
}
function stepSter2(dtMin){
  if(!STER2.building) return;
  STER2.building.leftMin -= dtMin;
  if(STER2.building.leftMin <= 0) completeSter2Build37();
}
function completeSter2Build37(){
  taskMark30("invest");   /* R30：新手任务「完成一次投资」挂第二灭菌链完工事件 */
  removeSter2Site37();
  buildSter2Visual37();
  STER2.built = true; STER2.building = null;
  log("🌡 第二灭菌链完工上线：灭菌环节现可同时处理两个批次（各链速率 = 杀菌产能 × 产品 flowFactor），排队调度 = 先到先服务 + 断供优先（插队留痕），CIP 按链独立。", "good");
  renderKpis();
}
function ster2Reset37(){
  removeSter2Site37();
  removeSter2Visual37();
  STER2.built = false; STER2.building = null; STER2.spent = 0; STER2.cipLeft = 0; STER2.sinceCip = 0;
  sterSegClear37();
  STER37.doneSegs.length = 0; STER37.jumps.length = 0;
  __ster37Sig = "";
}
function renderSter2Card37(){
  var o = $("ster2Out"), a = $("ster2Alert"), b = $("ster2Btn");
  if(!o) return;
  var C = CONFIG.r37.ster2;
  if(STER2.built){
    o.textContent = "2 条 · 双链并行";
    if(a){ a.className = "supply-alert ok"; a.textContent = "双链并行中：" + sterChainTxt37() + "。排队调度 = 先到先服务 + 断供优先（插队留痕 " + STER37.jumps.length + " 次）。"; }
    if(b){ b.disabled = true; b.textContent = "🌡 第二灭菌链已建成（只许建一次）"; }
  } else if(STER2.building){
    o.textContent = "第 2 条施工中 · 剩 " + Math.ceil(STER2.building.leftMin) + " 分";
    if(a){ a.className = "supply-alert warn"; a.textContent = "🌡 第二链施工中：剩 " + Math.ceil(STER2.building.leftMin) + " 仿真分钟 · 第一链照常生产（" + sterChainTxt37() + "）。"; }
    if(b){ b.disabled = true; b.textContent = "🌡 施工中（剩 " + Math.ceil(STER2.building.leftMin) + " 仿真分钟）"; }
  } else {
    o.textContent = "1 条 · 单链";
    if(a){ a.className = "supply-alert ok"; a.textContent = "单链灭菌：" + sterChainTxt37() + "；" + sterQueueTxt37() + "。双产品并行时灭菌是共享瓶颈——建第二链后两批可同时处理。"; }
    if(b){ b.disabled = false; b.textContent = "🌡 新建第二灭菌链（¥" + fmt(C.costYuan) + " · 工期 " + C.buildMinutes + " 分）"; }
  }
}
$("ster2Btn").addEventListener("click", function(){ openSter2Confirm(); });
$("ster2Confirm").addEventListener("click", function(){ startSter2Build37(); });
$("ster2Cancel").addEventListener("click", function(){ $("ster2Modal").classList.remove("show"); });
window.__r37 = function(){
  return { chains: sterChainStates37(),
           queue: STER37.segs.map(function(s){ return { key: s.key, num: s.num, pid: s.pid, product: (prodById(s.pid) || {}).name || s.pid, vol: Math.round(s.vol), chain: s.chain, waitedMin: Math.round((S.simMin - s.bornMin) * 10) / 10, startedMin: s.startedMin }; }),
           jumps: STER37.jumps.slice(),
           ster2: { built: STER2.built, buildingLeftMin: STER2.building ? Math.round(STER2.building.leftMin) : null, spent: STER2.spent, cipLeft1: Math.round(STER2.cipLeft * 10) / 10 },
           lineEta: lines.map(function(l){ var e = lineEta37(l); return { line: l.name, pid: l.pid, partition: Math.round(asepticOf36(l.pid)), etaMin: e === Infinity ? null : Math.round(e * 10) / 10 }; }),
           segPoolDiff: Math.round((stations[2].queue - sterSegTotal37()) * 100) / 100 };
};
/* R37 验收探针：queueRun = 双产品各 2 批（经 sterSegInject37 同一入队记账口注入、
 * 处理全走真实 step/双链调度）单链基线 vs 建链后双链的总完工与双线等料对比；
 * jumpRun = 长批占链 + 队首同产品批 + 后排异产品批（其线已断供）→ 验优先插队与留痕。
 * 两探针均临时关故障/CIP/调配注水（S.tanks=0 使 blendMove=0、无新段流入）以隔离变量，
 * 结束恢复；构造手法与数值都在返回值里如实标注（与 migTest 造旧档同惯例）。 */
window.__r37Probe = {
  queueRun: function(){
    var saved = { tanks: S.tanks, faultsOn: S.faultsOn, cipOn: S.cipOn };
    S.faultsOn = false; S.cipOn = false; S.tanks = 0;
    if(!S.running) $("playBtn").click();
    lines.forEach(function(l){ l.on = true; });
    if(lines[0].pid !== "lemon") window.__setLineProduct36(0, "lemon");
    if(lines[1].pid !== "orange") window.__setLineProduct36(1, "orange");
    function drainParts(){ ["lemon", "orange"].forEach(function(pid){ var a = asepticOf36(pid); if(a > 0) asepticAdd36(pid, -a); }); }
    function runPhase(){
      drainParts();
      var tags = [["lemon", 6101], ["lemon", 6102], ["orange", 6201], ["orange", 6202]];
      var segs = tags.map(function(t){ return sterSegInject37(t[0], 6000, t[1]); });
      var starve = { lemon: 0, orange: 0 }, steps = 0, t0 = S.simMin;
      while(steps < 30000 && segs.some(function(s){ return s.doneMin == null; })){
        step(0.55); steps++;
        lines.forEach(function(l){ if(asepticOf36(l.pid) <= 1 && l.queue <= 1 && (l.lastMove || 0) < (l.lastCap || 1) * CONFIG.starvedRatio) starve[l.pid] = (starve[l.pid] || 0) + 0.55; });
      }
      return { totalMin: Math.round((S.simMin - t0) * 10) / 10, steps: steps, starveMin: { lemon: Math.round(starve.lemon * 10) / 10, orange: Math.round(starve.orange * 10) / 10 },
               segDoneAt: segs.map(function(s){ return s.doneMin == null ? null : Math.round((s.doneMin - t0) * 10) / 10; }) };
    }
    var single = runPhase();
    var builtAlready = STER2.built;
    if(!builtAlready){
      startSter2Build37();
      var guard = 0;
      while(STER2.building && guard++ < 5000) step(0.55);
    }
    var dual = runPhase();
    S.tanks = saved.tanks; S.faultsOn = saved.faultsOn; S.cipOn = saved.cipOn;
    var discharged = TRACE.records.filter(function(r){ return r.dischargeMin !== null; });
    var missingSter = discharged.filter(function(r){ return !r.ster; }).length;
    return { ok: dual.totalMin < single.totalMin * 0.8 && missingSter === 0 && STER2.built,
             single: single, dual: dual, speedup: Math.round(single.totalMin / Math.max(0.1, dual.totalMin) * 100) / 100,
             starveDropMin: { lemon: Math.round((single.starveMin.lemon - dual.starveMin.lemon) * 10) / 10, orange: Math.round((single.starveMin.orange - dual.starveMin.orange) * 10) / 10 },
             genealogySter: { discharged: discharged.length, missing: missingSter },
             builtAlready: builtAlready, jumpsTotal: STER37.jumps.length, r37: window.__r37() };
  },
  jumpRun: function(){
    var saved = { tanks: S.tanks, faultsOn: S.faultsOn, cipOn: S.cipOn };
    S.faultsOn = false; S.cipOn = false; S.tanks = 0;
    if(!S.running) $("playBtn").click();
    lines.forEach(function(l){ l.on = true; });
    if(lines[0].pid !== "lemon") window.__setLineProduct36(0, "lemon");
    if(lines[1].pid !== "orange") window.__setLineProduct36(1, "orange");
    sterSegClear37();
    stations[2].queue = 0;   /* 探针隔离：清掉在队段与队列池（量级为构造写off，返回值标注） */
    ["lemon", "orange"].forEach(function(pid){ var a = asepticOf36(pid); if(a > 0) asepticAdd36(pid, -a); });
    var jumps0 = STER37.jumps.length;
    var sLong = sterSegInject37("lemon", 24000, 7101);
    var sL2 = sterSegInject37("lemon", 3000, 7102);
    var sO1 = sterSegInject37("orange", 3000, 7201);
    var steps = 0;
    while(steps < 4000 && sO1.startedMin == null){ step(0.55); steps++; }
    S.tanks = saved.tanks; S.faultsOn = saved.faultsOn; S.cipOn = saved.cipOn;
    var newJumps = STER37.jumps.slice(jumps0);
    return { ok: sO1.startedMin != null && (sL2.startedMin == null || sO1.startedMin <= sL2.startedMin + 0.001) && newJumps.length >= 1 && newJumps[0].segKey === sO1.key && newJumps[0].overKey === sL2.key,
             jumps: newJumps, o1StartedMin: sO1.startedMin, l2StartedMin: sL2.startedMin, longStartedMin: sLong.startedMin, steps: steps, poolWrittenOff: true };
  }
};
window.__r37Check = function(){
  var c36 = window.__r36Check();
  var out = {}; Object.keys(c36).forEach(function(k){ out[k] = c36[k]; });
  sterSegReconcile37();
  out.r37 = window.__r37();
  out.r37assert = {
    configOk: !!(CONFIG.r37 && CONFIG.r37.ster2.costYuan > 0 && CONFIG.r37.ster2.buildMinutes > 0 && CONFIG.r37.priority.starveEtaMin > 0),
    segPoolDiff: Math.round((stations[2].queue - sterSegTotal37()) * 100) / 100,
    queueCardEl: !!$("sterQueue37"), ster2BtnEl: !!$("ster2Btn"), ster2BtnEnabledWhenUnbuilt: STER2.built || STER2.building ? true : !$("ster2Btn").disabled,
    chainsCount: STER2.built ? 2 : 1,
    whOk: window.__whCheck().ok
  };
  out.r37assert.ok = out.r37assert.configOk && Math.abs(out.r37assert.segPoolDiff) < 0.5 && out.r37assert.queueCardEl && out.r37assert.ster2BtnEl && out.r37assert.whOk;
  return out;
};

