"use strict";
/* R96 · CONFIG.r46 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R46 · 功能间补完 + 陈旧崩溃清剿 =================
   * lab = QA 实验室补完（微生物室 annex / 留样格柜 / 理化台水槽，挨既有 buildQcLab 落位）；
   * co2 = 气瓶间（黄肩钢瓶成排 + 防倒链 + 汇流排接 R42 中黄支管，阀位灯与碳酸产品在产弱联动）；
   * dock = 月台门封/挡鼠板（60 cm · 防鼠细节）/叉车充电区；drains = 湿区地沟盖板线。
   * A 项 completeLine4 清剿口径见 STALE46 登记表（源码 R46 节）。全部参数只改这里。 */
  CONFIG.r46 = {
    lab: { annexX: 54.5, annexZ: -52.5, annexW: 10, annexD: 11, retentionBottles: 24, incubators: 2 },
    co2: { cageX: 16, cageZ: -40, bottles: 8, shoulder: 0xFFD200, body: 0x3a4149 },
    dock: { ratBoardH: 0.6, chargeCabinets: 4, chargeX: 148.2, chargeZ: [-9, -5, -1, 3] },
    drains: { strips: [[-42, -44.5, -12, -44.5], [-50, 16.5, 25, 16.5]] }
  };
