"use strict";
/* R96 · CONFIG.r21 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R21 打包轮参数（4 倍速分段补偿曲线 + 促销出货） ----
   * comp：车辆补偿分段曲线——倍速 ≤ compLinearTo(2.2) 与 R18 逐值一致（comp = 倍速）；
   *   2.2–4 区间线性放大到 compCurveMax(3.2)：comp = 2.2 +（倍速−2.2）/（4−2.2）×（3.2−2.2），
   *   4× 残余失配由 R18 的 1.8× 降到 4/3.2 = 1.25×（仍存在、如实标注）。高速附加电耗：
   *   放大段 A = comp / min(倍速, 2.2)，车辆电耗再 ×（A^powerSurchargeExp − 1）附加计入
   *   电耗台账（VEH.surchargeKwh 累计、抽屉物流区可见）——高速不是免费的。
   * palCompCap：码垛联动上限 1.35 → 1.5 小幅上调。
   * promo：限时促销——discount 让利（成交价 = 原价 ×(1−discount)，让利额进产品台账
   *   promo 字段单列）；durationMin 时长（仿真分钟、到期自动恢复原价）；intervalFactor /
   *   sizeFactor / productShare 调制该产品客户单到达（间隔 ×、规模 ×、选品概率倾斜）。
   *   满意度公式与回路不动，两者并存。 */
  CONFIG.r21 = {
    compLinearTo: 2.2, compCurveMax: 3.2, compCurveTopSpeed: 4, powerSurchargeExp: 2, palCompCap: 1.5,
    promo: { discount: 0.15, durationMin: 480, intervalFactor: 0.55, sizeFactor: 1.35, productShare: 0.6 }
  };
