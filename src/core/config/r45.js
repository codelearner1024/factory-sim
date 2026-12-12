"use strict";
/* R96 · CONFIG.r45 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R45 · 细节互动与探针治理 =================
   * 口径（详见交接文档 R45 节）：doors = 调研报告 2.2 第 10 条「可开合件」与案例 2/6 的
   * 交互分水岭（铰链门扇点选/联动开合、风淋双门互锁演示、传递窗）；navDet = B 项探针
   * 确定性治理（种子 RNG 只包裹 navGate 探针场景的同步执行窗，模拟本体随机行为零改动）；
   * draw = C 项余量回收目标（图集化合并牌面，不删任何内容）。 */
  CONFIG.r45 = {
    doors: { swingSec: 1.15,          /* 门扇全程开合时长（真实秒，呈现层缓动） */
             openAngle: 1.85,          /* 洁净间门扇开启角（rad，≈106°，向罩内开启） */
             passboxAngle: 1.65,       /* 传递窗门开启角（rad，向走廊侧开启） */
             airlockSlideSec: 0.9,     /* 风淋门扇滑动全程时长 */
             airlockHoldSec: 0.8,      /* 互锁演示进/出停留 */
             airlockBlowSec: 1.6,      /* 互锁演示吹淋段（双门锁闭）时长 */
             passbox: { x: 14, w: 1.3, h: 1.05, sillY: 1.12, depth: 0.62 } },  /* 传递窗：2 号线洁净间南墙 · 参观走廊侧 */
    navDet: { seed: 45045, gateRuns: 5 },   /* B：navGate 确定性种子与连跑次数（判定口径不变） */
    draw: { idleTarget: 620, workTarget: 800 }   /* C：待机回收目标 / 作业守线（与 CONFIG.r28.workTarget 同值） */
  };
