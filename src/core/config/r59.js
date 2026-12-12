"use strict";
/* R96 · CONFIG.r59 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R59 · 冷启动性能治理 =================
   * idleFlushMs = 首帧后 idle 冲刷懒构建的延时口径（requestIdleCallback 的
   * timeout 与 setTimeout 替身同值）；lazySections59 = 受懒构建门管理的抽屉节
   * 清单（渲染器本体/签名守卫/刷新节奏零改动，门只决定「激活前不构建」）；
   * registryCache59 = 联动注册表共享缓存开关（③ 重复构建合并，见
   * linkRegistry44）；resume59 = 欢迎层续档提示（B 项）开关，检测口径 =
   * 本会话内经导出/导入留存且通过 saveValidate 的 FSIM_SAVE 信封（沿 R10
   * 结论：不冒充跨刷新持久化）。基线（治理前，本轮自有无头路线同口径 3 次
   * 中位）：DCL 1,011 ms / 首帧可交互 11,438 ms / buildScene 自报 2,282 ms。 */
  CONFIG.r59 = {
    idleFlushMs: 1200,
    lazySections59: ["legend44", "link44", "area44", "sup35", "recall33", "rawRecall34", "traceChips", "handover49", "water50", "month50", "oee52", "shift53", "slot53", "maint54", "cover54", "fc55", "uc55", "alm56", "ev56", "cockpit57", "traceAudit34", "trend60", "weekly61", "monthly72", "tank73", "sup74", "ord63", "co64", "age65", "bn66", "lu67", "fn68", "ba76", "ot79", "ho82", "hc84", "int88", "pack89", "fefo90"],
    registryCache59: true,
    resume59: true
  };
