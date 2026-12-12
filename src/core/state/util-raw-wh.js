"use strict";
/* R96 · state 清单化（Phase 2，只加注释不改代码）：本模块归属 core/state，
 * 状态变量：UTIL / RAW / WH；
 * 同居函数（随状态节走、未拆）：rawAlertState / rawEtaText。
 * 初始化顺序与变量名逐字未动；存档捕获登记见 platform/save.js 的 SAVE_CAPTURE_REGISTRY96。 */
/* ================= [M1] R2 · 公用工程 + 仓储物流联动状态（UTIL / RAW / WH / SHIP） =================
 * 这一组是「辅助系统」的单一事实源，全部在 step() 末尾的 stepR2(dtMin, produced, sterMove, supMove) 里推进，
 * 渲染层（锅炉火焰/烟气、空压灯、水位视管、冷库门、叉车/AGV 门控、卡车/罐车动线）与抽屉「公用工程状态」只读它们。
 * UTIL = 公用工程显示/联动值（蒸汽负荷与总管压力、空压运行台数与储气压力、RO 运行与水处理两罐液位、冷库启停/库温/库门）；
 * RAW  = 原料罐区聚合液位（6 罐同源）+ 罐车状态机（idle 待命在外 / unloading 在卸料泵台卸料 / departed 离场冷却）；
 * WH   = 成品仓守恒（stockCases = inCases − outCases + 初始库存；R9 起 stockCases 由逐货位物理事件 syncWhStock 维护、货架按 SLOTS.taken 逐位渲染，head 字段仅留作兼容不再参与渲染）；
 * SHIP = 发货波次（订单进度每过 shipWaveOrderStep 瓶形成一个可发运节点，空车在月台待命，波次激活后按速率装车，
 *        装满 truckCases 即计一车次离场——卡车进出动画由渲染层按 SHIP.active / loadCases 驱动，本层只管箱数守恒）。 */
var UTIL = { steamLoad: 0, steamPressure: 0.95, airRunning: 0, airPressure: 0.72, roRunning: false,
             rawWaterLevel: CONFIG.r2.rawWaterInit, softWaterLevel: CONFIG.r2.softWaterInit,
             coldRunning: false, coldUnitsRunning: 1, coldTemp: -21.5, coldDoor: 0 };
/* R13：RAW 扩展供应链预警字段——orders 下单次数（下单 ≠ 到场）/ stockouts 断料次数 /
 * stockoutMin 累计断料分钟 / useRate 平滑后的供应消耗速率（瓶/分，ETA 分母）/
 * etaMin 预计耗尽分钟（useRate 未建立时 Infinity）/ minLevel 本轮最低液位 / critLogged 红线日志防重。
 * tanker 状态机：idle → ordered（已下单、提前期倒计时、车仍在场外）→ unloading（到场卸料）→ departed → idle。 */
var RAW = { level: CONFIG.r2.rawTankInit, tanker: "idle", tankerLeft: 0, arrivals: 0,
            orders: 0, stockouts: 0, stockoutMin: 0, stockoutActive: false,
            useRate: 0, etaMin: Infinity, minLevel: CONFIG.r2.rawTankInit, critLogged: false,
            /* R16：orderMode 下一次下单的补料量模式（full/half/emergency，调度台可选）；
             * fillTarget 本车卸料目标液位（到场卸料开始时按模式与当时液位定版）；
             * unloadStartLevel 卸料起始液位（完成点按增量计价采购额）。 */
            orderMode: "full", fillTarget: null, unloadStartLevel: null };
var WH = { inCases: 0, outCases: 0, stockCases: CONFIG.whBaseCases, producedCases: 0, head: 0, sinceProduce: 999 };
/* R13 原料预警状态（调度台预警行 / 精益看板 / 抽屉公用工程格同读这一处）：
 * stockout 见底且罐车未在卸料；critical 跌破 R2 既有 30% 红线；warn 低于安全线或 ETA 进入
 * 「提前期 + 60 分钟」窗口；其余 ok。状态只读 RAW，不改任何量。 */
function rawAlertState(){
  var R13R = CONFIG.r13.raw;
  if(RAW.level <= R13R.emptyFrac && RAW.tanker !== "unloading") return "stockout";
  if(RAW.level < R13R.criticalFrac) return "critical";
  /* R35：断货风险窗口按「当前所选供应商的风险提前期」（甲 18 / 乙 50）判定——选乙后预警线自动加宽 */
  var leadEff = (typeof supLeadEff35 === "function" && typeof SUP35 !== "undefined") ? supLeadEff35(SUP35.sel) : R13R.leadMinutes;
  if(RAW.level < R13R.safetyFrac || (isFinite(RAW.etaMin) && RAW.etaMin <= leadEff + R13R.orderEtaBufferMinutes + 30)) return "warn";
  return "ok";
}
function rawEtaText(){
  if(!isFinite(RAW.etaMin)) return "—（尚无消耗速率）";
  if(RAW.etaMin >= 180) return Math.floor(RAW.etaMin / 60) + " 小时 " + Math.round(RAW.etaMin % 60) + " 分";
  return Math.round(RAW.etaMin) + " 分钟";
}
