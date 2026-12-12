"use strict";
/* R96 · CONFIG.r16 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R16 打包轮参数（DrawCall 实测攻坚 + 原料价格与采购决策，改口径只改这里） ----
   * DrawCall 攻坚（A 项）：目标口径与 R15 相同——全厂俯瞰机位、桌面档、
   * window.__perfSnapshot() 读 renderer.info.render.calls（含阴影通道）：
   * idleTarget 待机目标 / stretchTarget 冲刺目标。手段开关：headInstances =
   * 灌装转盘 36 头与封盖塔 8 头改 InstancedMesh（随转盘组整体旋转，逐头位姿
   * 一次写定、永不逐帧更新）；casterAuditMaxEdge = 阴影投射体审计上限边长——
   * 最大边小于此值的非实例网格不投阴影（R3 旧线 3.2，本轮按实测分布上调：
   * 这类小件在俯瞰口径下阴影不可辨，但每件都要在阴影通道多画一次）；
   * casterAuditKeepBig = 无论如何保留投射的大件下限（罐体/机身/车辆等）。
   * 原料市场（B 项）：价格指数以 1.00 为基准（= 各产品 rawCostPerBottle 基准价的
   * 乘数），每 tickMinutes 仿真分钟跳一期：指数游走 = 均值回归 reversion×(1−idx)
   * + 随机冲击 (rand×2−1)×vol，钳在 [idxFloor, idxCeil]。rawCostPerBottle =
   * 每瓶原料成本（元/瓶当量）：生产结算时 varCost 只记 product.cost − 本值，
   * 原料部分改由罐车实际补料按「到货量 × 基准价 × 当期指数」在卸料完成点计价
   * 进台账 procure 字段（ledgerCost 同源扣除）——指数 =1 时全周期口径与旧版
   * 逐瓶全成本一致，涨价期多付、跌价期省钱，低买高省从此是真账。
   * 采购量模式 fillModes：full 补到 fillFullFrac / half 在到货时液位上再加
   * fillHalfFrac（封顶 full) / emergency 只补到 fillEmergencyFrac 应急线；
   * 模式作用于下一次下单（自动或手动），自动下单触发条件沿用 R13 不变。
   * 建议阈值：指数 ≤ lowPriceIdx 且库存低于安全线 → 「建议补满」；
   * 指数 ≥ highPriceIdx 且库存高于红线 → 「可等价」；只提示、永不自动买。 */
  CONFIG.r16 = {
    idleTarget: 650, stretchTarget: 600,
    headInstances: true,
    casterAuditMaxEdge: 5.2, casterAuditKeepBig: 9,
    market: {
      tickMinutes: 30, historyCap: 48,
      vol: 0.055, reversion: 0.10, idxFloor: 0.70, idxCeil: 1.42, idxInit: 1.0,
      rawCostPerBottle: { lemon: 0.42, orange: 0.98, cola: 0.38, water: 0.12, soda: 0.30 },
      fillFullFrac: 0.95, fillHalfFrac: 0.30, fillEmergencyFrac: 0.25,
      lowPriceIdx: 0.92, highPriceIdx: 1.10
    }
  };
