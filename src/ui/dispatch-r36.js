"use strict";
/* ================= R36 · 调度台「双线分工」卡 =================
 * 每条线一行：本线产品按钮组（点即本线单独换型）+ 状态输出（产品 / 无菌分区余量 / 状态）。
 * 随 renderKpis 节奏刷新（签名 = pid/coTo/分区百瓶桶/状态键，未变零开销早退）。 */
var __lineProdSig36 = "";
function renderLineProd36(){
  var el = $("lineProd36");
  if(!el) return;
  var sig = BP.batch + "|" + BP.idx + "|" + Math.round(stations[2].queue / 100) + "|" + ASEPTIC_TANKS36.map(function(tk){ return (tk.pid || "-") + Math.round(tk.qty / 100); }).join(",") + "|" +
    lines.map(function(l){ return l.pid + "|" + (l.coTo || "") + "|" + (l.drainTo || "") + "|" + Math.round(asepticOf36(l.pid) / 100) + "|" + lineStatus(l).key + "|" + (l.on ? 1 : 0) + "|" + Math.round(l.done / 500); }).join(";") +
    "|" + (typeof SCHED38 !== "undefined" ? SCHED38.preset.join(",") : "");   /* R38：排产建议预置变化也要刷新本卡的预置标记 */
  if(sig === __lineProdSig36) return;
  __lineProdSig36 = sig;
  var stg = (typeof curBlendStage === "function") ? curBlendStage() : null;
  var up = '<div class="supply-alert ok" role="status" style="margin-bottom:8px">上游共享链（调配 → 杀菌）：正在调配第 ' + BP.batch + ' 批「' + product.name + '」· ' + (stg ? stg.name : "—") +
    ' · 杀菌队列 ' + fmt(stations[2].queue) + ' 瓶 · 最近灭菌批次「' + STER_FEED.productName + '」#' + STER_FEED.num +
    '<br>无菌罐认领：' + ASEPTIC_TANKS36.map(function(tk, ti){ return (ti + 1) + " 号罐 " + (tk.pid ? ((prodById(tk.pid) || {}).name || tk.pid) + " " + fmt(tk.qty) + " 瓶" : "空罐"); }).join(" · ") +
    '<br>双产品并行时上游灭菌链是共享瓶颈：批次逐个排队走，哪批在灭菌、哪批在等看杀菌队列与批次号即可。</div>';
  el.innerHTML = up + lines.map(function(l, li){
    var pp = lineProd36(l), st = lineStatus(l);
    var preset36 = (typeof SCHED38 !== "undefined") ? SCHED38.preset[li] : null;   /* R38：排产建议预置的选品（仅标记，点了才走既有换型） */
    var btns = PRODUCTS.map(function(p){
      var on = (l.coTo ? l.coTo === p.id : l.pid === p.id);
      var isPreset = !!preset36 && preset36 === p.id && !on;
      return '<button class="tgl' + (on ? " on" : "") + '"' + (isPreset ? ' style="outline:2px dashed #f5a623;outline-offset:-2px" title="排产建议已预置：点此即按既有流程给本线换型"' : "") + ' data-line36="' + li + '" data-pid36="' + p.id + '">' + p.name + (isPreset ? " · 预置" : "") + "</button>";
    }).join("");
    var drainOpts = PRODUCTS.filter(function(p){ return p.id !== l.pid; }).map(function(p){ return '<option value="' + p.id + '">排空换型 → ' + p.name + "</option>"; }).join("");
    return '<div class="ctl"><div class="lab"><label>' + l.name + '</label><output>' + pp.name + " · 本产品罐群 " + fmt(asepticOf36(l.pid)) + " 瓶 · 本线累计 " + fmt(l.done) + " 瓶 · " + st.txt + (preset36 && preset36 !== l.pid ? " · 📌 已预置「" + ((prodById(preset36) || {}).name || preset36) + "」（点该产品按钮确认换型）" : "") + "</output></div>" +
      '<div class="toggles">' + btns + "</div>" +
      '<div class="lab" style="margin-top:6px"><label>排空换型（不停另一条线）</label><select data-drain36="' + li + '" style="min-height:40px;border-radius:8px;background:rgba(255,255,255,.05);color:inherit;border:1px solid var(--line)"><option value="">选择目标产品…</option>' + drainOpts + "</select></div></div>";
  }).join("");
}
$("lineProd36").addEventListener("change", function(e){
  var s = e.target && e.target.closest ? e.target.closest("[data-drain36]") : null;
  if(!s || !s.value) return;
  var l = lines[parseInt(s.getAttribute("data-drain36"), 10)];
  var p = prodById(s.value);
  s.value = "";
  if(l && p) setLineDrain36(l, p);
});
$("lineProd36").addEventListener("click", function(e){
  var b = e.target && e.target.closest ? e.target.closest("[data-line36]") : null;
  if(!b) return;
  var li36 = parseInt(b.getAttribute("data-line36"), 10);
  var l = lines[li36];
  var p = prodById(b.getAttribute("data-pid36"));
  if(l && p && setLineProduct36(l, p) && typeof SCHED38 !== "undefined" && SCHED38.preset[li36] === p.id){
    SCHED38.preset[li36] = null; __sched38Sig = "";   /* R38：玩家点中预置产品 = 确认，预置在此消费、换型走上面既有流程 */
    log("📌 「" + l.name + "」已按排产建议预置选品开始换型（走既有换型流程），预置清除。");
  }
});
window.__setLineProduct36 = function(idx, pid){ var l = lines[idx], p = prodById(pid); return (l && p) ? setLineProduct36(l, p) : false; };
window.__setLineDrain36 = function(idx, pid){ var l = lines[idx], p = prodById(pid); return (l && p) ? setLineDrain36(l, p) : false; };
/* R36 验收探针（与 __r13Probe 同惯例，全走真实 step/结算，不旁路）：
 * dualRun：在当前状态下开工泵送 n 步，采样两线产量增量与 B 线连续性；
 * starveRun：抽干指定产品罐群（asepticAdd36 负额）后泵送，验该线等料而他线续产；
 * drainSwapRun：给 A 线排空换型到目标产品，采样换型全程 B 线产量是否连续增长。 */
