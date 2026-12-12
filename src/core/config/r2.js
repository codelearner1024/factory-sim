"use strict";
/* R96 · CONFIG.r2 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */       // 开局无菌罐预存量（瓶当量，约小半批，开工即可灌、随后靠杀菌续供）
  /* ---- R2 仓储物流 + 公用工程联动参数（改联动阈值/节奏只改这里） ----
   * steamStandbyLoad 待机保温负荷（0~1，UHT 满负荷处理时趋近 1）；steamPressureMPa 蒸汽总管压力显示带（分汽缸表同源）。
   * airCompCount 空压机实体台数（buildUtilities 建 2 台）；airPressureMPa 储气压力合理带（运行台数/用气拉扯下在此带内波动）。
   * roRatePerMin RO 产水速率（液位比例/仿真分钟）；waterDrawPerMin 调配进水阶段软水消耗速率；
   * rawWaterInit/softWaterInit 水处理两罐初始液位比例。rawTankBottlesPerFull 原料罐区满罐折合可供应的瓶当量
   * （供应流量按此折算消耗 RAW.level）；rawRefillThreshold 原料低位触发罐车到场阈值；tankerUnloadMinutes 罐车卸料时长；
   * tankerRefillPerMin 卸料时液位回升速率。whCapacityCases 货架总箱位（= 货架实例数 108）；
   * shipWaveOrderStep 每推进多少瓶订单进度形成一个发货波次节点；shipTruckCases 一车装箱数；shipRateCasesPerMin 波次装车速率；
   * coldOnMin/coldOffMin 冷库制冷启停循环（仿真分钟，库存高/入库活跃时停机段缩短）。 */
  CONFIG.r2 = {
    steamStandbyLoad: 0.12, steamPressureMPa: [0.82, 1.06],
    airCompCount: 2, airPressureMPa: [0.66, 0.84],
    roRatePerMin: 0.045, waterDrawPerMin: 0.07, rawWaterInit: 0.72, softWaterInit: 0.58,
    rawTankInit: 0.66, rawTankBottlesPerFull: 260000, rawRefillThreshold: 0.30, tankerUnloadMinutes: 6, tankerRefillPerMin: 0.10,
    whCapacityCases: 108, shipWaveOrderStep: 6000, shipTruckCases: 20, shipRateCasesPerMin: 3,   /* R18：一车装量 16→20 托——波次按 6000 瓶 = 20 托形成，16 时每波必留 4 托、长期必然填满货架（R18 诊断：出库均值被钉在 16/波次周期 ≈1.27 托/分钟 < 产量 1.59）；20 = 一波一车，出库天花板与产量齐平 */
    coldOnMin: 7, coldOffMin: 5
  };
