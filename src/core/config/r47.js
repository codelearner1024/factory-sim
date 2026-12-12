"use strict";
/* R96 · CONFIG.r47 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R47 · 厂区外围与能源 =================
   * pv = 屋面光伏：装机 capacityKw = panels × perPanelKw（288 kWp）；发电量为
   * 「装机 × 日照曲线（sunrise–sunset 正弦）× derate 保守系数」按仿真分钟积分的
   * 估算值（非实测），自用抵减外购电、碳排按净外购电量计（三行对账见 esgFromDelta）。
   * gate = 厂门综合体：南厂界 z=fenceZ，原料门（罐车道 x=tankerGateX）与成品门
   * （卡车道 x=truckGateX）分设（报告 1.1 生料入口与成品出口分设）；道闸挂既有车辆
   * 状态（RAW.tanker 位置 / D.truck.rstate），不改任何车辆路线。
   * fire = 消防点：红色安全色口径（GB 2894 红=禁止/防火）进图例数据源。 */
  CONFIG.r47 = {
    pv: { panels: 60, perPanelKw: 4.8, capacityKw: 288, derate: 0.8, sunrise: 6, sunset: 18,
          panelColor: 0x1d3a6e, frameColor: 0x9aa4ab, combiner: 2 },
    gate: { fenceZ: 110, fenceX: 176, fenceNorthZ: -110, tankerGateX: -172, truckGateX: 8, gateHalfW: 5.5,
            guardX: -158, guardZ: 100, scaleX: -172, scaleZ: 88, scaleLen: 14,
            parkX: 143, parkZ: 94, parkBays: 10, parkCars: 6, trees: 14,
            barrierOpen: 1.35, barrierSpeed: 1.7 },
    fire: { color: 0xd32f2f, hydrantPos: [[-100, -57.4], [30, -57.4], [-40, 57.4], [110, 57.4], [149.4, -20], [-149.4, 10]],
            extPos: [[-16, -43.4], [20, -43.4], [52, 51.4], [80, 19.4], [-60, -43.4]], sandPos: [26, -49.6] }
  };
