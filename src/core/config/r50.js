"use strict";
/* R96 · CONFIG.r50 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R50 · 水平衡台账 + 月度经营目标 + 出库链速标准窗 =================
   * water = 水平衡分项分摊口径（与 R47 光伏三行同构：总表 S.waterM3 为唯一总量，
   * 分项全部挂既有真实事件源——CIP 用水 = chargeUtilities 在 CIP/换产事件点的实入账水量
   * （ESG.cipM3 精确累计）；锅炉补水 = 蒸汽台账 S.steamKg × boilerMakeupPerSteamKg 分摊；
   * 冷却塔补水 = 制冷运行分钟 ESG.coldMin（stepR2 冷库启停同点累计）× coolMakeupPerColdMin
   * 分摊；生活与清洗 = 仿真时长 ESG.elMin × domesticPerHour 分摊；损耗 = 总进水 × lossRate；
   * 产品配料/工艺水 = 余量（avail − 其余四项），构造上恒等：总进水 ≡ Σ分项 + 损耗。
   * 废水沿 R26 既有口径（CIP+换产清洗水 × wasteFactor 0.95），与 CIP 分项交叉核对差应为 0。
   * 分摊系数为建模口径（非实测分表），图例与交接文档均明示。
   * targets = 月度经营目标（只显示与建议，永不自动改任何生产参数）：monthDays 为月
   * 周期天数；finished/revenue 为累计型目标（达成率 = 当月累计 ÷ 目标；月底预计 =
   * 累计 ÷ 已过天数 × monthDays，已过天数 = 归档天数 + 当日已过比例）；lateRateMax /
   * unitEnergyMax 为上限型目标（当前值 ≤ 上限为达标，预计 = 当前口径持平外推）。
   * unitEnergy = 综合能耗当量（kWh/千瓶）=（电 kWh + 蒸汽 kg × steamKwhEq）÷ 产量 × 1000，
   * steamKwhEq = 蒸汽热值折电当量（建模系数）。迟交率 = 迟交单 ÷ 已结算单（结算事件点
   * ORD50 计数，与 SAT/MIXSTAT 同一事件点 satOnOrderSettled）。
   * shipStd = 出库链速标准窗（定案口径）：shipRun(simHours=3, speed=1)，与 R47/R48 交
   * 付口径一致；R49 的 shipRun(3,2) 读数 1.41 为 2× 窗口峰值、与标准窗不可直接比。 */
  CONFIG.r50 = {
    water: { lossRate: 0.02, boilerMakeupPerSteamKg: 0.00115, coolMakeupPerColdMin: 0.004, domesticPerHour: 0.06 },
    targets: { monthDays: 30, finished: 3600000, revenue: 10000000, lateRateMax: 0.15, unitEnergyMax: 68, steamKwhEq: 0.74 },
    shipStd: { simHours: 3, speed: 1, passPerMin: 1.75 }
  };
