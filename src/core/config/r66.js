"use strict";
/* R96 · CONFIG.r66 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R66 · 瓶颈雷达（约束理论 TOC 口径） + 审计包三刷 =================
   * segments = 雷达八环节（顺序即工艺流向）：原料供应 / 调配 / 灭菌 / 无菌缓冲 /
   * 灌装 1 号线 / 灌装 2 号线 / 包装（码垛）/ 出库。忙时口径：BN66 忙时账在 step
   * 内与 OEE52 子账同点（oeeTick52 之后）按步累计——每步按该环节状态机的忙碌
   * 判定（工位/产线 lastMove 实流 + 故障/保养/CIP/换型闸门、码垛 palletizerState、
   * 出库 SHIP.active、无菌缓冲 ASEPTIC.lastSterMove/lastFeed 实流）增记 dtMin，
   * 禁止读数时瞬时采样冒充忙时。窗口 = 当日（与日报/OEE 当日同一翻页点：
   * archiveDay 时 dayBase 快照 + dayElapsed 清零）；利用率 = 当日忙时 ÷ 当日
   * 窗口时长（仿真分钟），钳 [0,1]；约束环节 = 利用率最高者（同值按工艺顺序
   * 在前者）。asepticLowFrac = 无菌罐低液位线（占总容比），低液位时长与忙时账
   * 同点累计。auditPackVersion / auditNewFiles = 审计包三刷（R35 v1 / R49 v2 /
   * R58 v3 沿革）：新增 orders.json（R63 两档四项）/ changeover.json（R64 矩阵
   * 与 Top 3）/ age.json（R65 分布与 Top 5），共 19 份，包内值与在页节读数同源
   * 同值、verify 新增 ordDiff / coDiff / ageDiff 三项对账并入既有对账组。 */
  CONFIG.r66 = {
    segments: ["supply", "blend", "ster", "aseptic", "fill0", "fill1", "pack", "out"],
    segmentLabels: { supply: "原料供应", blend: "调配", ster: "灭菌", aseptic: "无菌缓冲", fill0: "灌装 · 1 号线", fill1: "灌装 · 2 号线", pack: "包装（码垛）", out: "出库" },
    asepticLowFrac: 0.05,
    auditPackVersion: 4,
    auditNewFiles: ["orders.json", "changeover.json", "age.json"]
  };
