"use strict";
/* ================= [M1] R11 · 换型 SMED 计时（SMED） =================
 * 三段耗时全部由既有状态机实测，不新编时长来源：
 *  - 排空期 = reserveChangeover 的 S.simMin → 排空触发 startChangeover(drained) 的仿真分钟
 *    （立即换型无预约，恒 0）；
 *  - 清洗期 = S.changeover 存续的仿真分钟（startChangeover → completeChangeover，即既有
 *    CO_MINUTES 停线清洗倒计时实测；停机即时换型同刻完成，实测 0）；
 *  - 调机首件期 = completeChangeover → 新产品第一瓶良品下线（step 里 ledger[product].finished
 *    首次超过完成时刻基线）的仿真分钟。
 * 完成（首件下线）时定版一条记录：控制台 #smedNote 留一行小结 + 写日志；同模式与上次比
 * 较在小结里给出 ±差值。stats 按模式（immediate / drained）分开累计 n 与总时长，
 * 精益看板与日报读同一份 stats 出平均值。换型中途再换型会覆盖 cur/awaiting（未定版不计）。 */
var SMED = { cur: null, awaiting: null, last: { immediate: null, drained: null },
             stats: { immediate: { n:0, sum:0 }, drained: { n:0, sum:0 } }, history: [] };
