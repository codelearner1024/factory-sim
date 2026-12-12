"use strict";
/* R96 · CONFIG.r80 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R80 · 七日现金流展望（司库口径 · 只读推演） =================
   * horizonDays = 向前推演的生产日数；lookbackDays = 采购/罚金日均的回看窗
   * 口（simMin 日界：当前生产日 + 此前 lookbackDays−1 日，与 R55/R63/R68
   * 同界，日均 = 窗口总额 ÷ lookbackDays）。现金下限不另立第二套：直读
   * CONFIG.r29.cashFloor（¥−150,000 既有授信下限口径）。
   * 五分项口径（cf80Agg，全部只读既有台账/公式、零新增落账、零存档字段）：
   * ① 流入 = 窗口内到期订单（当前单剩余 + ORDERQ 队列、dueMin ≤ 窗口末）
   * 的预计结算收入——沿 R48 推演同式：队列 FIFO、逐单按 nominalCapPerMin
   * 名义产能排时，预计完成瓶数（窗口内可完成部分）× 产品标价，完成比例
   * 逐单留痕；收入按标价计、未扣促销让利（让利已在实账收入净额中、推演
   * 不重扣）与迟交罚金（罚金在 ⑤ 单列）；② 采购流出 = 近 lookbackDays 日
   * buysLog 成交额日均 × 逐日平摊；③ 人力流出 = 逐推演日 shiftSegments
   * 逐段 minutes × laborPerMin × 排班系数（accrueShiftLabor 同式）；④ 贷款
   * 还本付息 = 逐笔未偿贷款的台账计划原值（本金余额 + 读数时已计提应付
   * 利息、到期日 dueMin 逐笔同源，不估算到期前新增计提），到期落入窗口
   * 才计入、逾期笔计入第 1 推演日；⑤ 罚金流出 = 近 lookbackDays 日
   * ORD63.settled 罚金日均 × 逐日平摊。展望仅含此五分项，未含能耗/备件/
   * 固定费/投资等其他收支，节内明示；整节为推演值、非实测/非承诺。 */
  CONFIG.r80 = {
    horizonDays: 7,
    lookbackDays: 7
  };
