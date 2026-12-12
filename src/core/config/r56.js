"use strict";
/* R96 · CONFIG.r56 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R56 · 分级报警管理（ISA-18.2 风格） + 事件时间轴回放 =================
   * shelveMin = 搁置时长（仿真分钟，到期且条件仍在自动回未确认）；keepRecovered
   * = 已恢复留痕保留条数；evKeep = 事件流保留上限；evShowMax = 时间轴展示上限。
   * 分级映射（节内明示）：alerts23 的 bad → 紧急（红）/ warn → 警告（黄）；
   * 派生提示源 → 提示（灰）：灭菌队列 ≥ sterQueueInfoBottles、CIP 距下次
   * ≤ cipDueInfoMin；无菌罐断供风险（lineEta37 ≤ r37 断供阈值）为警告级。
   * 报警只做管理层：确认/搁置只写 ALM56 + 一条日志，不动任何生产状态。 */
  CONFIG.r56 = {
    shelveMin: 120,
    keepRecovered: 40,
    evKeep: 600,
    evShowMax: 120,
    sterQueueInfoBottles: 4000,
    cipDueInfoMin: 240
  };
