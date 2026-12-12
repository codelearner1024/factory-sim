"use strict";
/* R96 · CONFIG.r10 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R10 打包轮参数（多订单队列 / 质检抽检 / 交期，改节奏只改这里） ----
   * orderDueMinutes 每单交期（R10 旧口径：入队时刻 + 480；R12 起已被 CONFIG.r12 的按量/产能核定取代，本字段保留仅作对照、不再被引用）；
   * qcIntervalMinutes 实验室抽检间隔（仿真分钟）；qcFailProb / qcMarginalProb 单次抽检
   * 不合格 / 临界概率；qcHoldMax 不合格时从无菌库存隔离报废的上限（瓶）；
   * qcFailPenalty / qcMarginalPenalty 整改期内有效良品率扣减（绝对值），
   * qcFailRectifyMin / qcMarginalRectifyMin 整改期时长（仿真分钟）。 */
  CONFIG.r10 = {
    orderDueMinutes: 480,
    qcIntervalMinutes: 45, qcFailProb: 0.08, qcMarginalProb: 0.17,
    qcHoldMax: 120, qcFailPenalty: 0.006, qcMarginalPenalty: 0.003,
    qcFailRectifyMin: 30, qcMarginalRectifyMin: 20
  };
