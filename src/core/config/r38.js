"use strict";
/* R96 · CONFIG.r38 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R38 · 排产建议（只建议：订单临期 × 无菌水位 × 灭菌队列） =================
   * 建议打分全在这里（改权重先改这里）：urgency 按剩余交期在 urgentWindowMin 内
   * 线性加急、逾期拉满 ×1.25；demand 按订单缺口 / needScaleBottles 归一；stay/switch
   * 是「无理由不动线」的惯性与换型代价；covered = 另一条线已在产该产品（逾期单除外）；
   * thin/noSupply = 无菌分区现存不足/为空的罚分。硬拦截（不进打分）：某产品无菌
   * 现存 + 灭菌在途 = 0 且灭菌排队段数 ≥ queueLongSegs —— 切过去也只能等料，绝不建议。
   * 采纳只预置该线选品（SCHED38.preset），不自动换型、不自动下单。 */
  CONFIG.r38 = {
    sched: {
      urgentWindowMin: 240,     /* 临期窗口（仿真分钟）：剩余交期在此内按比例加急 */
      supplyOkBottles: 1500,    /* 无菌分区现存 ≥ 此值 = 有料可立即灌装 */
      queueLongSegs: 3,         /* 灭菌排队段数 ≥ 此值 = 队列长（与无菌为空叠加成硬拦截） */
      needScaleBottles: 20000,  /* 订单缺口打分归一量（瓶） */
      wUrgency: 100, wDemand: 40, wStay: 30, wSwitch: 25, wCovered: 20, wThin: 45, wNoSupply: 200
    }
  };
