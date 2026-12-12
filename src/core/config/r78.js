"use strict";
/* R96 · CONFIG.r78 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R78 · 情景剧本开局（欢迎层预置开局） =================
   * 三个预置剧本全部由既有参数与既有机制拼装、不引入新系统（详见交接
   * 文档 R78 节）：peakDoy = 旺季相位落点（年内日序，与 CONFIG.r29.season
   * .peakDoy 同值——开局 simMin 设到该日 08:00，季节需求/价格因子由
   * seasonInfo29 纯派生达峰值）；peakOrders = 预置大单清单（单量取既有
   * 客户单规模上限带 sizeMax=46,000 附近，逐单走 satTickArrivals 同一到
   * 达落账点生成：dueOffsetMin 核交期 + fn68OnArrival68 漏斗到达 +
   * fc55Record 到达台账 + SAT.arrivals，绝不手写台账）；旺季局开局现金
   * 与原料不设增量（= 标准局 initialCash / rawTankInit，选局界面如实列
   * 示「与标准局同」）。crisisRawLevel = 原料初始液位（< 安全线
   * safetyFrac 0.42、> 0 不见底）；crisisMarketIdx = 市场价格指数开局
   * 值（≤ idxCeil 1.42、> highPriceIdx 1.10 高价带）；crisisBlockSupplier
   * = 危机期不可用供应商（走既有供应商选择机制封选：选局与下单同口径
   * 回落甲，解除随重置/换局）。agingHealth = 五台保养对象（HEALTH =
   * 3 工位 + 2 产线，R54 口径）开局健康度（warnThreshold=70 附近、远高
   * 于 faultThreshold=28，不开局即故障）；agingSpareDivisor = 备件减半
   * 除数（开局备件 = floor(spareInit / 此值) = 1）。剧本元状态 SCEN78
   * 随存档 scen78 字段往返（FSIM_SAVE v1 不变；旧档无此字段按标准局）。
   * 计时走仿真分钟（时间基准总表第 76 项）。 */
  CONFIG.r78 = {
    peakDoy: 135,
    peakOrders: [
      { pid: "lemon", target: 46000 }, { pid: "orange", target: 44000 },
      { pid: "cola", target: 42000 }, { pid: "soda", target: 40000 }
    ],
    crisisRawLevel: 0.20,
    crisisMarketIdx: 1.25,
    crisisBlockSupplier: "b",
    agingHealth: 72,
    agingSpareDivisor: 2
  };
