"use strict";
/* R96 · CONFIG.r19 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R19 打包轮参数（出库链提速收口 + 时间基准一致性审计） ----
   * shipTargetPerMin：出库链（货架取货→交接位→叉车装车→卡车轮转）持续运力目标（托/仿真分钟），
   * 须 > 产量 1.59 且留 ≥10% 裕量；手段 = AGV 车速/转移（CONFIG.r9 已改）+ 交接位扩容
   * （CONFIG.r8.handoverSlots 3→5）+ 本块的叉车提速与卡车周转压缩，四处合力、单项都不许
   * 破坏 FIFO/会车避让/净距口径。dockForkSpeed：装车叉车速度（仿真时钟口径，单位/仿真秒）；
   * truck*Speed：卡车离场/进场滑行速度（仿真口径）；truckAwaySec：满车离场后新车到场前
   * 的场外等待（仿真秒）——周转总时长 = 离场滑行 + away + 进场滑行，每车摊到 20 托上。
   * 时间基准审计结论（全文见交接文档 R19 节「时间基准总表」）：流程计时一律仿真时钟；
   * 展示层（导览/镜头/灯光动画/人员姿态）真实秒豁免，但任务人员的「移动」自 R19 起
   * 乘 S.speed 倍速因子（延时摄影口径），与世界倍速保持相对一致。 */
  CONFIG.r19 = {
    shipTargetPerMin: 1.75,
    wavePressureStock: 30,   /* 压力成波阈值（托）：70→45→30 两段下调——中库存区靠订单进度成波时占空比不足、货架会爬进钉满区才被接住；30 托起即凭实存连续成波（高周转工厂的常态发货），订单进度成波仍是主路径，本阀只补占空比（12h 长跑实测见 R19 节） */
    dockForkSpeed: 11.5,
    truckDepartSpeed: 15, truckArriveSpeed: 11, truckAwaySec: 3
  };
