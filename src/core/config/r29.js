"use strict";
/* R96 · CONFIG.r29 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R29：现金流与贷款（CASH）+ 季节性需求（SEASON29） ----
   * 现金账是汇总层：余额为派生值 = 期初现金 + 累计利润（totalProfit，全台账口径）
   * + 净借款（放款 − 已还本金）+ 应付未付利息（已计提进成本台账、现金未出）。
   * 利息按仿真日计提（本金 × 年化 ÷ 365 × 仿真天数）进当前产品 fixedCost；
   * 到期自动还款：先息后本，还款最多把余额压到 cashFloor（授信下限），不足部分
   * 转逾期（逾期利率 ×overdueRateMult 继续计提、告警中心 bad 级、禁新贷），
   * 后续每步有可用现金即优先补还——不凭空扣成负无下限，处置口径如上写明。
   * 季节：年长 yearDays 天、需求峰值在 peakDoy（盛夏），需求因子调制客户单到达
   * 间隔（÷因子）与规模（×因子）、价格因子作市场指数均值回归目标，各调制来源
   * （满意度/促销/爆单/季节）在订单生成处留 SEASON29.lastFactors 明细可查。 */
  CONFIG.r29 = {
    initialCash: 500000,
    cashWarnBelow: 80000,          /* 现金低于此值 → 告警中心「资金紧张」warn；<0 → bad */
    cashFloor: -150000,            /* 自动还款下限：还款绝不把余额压到此线以下，余款转逾期 */
    overdueRateMult: 1.5,          /* 逾期利率倍数（按原年化 × 此倍计提） */
    maxLoans: 2,                   /* 同时未偿笔数上限；有逾期未清禁新贷 */
    loanTiers: [
      { principal: 100000, days: 30, annualRate: 0.072 },
      { principal: 300000, days: 60, annualRate: 0.084 },
      { principal: 600000, days: 90, annualRate: 0.096 }
    ],
    season: { yearDays: 360, peakDoy: 135, demandAmp: 0.30, priceAmp: 0.15 }
  };
