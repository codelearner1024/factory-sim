"use strict";
/* R96 · CONFIG.r52 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R52 · 双线 OEE 设备综合效率 + ecoCarbonRun 定案 =================
   * weekDays = 近 7 日窗口天数（当日 + 日报归档最近 6 天，OEE52 子账随 archiveDay
   * 落账、三率由分子分母汇算现算）。faultInjectMin = oeeRun 探针经 applyFaultStart
   * 注入的已知时长（备件/排班系数口径与生产同源，期望停机由探针按同式折算）。
   * ecoVerdict = ecoCarbonRun 定案号（R52-B）：R51 挂账的 ok=false 定案为探针方法
   * 三处陈旧——① 未固定倍速（环境 4× 残留时 on 段产量 52 瓶、单瓶口径爆炸）；
   * ② 碳口径停留在 R26 毛电量，R47 起现行口径为净外购（扣光伏自用）；③ 两段
   * 窗口未对齐生产相位（冷启 1× 复跑 on 段 13.09 瓶 = 上游产苏打、双线等料，
   * 与 R51 记录同值、与 ECO 无关）。探针已更新（固定 1× + 净口径判定 + 毛口径
   * 对照列 + 段前对齐上游产品并确认在产），ESG 本体未动、carbonAudit 差仍 0。 */
  CONFIG.r52 = {
    weekDays: 7,
    faultInjectMin: 30,
    ecoVerdict: "R52-B"
  };
