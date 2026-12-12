"use strict";
/* R96 · CONFIG.r72 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R72 · 月度经营评审（R61 周报的月度姊妹篇） =================
   * 月界定义（模拟日历口径）：生产日序号 dayIdx = floor(simMin / 1440)（第 1
   * 个生产日 dayIdx = 0）；每 daysPerMonth = 30 个生产日为一个自然月——与
   * CONFIG.r50.targets.monthDays 同值同界（断言链把关两值相等）；第 N 月
   * （N 从 1 起）覆盖 dayIdx ∈ [(N−1)×30, N×30−1]。归档条目按归档时点的
   * 生产日归属月份：archiveDay 自 R72 起落 dayIdx 字段；R72 之前的旧归档
   * 无此字段，按归档序位推定（第 i 条（最新为 0）= 当前生产日 −1 −i，与
   * 全厂各日账的序位对齐口径一致）。目标达成节直读 monthAgg50()（R50 同
   * 一汇算、只搬运不重算）；分节汇编沿 R61 周报九节的同一源函数在月窗口
   * 重算（OEE/单瓶成本按归档序位与 DAYREP 对齐的 OEE52/UC55 日账汇算）；
   * 环比 = 本月与上一自然月同节读数之比（momPct31 同式，上月无已落账日
   * 时如实「首月无环比」）；未满月投影 = 月累计 ÷ 本月已过天数（已归档日
   * 数 + 当日已过比例，与 monthAgg50 的 daysElapsed 同式）× daysPerMonth，
   * 标注投影口径、非实测。ucTopN / dlFormat 与 R61 同值同选型（自包含
   * HTML、页内版与下载版共用同一份分节行文本）。汇编纯只读零副作用。 */
  CONFIG.r72 = {
    daysPerMonth: 30,
    ucTopN: 3,
    dlFormat: "html"
  };
