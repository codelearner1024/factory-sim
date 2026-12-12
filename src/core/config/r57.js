"use strict";
/* R96 · CONFIG.r57 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R57 · 今日驾驶舱（聚合不造数） + 导览/任务链补新 =================
   * 驾驶舱八项全部搬运既有源读数、聚合层零重算：当日产量/完成单/迟交单/罚金/
   * 当日利润 = dayrepDelta()（生产日报同源）；双线 OEE = oee52Agg("day") +
   * oee52Rates（R52 节同路）；现金余额 = cashBalance29()（资金节同源）；
   * 未确认紧急数 = almCritUnacked56()（R56 同源）；覆盖天数 = cover54()
   * （R54 同源，单一罐区池口径）；下一日预测 = fc55Forecast()（R55 同源）；
   * 班次/下一交接 = currentShift() + remain（R49 班次表同源）。点格直达源节
   * 走 cmdkFlash32 同路（找 h3 → 开抽屉 → 滚动高亮）。导览扩至 tourStops57
   * 站（CONFIG.r31.tourStops 同步改判据源）；新手任务新增 5 项目标挂既有
   * 事件点（驾驶舱直达 OEE / almAck56 / wi48Render / handoverAck49 /
   * ev56Focus），进度随 tasks30 既有 payload 往返、不新增存档字段。 */
  CONFIG.r57 = {
    tourStops57: 24
  };
