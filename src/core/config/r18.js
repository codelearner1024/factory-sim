"use strict";
/* R96 · CONFIG.r18 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R18 打包轮参数（高倍速物流补偿 + 客户满意度与声誉回路 + DrawCall 远距剔除） ----
   * vehCompCap：倍速 >1 时车辆（AGV/叉车）时钟放大系数上限，comp = min(S.speed, cap)；
   * palCompCap：码垛机额定速率的倍速联动上限（比车辆低——码垛走仿真时钟本已同步，
   * 此处只是小幅提额定值帮清积压）。vehPowerKw：车辆忙碌时平均功率（kW），按补偿后
   * 的实际工作时长经 chargeUtilities 计入电耗台账——补偿不是免费的。
   * sat：满意度 = 100 ×（wOnTime × 近 orderWindow 单按时率 + wQc × 近 qcWindow 次抽检
   * 合格率（临界记 0.5））− 罚金拖累（近 1440 仿真分钟罚金和 × fineDragPerYuan，封顶
   * fineDragCap）。prior* 为滚动窗先验（开局满意度 ≈85）。新单到达：基准间隔
   * arrivalBaseMin × intervalFactor（满意度越高越小 = 来单越密），规模 =
   * [sizeMin, sizeMax] 随机 × sizeFactor；两系数公式见 satIntervalFactor/satSizeFactor。
   * farCull：相机距原点 > distance 时隐藏世界最大边 < maxEdge 的非透明静态小件
   * （远观 LOD）；近景自动恢复，动态根（车辆/人员/码垛动件/转移托盘/垛位）一律排除。 */
  CONFIG.r18 = {
    vehCompCap: 2.2, palCompCap: 1.35,
    vehPowerKw: { agv: 2.4, forklift: 5.5 },
    sat: {
      wOnTime: 0.62, wQc: 0.38, orderWindow: 12, qcWindow: 40,
      fineDragPerYuan: 1 / 150, fineDragCap: 12, fineWindowMin: 1440,
      priorOnTime: [1, 1, 1, 1, 1, 1, 1, 1, 0, 0], priorQc: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0.5],
      arrivalBaseMin: 210, queueCap: 4, sizeMin: 16000, sizeMax: 46000
    },
    farCull: { distance: 165, maxEdge: 2.7 }   /* R19：阈值 2.4→2.7——交接位扩容新增 2 个垛位约 +8 次绘制，远景剔除多收一档小件抵消，待机 DrawCall 守回 ≤620（实测见 R19 节） */
  };
