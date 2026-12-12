"use strict";
/* R96 · CONFIG.r25 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R25 打包轮参数（一键演示日 + 存档导出/导入 + 性能复检，改这里） ----
   * demo：speed = 演示倍速（浓缩一天，退出恢复演示前倍速）；healthSet = 健康预警
   * 阶段把目标设备健康度定点压到的值（须 < R15 预警线 70 且 > 故障线 28，由
   * stepPM 真实预警）；phaseTimeoutMin = 换型/波次阶段的仿真分钟超时（超时如实
   * 记录并继续，不假装完成）。
   * save：存档格式标识与版本（导入只认 magic 相同且 version 相同的存档）。
   * perf：idleTarget = 四线满配状态待机 DrawCall 护栏（与 R16/R23 同口径）。 */
  CONFIG.r25 = {
    demo: { speed: 4, healthSet: 65, phaseTimeoutMin: 1500 },
    save: { magic: "FSIM_SAVE", version: 1 },
    perf: { idleTarget: 650 }
  };
