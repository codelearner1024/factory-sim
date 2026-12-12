"use strict";
/* R96 · CONFIG.r32 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R32：码垛旁堆积定案（分段埋点 + 瓶账/队列全量可视化 + 假垛清除 + 暂存满位增援） ----
   * 埋点口径：PAL 的分段峰值（bankPeak / fullCount / fullWaitMin）在 stepPalletizer /
   * palletizerReleaseLayer 内随仿真步更新（与既有 queuePeak / stagePeak 同点同钟），
   * 探针 __r32Probe.stage60 以 __pumpSim 同口径泵 stage60Min 仿真分钟逐段取 now/peak。
   * 缓冲架网格：bufferCols × bufferRows 每层、bufferLayers 层（每层 16、共 96 格）——
   * 输送带 10 箱之外的 caseQueue（上限 caseBufferCap = 60）全量上架显示，瓶账折箱
   * （ceil(bottleBank / 12)）紧随其后同架续排、用蓝灰箱体与整箱区分（瓶账 = 尚未
   * 成箱的瓶料折箱计，播报与信息卡文案明示）；两实例网格容量 caseInstCap / bankInstCap。 */
  CONFIG.r32 = {
    bufferCols: 2, bufferRows: 8, bufferLayers: 6,
    caseInstCap: 90, bankInstCap: 46,
    stage60Min: 60,
    /* ---- R32 打包轮：经营挑战第二季（CHAL32）阈值——判定全读既有数据源
     * （日报归档 data / ALERTC 当日 P0 计数 / 现金派生余额 / ESG 派生 / EXP4 与
     * 产线开关态），当前值/目标值同口径现算，不另立第二套统计。基线实测
     * （2026-10-07 同栈自跑）：单瓶碳排 ECO 关 ≈28.1 g/瓶、ECO 开 ≈24.2 g/瓶，
     * 故碳排阈值 25 g/瓶 = 关 ECO 达不到、开 ECO 可达的经营取舍线。 */
    chalOeeMin: 0.85,          /* 单日 OEE 挑战线（归档 data.oee 或当前 oee()） */
    chalNoLateDays: 7,         /* 连续零逾期天数（归档 fine == 0） */
    chalSatMin: 90,            /* 满意度挑战线（归档 satAvg） */
    chalSatDays: 3,            /* 满意度达线连续天数 */
    chalCarbonMaxG: 25,        /* 单瓶碳排上限 g/瓶（归档 perCarbonG 或当日派生） */
    chalCashMin: 800000,       /* 现金余额目标 ¥（cashBalance29 派生且无逾期贷款） */
    chalShiftFullMin: 720,     /* 四线满产连续运行时长 = 一个班次（仿真分钟） */
    chalNoP0Days: 7,           /* 连续零 P0（bad 级）告警天数（归档 alertsBad == 0） */
    /* ---- R32 打包轮：全局命令面板（CMDK32） ---- */
    cmdkMax: 12                /* 面板结果上限 */
  };
