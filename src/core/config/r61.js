"use strict";
/* R96 · CONFIG.r61 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R61 · 一键经营周报 =================
   * days = 周报窗口（与复盘近 7 天同一口径 = CONFIG.r30.reviewDays7，取日报
   * 归档已落账日汇算）；ucTopN = 单瓶成本构成前三项；dlFormat = 下载选型
   * ——自包含 HTML：周报是分节排版文档，HTML 原样保留分节/来源标注且与
   * 页内版共用同一份分节行文本（数字天然同源同值）、浏览器直开可读可
   * 打印；Markdown 表格在中文金额列对齐与符号转义上易错位，故不选。 */
  CONFIG.r61 = {
    days: 7,
    ucTopN: 3,
    dlFormat: "html"
  };
