"use strict";
/* R96 · CONFIG.r69 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R69 · 推演扩杠杆（R48 what-if 续作） =================
   * overtimeHours = 加班杠杆档位（班次延长小时数，0 = 中立位）：推演在到达窗
   * horizonMin（1440）之后续产 otHours×60 分钟清队列（到达不再新增），产能走
   * wi69CapPerMin（nominalCapPerMin 同式 + 扩链口径）；额外成本两笔同既有账——
   * 固定费 fixedCostPerHour × 加班小时（与 R48 基线固定费同式续延）+ 加班人力
   * = shiftSegments(推演终点起, 加班分钟) 逐段 minutes × laborPerMin ×
   * staffLaborFactor（accrueShiftLabor 工时账同式）；边际收益 = 杠杆情景利润
   * − 中立基线利润，单列不混入毛利区间。
   * ster2 = 灭菌扩链杠杆（false = 中立位）：假设投第二条灭菌链，灭菌吞吐按
   * R26/R37 实测口径 ster2Factor = 1.95× 折算（单链总完工 16.0 分 → 双链
   * 8.2 分，queueRun 定案；注意与 nominalCapPerMin 建成后 ×2 的名义口径分工：
   * 推演折算用实测 1.95×、交期核定仍走 nominalCapPerMin 原式）；若第二链已
   * 建成（STER2.built）则杠杆无增量、吞吐维持既有口径。投资
   * ster2CostYuan / ster2BuildMin 与 CONFIG.r37.ster2 同值同源，仅作参考标注，
   * 不进入当日推演的成本科目。铁律：两杠杆中立位时 wi48Simulate 与 R48 基线
   * 逐值一致（回退恒等，探针 leverRun69 把关）。 */
  CONFIG.r69 = {
    overtimeHours: [0, 1, 2],
    defOvertimeHours: 0,
    ster2Factor: 1.95,
    ster2SingleMin: 16.0,
    ster2DualMin: 8.2,
    ster2CostYuan: 95000,
    ster2BuildMin: 300
  };
