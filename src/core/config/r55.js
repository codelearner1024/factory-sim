"use strict";
/* R96 · CONFIG.r55 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R55 · 需求预测（S&OP） + 单瓶成本构成 =================
   * fcWindowMin = 到达率修正的滚动窗口（仿真分钟，与 R54 覆盖窗口同为 2 天）：
   * 修正系数 = 窗口内实际到达瓶数 ÷ 同窗模型期望瓶数（期望逐日按当日季节因子
   * 积分、满意度取窗口终点值近似）；fcMinSpanMin = 窗口可用跨度下限（不足时
   * 修正 = 1 并标注样本不足，不硬算）；fcCorrLo/fcCorrHi = 修正系数钳制（防小
   * 样本极端值带偏预测）。预测 = 到达模型期望（CONFIG.r18.sat 同式取期望：
   * 间隔 arrivalBaseMin × 满意度间隔因子、规模 [sizeMin,sizeMax] 均值 × 满意度
   * 规模因子）× 目标日季节需求因子（seasonInfo29，间隔与规模各乘一次、瓶数
   * 口径合计 × 需求²）× 修正系数；产品结构按目录均匀混合（模型本式）。
   * ucWeekDays = 单瓶成本近 7 日窗口（当日 + UC55.hist 最近 6 天，与 R52
   * OEE52 weekDays 同口径）。两项均为只读汇算/预测、零副作用（探针指纹自证）。 */
  CONFIG.r55 = {
    fcWindowMin: 2880,
    fcMinSpanMin: 120,
    fcCorrLo: 0.5,
    fcCorrHi: 2.0,
    ucWeekDays: 7
  };
