"use strict";
/* R96 · CONFIG.r74 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R74 · 供应商绩效记分卡（SUP74） =================
   * 起因：R35 双供应商只有参数设定与全程累计的实测滚动统计（供应商台账
   * 节），答不出「近 30 日两家各交了多少、谁更准时、谁的价差是真便宜」——
   * 真实工厂的供应商绩效记分卡正是按窗口、按供应商逐笔交付汇算的。
   * 数据全取既有采购事件流 MARKET.buysLog（卸料完成计价点逐笔落账：
   * supplier / planQty 订购量 / qty 到货量 / leadPromised 承诺交期 /
   * leadActual 实际交期 / spent 成交额 / base·idx·pm 计价三元组 / t 交
   * 付落账时刻），读数时纯派生、不新建第二套账。下单时刻 ordMin 自本轮
   * 起在下单事件点 orderRawNow 同点增记（RAW.ordMin → 完成点落 buysLog
   * 同笔），R74 前旧笔无此字段为 null、明细尾如实标「未记」不回溯编造。
   * windowDays = 近 30 日窗口（按交付落账时刻 t 以 simMin 日界入窗：当
   * 前生产日 + 此前 29 日，与 R55/R63 同界）；另一档为全部已落账。
   * 准时判定 = leadActual ≤ leadPromised + CONFIG.r35.onTimeTolMin（与
   * R35 台账 / buysLog.onTime 同判，节内明示）；shortEps = 短装判定阈
   * （到货量 < 订购量 ×(1 − shortEps) 记短装，与 R35 少送事件 0.005 同
   * 值同源）；minSample = 比率类指标最小样本（与 CONFIG.r35.statsMin-
   * Sample 同值同纪律：不足只报计数、标「样本不足」）；tailN = 履约事
   * 件明细尾笔数。均价对照与 marketAudit 同口径（市场对照价 = Σ(到货
   * 量 × base × idx) ÷ Σ到货量，不含供应商倍率 pm）。汇算 sup74Agg 纯
   * 只读零副作用；存档零新增字段（buysLog 随 MARKET 整体往返、ordMin
   * 随笔保留）。计时走仿真分钟（时间基准总表第 72 项）。 */
  CONFIG.r74 = {
    windowDays: 30,
    tailN: 10,
    minSample: 5,
    shortEps: 0.005
  };
