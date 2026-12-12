"use strict";
/* R96 · CONFIG.r35 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R35 打包轮：双供应商体系 + 一键审计包导出 ----
   * A 项供应商口径：甲 = 现行口径（价格倍率 1.00、提前期 = CONFIG.r13.raw.leadMinutes
   * 18 分定版、无抖动/延迟/少送——与 R13–R34 行为逐值一致，默认选中甲时全厂采购
   * 行为不变）；乙 = 价格倍率 0.88（卸料计价 × priceMult，buysLog 逐笔带 pm，市
   * 场核对 marketAudit 重算式同步乘 pm）、名义提前期 34 分 + 抖动 16 分（下单时
   * 抽定「承诺提前期」）、延迟概率 0.35（实际提前期 = 承诺 + 24×(0.5~1.5) 分，
   * 到场判定迟到并记台账/日志）、少送概率 0.30（到场时抽定短缺比例 ≤25%，实到
   * 量 = 应到量 ×(1−短缺)，按实到量计价、事件记台账/日志，绝不静默）。
   * 风险口径：断货预警/自动下单的提前期一律取「所选供应商风险提前期」= leadMin
   * + leadJitterMin（甲 18 / 乙 50）——选乙后 ETA 触发线自动加宽 32 分。
   * R22 断供演练与供应商叠加口径：断供期间 orderRawNow 照旧整体冻结（不下单、
   * 在途不倒计时），供应商的延迟/少送只作用于真实发出的订单，两者不冲突、
   * 不互相抵消（演练结束后按所选供应商参数恢复）。
   * 统计口径（探针 supRun）：准时 = 实际提前期 ≤ 承诺提前期 + 1 分；缺斤率 =
   * 1 − Σ实到量/Σ应到量（按完成交付累计）；样本 <5 单时准时率只报计数不下结论。 */
  CONFIG.r35 = {
    suppliers: {
      a: { id: "a", name: "甲 · 华源食品原料（标准）", short: "甲", priceMult: 1.00, leadMin: 18, leadJitterMin: 0,  delayProb: 0,    delayExtraMin: 0,  shortProb: 0,    shortMaxFrac: 0 },
      b: { id: "b", name: "乙 · 恒通贸易（低价）",     short: "乙", priceMult: 0.88, leadMin: 34, leadJitterMin: 16, delayProb: 0.35, delayExtraMin: 24, shortProb: 0.30, shortMaxFrac: 0.25 }
    },
    defaultSupplier: "a",
    onTimeTolMin: 1,                 /* 准时判定容差（仿真分钟）：实际提前期 ≤ 承诺 + 此值记准时 */
    statsMinSample: 5                /* 供应商实测统计的最小样本（单）：低于此数只报计数、准时率标「样本不足」 */
  };
