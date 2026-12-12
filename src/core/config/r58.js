"use strict";
/* R96 · CONFIG.r58 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R58 · 审计包二刷 + 大屏补卡 + 组跑纪律固化 =================
   * auditPackVersion = 审计包清单口径版本（R35 建 v1 / R49 刷 v2 / R58 二刷 v3）；
   * auditNewFiles = R58 纳入包的三份新台账（R53 班次汇算 shifts53 / R55 预测台账
   * forecast55 / R56 报警与事件流 alarms56），关键合计与源台账对账差 = 0 由
   * auditPackVerify35 逐份复核；bigCards58 = 大屏第二行三卡的源函数口径（双线
   * OEE = oee52Agg("day")+oee52Rates、未确认紧急 = almCritUnacked56、明日预测 =
   * fc55Forecast，只搬运不重算，与 R57 驾驶舱同纪律）；probeDiscipline = 组跑
   * 场景探针的独立页执行口径（固化条款原文见验收清单 R58 条与 __r58()）。 */
  CONFIG.r58 = {
    auditPackVersion: 3,
    auditNewFiles: ["shifts53.json", "forecast55.json", "alarms56.json"],
    bigCards58: ["oee", "alm", "fc"],
    probeDiscipline: "independent-page"
  };
