"use strict";
/* R96 · CONFIG.r15 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R15 打包轮参数（批次追溯谱系 + 预测性维护，改节奏/阈值只改这里） ----
   * 追溯：traceArchiveCap 谱系归档保留批数（超出后最老一批移出可查列表，但 yieldByKey
   *   逐批产量账保留，谱系↔台账一致性抽查口径不因此失效）；原料批号取批次开批时
   *   RAW.arrivals（罐车累计到场车次）+1，即该批投料时罐区正在用的来料车次。
   * 健康度：healthStart 开局/保养后满值；decayPerMin 基础劣化速率（健康/仿真分钟，
   *   实际衰减 = decayPerMin × (0.35 + 负荷率)，负荷率 = lastMove/(lastCap×lastDt) 钳 0~1.2）；
   *   warnThreshold 跌破即黄色预警（调度台/看板/点选卡同源）；faultThreshold 跌破且
   *   设备空闲时触发劣化故障（走 R12 备件判定与维修工链）；repairHealth 故障修复后
   *   健康度只回到此值（不保养就会再次预警，形成「预警→保养→免故障」闭环）；
   *   maintMinutes / maintCost 保养停机时长与费用（计入当前产品 fixedCost，不耗备件）；
   *   maintHealth 保养完成恢复到的健康度；faultBaseMinutes 劣化故障基础时长（再叠 faultSpan 随机量）。 */
  CONFIG.r15 = {
    traceArchiveCap: 60,
    healthStart: 100, decayPerMin: 0.055,
    warnThreshold: 70, faultThreshold: 28, repairHealth: 72,
    maintMinutes: 4, maintCost: 450, maintHealth: 100,
    faultBaseMinutes: 5
  };
