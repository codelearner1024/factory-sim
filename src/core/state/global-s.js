"use strict";
/* R96 · state 清单化（Phase 2，只加注释不改代码）：本模块归属 core/state，
 * 状态变量：S / history；
 * 同居函数（随状态节走、未拆）：（无）。
 * 初始化顺序与变量名逐字未动；存档捕获登记见 platform/save.js 的 SAVE_CAPTURE_REGISTRY96。 */
/* ================= [M1] 仿真内核 · 全局状态 S（单一事实源） =================
 * S 只由内核 step() 与 UI 意图（开停/参数/换产）修改；渲染层只读。
 * changeover 非空即处于换型状态机：{ to:目标产品, fromName, left:剩余分钟, total }。 */
var S = {
  running:false, speed:1, simMin: 8*60,
  filler:CONFIG.defaults.filler, tanks:CONFIG.defaults.tanks, supply:CONFIG.defaults.supply, sterilize:CONFIG.defaults.sterilize, orderTarget:CONFIG.defaults.orderTarget,
  faultsOn:true, cipOn:false,
  finished:0, rejected:0, waterM3:0, powerKwh:0, steamKg:0, fixedCost:0,
  orderDone:0, everRan:false, changeover:null, lastSettle:"",
  /* R6 排空换型预约：null 或 { to:目标产品, fromName, startWip:预约时在制总量, startFinished:预约时累计产量 }。
   * 非空即「已预约」：step 停新料注入、顺流排空，totalWip ≤ CONFIG.drainChangeover.epsilonBottles 时自动执行换型。 */
  reservation:null,
  selected:null, orderDoneLogged:false,
  /* R12：当前订单交期（仿真分钟，setCurrentOrderDue / 接单时赋值，0 = 尚未赋值由渲染懒初始化）；
   * pendingDueMin = 队列异产品接单时先存的交期，completeChangeover 落单时优先采用（队列交期为准）。 */
  orderDueMin:0, pendingDueMin:null
};
var history = [], sampleAcc = 0, sampleCount = 0;
