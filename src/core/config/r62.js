"use strict";
/* R96 · CONFIG.r62 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R62 · 场景分级构建 =================
   * enabled = 分级构建总开关（关 = 全同步构建，与 R61 及以前逐字同路）；
   * groupsPerBatch = 首帧后 idle 每批补建的装饰组数；batchIdleTimeoutMs /
   * batchFallbackMs = idle 回调超时与无 idle API 时的定时替身；decorGroups =
   * 装饰级清单（登记顺序即补建顺序，atlas45 恒为末项后处理）；baseline* =
   * R61 独立页口径基线（PERF59 可交互 2,515 ms / DrawCall 待机 619 · 作业
   * 626），settle 后对等断言的对照值，只作对照不参与构建。 */
  CONFIG.r62 = {
    enabled: true,
    groupsPerBatch: 2,
    batchIdleTimeoutMs: 600,
    batchFallbackMs: 160,
    decorGroups: ["cool43", "lab46", "co246", "pv47", "park47", "green47", "fire47", "atlas45"],
    baselinePerfInteractiveMs: 2515,
    baselineDrawIdle: 619,
    baselineDrawWork: 626
  };
