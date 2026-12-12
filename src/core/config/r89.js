"use strict";
/* R96 · CONFIG.r89 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R89 · 经营复盘包（跨节汇编口径 · 管理评审材料） =================
   * 起因 = 经营材料散在各节：月度评审（R72）在月度评审节、趋势（R60）在
   * 趋势节、三位顾问各在各节、交接班待办（R82）在交接班节、体检结论
   * （R84）在体检节、挑战进度在调度台——开经营评审会要逐节翻。本轮在
   * 复盘区数据体检节后新增「经营复盘包」节（#pack89Out / #pack89GenBtn /
   * #pack89DlBtn，R59 懒渲染登记 pack89）：一键生成自包含 HTML 复盘简报。
   * 铁律（跨节汇编口径）：全部内容由生成时刻各既有节的现行读数快照汇
   * 编——① 月度评审摘要直读 monthly72Build 本月汇编（产量 / 收入 / 成本
   * = ucCats.total / 利润 / 环比 mom / 目标达成 targets，只搬运）；② KPI
   * 趋势近 trendDays=30 日要点 = trend60Series 在 d30 窗的五序列首尾值
   * 与变化（读数时临时切窗、读毕即恢复面板窗，不留状态）；③ 三位顾问
   * 当前结论原文 = 产品组合建议 #mixText（R26）/ 排产建议 #schedCard38
   * （R38）/ 预测校准建议 #fcal71Out（R71）三处 DOM 现行输出逐字摘录
   * （textContent 原文、仅去首尾空白），逐条标注 advisorNote「建议性 ·
   * 非指令」，界面无输出时如实显「暂无」；④ 交接班待办 = ho82Build 第
   * 七节当前未结项行文原文；⑤ 数据体检结论 = HC84.last 最近一次运行
   * 的七项结论，从未运行过如实标注「未运行」、绝不代跑冒充（探针以
   * HC84.last 保持 null 把关）；⑥ 挑战进度 = 第二至五季 done 计数直
   * 读（chalDoneCount32 / chal64DoneCount / chal75DoneCount /
   * chal85DoneCount 与各季 DEFS 总数；本厂无独立第一季系统，沿 R76
   * challenges.json 在册注记、不编造）。每项数字旁标注来源节与口径
   * 名，简报尾附来源清单（六项：节名 + 口径 + 生成 sim 时刻）。
   * 纯只读快照、零新状态、零新存档字段（探针指纹自证 + 存档信封无
   * pack89 字段把关）；下载沿 R61/R82 自包含 HTML 先例、与页内版共用
   * 同一份分节行文本 pack89Sections。读数口 window.__r89()，探针口
   * window.__r89Probe.packRun89，回归包 window.__r89Check()（断言链
   * 扩至 r36–r89，r89assert 十一项）。计时：无独立计时（时间基准总表
   * 第 87 项）。 */
  CONFIG.r89 = {
    trendDays: 30,              /* KPI 趋势要点窗口（生产日，与 r60 d30 窗同值同界） */
    trendWinKey: "d30",         /* 读数所用 R60 窗口键 */
    dlFormat: "html",           /* 下载格式（沿 R61/R82 自包含 HTML 先例） */
    advisorNote: "建议性 · 非指令",
    advisorIds: ["mixText", "schedCard38", "fcal71Out"]   /* 三位顾问的源节 DOM（R26/R38/R71 现行输出） */
  };
