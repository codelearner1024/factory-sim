"use strict";
/* R96 · CONFIG.r60 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R60 · KPI 趋势可视化 =================
   * windows = 趋势窗口三档（复用复盘既有窗口口径：近 7 日 / 近 30 日 与
   * 「全部」——复盘的当日档在趋势里对应全部已落账日，趋势只画已落账日、
   * 不含未归档的当日）；series = 五条序列的源台账口径（finished/fine 取
   * DAYREP.history 归档 data、carbon 取同条 data.carbonKg（R47 起净外购
   * 口径、与 ESG 三行同源）、unitCost 取 UC55.hist 当日 cats.total ÷ good
   * （R55 口径）、oee 取 OEE52.hist 当日双线计数汇算后 oee52Rates（R52
   * 口径）——三本 hist 在 archiveDay 同点同序落账、按归档序位对齐）；
   * chartW/chartH = 每图 SVG viewBox（DOM 层绘制、不占 DrawCall）。 */
  CONFIG.r60 = {
    windows: [{ key: "d7", label: "近 7 日", days: 7 }, { key: "d30", label: "近 30 日", days: 30 }, { key: "all", label: "全部已落账日", days: 0 }],
    series: ["finished", "fine", "unitCost", "oee", "carbon"],
    chartW: 640, chartH: 118
  };
