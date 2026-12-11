"use strict";
/* ================= [M1] R24 · 告警处置闭环（ALERTC） =================
 * 在 R23 告警中心之上补处置闭环，判定零改动：来源仍是 alerts23() 的既有信号
 * （bigAlerts 六路 + 库龄/备件/满意度/暂存/货架/压力测试/施工/码垛瓶颈/改造/积压）。
 * ALERTC.items 以稳定键（文本数字归一，与 alertLogTick23 去重同键）聚合：同一条
 * 告警持续存在只在「不活跃 → 活跃」的跳变时 count+1（同类聚合计数、不刷屏）；
 * ackAlert24(key) 确认留痕——置 acked、记确认时刻（仿真时钟）、写生产日志、
 * 进 ALERTC.history 处置历史（上限 CONFIG.r24.alerts.historyCap）；同一告警消失
 * 后再次出现视为新一次发生，重新未确认、count 再 +1。
 * 未确认时长：unackSince 自本次发生起算，确认或消失时结算进当日最长值
 * （ALERTC.day.maxUnackMin，活跃中的未确认每步同口径更新）。当日计数 day
 * { trig 触发去重计数 / ack 已确认数 / maxUnackMin } 随 archiveDay 翻页清零
 * （alertDayReset24），日报三处同源（alertDayText24）。计时全走仿真分钟
 * （时间基准总表第 25 项）。重置 alertCenterReset24 全清。 */
var ALERTC = { items: {}, active: {}, day: { trig: 0, ack: 0, maxUnackMin: 0, badTrig: 0 }, history: [] };   /* R32：day.badTrig = 当日 bad 级（P0）触发计数，与 trig 同点累计、供经营挑战「零 P0 一周」判定（归档 alertsBad 同源） */
function alertCenterTick24(){
  var list = alerts23(), now = {};
  list.forEach(function(a){
    now[a.key] = 1;
    var it = ALERTC.items[a.key];
    if(!it){ it = ALERTC.items[a.key] = { key: a.key, txt: a.txt, cls: a.cls, count: 0, firstMin: S.simMin, lastMin: S.simMin, acked: false, ackMin: null, unackSince: null }; }
    it.txt = a.txt; it.cls = a.cls; it.lastMin = S.simMin;
    if(!ALERTC.active[a.key]){
      it.count++; ALERTC.day.trig++;
      if(a.cls === "bad") ALERTC.day.badTrig++;   /* R32：P0（bad 级）同点计数，判定零改动 */
      it.firstMin = S.simMin; it.acked = false; it.ackMin = null; it.unackSince = S.simMin;
    }
    if(!it.acked && it.unackSince != null){
      var dur = S.simMin - it.unackSince;
      if(dur > ALERTC.day.maxUnackMin) ALERTC.day.maxUnackMin = dur;
    }
  });
  Object.keys(ALERTC.active).forEach(function(k){
    if(now[k]) return;
    var it = ALERTC.items[k];
    if(it && !it.acked && it.unackSince != null){
      var dur = S.simMin - it.unackSince;
      if(dur > ALERTC.day.maxUnackMin) ALERTC.day.maxUnackMin = dur;
      it.unackSince = null;
    }
  });
  ALERTC.active = now;
}
function ackAlert24(key){
  var it = ALERTC.items[key];
  if(!it || it.acked || !ALERTC.active[key]) return false;
  it.acked = true; it.ackMin = S.simMin;
  if(it.unackSince != null){
    var dur = S.simMin - it.unackSince;
    if(dur > ALERTC.day.maxUnackMin) ALERTC.day.maxUnackMin = dur;
    it.unackSince = null;
  }
  ALERTC.day.ack++;
  ALERTC.history.unshift({ key: key, txt: it.txt, ackMin: S.simMin, count: it.count });
  if(ALERTC.history.length > CONFIG.r24.alerts.historyCap) ALERTC.history.length = CONFIG.r24.alerts.historyCap;
  log("✅ 告警已确认（" + fmtSimClock(S.simMin) + "）：" + it.txt + (it.count > 1 ? "（本类累计第 " + it.count + " 次）" : "") + "——确认动作已留痕，可在抽屉「告警处置」与日报核对。", "good");
  taskMark30("ack");   /* R30：新手任务「确认一次告警」挂确认成功事件 */
  renderR23();
  return true;
}
window.__ackAlert = ackAlert24;
document.addEventListener("click", function(e){
  var b = e.target && e.target.closest ? e.target.closest("[data-ack]") : null;
  if(!b) return;
  ackAlert24(decodeURIComponent(b.getAttribute("data-ack")));
});
function alertUnackedCount24(){ return Object.keys(ALERTC.active).filter(function(k){ var it = ALERTC.items[k]; return it && !it.acked; }).length; }
function alertDayText24(){
  var d = ALERTC.day;
  return "当日触发 " + d.trig + " 条（去重计数）· 已确认 " + d.ack + " 条 · 最长未确认 " + d.maxUnackMin.toFixed(1) + " 仿真分钟 · 当前未确认 " + alertUnackedCount24() + " 条 · 处置历史留 " + ALERTC.history.length + " 条";
}
function alertDayReset24(){ ALERTC.day = { trig: 0, ack: 0, maxUnackMin: 0, badTrig: 0 }; }
function alertCenterReset24(){ ALERTC.items = {}; ALERTC.active = {}; ALERTC.history = []; alertDayReset24(); }