window.__r36Probe = {
  dualRun: function(n){
    if(!S.running) $("playBtn").click();
    var d0 = lines.map(function(l){ return l.done; }), f0 = {}; PRODUCTS.forEach(function(p){ f0[p.id] = ledger[p.id].finished; });
    var bTrace = [];
    for(var i = 0; i < (n || 1200); i++){ step(0.55); if(i % 100 === 99){ bTrace.push(Math.round(lines[1].done)); renderKpis(); } }
    renderKpis();
    var f1 = {}; PRODUCTS.forEach(function(p){ f1[p.id] = Math.round(ledger[p.id].finished - f0[p.id]); });
    return { lineDelta: lines.map(function(l, li){ return Math.round(l.done - d0[li]); }), ledgerDelta: f1, bContinuous: bTrace.every(function(v, vi){ return vi === 0 || v >= bTrace[vi - 1]; }), bTrace: bTrace, r36: window.__r36(), wh: window.__whCheck(), audit: traceAudit34() };
  },
  starveRun: function(pid, n){
    var avail = asepticOf36(pid);
    if(avail > 0) asepticAdd36(pid, -avail);
    if(!S.running) $("playBtn").click();
    var d0 = lines.map(function(l){ return l.done; });
    for(var i = 0; i < (n || 800); i++) step(0.55);
    renderKpis();
    var starved = lines.filter(function(l){ return l.pid === pid; }).map(function(l){ return lineStatus(l).txt; });
    return { drainedPid: pid, lineDelta: lines.map(function(l, li){ return Math.round(l.done - d0[li]); }), starvedStatus: starved, r36: window.__r36() };
  },
  drainSwapRun2: function(){
    /* 见证线连续性：2 号线排空换型（橙汁→可乐）全程，1 号线（冰红茶、上游持续
     * 供料）产量必须连续增长——这是「一条线换型、另一条不停」的采样证明。 */
    if(!S.running) $("playBtn").click();
    for(var i = 0; i < 40; i++) step(0.55);
    var ok = setLineDrain36(lines[1], prodById("cola"));
    var w0 = lines[0].done, wSamples = [Math.round(w0)], steps = 0, sawCo = false;
    while(steps < 4000 && (lines[1].drainTo || (lines[1].coLeft || 0) > 0 || lines[1].pid !== "cola")){
      step(0.55); steps++;
      if((lines[1].coLeft || 0) > 0) sawCo = true;
      if(steps % 10 === 9) wSamples.push(Math.round(lines[0].done));
      if(steps % 200 === 199) renderKpis();
    }
    wSamples.push(Math.round(lines[0].done));
    renderKpis();
    var mono = wSamples.every(function(v, vi){ return vi === 0 || v >= wSamples[vi - 1]; });
    return { requested: ok, steps: steps, swappedPid: lines[1].pid, sawChangeover: sawCo, witnessDelta: Math.round(lines[0].done - w0), witnessMonotonic: mono, witnessSamples: wSamples, r36: window.__r36() };
  },
  migTest: function(){
    /* 旧档迁移自证：用页面自身封档口径造一份「四线建成态」旧档（exp4.built + spent
     * 120,000 + 4 条产线记录），走 saveValidate → saveRestore 真实迁移路径，验退款
     * 留痕与现金同额回升、守恒自检过。 */
    var env = saveBuildEnvelope();
    var pl = env.payload;
    pl.exp4 = { built: true, building: null, spent: 120000, savedObstacles: null };
    while(pl.lines.length < 4) pl.lines.push(JSON.parse(JSON.stringify(pl.lines[pl.lines.length - 1])));
    env.checksum = saveChecksum(saveStringify(pl));
    var err = saveValidate(env);
    if(err) return { ok: false, stage: "validate", err: err };
    var cash0 = cashBalance29();
    var wh = saveRestore(pl);
    var dCash = Math.round((cashBalance29() - cash0) * 100) / 100;
    return { ok: wh.ok && MIG36.line4Refund >= 120000 && Math.abs(dCash - 120000) < 0.01 && lines.length === 2,
             whOk: wh.ok, refund: MIG36.line4Refund, count: MIG36.count, cashDelta: dCash, linesNow: lines.length, r36: window.__r36() };
  },
  drainSwapRun: function(pid, n){
    if(!S.running) $("playBtn").click();
    for(var i = 0; i < 200; i++) step(0.55);   /* 先让 A 线攒起在制，排空才有对象 */
    var ok = window.__setLineDrain36(0, pid);
    var b0 = lines[1].done, bMin = lines[1].done, sawCo = false, steps = 0, cap = n || 6000;
    while(steps < cap && (lines[0].drainTo || (lines[0].coLeft || 0) > 0 || lines[0].pid !== pid)){
      step(0.55); steps++;
      if(lines[1].done < bMin) bMin = lines[1].done;
      if((lines[0].coLeft || 0) > 0) sawCo = true;
      if(steps % 200 === 199) renderKpis();
    }
    renderKpis();
    return { requested: ok, steps: steps, aPid: lines[0].pid, sawChangeover: sawCo, bDelta: Math.round(lines[1].done - b0), bNeverRegressed: bMin >= b0 - 0.001, r36: window.__r36() };
  }
};
var prodWrap = $("products");
PRODUCTS.forEach(function(p){
  var b = document.createElement("button");
  b.className = "prod" + (p.id===product.id ? " on" : "");
  b.dataset.pid = p.id;
  b.innerHTML = '<span class="dot"></span><span></span>';
  b.querySelector(".dot").style.background = p.color;
  b.lastChild.textContent = p.name;
  b.addEventListener("click", function(){
    if(p.id===product.id) return;
    if(S.changeover){ log("正在换型中（"+S.changeover.fromName+" → "+S.changeover.to.name+"），请等换型完成后再切换。"); return; }
    if(!S.everRan){
      applyProduct(p);
      log("切换产品为「"+p.name+"」：产线尚未开工，直接换配方，售价 ¥"+p.price.toFixed(2)+"/瓶。");
      renderAll();
      return;
    }
    if(S.reservation && p.id===S.reservation.to.id){ log("已预约排空换型到「"+p.name+"」，正在排空（在制剩 "+fmt(totalWip())+" 瓶）。要改主意：点横幅「取消预约」，或点其他产品改走立即换型。"); return; }
    if(!S.running){
      /* R4 回归 B 修复 + R6 边界：停机时切产品即时生效——线已停，不再走 15 分钟停线倒计时（此前暂停时点确认，
       * 倒计时只在 step 里推进、暂停永不走完，换产会假死到重新开工）。这同时是「停机时预约排空」的退化口径：
       * 停机无流量可排，不设预约、不傻等，直接即时换型（若此前有预约，startChangeover 会先清掉它）。
       * 结单 / 清线报废 / 换型费 / 清洗消耗与运行中换产同口径。 */
      startChangeover(p);
      completeChangeover();
      log("停机状态切产品：免停线倒计时，已即时切换到「"+p.name+"」。","good");
      return;
    }
    pendingProduct = p;
    var wipNow = totalWip();
    var rateNow = Math.max(1, activeLines().reduce(function(a,l){ return a + (l.on ? l.fillRate() : 0); }, 0));
    var drainMin = Math.max(1, Math.ceil(wipNow / rateNow));
    $("coTitle").textContent = "换产：" + product.name + " → " + p.name + (S.reservation ? "（已有预约 →「"+S.reservation.to.name+"」，本次选择将覆盖它）" : "");
    $("coBody").innerHTML =
      "两种换法，选一个：<br>" +
      "· <b>立即换型</b>：马上<b>全厂停线换型约 "+CO_MINUTES+" 分钟</b>（清线 → CIP → 换模调机），期间零产出、固定成本照走；在制品 <b>"+fmt(wipNow)+" 瓶</b>清线报废，计入「"+product.name+"」成本；<br>" +
      "· <b>排空后换型（预约）</b>：生产不停，停进新料，把无菌库存与在制共 <b>"+fmt(wipNow)+" 瓶</b>全部灌装成成品（按当前灌装速度约 <b>"+drainMin+" 分钟</b>，几千瓶一会儿就灌完），<b>在制报废 ≈ 0</b>，排空那一刻自动停线换型；清洗时长与换型费不变（省料不省清洗），预约可随时在横幅取消；<br>" +
      "· 两种方式都会先结当前订单：已完成 <b>"+fmt(S.orderDone)+" / "+fmt(S.orderTarget)+" 瓶</b>（排空方式在排空完成、自动换型那一刻结算，预约期间灌完的瓶子仍计入本单）；未完成部分作废；换型费 <b>¥"+fmt(CO_FEE)+"</b>计入「"+p.name+"」账本，之后新产品<b>单独记账</b>。";
    $("coModal").classList.add("show");
  });
  prodWrap.appendChild(b);
});
document.documentElement.style.setProperty("--product", product.color);
$("coCancel").addEventListener("click", function(){ $("coModal").classList.remove("show"); pendingProduct=null; });
$("coConfirm").addEventListener("click", function(){
  $("coModal").classList.remove("show");
  if(pendingProduct){ var np = pendingProduct; pendingProduct=null; startChangeover(np); }   /* 立即换型：startChangeover 内自动清除已有预约 */
});
$("coDrain").addEventListener("click", function(){
  $("coModal").classList.remove("show");
  if(!pendingProduct) return;
  var np = pendingProduct; pendingProduct=null;
  /* R6 退化口径：无可排空对象（在制≈0）或此刻已停机 → 不设预约，直接即时换型，不傻等 */
  if(!S.running || totalWip() <= CONFIG.drainChangeover.epsilonBottles){
    startChangeover(np); completeChangeover();
    log("没有可排空的在制（或正停机），排空换型退化为即时换型：已直接切换到「"+np.name+"」。","good");
    return;
  }
  reserveChangeover(np);
});
$("resCancelBtn").addEventListener("click", function(){ cancelReservation(); });
$("coModal").addEventListener("click", function(e){ if(e.target===this){ this.classList.remove("show"); pendingProduct=null; } });
/* R20：扩容确认流——调度台按钮只弹确认（费用/工期在弹窗内明示），扣款只在确认按钮 */
$("expBtn").addEventListener("click", function(){ openExpansionConfirm(); });
$("expCancel").addEventListener("click", function(){ $("expModal").classList.remove("show"); });
$("expConfirm").addEventListener("click", function(){ startExpansionBuild(); });
$("expModal").addEventListener("click", function(e){ if(e.target===this) this.classList.remove("show"); });

/* 产能曲线采样：每 CONFIG.sampleSteps 步聚合一次实际出瓶速度（瓶/时），供数据抽屉曲线与当前产能读数。
 * R4：采样只置 chartDirty 标志，曲线 DOM 重绘由主循环按既有 UI 节奏（每 24 帧）执行——禁止在 step 里直接碰 DOM。 */
var chartDirty = false;
function pushSample(produced, dtMin){
  sampleAcc += produced; sampleCount++;
  if(sampleCount>=CONFIG.sampleSteps){
    history.push((sampleAcc/(CONFIG.sampleSteps*dtMin))*60);
    if(history.length>CONFIG.historySamples) history.shift();
    sampleAcc=0; sampleCount=0;
    chartDirty = true;
  }
}
