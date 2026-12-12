"use strict";
/* R96 · CONFIG.r20 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R20 · 仓库扩容投资 + 库龄/滞销预警 ----
   * expand：货架从固定 3 排（99 位）变可投资变量。单次扩容 = 新增一整排
   * （slotsPerRack = 3 层 × 11 位 = 33，与基础排同构），费用 costYuan 进当前产品
   * 成本台账（fixedCost 口径，与保养/备件同源）+ 日报当日做差；工期 buildMinutes
   * 走仿真时钟（时间基准总表第 18 项），施工期新货位不存在于 SLOTS/渲染位——
   * 入库按 freeSlotForPut 只能落既有货位，结构上不可能落进新排；完工事件点才
   * 追加货位（SLOTS 与 D.whCasePos 同步 +33），逐货位/FIFO/谱系零改动自动兼容。
   * 排位：rackX0 起向东续排（间距 rackSpacing 与基础列距 16 一致），取货车道 =
   * 排面西侧 4.5（与基础三排同式 serviceLaneOf 派生）。上限 maxExpansions 次。
   * age：库龄与谱系同源——起算点 = AGV 落位事件（putXfer 写 slot.inAtMin =
   * S.simMin，谱系 traceOnSlot 同一事件点）；期初种子托以建账时刻起算。
   * shelfLifeDays 各产品保质期（仿真天）；warnFrac/staleFrac = 库龄占保质期
   * 比例阈值（临期预警 / 滞销重警），货架上该托改醒目色 + 顶部红标记。
   * turnover：库存周转天数 = 在库托数 ÷ 日均出库托数（会话累计口径，开局
   * 0.5 天内不判定）；turnoverWarnDays 以上且持续 turnoverSustainMin 分钟 →
   * 「建议减产/促销出货」提示（只提示、不自动动作）。 */
  CONFIG.r20 = {
    slotsPerRack: 33,
    expand: { costYuan: 48000, buildMinutes: 240, maxExpansions: 2, rackX0: 132, rackSpacing: 16,
              levels: [0.55, 3.55, 6.55], zStart: -24, zStep: 4.4, zCount: 11 },
    age: { shelfLifeDays: { lemon: 180, orange: 90, cola: 270, water: 365, soda: 120 },
           warnFrac: 0.5, staleFrac: 0.75,
           turnoverWarnDays: 20, turnoverSustainMin: 360 }
  };
