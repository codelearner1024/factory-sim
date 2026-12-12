"use strict";
/* R96 · state 清单化（Phase 2，只加注释不改代码）：本模块归属 core/state，
 * 状态变量：LOGI / SLOTS；
 * 同居函数（随状态节走、未拆）：prodNameOf / logiStagePush / dockStatusText。
 * 初始化顺序与变量名逐字未动；存档捕获登记见 platform/save.js 的 SAVE_CAPTURE_REGISTRY96。 */
/* ================= R9 · 逐货位物流状态（LOGI / SLOTS） =================
 * LOGI = 渲染侧物流任务状态（与内核 WH 同源守恒，事件点见 syncWhStock）：
 * stage[] 下线暂存位上的托盘队列 {seq 全局入库序号, productId, posIdx 暂存位号}——内核 stepR2 只把
 * 折好的箱推进到这里（暂存位满则停推），库存不因此增加；只有入库 AGV 把托盘真实放进货位，
 * WH.inCases 才 +1。handover[i] 交接位上的托盘（null = 空），handoverRsv[i] 出库任务已预订标记。
 * SLOTS = 逐货位模型（initRackSlots 按 D.whCasePos 生成）：{pos, rack 0/1/2=A/B/C 巷, within 巷内序号,
 * taken 是否实存托盘, reserved 已被任务预订, seq 入库序号（FIFO 按此取最小）, productId}。
 * 货架渲染只读 taken 集——账本与画面自此同一真相，R2 的 FIFO 窗口渲染已废除。 */
var LOGI = { stage: [], nextSeq: 1, handover: CONFIG.r8.handoverSlots.map(function(){ return null; }), handoverRsv: CONFIG.r8.handoverSlots.map(function(){ return false; }), rackDirty: true };   /* R19：交接位数组按 CONFIG 垛位数派生（5 个），不再写死 3 */
var SLOTS = [];
function prodNameOf(id){ for(var i=0;i<PRODUCTS.length;i++){ if(PRODUCTS[i].id===id) return PRODUCTS[i].name; } return "成品"; }
function logiStagePush(){
  var used = {}; LOGI.stage.forEach(function(p){ used[p.posIdx] = true; });
  var idx = 0; while(used[idx]) idx++;
  var bk15 = (typeof STER_FEED !== "undefined") ? traceFeedKey() : null;   /* R15：成托一刻按当刻在制批打批次键 */
  LOGI.stage.push({ seq: LOGI.nextSeq++, productId: product.id, posIdx: idx, rsv: false, batchKey: bk15 });
  traceOnPallet(bk15, LOGI.stage[LOGI.stage.length - 1].seq);   /* R15：托号记入该批谱系 */
}
function dockStatusText(){
  if(SHIP.active) return "发货波次装车中 · "+Math.floor(SHIP.loadCases)+" / "+SHIP.targetCases+" 箱";
  if(typeof D !== "undefined" && D.truck){
    if(D.truck.rstate === "departing") return "卡车离场中（本车 "+SHIP.targetCases+" 箱）";
    if(D.truck.rstate === "arriving") return "新车进场中";
    if(D.truck.rstate === "away") return "等待下一辆卡车";
  }
  return WH.stockCases >= 8 && S.orderDone >= SHIP.nextWaveAt ? "波次待发 · 空车待命" : "空车待命 · 暂无发货波次";
}
