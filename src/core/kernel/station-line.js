"use strict";
/* ================= [M1] 仿真内核 · 上游共享工位 Station（各产线共用） =================
 * Station 字段：queue 待处理量 / done 累计出料（R92 改名：调配→灭菌 / 灭菌→无菌罐，卡面按工位标注去向） / faultLeft 剩余故障分钟 /
 * lastMove·lastCap·lastDt 上一步实际流量与额定能力（供利用率与瓶颈计算，避免渲染层反推）。 */
var stations = [
  { id:"supply",    icon:"🚚", name:"原料供应", en:"Raw Supply", queue:0, done:0, faults:0, faultLeft:0, maintLeft:0, lastMove:0, lastCap:0, lastDt:1, rateFn:function(){ return S.supply * shiftCapacityFactor(); } },   /* R13：班次产能系数（夜班 ×0.92）；R15：maintLeft 保养停机剩余 */
  { id:"blend",     icon:"🛢️", name:"调配",     en:"Blending",   queue:0, done:0, faults:0, faultLeft:0, maintLeft:0, lastMove:0, lastCap:0, lastDt:1, rateFn:function(){ return S.tanks*CONFIG.blendPerTank*product.blendFactor * shiftCapacityFactor(); } },   /* R13：同上 */
  { id:"sterilize", icon:"🌡️", name:"杀菌 UHT", en:"Sterilize",  queue:0, done:0, faults:0, faultLeft:0, maintLeft:0, lastMove:0, lastCap:0, lastDt:1, cipLeft:0, sinceCip:0, rateFn:function(){ return S.sterilize * shiftCapacityFactor(); } }   /* R13：同上 */
];
/* ================= [M1] 仿真内核 · 灌装产线 Line =================
 * Line 字段：on 是否启用 / queue 待灌装队列 / capQ 已灌装待封盖队列 / fillRate() 本线灌装速度。
 * 兼容别名 CAP_RATE/PACK_RATE/QUEUE_CAP 等保留给旧代码引用，数值一律来自 CONFIG，新代码请直接用 CONFIG。 */
var CAP_RATE = CONFIG.capRate, PACK_RATE = CONFIG.packRate;
var lines = [];
for(var _li=0; _li<CONFIG.lineCount; _li++){ (function(i){
  lines.push({ idx:i, name:(i+1)+" 号灌装线", on: i<CONFIG.defaults.activeLines, queue:0, capQ:0, done:0, faults:0, faultLeft:0, maintLeft:0, lastMove:0,
    pid: i===1 ? "orange" : "lemon", coLeft:0, coTo:null, _prod36:0,   /* R36：本线产品（1 号冰红茶 / 2 号橙汁开局双产品并行）+ 本线单独换型倒计时 */
    fillRate:function(){ var pp36 = (this && this.pid && typeof prodById==="function") ? (prodById(this.pid)||product) : product; return S.filler*pp36.fillFactor*(ECO.on ? 1-CONFIG.r12.ecoCapCut : 1) * shiftCapacityFactor(); } });   /* R36：灌装速度按本线产品的 fillFactor，不再跟全局产品 */   /* R12：ECO 开启时灌装上限打折（变频降速），关掉即恢复；R13：再乘班次产能系数（夜班 ×0.92） */
})(_li); }
var QUEUE_CAP = CONFIG.queueCap, LINE_Q_CAP = CONFIG.lineQueueCap;
