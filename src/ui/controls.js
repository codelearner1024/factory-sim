"use strict";
/* ================================================================
   [M5] UI 层 · 控件绑定（调度台/控制条/场景预设/重置；控件只写 S 的「意图字段」，
   流量与账目一律由内核 step() 结算，控件里禁止直接改 queue/ledger）
   ================================================================ */
var drawerTimer = null;
function openDrawer(){
  lazy59Activate("drawer");   /* R59：首次打开抽屉即激活懒构建（先于展开动画完成首建，打开后读数与急切版逐项一致） */
  var d = $("drawer");
  clearTimeout(drawerTimer);
  d.classList.add("show");
  requestAnimationFrame(function(){ requestAnimationFrame(function(){ d.classList.add("open"); }); });
  $("drawerBtn").classList.add("on");
}
function closeDrawer(){
  var d = $("drawer");
  d.classList.remove("open");
  $("drawerBtn").classList.remove("on");
  clearTimeout(drawerTimer);
  drawerTimer = setTimeout(function(){ d.classList.remove("show"); }, 340);
}
$("drawerBtn").addEventListener("click", function(){ $("drawer").classList.contains("open") ? closeDrawer() : openDrawer(); });
$("drawerClose").addEventListener("click", closeDrawer);
$("dispatchToggle").addEventListener("click", function(){
  var d = $("dispatch");
  d.classList.toggle("closed");
  UIPREFS.dispatchClosed = d.classList.contains("closed");   /* R11：调度台折叠态登记（会话内保持） */
  this.textContent = UIPREFS.dispatchClosed ? "+" : "–";
});
if(innerWidth < 900) { $("dispatch").classList.add("closed"); $("dispatchToggle").textContent = "+"; }

/* 面板独立隐藏/唤回（R6 修正：控制台与调度台解耦，不再关联隐藏——R6 前 setConsoleHidden
 * 用一个 body.console-hidden 类把两块一起藏、一个钮一起唤回，正是用户点名的错误，已废除）：
 *  - 调度台：setDispatchHidden 只切 body.dispatch-hidden，CSS 只藏 #dispatch，唤回钮只有
 *    #dispatchShowBtn（右下角堆叠区）；入口 = 调度台标题栏 #dispatchHideBtn。
 *  - 控制台（底部控制条）：setControlHidden 只切 body.control-hidden，CSS 只藏 #controlBar，
 *    唤回钮只有 #consoleShowBtn（带状态点，文案由 renderKpis 同步）；入口 = 控制条末尾
 *    #controlHideBtn。隐藏瞬间清 moveDir（移动钮在控制条里，避免隐藏后镜头续走）——此副作用
 *    只属控制台，隐藏调度台绝不触发它。
 *  - 相机移动条的 .move-collapsed（只折前进/后退）、调度台 .closed（只折 body）仍是各自元素
 *    上的独立状态，本机制不碰；小屏调度台默认 .closed、移动组默认收起的规则按面板独立生效不变。
 *  - 两块状态各自存会话内变量（dispatchHidden / controlHidden），不写存储；除各自唤回钮外
 *    任何操作（切机位/巡游/开数据抽屉/程序化点 playBtn）都不会清掉对方或自己的隐藏类。
 *  - 全隐藏时两颗唤回钮同时可达（.show-stack 堆叠），点哪颗只回哪块，不存在“一唤全回”。 */
var dispatchHidden = false, controlHidden = false;
/* R11 · 界面偏好登记（UIPREFS，会话内状态保持的唯一登记处）：
 * 口径（如实标注，与 R10 的存储结论不冲突）：本页沙盒环境里 localStorage 不可靠，
 * 不做跨刷新持久化——偏好只活在本次打开期间的内存变量里。但「重置模拟」只重置生产
 * 状态（S / 账本 / 队列 / 车辆），绝不碰本登记：面板隐藏、调度台折叠、相机条折叠、
 * 选中机位、画质档（手动恢复/自动降级后的当前档）在重置后原样保留；刷新页面才回默认。
 * 「恢复默认界面」钮（数据抽屉真机性能区）一次点清全部回页面加载时的默认。
 * 各 setter 写状态时同步登记到这里，window.__uiPrefs() 可读全量。 */
var UIPREFS = { dispatchHidden: false, controlHidden: false, dispatchClosed: false,
                moveCollapsed: false, view: "overview", qualityTier: null, qualityLevel: 0 };
