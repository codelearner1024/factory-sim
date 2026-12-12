"use strict";
/* R96 · CONFIG.r65 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R65 · 成品库龄分析 =================
   * ageBucketsMin = 库龄分档档界（仿真分钟）：<360 分（6 小时）/ 360–1440
   * （6–24 小时）/ 1440–4320（1–3 天）/ >4320（3 天以上），标签与档界一一
   * 对应（ageBucketLabels 比档界多一段）；库龄 = 当前 S.simMin − SLOTS
   * inAtMin（落位事件点落账、种子托为建账时刻，与 R20 库龄 / R53 滞留
   * 同源同口径），单位为仿真分钟换算（60 分 = 1 小时、1440 分 = 1 天）。
   * topN = 长尾托盘榜条数（与 R53 库位周转滞留 Top 5 同值同源）；
   * turnWindowDays = 分产品周转的出库统计窗口（仿真日），出库托数取
   * SLOT53.events 出库流水在窗口内计数（R65 起事件带 pid 产品字段）。 */
  CONFIG.r65 = {
    ageBucketsMin: [360, 1440, 4320],
    ageBucketLabels: ["<6 小时", "6–24 小时", "1–3 天", ">3 天"],
    topN: 5,
    turnWindowDays: 7
  };
