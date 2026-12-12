"use strict";
/* R96 · CONFIG.r54 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R54 · 预测维护计划 + 原料覆盖天数预测 =================
   * maintIntervalMin = 保养间隔（仿真分钟，自上次保养完成时刻——或建账时刻——起算，
   * 到期即应保养）；nominalUtil = 健康到期推算的名义负荷率：应保养时点取
   * min(间隔到期, 健康衰减到预警线时刻)，后者 = 现时 + (健康 − warnThreshold) ÷
   * (decayPerMin × (0.35 + nominalUtil))，衰减式与 stepPM 同构（R15 口径）。
   * priHigh/priMid = 建议优先级分数阈值：分数 = (100 − 健康) + 紧迫项（应保养时点
   * 已过 +50、距今 priHorizonMin 内按比例 0~50）。窗口建议 = 下一个谷电段起点
   * （CONFIG.r33.touValleyHours，不另立口径）+ 该线无临期订单（CONFIG.r12.
   * dueWarnMinutes 内无本线产品订单）双条件。采纳只标记 + 记日志（R38 同纪律）。
   * coverWindowMin/coverSampleMin = 覆盖天数滚动口径：消耗在 stepR2 扣罐同点累计
   * COVER54.cum 并按 coverSampleMin 采样成环，日均消耗 = 窗口内消耗 ÷ 窗口天数
   * （窗口 = min(coverWindowMin, 建账以来时长)）；覆盖天数 = 罐存瓶当量 ÷ 日均；
   * 预计断料 = 现时 + 覆盖天数 × 1440；最晚下单 = 断料 − 现行供应商风险提前期
   * supLeadEff35；低于安全线（CONFIG.r13.raw.safetyFrac）标红且与 rawAlertState
   * 同源（不另建告警）。两项均为只读预测/建议、零副作用（探针指纹自证）。 */
  CONFIG.r54 = {
    maintIntervalMin: 4320,
    nominalUtil: 0.75,
    priHorizonMin: 1440,
    priHigh: 80,
    priMid: 45,
    coverWindowMin: 2880,
    coverSampleMin: 60,
    coverMinSpanMin: 120
  };
