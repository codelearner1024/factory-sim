"use strict";
/* R96 · CONFIG.r30 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R30：经营复盘（REVIEW30）+ 新手任务链（TASKS30） ----
   * 复盘区间：当日 = dayrepDelta 实时做差；近 N 天 = 日报归档 data 求和。
   * 任务链判定全挂既有事件点（TASK_DEFS30.src 注明），不另设计数。 */
  CONFIG.r30 = {
    reviewDays7: 7, reviewDays30: 30
  };