window.__uiPrefs = function(){ return UIPREFS; };
UIPREFS.dispatchClosed = $("dispatch").classList.contains("closed");   /* R11：与首屏小屏默认折叠对齐（该默认在本登记定义之前执行，故在此回读 DOM 真值） */
function setDispatchHidden(h){
  dispatchHidden = !!h;
  UIPREFS.dispatchHidden = dispatchHidden;
  document.body.classList.toggle("dispatch-hidden", dispatchHidden);
  var sb = $("dispatchShowBtn");
  if(sb) sb.setAttribute("aria-hidden", String(!dispatchHidden));
}
function setControlHidden(h){
  controlHidden = !!h;
  UIPREFS.controlHidden = controlHidden;
  if(controlHidden && typeof moveDir !== "undefined") moveDir = 0;
  document.body.classList.toggle("control-hidden", controlHidden);
  var sb = $("consoleShowBtn");
  if(sb) sb.setAttribute("aria-hidden", String(!controlHidden));
  renderKpis();
}
$("dispatchHideBtn").addEventListener("click", function(){ setDispatchHidden(true); });
$("dispatchShowBtn").addEventListener("click", function(){ setDispatchHidden(false); });
$("controlHideBtn").addEventListener("click", function(){ setControlHidden(true); });
$("consoleShowBtn").addEventListener("click", function(){ setControlHidden(false); });
window.__setDispatchHidden = setDispatchHidden; /* 供验收/调试直接切换，与 __setMoveCollapsed 同惯例 */
window.__setControlHidden = setControlHidden;
window.__setConsoleHidden = function(h){ setDispatchHidden(h); setControlHidden(h); }; /* 旧调试名保留为兼容别名（同时切两块，仅调试用）；UI 入口已无任何共用开关 */
/* R11 · 恢复默认界面：一次点清 UIPREFS 全部回页面加载默认——两块面板显示、调度台折叠与
 * 相机条折叠按屏宽默认（<900px 默认折叠/收起，与首屏规则一致）、画质回设备档基准
 * （restoreQuality 既有口径）、机位回全厂俯瞰。只动界面，不动生产状态。 */
function resetUIPrefs(){
  setDispatchHidden(false);
  setControlHidden(false);
  var small = window.innerWidth < 900;
  var d = $("dispatch");
  d.classList.toggle("closed", small);
  UIPREFS.dispatchClosed = small;
  $("dispatchToggle").textContent = small ? "+" : "–";
  if(window.__setMoveCollapsed) window.__setMoveCollapsed(small);
  restoreQuality();
  goPreset("overview");
  log("界面偏好已恢复默认：面板全显示、相机条与调度台折叠按屏宽默认、画质回设备档、机位回全厂俯瞰。生产状态未受影响。","good");
}
window.__resetUIPrefs = resetUIPrefs;
$("uiResetBtn").addEventListener("click", resetUIPrefs);

