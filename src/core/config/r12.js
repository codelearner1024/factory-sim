"use strict";
/* R96 · CONFIG.r12 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R12 打包轮参数（订单交期罚金 / ECO 节能 / 故障备件体系，改节奏只改这里） ----
   * 交期：dueOffset = (排队在前量 + 本单量) ÷ 名义瓶颈产能 × dueSlack 富余系数，下限 dueMinMinutes；
   * 名义瓶颈产能 = min(供应, 调配, 杀菌, 灌装合计) 的当前设定值（见 nominalCapPerMin）。
   * 罚金口径 = 每逾期 1 仿真分钟 penaltyPerMinute 元（ flat 按分钟计，不按瓶），订单完成
   * 时一次性结算进该产品台账 fine 字段、从总利润扣。dueWarnMinutes = 当前单/队列单剩余
   * 交期低于此值时订单卡变黄预警，逾期变红。
   * ECO：开启后流量电耗 ×(1−ecoPowerSave)、汽耗 ×(1−ecoSteamSave)（只作用于 step 的按
   * 流量入账，CIP/换产事件整场消耗不打折）；代价 fillRate ×(1−ecoCapCut)（灌装上限打折，
   * 控制台按钮与抽屉明示百分比）。节省额按反事实口径累计（实际 ÷ (1−折扣) 还原毛耗 − 实际）。
   * 备件：spareInit 初始库存 / sparePrice 补货单价（补货按钮收费进当前产品台账 spare 字段）/
   * spareMax 库存上限；故障时有备件领用 1 件走标准时长，无备件时长 ×noSpareTimeFactor
   * 且收 emergencyFee 紧急采购费（进台账 spare），多出的时长即维修工现场等待备件期。 */
  CONFIG.r12 = {
    dueSlack: 1.5, dueMinMinutes: 30, dueWarnMinutes: 60, penaltyPerMinute: 12,
    ecoPowerSave: 0.18, ecoSteamSave: 0.12, ecoCapCut: 0.06,
    spareInit: 3, sparePrice: 350, spareMax: 9,
    noSpareTimeFactor: 2.2, emergencyFee: 1200
  };
