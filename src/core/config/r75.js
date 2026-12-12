"use strict";
/* R96 · CONFIG.r75 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R75 · 挑战第四季（CHAL75，挂 R50–R74 新系统） =================
   * 四条全挂既有台账与既有结算点判定、不新建第二套计数（沿 R64 第三季先例）：
   * monthNeed = 月度达标所需达成项数（R50 四项目标中至少两项达成率 ≥100%；
   * 达成率口径：产量/收入 = 实际 ÷ 目标，迟交率/单瓶能耗为上限型指标、达成率
   * = 上限 ÷ 实际，与 R50 目标节 lateOk/energyOk 同判）；月份口径沿 R72（每
   * 30 个生产日一自然月、与 r50.targets.monthDays / r72.daysPerMonth 同值），
   * 只对已结束月份在月末结算判定、进行中月份只显进度。
   * supWinDays/supMinSample = 供应商纪律窗口与最小样本（与 r74.windowDays /
   * r74.minSample 同值同界，窗口汇算直读 sup74Agg("d30") 甲乙合计口径）；
   * supOnTimeMin / supShortMax = 准时率下限 / 短装率上限（比率口径，判定沿
   * R74 记分卡逐笔口径：准时 = 实际交期 ≤ 承诺 + r35.onTimeTolMin、短装 =
   * 到货 < 订购 ×(1 − r74.shortEps)）；样本不足只显进度不判负（沿 R74 纪律）。
   * tankWeekDays = 罐组卫生生产周长度（7 个生产日，与 r73.windowDays 同值；
   * 生产周 = dayIdx 按 7 日分段 [w×7, w×7+6]，每台无菌罐在周内至少 1 次罐级
   * CIP，直读 TK73.tankEv 的 cip 事件、与 R73 分罐清洗台账同源）。
   * fcWinDays / fcMinSamples = 预测进步滚动窗口与样本下限（与 r70.rollDays /
   * r70.minSamples 同值同界）；fcDropPts = 进步门槛（百分点，比率值 0.20）：
   * 滚动窗口 MAPE 首次达到 N ≥ fcMinSamples 的窗口为基线窗口（其 MAPE 与
   * 落账日留存在 CHAL75.fcBase、卡面明示、随存档往返），其后任一窗口 MAPE
   * ≤ 基线 − fcDropPts 即达标。MAPE 沿 R70 fca70Stats70 同式。 */
  CONFIG.r75 = {
    monthNeed: 2,
    supWinDays: 30,
    supMinSample: 5,
    supOnTimeMin: 0.90,
    supShortMax: 0.10,
    tankWeekDays: 7,
    fcWinDays: 7,
    fcMinSamples: 5,
    fcDropPts: 0.20
  };
