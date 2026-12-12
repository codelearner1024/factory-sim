"use strict";
/* R96 · CONFIG.r31 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R31：移动端专项 + 导览扩容 + 复盘环比 + 唤回钮 display 硬切换 ----
   * 环比口径：当日 → 最近 1 个归档日；近 N 天 → 紧邻的上一个 N 天归档窗，
   * 全部读 DAYREP.history 的 data 字段同源求和，不新造数据源。
   * 移动总规矩（与 R11 安全区合并）：贴底元素一律走 --bottom-lift；
   * ≤900px 下全部可点元素热区 ≥ touchMinPx（40）。导览站数以 tourStops 为准，
   * TOUR_STOPS 长度与 UI/读数口计数都读它校验，不再各写一份。 */
  CONFIG.r31 = {
    momMetrics: ["finished", "profit", "cashFlow", "fine", "carbonKg"],
    touchMinPx: 40,
    tourStops: 24,   /* R57：导览自 13 站扩至 24 站（R44–R56 新节补站），站数判据仍以此为准 */
    dispatchMaxVh: 46, controlMaxVh: 42
  };
