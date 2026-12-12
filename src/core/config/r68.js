"use strict";
/* R96 · CONFIG.r68 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R68 · 订单履约漏斗 =================
   * 窗口 = 近 7 日（复用既有窗口定义：simMin 日界 floor(t/1440)，当前生产日 +
   * 此前 6 日，与 R55 到达台账 / R63 订单结构同界）。漏斗台账 FN68 在既有订单
   * 事件点同点落账（到达 = satTickArrivals 自动单 / enqueueCurrentOrder 手动单
   * 入队点；排产 = advanceOrderQueue 接单点；完工 = satOnOrderSettled 结算点，
   * 与 ORD50/MIXSTAT/ORD63 同点；撤销 = 队列撤销点只打标）。第四段「已出库」
   * 无逐单实测源（出库走 FIFO 波次、不逐单绑单），读数时以 FIFO 分摊口径纯
   * 派生：SLOT53 出库事件流（每事件 1 托 = CONFIG.whBottlesPerCase 瓶）按时序
   * 分摊给「已完工且未出满」的订单（先完工先分摊），节内明示此口径。
   * 滞留三段 = 等待排产（到达→排产）/ 生产（排产→完工）/ 待出库（完工→出库）。 */
  CONFIG.r68 = {
    windowDays: 7,
    recCap: 400,
    stageNames: ["到达", "已排产", "已完工", "已出库"],
    segNames: ["等待排产", "生产", "待出库"]
  };
