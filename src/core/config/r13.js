"use strict";
/* R96 · CONFIG.r13 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R13 打包轮参数（第五产品 / 班次与夜班 / 原料供应链预警，改节奏只改这里） ----
   * 班次：dayStartMinute=480（08:00）起白班，dayMinutes / nightMinutes 各 720（12 小时两班倒）；
   * 班次只按 S.simMin 派生，不重置任何在制/批次/物流任务。人工成本按班折算到分钟计入
   * 当前产品台账 fixedCost（与既有 fixedCostPerHour 的折旧/基础人工并行，不互相替代）：
   * 夜班每班 ¥6,760 = 白班 ¥5,200 × 1.30 夜班津贴系数；夜班产能系数 nightCapacityFactor
   * 乘到供应/调配/杀菌/灌装四处额定速率（人员密度低、巡检间隔长，取 0.92）。
   * 原料预警：safetyFrac=安全库存线（42%）；criticalFrac=0.30 沿用 R2 既有低位阈值作红线；
   * 下单触发 = 液位 ≤ safetyFrac 或预计耗尽 ETA ≤ leadMinutes + orderEtaBufferMinutes；
   * leadMinutes=罐车下单后到场提前期（18 分钟，到场前状态 ordered、车在场外）；
   * ETA = 罐存瓶当量 ÷ 平滑后的当前供应消耗速率（forecastSmoothing 为指数平滑系数）。
   * 液位真到 emptyFrac=0 时供应被实物库存截断（step 的 supMove 按罐存封顶），断料计时入账。 */
  CONFIG.r13 = {
    shifts: {
      dayStartMinute: 480, dayMinutes: 720, nightMinutes: 720,
      dayName: "白班", nightName: "夜班",
      dayLaborCostPerShift: 5200, nightLaborCostPerShift: 6760,
      dayCapacityFactor: 1.0, nightCapacityFactor: 0.92,
      visualTransitionMinutes: 30
    },
    raw: {
      safetyFrac: 0.42, criticalFrac: 0.30,
      leadMinutes: 18, orderEtaBufferMinutes: 12, forecastSmoothing: 0.25,
      emptyFrac: 0
    },
    night: {
      sunIntensity: 0.16, hemiIntensity: 0.30, ambientIntensity: 0.05, exposure: 0.78,
      fogColor: 0x1d2a3a, skyTop: "#0d1b2e", skyHorizon: "#1d2a3a", skyGround: "#141c22",
      windowEmissive: 2.1, stripEmissive: 2.6
    }
  };
