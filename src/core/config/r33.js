"use strict";
/* R96 · CONFIG.r33 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  CONFIG.r33 = {
    /* ---- R33 打包轮 A：批次召回演练（谱系实战应用）----
     * 召回成本单价（进台账新字段 recall、单列「召回损失」）：
     * 在库托按物流转运费 ¥/托 计（AGV 送隔离区封存的人力/车辆/复检工时打包价）；
     * 已流出托按赔付 ¥/瓶 计（整托瓶数 = CONFIG.whBottlesPerCase = 300 瓶/托）。 */
    recallLogisticsPerPallet: 180,   /* 在库隔离转运物流费 ¥/托 */
    recallCompPerBottle: 1.2,        /* 已流出赔付 ¥/瓶（× 300 瓶/托 = ¥360/托） */
    recallSatPoints: 6,              /* 每次召回事件的满意度拖累点数（走 SAT 召回事件项） */
    recallSatWindowMin: 1440,        /* 拖累窗 = 24 仿真小时（与罚金拖累同窗） */
    recallSatCap: 15,                /* 召回拖累封顶点数 */
    /* 隔离垛位：仓库北侧空地（北横道 z=-31 以北、货架北端 z=-28 以北的净空带，
     * 与质检实验室同在厂区北区；AGV 沿巷道纵线北上直达，路线全程在车道网上）。
     * 每垛位可叠放 quarPerPos 托（垛体按层显隐，与 stage/handover 垛同口径）。 */
    quarPos: [[88, -38], [96, -38], [104, -38], [112, -38], [120, -38]],
    quarPerPos: 4,
    /* ---- R33 打包轮 B：峰谷分时电价（TOU）----
     * 档位按仿真钟点（simMin 的小时）：峰 = 08–11 / 18–22 时，谷 = 00–06 时，
     * 其余为平。倍率乘基准电价 CONFIG.utilities.power.pricePerKwh（0.72 ¥/kWh）。
     * 台账按「发生时刻档位价」逐次累计（ledger.powerCost），电量口径一字不变；
     * 碳账按电量（kWh）算、与电价无关——涨价不涨碳、谷段不减碳。 */
    touPeakHours: [[8, 11], [18, 22]],
    touValleyHours: [[0, 6]],
    touPeakMult: 1.6,
    touValleyMult: 0.55
  };
