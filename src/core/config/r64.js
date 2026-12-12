"use strict";
/* R96 · CONFIG.r64 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R64 · 换型成本矩阵（SMED 口径） + 挑战第三季 =================
   * topN = 最贵换型对榜单条数；事件流 CO64.events 在既有换型事件点同点落账
   * （全厂换型 startChangeover 与 CO_STATS 同点、按线换型 startLineCo36 与本线
   * 清线报废同点），字段全取事件点当刻既有量：起止产品 / 模式 / 排空分钟
   * （排空预约 t0 → 触发的实测仿真分钟，立即换型恒 0，与 SMED 同口径）/ 损失
   * 瓶数（清线报废当刻量，与 ledger.rejected 同点同值）/ 换型用水（全厂换型按
   * CONFIG.utilities.changeoverEvent.waterM3 定额、入账在 completeChangeover
   * 与 ESG.coN 同点同额；按线单独换型既有账本不单独计清洗水，记 0 不新造）。
   * 挑战第三季阈值：chalOeeShiftMin = 单班双线 OEE 线（R52 三率、班次结算点
   * 判定）、chalOeeShiftPlanMin = 完整班次的计划分钟下限（防小样本冒领）；
   * chalAlmShifts / chalAlmTimeoutMin = 报警纪律（连续班次数 / 紧急报警未确认
   * 超时阈值，R56 报警账 raisedMin/ackMin/recoveredMin 判定）；chalCoverDaysMin
   * = 生产日结束（日报归档点）原料覆盖天数线（R54 cover54 口径）；
   * chalFcMinSamples / chalFcMapeMax = 预测达标（R55 回测样本下限 / MAPE 上限，
   * 样本不足只显示进度不判负）。判定全挂既有事件/结算点，不新建第二套计数。 */
  CONFIG.r64 = {
    topN: 3,
    chalOeeShiftMin: 0.70,
    chalOeeShiftPlanMin: 60,
    chalAlmShifts: 3,
    chalAlmTimeoutMin: 120,
    chalCoverDaysMin: 1.0,
    chalFcMinSamples: 5,
    chalFcMapeMax: 0.40
  };
