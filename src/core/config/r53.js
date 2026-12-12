"use strict";
/* R96 · CONFIG.r53 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R53 · 经营分析深化（班次绩效 + 库位周转） =================
   * shiftKeep/shiftShow = 班次绩效历史保留/展示条数（班次边界沿用 R49：白班 08:00 /
   * 夜班 20:00，SHIFT53 在 step 交接同点以累计量快照做差切分，跨班合计与全日台账
   * 望远镜对齐）；slotTopN = 库位周转滞留 Top 条数；slotZeroMin = 长期零周转阈值
   * （仿真分钟：货位自建账/上次出入库后超过此时长且从未或长期无周转、当前空置时
   * 标零周转——种子占用位不算空置零周转，见 slotTurn53 口径）。 */
  CONFIG.r53 = {
    shiftKeep: 12,
    shiftShow: 6,
    slotTopN: 5,
    slotZeroMin: 1440
  };