$("playBtn").addEventListener("click", function(){
  S.running = !S.running;
  this.textContent = S.running ? "⏸ 暂停" : "▶ 继续生产";
  if(S.running && S.finished===0 && !S.everRan) log("开工！原料进罐，第一批瓶子正在通过调配与杀菌，流向灌装线。");
  renderAll();
});
document.querySelectorAll("#speedSeg button").forEach(function(b){
  b.addEventListener("click", function(){
    document.querySelectorAll("#speedSeg button").forEach(function(x){ x.classList.remove("on"); });
    b.classList.add("on");
    S.speed = parseInt(b.dataset.speed, 10);
  });
});
document.querySelectorAll("#viewSeg button").forEach(function(b){
  b.addEventListener("click", function(){ goPreset(b.dataset.view); });
});
$("roofBtn").addEventListener("click", function(){ window.__cycleRoof(); });
$("tcSkip").addEventListener("click", function(){ tourDwell = 0; hideTourCaption(); tourT = (tourT + 0.004) % 1; });
/* 前进/后退：按钮长按 + W/S·↑/↓ 键。触发即接管镜头（停巡游/飞行、清机位高亮），与拖动接管同一语义。 */
function moveTakeover(){
  camGoal = null;
  if(touring) stopTour();
  document.querySelectorAll("#viewSeg button").forEach(function(b){ b.classList.remove("on"); });
}
(function bindMoveControls(){
  /* 最小化/展开（本轮）：moveToggle 一键收起前进/后退钮组 + 操作提示行，控制条中部只剩一颗「🧭 移动」小钮；
   * 默认：小屏（<900px，与移动端布局断点一致）最小化、大屏展开；用户点过后以本次会话内的选择为准（不持久化）。
   * 收起时若正长按移动，先清 moveDir，避免按钮隐藏后镜头还在走。 */
  var moveCollapsed = false;
  function setMoveCollapsed(c){
    moveCollapsed = !!c;
    UIPREFS.moveCollapsed = moveCollapsed;   /* R11：相机条折叠态登记（会话内保持，重置模拟不清） */
    if(moveCollapsed && moveDir !== 0) moveDir = 0;
    $("controlBar").classList.toggle("move-collapsed", moveCollapsed);
    var tgl = $("moveToggle");
    tgl.setAttribute("aria-expanded", String(!moveCollapsed));
    tgl.classList.toggle("on", moveCollapsed);
    tgl.title = moveCollapsed ? "展开：前进后退控制" : "最小化：前进后退控制";
  }
  $("moveToggle").addEventListener("click", function(){ setMoveCollapsed(!moveCollapsed); });
  if(window.innerWidth < 900) setMoveCollapsed(true);
  window.__setMoveCollapsed = setMoveCollapsed; /* 供验收/调试直接切换，与 __cycleRoof 同惯例 */
  function bindHold(id, dir){
    var el = $(id);
    el.addEventListener("pointerdown", function(e){ e.preventDefault(); moveTakeover(); moveDir = dir; el.classList.add("on"); });
    ["pointerup","pointerleave","pointercancel"].forEach(function(ev){ el.addEventListener(ev, function(){ if(moveDir === dir) moveDir = 0; el.classList.remove("on"); }); });
  }
  bindHold("fwdBtn", 1); bindHold("backBtn", -1);
  var keyDir = { KeyW:1, ArrowUp:1, KeyS:-1, ArrowDown:-1 };
  addEventListener("keydown", function(e){
    var d = keyDir[e.code];
    if(!d || e.repeat) return;
    if(e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return; // 滑杆聚焦时方向键归滑杆
    e.preventDefault(); moveTakeover(); moveDir = d;
  });
  addEventListener("keyup", function(e){ var d = keyDir[e.code]; if(d && moveDir === d) moveDir = 0; });
})();
$("tcExit").addEventListener("click", function(){ stopTour(); });
$("tourBtn").addEventListener("click", function(){
  if(touring){ stopTour(); return; }
  if(!tourCurvePos) buildTour();
  touring = true; camGoal = null;
  this.classList.add("live"); this.textContent = "⏹ 停止巡游";
  document.querySelectorAll("#viewSeg button").forEach(function(b){ b.classList.remove("on"); });
  tourStopIdx = -1; tourDwell = 0;
  log("自动巡游开始：沿罐区 → 调配 → UHT → 灌装 → 包装 → 仓库 → 智慧物流 → 码垛枢纽 → 月台 → 扩容投资 → 公用工程 → 实验室 → 经营驾驶舱，再续 R44–R56 新功能十一站（图例联动 → OEE → 水平衡 → 交接班 → 保养计划 → 覆盖天数 → 需求预测 → 单瓶成本 → 报警管理 → 事件回放 → 情景推演）环厂一周（共 " + TOUR_STOPS.length + " 站），各站会停留并给出解说字幕（可跳过）。拖动画面可随时接管。");
});
function setLines(n){
  n = Math.max(1, Math.min(n, lines.length)); // 钳制到实际产线数，场景预设写超了也不会越界
  lines.forEach(function(l, i){ l.on = i < n; });
  refreshLineUI();
}
function refreshLineUI(){
  var n = activeLines().length;
  $("lineOut").textContent = n + " 条";
  var prefix = lines.every(function(l, i){ return l.on === (i < n); });
  document.querySelectorAll("#lineSeg button").forEach(function(b){
    b.classList.toggle("on", prefix && parseInt(b.dataset.lines,10) === n);
  });
}
/* 开线数量控件：按 CONFIG.lineCount 动态生成 1..N 条按钮（加产线只改 CONFIG，HTML/绑定都不用动）。
 * R23：第 4 条线完工后 CONFIG.lineCount 变 4，需重建本控件——抽成命名函数 buildLineSeg()（先清空再生成，启动时调用一次）。 */
function buildLineSeg(){
  var seg = $("lineSeg");
  seg.innerHTML = "";
  for(var n=1; n<=CONFIG.lineCount; n++){
    var b = document.createElement("button");
    b.dataset.lines = n;
    b.textContent = n + " 条";
    if(n === CONFIG.defaults.activeLines) b.classList.add("on");
    (function(nn, btn){
      btn.addEventListener("click", function(){
        setLines(nn);
        log("已开启 "+nn+" 条灌装线。上游杀菌产能由在线产线共享——线开得多，每条分到的料反而可能变少。");
        renderAll();
      });
    })(n, b);
    seg.appendChild(b);
  }
}
buildLineSeg();
/* 滑杆范围与默认值全部来自 CONFIG（ranges + defaults）：改范围/默认值只改 CONFIG，HTML 不写死。
 * 必须在 bindRange 绑定与 scenarios 的 setRange 调用之前执行。 */
function applyRange(id, outId, range, value, formatFn){
  var el = $(id);
  el.min = range.min; el.max = range.max; el.step = range.step; el.value = value;
  $(outId).textContent = formatFn(value);
}
applyRange("fillerRange","fillerOut", CONFIG.ranges.filler, CONFIG.defaults.filler, function(v){ return fmt(v)+" 瓶/分"; });
applyRange("tankRange","tankOut", CONFIG.ranges.tanks, CONFIG.defaults.tanks, function(v){ return v+" 台"; });
applyRange("sterRange","sterOut", CONFIG.ranges.sterilize, CONFIG.defaults.sterilize, function(v){ return fmt(v)+" 瓶/分"; });
applyRange("supplyRange","supplyOut", CONFIG.ranges.supply, CONFIG.defaults.supply, function(v){ return fmt(v)+" 瓶/分"; });
applyRange("orderRange","orderOut", CONFIG.ranges.order, CONFIG.defaults.orderTarget, function(v){ return fmt(v)+" 瓶"; });
/* 产线数量文案动态生成（标题副题 / 旺季场景说明）：数量只认 CONFIG.lineCount，不在文案里写死 */
$("titleSub").textContent = "罐区 → 调配 → 杀菌 → " + CONFIG.lineCount + " 线灌装 → 立体仓库 → 月台出货";
$("peakSub").textContent = CONFIG.lineCount + " 线全开 · 10 万瓶";
function bindRange(id, outId, fn, formatFn){
  $(id).addEventListener("input", function(){
    var v = parseFloat(this.value);
    $(outId).textContent = formatFn(v);
    fn(v);
    renderAll();
  });
}
bindRange("fillerRange","fillerOut", function(v){ S.filler = v; }, function(v){ return fmt(v)+" 瓶/分"; });
bindRange("tankRange","tankOut", function(v){ S.tanks = v; }, function(v){ return v+" 台"; });
bindRange("sterRange","sterOut", function(v){ S.sterilize = v; }, function(v){ return fmt(v)+" 瓶/分"; });
bindRange("supplyRange","supplyOut", function(v){ S.supply = v; }, function(v){ return fmt(v)+" 瓶/分"; });
bindRange("orderRange","orderOut", function(v){ S.orderTarget = v; if(S.orderDone<v){ S.orderDoneLogged = false; S.orderDueMin = S.simMin + dueOffsetMin(v - S.orderDone, 0, product); } }, function(v){ return fmt(v)+" 瓶"; });   /* R12：改目标即按剩余量重新核定交期 */
$("faultTgl").addEventListener("click", function(){
  S.faultsOn = !S.faultsOn;
  this.classList.toggle("on", S.faultsOn);
  this.textContent = "⚠ 随机故障：" + (S.faultsOn?"开":"关");
  log(S.faultsOn ? "随机故障已开启，设备会不定时停机。" : "随机故障已关闭（演示模式），产线将平稳运行。");
});
$("cipTgl").addEventListener("click", function(){
  S.cipOn = !S.cipOn;
  this.classList.toggle("on", S.cipOn);
  this.textContent = "🧼 CIP 清洗：" + (S.cipOn?"开":"关");
  if(S.cipOn) log("CIP 清洗已开启：杀菌机每 "+CONFIG.cipIntervalMinutes+" 分钟强制清洗 "+CONFIG.cipDurationMinutes+" 分钟（北侧 CIP 站同步供酸/碱/热水），所有在线产线一起等料。");
  renderAll();
});
/* R12 · ECO 开关与备件补货（控制台/调度台）：只改意图与参数，不直接动在制量 */
function renderEcoBtn(){
  var b = $("ecoBtn"); if(!b) return;
  b.classList.toggle("on", ECO.on);
  b.setAttribute("aria-pressed", ECO.on ? "true" : "false");
  b.textContent = ECO.on ? "🌿 ECO 节能：开（电 −18% · 汽 −12% · 灌装上限 −6%）" : "🌿 ECO 节能：关";
}
$("ecoBtn").addEventListener("click", function(){
  ECO.on = !ECO.on;
  renderEcoBtn();
  if(ECO.on) log("ECO 节能模式开启：变频降速 + 余热回收生效——流量电耗 −" + Math.round(CONFIG.r12.ecoPowerSave*100) + "%、汽耗 −" + Math.round(CONFIG.r12.ecoSteamSave*100) + "%；代价：灌装上限 −" + Math.round(CONFIG.r12.ecoCapCut*100) + "%（每线 " + fmt(S.filler*product.fillFactor) + " → " + fmt(S.filler*product.fillFactor*(1-CONFIG.r12.ecoCapCut)) + " 瓶/分）。单瓶电耗开/关对比在数据抽屉，节省额进日报。","good");
  else log("ECO 节能模式关闭：电/汽单位消耗与灌装上限恢复原参数。累计节省保留在日报「ECO 累计节省」行。");
  renderKpis();
});
$("spareBtn").addEventListener("click", function(){ restockSpare(); renderKpis(); });
/* R16 绑定：补料量模式切换（只改下一次下单的量，已下单/在途的车按单时模式执行）+ 立即下单 */
$("fillModeSeg").addEventListener("click", function(e){
  var b = e.target && e.target.closest ? e.target.closest("[data-fillmode]") : null;
  if(!b) return;
  RAW.orderMode = b.getAttribute("data-fillmode");
  var seg = $("fillModeSeg");
  for(var i = 0; i < seg.children.length; i++) seg.children[i].classList.toggle("on", seg.children[i] === b);
  log("补料量模式改为「" + FILL_MODE_NAMES[RAW.orderMode] + "」：下一次下单（自动或手动）按此量补料——" + (RAW.orderMode === "full" ? "补到 " + Math.round(CONFIG.r16.market.fillFullFrac*100) + "% 液位" : RAW.orderMode === "half" ? "在到货时液位上再加 " + Math.round(CONFIG.r16.market.fillHalfFrac*100) + " 个百分点" : "只补到 " + Math.round(CONFIG.r16.market.fillEmergencyFrac*100) + "% 应急线") + "，卸料完成按实到量 × 当期指数计价。");
  renderKpis();
});
$("orderRawBtn").addEventListener("click", function(){ orderRawNow("manual"); renderKpis(); });
/* R15 绑定：调度台保养钮（保养当前最低健康度设备）+ 抽屉谱系查询 / chips */
$("pmBtn").addEventListener("click", function(){ var low = pmLowest(); if(low) startMaintenance(low.obj); renderKpis(); });
$("traceBtn").addEventListener("click", function(){
  var v = ($("traceInput").value || "").trim();
  var n = parseInt(v, 10);
  var found = null;
  if(!isNaN(n)){ for(var i = TRACE.records.length - 1; i >= 0; i--){ if(TRACE.records[i].num === n){ found = TRACE.records[i]; break; } } }
  if(!found){ TRACE.records.forEach(function(r){ if(r.key === v) found = r; }); }
  if(found) renderGenealogy(found.key);
  else { $("traceResult").innerHTML = '<div class="qempty">未找到批次 ' + v + ' 的谱系（尚无此批次，或已超出归档保留 ' + CONFIG.r15.traceArchiveCap + ' 批）。</div>'; TRACE.viewKey = null; }
});
$("traceChips").addEventListener("click", function(e){
  var b = e.target && e.target.closest ? e.target.closest("[data-tkey]") : null;
  if(b) renderGenealogy(b.getAttribute("data-tkey"));
});
$("traceInput").addEventListener("keydown", function(e){ if(e.key === "Enter") $("traceBtn").click(); });
/* R76 绑定：批次档案检索 / 点选 */
$("ba76Btn").addEventListener("click", function(){
  var v = ($("ba76Input").value || "").trim();
  var n = parseInt(v, 10);
  if(!isNaN(n)) ba76OpenByNum(n);
  else if(TRACE.byKey[v]) renderBa76(v);
  else { var box = $("ba76Result"); if(box) box.innerHTML = '<div class="qempty">未找到批次 ' + v + ' 的档案（尚无此批次，或已超出归档保留 ' + CONFIG.r15.traceArchiveCap + ' 批）。</div>'; BA76.viewKey = null; }
});
$("ba76Input").addEventListener("keydown", function(e){ if(e.key === "Enter") $("ba76Btn").click(); });
$("ba76Chips").addEventListener("click", function(e){
  var b = e.target && e.target.closest ? e.target.closest("[data-bkey76]") : null;
  if(b) renderBa76(b.getAttribute("data-bkey76"));
});
$("resetBtn").addEventListener("click", function(){
  S.finished=0; S.rejected=0; S.waterM3=0; S.powerKwh=0; S.steamKg=0; S.fixedCost=0; S.simMin=8*60; S.orderDoneLogged=false;
  S.orderDone=0; S.everRan=false; S.changeover=null; S.lastSettle=""; pendingProduct=null; S.reservation=null; /* R6：重置须清排空预约（静默清，不走 cancelReservation 的日志口径，下面统一写重置日志） */
  ORDERQ.length = 0; ORDERS_DONE = 0;   /* R10：订单队列与完成计数复位 */
  CO_STATS.immediate = 0; CO_STATS.drained = 0; WAVES = 0; DAYREP.base = null; DAYREP.history = [];   /* R10 细化：换型/波次计数与日报归档复位（base 置空，下次渲染懒初始化） */
  QC.elapsed = 0; QC.samples = 0; QC.fails = 0; QC.marginals = 0; QC.penalty = 0; QC.penaltyLeft = 0; QC.lastResult = "尚未抽检"; QC.lastAt = 0;   /* R10：质检抽检复位 */
  /* R11：SMED 计时复位（属生产状态）；界面偏好 UIPREFS 不在此清——重置只重置生产，偏好保留到刷新或点「恢复默认界面」 */
  SMED.cur = null; SMED.awaiting = null; SMED.last.immediate = null; SMED.last.drained = null;
  SMED.stats.immediate.n = 0; SMED.stats.immediate.sum = 0; SMED.stats.drained.n = 0; SMED.stats.drained.sum = 0; SMED.history = [];
  var smN = $("smedNote"); if(smN){ smN.textContent = ""; smN.classList.remove("show"); }
  /* R12：交期/ECO/备件/故障统计全量复位（属生产状态）；当前单交期按初值重新核定 */
  S.orderDueMin = 0; S.pendingDueMin = null; setCurrentOrderDue();
  ECO.on = false; ECO.savedKwh = 0; ECO.savedSteamKg = 0; ECO.savedYuan = 0; ECO.onPower = 0; ECO.onFinished = 0; ECO.offPower = 0; ECO.offFinished = 0; renderEcoBtn();
  ESG.wasteM3 = 0; ESG.pvGenKwh = 0; ESG.cipM3 = 0; ESG.cipN = 0; ESG.coN = 0; ESG.coldMin = 0; ESG.elMin = 0; if(typeof ORD50 !== "undefined"){ ORD50.settled = 0; ORD50.late = 0; } MIX.defaultPid = null;   /* R50：水平衡事件源子账与迟交计数同点清零 */ PRODUCTS.forEach(function(p){ MIXSTAT[p.id] = { orders: 0, onTime: 0 }; });   /* R26：废水子账/组合建议默认/分产品结算统计复位（碳排随 S 三表清零自动归零）；R47：光伏估算子账同点清零 */
  SPARES.stock = CONFIG.r12.spareInit; SPARES.used = 0; SPARES.restocked = 0; SPARES.emergency = 0;
  FAULTLOG.events = 0; FAULTLOG.repaired = 0; FAULTLOG.repairSumMin = 0; FAULTLOG.runMin = 0;
  renderOrderQueue();
  $("coModal").classList.remove("show");
  PRODUCTS.forEach(function(p){ ledger[p.id] = { finished:0, rejected:0, revenue:0, varCost:0, waterM3:0, powerKwh:0, steamKg:0, fixedCost:0, coCost:0, fine:0, spare:0, procure:0, promo:0, recall:0, rawRecall:0, powerCost:0, powerKwhPriced:0 }; });   /* R33：与建账口径一致（recall/powerCost/powerKwhPriced）；R34：rawRecall 上游召回段同口径 */
  history=[]; sampleAcc=0; sampleCount=0;
  stations.forEach(function(st){ st.queue=0; st.done=0; st.faults=0; st.faultLeft=0; st.maintLeft=0; st.faultMeta=null; st.faultStartMin=null; st.lastMove=0; st.lastCap=0; if(st.cipLeft!==undefined){ st.cipLeft=0; st.sinceCip=0; } });
  lines.forEach(function(l){ l.queue=0; l.capQ=0; l.done=0; l.faults=0; l.faultLeft=0; l.maintLeft=0; l.faultMeta=null; l.faultStartMin=null; l.lastMove=0; l.pid = (l.idx===1 ? "orange" : "lemon"); l.coLeft=0; l.coTo=null; l.drainTo=null; l._prod36=0; });   /* R36：双线产品回开局分工（1 号冰红茶 / 2 号橙汁） */
  /* R15：谱系归档与健康度全量复位（重置 = 新工厂，谱系从新纪元重新建卡） */
  traceReset(); pmReset(); healthEntries();
  ASEPTIC.stock = CONFIG.asepticStockInit; tanksReset36();   /* 罐群认领回开局：1 号罐冰红茶 3000 / 2 号罐橙汁 1500 / 其余空罐 */ ASEPTIC.lastFeed = 0; ASEPTIC.lastSterMove = 0;   /* R36：无菌分区回开局分工（总量仍 = asepticStockInit） */
  refreshLineColors36(); __lineProdSig36 = "";
  /* R2 联动状态全量复位（与 S/账本同口径回初值，货架 FIFO 窗口随 WH 复位自动重排） */
  UTIL.steamLoad = 0; UTIL.steamPressure = 0.95; UTIL.airRunning = 0; UTIL.airPressure = 0.72; UTIL.roRunning = false;
  UTIL.rawWaterLevel = CONFIG.r2.rawWaterInit; UTIL.softWaterLevel = CONFIG.r2.softWaterInit;
  UTIL.coldRunning = false; UTIL.coldUnitsRunning = 1; UTIL.coldTemp = -21.5; UTIL.coldDoor = 0;
  RAW.level = CONFIG.r2.rawTankInit; RAW.tanker = "idle"; RAW.tankerLeft = 0; RAW.arrivals = 0;
  /* R13：供应链预警与班次当日小计全量复位（班次本身按 simMin 派生，simMin 已回 08:00 白班起点） */
  RAW.orders = 0; RAW.stockouts = 0; RAW.stockoutMin = 0; RAW.stockoutActive = false; RAW.useRate = 0; RAW.etaMin = Infinity; RAW.minLevel = CONFIG.r2.rawTankInit; RAW.critLogged = false;
  /* R16：原料市场与采购全量复位（价格回基准 1.00、走势清空、采购累计清零、补料模式回补满） */
  RAW.orderMode = "full"; RAW.fillTarget = null; RAW.unloadStartLevel = null;
  MARKET.idx = CONFIG.r16.market.idxInit; MARKET.hist = []; MARKET.tickAcc = 0; MARKET.buyQty = 0; MARKET.buySpent = 0; MARKET.buyCount = 0; MARKET.lastBuy = null;
  MARKET.buysLog = []; AUDIT17.produced = {}; AUDIT17.qcHeldBottles = 0; AUDIT17.qcHeldYuan = 0; AUDIT17.qcHeldFullYuan = 0; AUDIT17.coScrapBottles = 0; AUDIT17.coScrapYuan = 0; AUDIT17.coScrapFullYuan = 0; AUDIT17.stressScrapBottles = 0; AUDIT17.stressScrapYuan = 0; AUDIT17.stressScrapFullYuan = 0;   /* R17：市场核对留痕随市场一并复位；R18：全额留痕字段一并清；R22：停电报废留痕一并清 */
  /* R18：满意度与车辆补偿全量复位（滚动窗回先验、到达节拍与车辆电耗清零） */
  SAT.orderOutcomes = CONFIG.r18.sat.priorOnTime.slice(); SAT.qcOutcomes = CONFIG.r18.sat.priorQc.slice(); SAT.fine24 = []; SAT.recall24 = []; SAT.arrivals = []; SAT.nextArrivalMin = null; satRecompute(); satDayReset();   /* R33：召回事件窗随重置清零 */
  recallReset33(); __recallSig33 = "";   /* R33：召回全清（事件/封存/隔离标记/面板签名） */
  rawRecallReset34();   /* R34：原料召回/原料批账/冻结全清（批账按重置后液位重建期初批） */
  supReset35();   /* R35：供应商选择回默认甲、实测台账清零（buysLog 随 MARKET 一并清，统计同源归零） */
  if(typeof scen78Reset78 === "function") scen78Reset78();   /* R78：剧本元状态回标准局（物理状态已由本处理器各复位项回初值，剧本增量不残留；存档恢复在本清后由 scen78 字段回填） */
  handReset49();   /* R49：交接记录与确认状态清空（新工厂从零班次起） */
  oee52Reset52();   /* R52：双线 OEE 子账全清（新工厂从零累计） */
  if(typeof bn66Reset66 === "function") bn66Reset66();   /* R66：瓶颈雷达忙时账全清（新工厂从零累计） */
  if(typeof lu67Reset67 === "function") lu67Reset67();   /* R67：物流忙时账全清（新工厂从零累计） */
  if(typeof fn68Reset68 === "function") fn68Reset68();   /* R68：履约漏斗台账全清（新工厂从零累计） */
  if(typeof shift53Reset53 === "function") shift53Reset53();   /* R53：班次绩效快照链重起（新工厂从零班次起） */
  if(typeof slot53Reset53 === "function") slot53Reset53();   /* R53：库位周转流水清空（与 initRackSlots 同级，seedMin 取重置时刻） */
  if(typeof cover54Reset54 === "function") cover54Reset54();   /* R54：覆盖天数滚动消耗账清零重新积累（计划标记随 pmReset 重建 HEALTH 一并清零） */
  if(typeof fc55Reset55 === "function") fc55Reset55();   /* R55：到达台账清零（与 SAT.arrivals 同点复位） */
  if(typeof fca70Reset70 === "function") fca70Reset70();   /* R70：预测精度台账全清（留存快照/精度行/日界标，新工厂从零积累） */
  if(typeof ord63Reset63 === "function") ord63Reset63();   /* R63：订单结算台账清零（与 ORD50/MIXSTAT 同点复位） */
  if(typeof co64Reset64 === "function") co64Reset64();   /* R64：换型事件流清零（与 CO_STATS/SMED 同轮复位） */
  if(typeof chal64Reset64 === "function") chal64Reset64();   /* R64：挑战第三季进度复位（完成态/快照/连续计数全清） */
  if(typeof chal75Reset75 === "function") chal75Reset75();   /* R75：挑战第四季进度复位（完成态/结算留痕/预测基线全清） */
  if(typeof chal85Reset85 === "function") chal85Reset85();   /* R85：挑战第五季进度复位（完成态/四卡留痕全清） */
  if(typeof uc55Reset55 === "function") uc55Reset55();   /* R55：单瓶成本 hist 清零、dayBase 以复位后归零台账重建 */
  if(typeof almReset56 === "function") almReset56();   /* R56：分级报警状态全清（新工厂从零报警起） */
  if(typeof gate92Reset92 === "function") gate92Reset92();   /* R92：零产出哨兵/实流账全清（会话呈现状态、不进存档） */
  if(typeof evReset56 === "function") evReset56();   /* R56：事件流清空（新工厂从零事件起） */
  TRACEAUDIT34 = { atMin: null, ok: null, fields: [], checks: null }; __auditSig34 = ""; __auditNext34 = null; renderTraceAudit34();   /* R34：自检结论与下次定时触发随新工厂清零 */
  cashReset29();   /* R29：现金/贷款全量复位（余额为派生值，贷款清零即回到期初现金口径；季节为 simMin 纯派生随之归位） */
  tasksReset30();   /* R30：任务进度复位（完成态清空、隐藏偏好保留，与 UIPREFS 同口径） */
  chalReset32();   /* R32：经营挑战进度复位（与新手链同口径：清完成态、保留隐藏偏好） */
  VEH.totalKwh = 0; VEH.kwhPending = 0; VEH.compEnabled = true; VEH.compMode = "r21"; VEH.surchargeKwh = 0; promoReset(); stressReset(); downReset23(); line4Reset(); palUpReset(); ster2Reset37(); schedReset38(); alertCenterReset24();   /* R37：第二灭菌链与灭菌队列段全清；R38：排产建议预置/留痕全清 */   /* R21：补偿模式/高速附加电耗/促销全量复位；R22：压力测试全量复位（排班档位是用户偏好、保留不重置）；R23：停机归因/告警去重/班次目标基线全清 + 第 4 条线整组回滚三线新工厂；R24：码垛改造复原额定 460 + 告警处置全清 */
  var fmSeg = $("fillModeSeg"); if(fmSeg) for(var fi = 0; fi < fmSeg.children.length; fi++) fmSeg.children[fi].classList.toggle("on", fmSeg.children[fi].getAttribute("data-fillmode") === "full");
  SHIFT.totals.day = newShiftTotals(); SHIFT.totals.night = newShiftTotals(); SHIFT.changes = 0;
  WH.inCases = 0; WH.outCases = 0; WH.stockCases = CONFIG.whBaseCases; WH.producedCases = 0; WH.head = 0; WH.sinceProduce = 999;
  SHIP.active = false; SHIP.loadCases = 0; SHIP.targetCases = 0; SHIP.loadAcc = 0; SHIP.trips = 0; SHIP.nextWaveAt = CONFIG.r2.shipWaveOrderStep;
  if(D.truck){ D.truck.rstate = "waiting"; D.truck.rt = 0; }
  /* R8 车辆全量复位：托盘车回各自待命位（入库车 NW 角 / 出库车 NE 角）、叉车回室外待命位、交接垛清空、净距统计清零 */
  if(D.agvs) D.agvs.forEach(function(a){
    var home = a.wps[a.homeIdx];
    a.g.position.set(home.x, 0, home.z); a.g.rotation.y = 0; a.seg = 0;
    a.wait = 0; a.state = "home"; a.load.visible = false;
    /* R9 任务制字段全量复位（任务/路线/在车托盘/转移计时/播报文案） */
    a.phase = "home"; a.route = []; a.task = null; a.carry = null; a.xferT = 0; a.xferFrom = null; a.xferTo = null; a.taskText = "空闲 · 待命位待机";
  });
  if(D.xferPallet) D.xferPallet.visible = false;
  if(D.xferOwner) D.xferOwner = null;
  if(D.slotHi) D.slotHi.visible = false;
  resetWarehouseExpansion();   /* R20：扩容回滚到新工厂——扩容排网格移除、渲染位表截回基础 99 位、EXP/AGE 清零（须在 initRackSlots 之前） */
  var expM = $("expModal"); if(expM) expM.classList.remove("show");
  initRackSlots();   /* R9：逐货位模型复位——种子库存 26 托（seq 1..26）、暂存/交接清空、LOGI.nextSeq 回 27、库存守恒回初值 */
  resetPalletizer();   /* R14：码垛机复位——瓶账/进料队列/成层/当前托/滑出/峰值证据全清（托盘组与箱实例下一帧按 PAL 回位） */
  if(D.forklifts) D.forklifts.forEach(function(fl){
    var home = fl.wps[fl.homeIdx];
    fl.g.position.set(home.x, fl.baseY || 0, home.z); fl.g.rotation.y = 0; fl.seg = (fl.homeIdx+1) % fl.wps.length;
    fl.wait = 0; fl.carried.visible = false; fl.forkTarget = 0.1; fl.fork.position.y = 0.1;
  });
  if(D.handoverStacks) D.handoverStacks.forEach(function(hs){ hs.g.visible = false; });
  if(window.__resetNavStats) window.__resetNavStats();
  crewReset();   /* R11：任务人员（维修工 / CIP 班组 / 质检员）回岗位、任务与道具复位 */
  applyProduct(PRODUCTS[0]);
  $("log").innerHTML = "";
  log("工厂已重置，回到第 1 天 08:00 待机状态。");
  drawChart(); renderAll();
});
function setRange(id, v){ var el = $(id); el.value = v; el.dispatchEvent(new Event("input")); }
var scenarios = {
  normal: function(){
    setRange("fillerRange",800); setRange("tankRange",2); setRange("sterRange",1600); setRange("supplyRange",1600); setRange("orderRange",30000);
    setLines(2);
    log("场景「平稳日常」：参数回到均衡点，两条线平稳出瓶。");
  },
  peak: function(){
    setRange("fillerRange",1300); setRange("tankRange",4); setRange("sterRange",2400); setRange("supplyRange",2400); setRange("orderRange",100000);
    setLines(3);
    if(!S.running) $("playBtn").click();
    log("场景「旺季爆单」：订单 100,000 瓶！"+CONFIG.lineCount+" 线全开，注意瓶颈会在调配、杀菌和灌装之间转移。","bad");
  },
  breakdown: function(){
    if(activeLines().length < 2) setLines(2);
    if(!S.running) $("playBtn").click();
    var l = lines[1];
    applyFaultStart(l, 6, l.name + " 灌装机");   /* R12：场景故障同样走备件判定（有备件 6 分钟标准时长，缺货自动加时 + 紧急采购费） */
    S.selected = { kind:"line", idx:1 };
    goPreset("filling");
    log("场景「2 号线故障」：2 号线灌装机停机 6 分钟，该线灯变红、瓶流停止，1/3 号线继续生产。点信息卡可抢修。","bad");
    renderAll();
  },
  shortage: function(){
    setRange("supplyRange",300);
    if(!S.running) $("playBtn").click();
    log("场景「原料断供」：供应只剩 300 瓶/分。设备再快也只能等料——全厂产能被供应锁死。","bad");
  }
};
document.querySelectorAll(".scen").forEach(function(b){
  b.addEventListener("click", function(){ if(!b.dataset.scen) return; scenarios[b.dataset.scen](); renderAll(); });   /* R22：压力测试钮同借 .scen 样式但走 data-stress，无 scen 者跳过防误触抛错 */
});

