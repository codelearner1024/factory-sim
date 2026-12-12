"use strict";
/* R96 · CONFIG.r77 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R77 · 报警洪水分析 + CSV 导出包 =================
   * 【A 项 · 洪水分析】报警管理节内新增「洪水分析」小节，口径对齐
   * ISA-18.2 / EEMUA 191 报警管理 KPI：数据源 = R56 报警生命周期落账——
   * 自本轮起 almTick56 在「不活跃 → 活跃」触发同点（与 it.count++ 同点）
   * 向 ALM56.log77 逐次增记 {min, key, source, level}（保留上限 logKeep
   * 滚动；R77 之前只有在册聚合计数、无逐次时刻，不回溯伪造，窗口统计
   * 以日志实际覆盖为准、事件不足如实标注）。四项汇算 flood77From 为纯
   * 函数（探针可传构造事件流直测）：winDays = 窗口近 7 日（滚动
   * winDays×1440 仿真分钟，与 R63/R68 窗口日界同界）；dailyAvg = 窗口
   * 触发数 ÷ 窗口天数（跨度 ÷ 1440）；peakWinMin = 峰值小时率窗口（任
   * 一滚动 60 分钟内触发数最大值，窗口锚在触发时刻取 max 为精确口
   * 径）；floodWinMin / floodMinCount = 洪水判据——任一滚动 10 分钟窗
   * 口内触发 ≥ 10 次的时段（各触发点起算窗口的并集）占窗口总运行时长
   * 比例（EEMUA 191 洪水定义参考值 ≥10 次/10 分，本模拟采用口径、节
   * 内明示，非规范强制值）；chatterGapMin = 抖动判定——同来源相邻两
   * 次触发间隔 < 10 分计一次抖动重复，Top chatterTopN 按重复次数列
   * 示并给最短重复间隔；分级构成 = 紧急/警告/提示三级触发占比（与
   * R56 分级口径同源）。只读汇算零副作用（探针指纹自证）。
   * 【B 项 · CSV 导出包】审计包旁新增 CSV 捆绑下载（csvBundle77Build /
   * downloadCsvBundle77）：六表合并为单个 .csv 文件（表间以注释行分
   * 隔）——选型理由：CSV 的用途是把台账带去表格软件再加工，合并单文
   * 件一次下载最省事、且不必引入压缩打包；与 R61 周报选自包含 HTML
   * 分工（周报是给人读的分节文档、CSV 是给机器读的数据）。六表 = 现
   * 金（cash）/ 采购（procure，逐笔流水与审计包内 procure.csv 同文）/
   * ESG 总量（esg）/ 水平衡（water）/ OEE 日表（oee，OEE52 日账逐日
   * 逐线 + 当日）/ 精度台账（accuracy，FCA70 逐日行）。同源同值构
   * 造：cash/esg/water/procure 四表直接取同一次 buildAuditPack35 的
   * 包内文件内容生成，oee/accuracy 两表直读 OEE52/FCA70 源状态（与
   * 在页节同源）；探针 csvRun77 抽 3 表各 3 值与 JSON 包逐值比对。
   * auditPackVersion = 审计包清单升版（R35 v1 / R49 v2 / R58 v3 /
   * R66 v4 / R76 v5 沿革）：manifest version 升 6、round 升 R77 并以
   * csvBundle 字段注明本捆绑口径；JSON 包文件仍 23 份（CSV 为并行下
   * 载、不计入包内文件数）。计时走仿真分钟（时间基准总表第 75 项）。 */
  CONFIG.r77 = {
    winDays: 7,
    peakWinMin: 60,
    floodWinMin: 10,
    floodMinCount: 10,
    chatterGapMin: 10,
    chatterTopN: 5,
    logKeep: 4000,
    auditPackVersion: 6,
    csvTables: ["cash", "procure", "esg", "water", "oee", "accuracy"]
  };
