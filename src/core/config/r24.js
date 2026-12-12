"use strict";
/* R96 · CONFIG.r24 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R24 打包轮参数（码垛机高速化改造 + 告警处置闭环，改费用/工期/速率只改这里） ----
   * palletUpgrade：与扩容系列同模式（确认弹窗 → 扣款进当前产品台账 → 工期走仿真时钟 →
   * 完工生效，只许一次）。rateBefore = 改造前额定（= CONFIG.r14.rateCasesPerMin 现值，
   * 重置时按此复原）；rateAfter = 改造后额定 640 箱/分 ≥ 620 下限——对四线包装下线
   * 峰值 533 箱/分（4 × packRate 1600 ÷ 12）の运力比 1.20，重新回到 ≥1.15 的健康区。
   * 改造期间码垛机停机：stepPalletizer 只入账不推进，成品箱在进料缓冲（caseBufferCap
   * 60 箱）与瓶账 bottleBank 如实积压，走既有 queuePeak 证据与告警中心积压告警。
   * 为何选「改造」不选「加第二台码垛机」：第二台需要第二条进料带与第二个出托口，
   * 必然改动包装下线簇的单路拓扑与下线暂存位（stagePos）的单入口口径，入库 AGV 的
   * 取托点、码垛位 hitbox 与谱系「成托」事件点都要分叉成双口——破坏 R9/R14 已验过的
   * 物流拓扑与守恒事件链；高速化改造只换抓手驱动与成层节拍（额定速率一个数），
   * 占地、路径、AGV 衔接、托盘规格（25 箱/托）全部不动，风险与工期都更小。
   * alerts：historyCap = 已确认告警留痕保留条数（处置历史，超出淘汰最老）。 */
  CONFIG.r24 = {
    palletUpgrade: { costYuan: 68000, buildMinutes: 300, rateBefore: 460, rateAfter: 640 },
    alerts: { historyCap: 40 }
  };
