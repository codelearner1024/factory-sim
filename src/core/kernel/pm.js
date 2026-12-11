"use strict";
/* ================= [M1] R15 · 预测性维护 PM（健康度劣化模型） =================
 * 关键设备 = 3 工位 + 3 灌装线，各带 health（0~100）：stepPM 在 step 内推进——
 * 运行且有负荷时按 CONFIG.r15.decayPerMin × (0.35 + 负荷率) 衰减；跌破 warnThreshold
 * 出黄色预警（日志 + 调度台/看板/点选卡同读 HEALTH）；跌破 faultThreshold 且设备
 * 空闲 → 经既有 applyFaultStart 触发劣化故障（备件/MTTR/维修工全套口径不变），
 * faultCleared 钩子把健康度只恢复到 repairHealth——不保养就会再次预警；
 * 保养 startMaintenance：停机 maintMinutes + 收费 maintCost（当前产品 fixedCost，
 * 不耗备件），完成 pmOnMaintDone 恢复 maintHealth。随机故障（既有概率）不因此关闭。 */
var PM = { warnings: 0, maintenances: 0, maintCost: 0, degFaults: 0 };
var HEALTH = [];
function healthEntries(){
  if(HEALTH.length) return HEALTH;
  var born54 = (typeof S !== "undefined" && S && isFinite(S.simMin)) ? S.simMin : 480;   /* R54：建账时刻（保养间隔起算点，未保养过时用它） */
  stations.forEach(function(st){ HEALTH.push({ obj: st, name: st.name, health: CONFIG.r15.healthStart, warned: false, runMin: 0, lastMaintMin: null, lastRepairMin: null, plannedMin: null, bornMin: born54 }); });
  lines.forEach(function(l){ HEALTH.push({ obj: l, name: l.name, health: CONFIG.r15.healthStart, warned: false, runMin: 0, lastMaintMin: null, lastRepairMin: null, plannedMin: null, bornMin: born54 }); });
  return HEALTH;
}
function healthOf(obj){ var es = healthEntries(); for(var i = 0; i < es.length; i++) if(es[i].obj === obj) return es[i]; return null; }
function healthStateTxt(h){
  if(h <= CONFIG.r15.faultThreshold) return "危急";
  if(h <= CONFIG.r15.warnThreshold) return "预警";
  return "良好";
}
function stepPM(dtMin){
  if(!S.running || S.changeover) return;
  var C = CONFIG.r15;
  healthEntries().forEach(function(e){
    var o = e.obj;
    if(o.faultLeft > 0 || (o.maintLeft || 0) > 0) return;
    if(o.on === false) return;   /* 停用产线不劣化 */
    var util = (o.lastCap > 0) ? (o.lastMove || 0) / (o.lastCap * (o.lastDt || 1)) : 0;
    util = Math.max(0, Math.min(1.2, util));
    if(util <= 0.01 && o.queue <= 0) return;   /* 无负荷空转不劣化 */
    e.runMin = (e.runMin || 0) + dtMin;   /* R54：累计运行时长与衰减同点累计（有负荷运行才计） */
    e.health = Math.max(0, e.health - C.decayPerMin * (0.35 + util) * dtMin);
    if(e.health <= C.warnThreshold && !e.warned){
      e.warned = true; PM.warnings++;
      log("⚠ 预测性维护预警：「" + e.name + "」健康度降至 " + Math.round(e.health) + "（预警线 " + C.warnThreshold + "）——继续运行将劣化成故障，建议在调度台或点选该设备执行保养（停机 " + C.maintMinutes + " 分钟 · ¥" + fmt(C.maintCost) + " · 恢复到 " + C.maintHealth + "）。", "bad");
    }
    if(e.health <= C.faultThreshold){
      PM.degFaults++;
      applyFaultStart(o, C.faultBaseMinutes + Math.random() * CONFIG.faultSpanMinutes, e.name + "（健康度耗尽）");
      log("「" + e.name + "」健康度耗尽（" + Math.round(e.health) + "）劣化为故障停机——本可通过预警期保养避免。修复后健康度只回到 " + C.repairHealth + "，请尽快保养。", "bad");
    }
  });
}
function pmOnMaintDone(obj){
  var e = healthOf(obj); if(!e) return;
  e.health = CONFIG.r15.maintHealth; e.warned = false;
  e.lastMaintMin = S.simMin; e.plannedMin = null;   /* R54：保养完成时刻入档（间隔起算点）+ 计划标记达成清除 */
  log("🛠 保养完成：「" + e.name + "」健康度恢复到 " + Math.round(e.health) + "，恢复运行。", "good");
  taskMark30("maint");   /* R30：新手任务「完成一次保养」挂保养完成事件 */
}
function startMaintenance(obj){
  var e = healthOf(obj); if(!e) return;
  if(S.changeover){ log("换型中，暂不能保养「" + e.name + "」。"); return; }
  if(obj.faultLeft > 0){ log("「" + e.name + "」正在故障停机，请先抢修（信息卡按钮），修好后再保养。"); return; }
  if((obj.maintLeft || 0) > 0){ log("「" + e.name + "」已在保养中（剩 " + Math.ceil(obj.maintLeft) + " 分钟）。"); return; }
  obj.maintLeft = CONFIG.r15.maintMinutes;
  PM.maintenances++; PM.maintCost += CONFIG.r15.maintCost;
  S.fixedCost += CONFIG.r15.maintCost; curL().fixedCost += CONFIG.r15.maintCost;
  log("🛠 开始预防性保养：「" + e.name + "」停机 " + CONFIG.r15.maintMinutes + " 分钟（健康度 " + Math.round(e.health) + " → " + CONFIG.r15.maintHealth + "），保养费 ¥" + fmt(CONFIG.r15.maintCost) + " 已计入当前产品成本（不耗备件）。", "good");
  renderAll();
}
function pmLowest(){
  var es = healthEntries(), best = null;
  es.forEach(function(e){ if(!best || e.health < best.health) best = e; });
  return best;
}
function pmReset(){ HEALTH = []; PM.warnings = 0; PM.maintenances = 0; PM.maintCost = 0; PM.degFaults = 0; }
window.__pm = function(){ return { pm: PM, health: healthEntries().map(function(e){ return { name: e.name, health: Math.round(e.health * 10) / 10, warned: e.warned, maintLeft: e.obj.maintLeft || 0, faultLeft: e.obj.faultLeft || 0 }; }) }; };