function smedAvg(mode){ var s = SMED.stats[mode]; return s.n > 0 ? s.sum / s.n : null; }
function smedModeName(mode){ return mode === "drained" ? "排空换型" : "立即换型"; }
function smedFinalize(){
  var r = SMED.awaiting; if(!r) return;
  SMED.awaiting = null;
  r.first = S.simMin - r.firstT0;
  r.total = r.drain + r.clean + r.first;
  var prev = SMED.last[r.mode];
  SMED.last[r.mode] = r;
  SMED.stats[r.mode].n++; SMED.stats[r.mode].sum += r.total;
  SMED.history.unshift(r);
  if(SMED.history.length > CONFIG.r11.smedHistoryCap) SMED.history.length = CONFIG.r11.smedHistoryCap;
  var f1 = function(v){ return v.toFixed(1); };
  var line = "⏱ 本次换型（" + smedModeName(r.mode) + "：" + r.fromName + " → " + r.toName + "）总 " + f1(r.total) + " 分钟：排空 " + f1(r.drain) + " + 清洗 " + f1(r.clean) + " + 首件 " + f1(r.first)
    + (prev ? "，较上次" + smedModeName(r.mode) + " " + (r.total - prev.total <= 0 ? "−" : "+") + f1(Math.abs(r.total - prev.total)) + " 分钟" : "（同模式首次记录，无上次对比）")
    + "；累计平均：立即 " + (smedAvg("immediate") === null ? "—" : f1(smedAvg("immediate")) + " 分") + " · 排空 " + (smedAvg("drained") === null ? "—" : f1(smedAvg("drained")) + " 分") + "。";
  var note = $("smedNote");
  if(note){ note.textContent = line; note.classList.add("show"); }
  log(line, "good");
}
window.__smed = function(){
  return { last: SMED.last, stats: SMED.stats, history: SMED.history.slice(),
           avgImmediate: smedAvg("immediate"), avgDrained: smedAvg("drained"),
           cur: SMED.cur, awaiting: !!SMED.awaiting };
};
function prodById(id){ for(var i=0;i<PRODUCTS.length;i++){ if(PRODUCTS[i].id===id) return PRODUCTS[i]; } return PRODUCTS[0]; }
function fmtSimClock(min){
  var day = Math.floor(min/1440)+1;
  var hh = String(Math.floor((min%1440)/60)).padStart(2,"0");
  var mm = String(Math.floor(min%60)).padStart(2,"0");
  return "D"+day+" "+hh+":"+mm;
}
function enqueueCurrentOrder(){
  /* R12：交期按量与当前产能自动给出——在前量 = 当前单剩余 + 已排队各单量，
   * 交期偏移 = (在前量 + 本单量) ÷ 名义瓶颈产能 × 富余系数（见 dueOffsetMin）。
   * R26：若组合建议已被采纳（MIX.defaultPid），本次手动下单用该产品为默认选中
   * （一次性，入队即消费）；否则用当前产品。只改入队产品，不动产线当前产品。 */
  var p26 = MIX.defaultPid ? prodById(MIX.defaultPid) : product;
  var wasDefault26 = !!MIX.defaultPid; if(wasDefault26) MIX.defaultPid = null;
  var ahead = Math.max(0, S.orderTarget - S.orderDone) + ORDERQ.reduce(function(a, q){ return a + q.target; }, 0);
  var entry = { pid: p26.id, target: S.orderTarget, dueMin: S.simMin + dueOffsetMin(S.orderTarget, ahead, p26) };
  entry.fn68seq = (typeof fn68OnArrival68 === "function") ? fn68OnArrival68(entry) : null;   /* R68：手动入队同为漏斗「到达」事件点 */
  ORDERQ.push(entry);
  log("订单入队：第 "+ORDERQ.length+" 单「"+p26.full+"」目标 "+fmt(entry.target)+" 瓶，交期 "+fmtSimClock(entry.dueMin)+" 前（按当前产能与排队量自动核定）。当前单完成后自动接单。" + (wasDefault26 ? "（本单用的是组合建议采纳的默认产品，默认已消费）" : ""),"good");
  renderOrderQueue(); renderMix();
}
function advanceOrderQueue(){
  if(!ORDERQ.length) return;
  var nxt = ORDERQ.shift();
  if(typeof fn68OnSched68 === "function") fn68OnSched68(nxt);   /* R68：履约漏斗「已排产」段在接单事件点落账 */
  var np = prodById(nxt.pid);
  if(np.id === product.id){
    S.orderTarget = nxt.target;
    if(typeof setRange === "function") setRange("orderRange", nxt.target);
    S.orderDone = 0; S.orderDoneLogged = false;
    S.orderDueMin = nxt.dueMin;   /* R12：续单沿用入队时核定的交期 */
    SHIP.nextWaveAt = CONFIG.r2.shipWaveOrderStep;
    log("订单队列自动接单：「"+np.full+"」目标 "+fmt(nxt.target)+" 瓶（同产品免换型直接续单），交期 "+fmtSimClock(nxt.dueMin)+" 。","good");
  } else {
    log("订单队列自动接单：「"+np.full+"」目标 "+fmt(nxt.target)+" 瓶，交期 "+fmtSimClock(nxt.dueMin)+" ——异产品，自动走换型流程。","good");
    S.pendingDueMin = nxt.dueMin;   /* R12：异产品交期先存，completeChangeover 落单时采用 */
    startChangeover(np);
    S.orderTarget = nxt.target;
    if(typeof setRange === "function") setRange("orderRange", nxt.target);
  }
  renderOrderQueue();
}
function renderOrderQueue(){
  var el = $("orderQueueList");
  if(!el) return;
  if(!ORDERQ.length){ el.innerHTML = '<div class="qempty">队列为空 · 当前只有正在执行的这一单</div>'; return; }
  var html = "";
  ORDERQ.forEach(function(q, i){
    var p = prodById(q.pid);
    var left = Math.round(q.dueMin - S.simMin);
    var dueTxt = left >= 0 ? "交期 "+fmtSimClock(q.dueMin)+" · 剩 "+left+" 分" : "已逾期 "+Math.abs(left)+" 分";
    var dueCls = left < 0 ? " over" : (left < CONFIG.r12.dueWarnMinutes ? " warn" : "");   /* R12：剩余交期不足变黄预警、逾期变红 */
    html += '<div class="qrow"><span class="dot" style="background:'+p.color+'"></span><span>第 '+(i+1)+' 单 · '+p.name+'</span><span class="qmeta">目标 '+fmt(q.target)+' 瓶</span><span class="qdue'+dueCls+'">'+dueTxt+'</span><button class="qx" data-qi="'+i+'" title="撤销这单排队" aria-label="撤销排队">✕</button></div>';
  });
  el.innerHTML = html;
}
window.__orderQueue = function(){ return ORDERQ.slice(); };
window.__qcState = function(){ return { samples:QC.samples, fails:QC.fails, marginals:QC.marginals, penalty:QC.penalty, penaltyLeft:QC.penaltyLeft, effQuality:effQuality() }; };
