"use strict";
/* R96 · CONFIG.r79 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R79 · 订单满足率（供应链 OTIF / Fill-Rate 口径） =================
   * windows = 两档窗口（近 7 日 / 近 30 日，simMin 日界 floor(t/1440)：当前
   * 生产日 + 此前 days−1 日，与 R55/R63/R68 同界），按订单交期 dueMin 入窗
   * 且 dueMin ≤ 当前时刻（已到期）才计入人口；minSample = 到期样本不足标
   * 注线（样本 < 此值时比率如实标「样本不足」、只报计数与瓶数）。
   * 数据零新增落账：人口与订购量直读 FN68 履约台账（到达事件点同点落账
   * 的 pid/target/dueMin，与 SAT.arrivals 到达口径同源）；归属出库走 R68
   * 漏斗 FIFO 分摊同式扩展（ot79Alloc79 与 fn68Alloc68 同一分摊规则、另记
   * 逐单已分摊瓶数）——出库波次不逐单绑单，分摊口径非逐单实测，节内明示。
   * 整单达成 = 分摊出满时刻 tShip ≤ dueMin；未满足 = 读数时分摊未足额，
   * 按现状分未完工 / 已完工未出库 / 部分出库三类；迟交标 = FN68.late
   * （结算点逾期 > 0，与罚金台账 settleOrderDue / ORD63 同式同点）。 */
  CONFIG.r79 = {
    windows: [{ key: "d7", label: "近 7 日", days: 7 }, { key: "d30", label: "近 30 日", days: 30 }],
    minSample: 3
  };
