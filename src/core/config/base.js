"use strict";
/* ================= [M0] CONFIG · 全局可调参数（改行为先改这里） =================
 * 单位约定：速度=瓶/分，时长=仿真分钟，金额=人民币元；公用工程三分计量：水=m³、电=kWh、蒸汽=kg（V6 起，见 CONFIG.utilities）。 */
var CONFIG = {
  lineCount: 2,                 // R36 定版：产线总数 = 2（双线各自独立选产品并行生产；加产线只改这一个数字的老口径废止，第 4 条线投资项已撤）（加产线只改这一个数字：LINE_Z 坐标按 lineSpacing 居中派生、
                                // buildLine 建场循环、碰撞盒、调度台开线控件全部自动跟随，无需改 HTML）
  lineSpacing: 40,              // 相邻产线的 z 向间距（间距放大轮再放一档 36→40：真实工厂线间要留整车通道+检修位，LINE_Z 自动派生）
  /* ---- 扩容轮体量参数（厂房 / 灌装一体机 / 无菌罐 / 杀菌机组，builder 与信息卡/铭牌只读这里，禁止写死） ---- */
  factory: { floorW: 360, floorD: 230, wallH: 15, roofY: 24 }, // 厂房占地（长×宽）与层高（间距放大轮 300×190→360×230、层高 13→15）：地面/墙体/屋顶/立柱/阴影范围/遮挡顶板均按此派生
  fillerHeads: 36,              // 每台旋转灌装机的灌装头数（视觉密度：一整圈 36 头；信息卡规格文案读此值）
  fillerRadius: 4.4,            // 灌装主转盘半径（直径 8.8，是全厂最大的单机转盘之一；旧版仅 2.5）
  asepticCount: 5,              // 无菌罐台数（成排 5 台）
  asepticRadius: 4.8,           // 无菌罐半径（旧版 3.4 → 4.8，约 1.4 倍）
  asepticHeight: 16,            // 无菌罐直筒高度（旧版 11.5 → 16，约 1.4 倍；含封头总高约 18）
  asepticCapacityM3: 105,       // 单罐公称容量 m³：由旧版 38 m³ 按 (4.8/3.4)²×(16/11.5)≈2.77 派生取整，铭牌/信息卡读此值
  sterilizerTubes: 8,           // 管式杀菌机组管束根数（旧版 6 → 8，机组长度同步加长，见 buildAsepticZone）
  /* ---- R1 工艺真实感：杀菌链分产品工艺参数 + 无菌罐库存守恒（改工艺/库存只改这里） ----
   * sterilizeProcess[产品id]：uhtTempC 杀菌温度 / holdSec 保持时间 / preheatC 预热出口 / coolOutC 冷却出口 /
   * homogP1·homogP2 均质一/二级压力（bar）/ flowFactor 流量系数（乘到杀菌额定产能上：果汁带果肉慢、矿泉水快）。
   * 显示值（STER_DYN）由 updateScene 向目标值趋近：运行杀菌时升到工艺值，待机回落到保温/常温，不是贴死静态字。
   * asepticStockCap/Init：无菌罐群可用库存（瓶当量，1 瓶≈0.5L 折算的仿真库存，非铭牌公称 m³）；
   * 守恒链：调配出料→杀菌队列→杀菌处理→ASEPTIC.stock 上升→灌装从 stock 拉料下降；stock=0 时灌装线饥饿待料。 */
  sterilizeProcess: {
    lemon:  { uhtTempC:137, holdSec:4, preheatC:95, coolOutC:25, homogP1:150, homogP2:30, flowFactor:1.00 },
    orange: { uhtTempC:136, holdSec:6, preheatC:92, coolOutC:22, homogP1:200, homogP2:50, flowFactor:0.92 },
    cola:   { uhtTempC:133, holdSec:4, preheatC:88, coolOutC:20, homogP1:120, homogP2:25, flowFactor:1.05 },
    water:  { uhtTempC:85,  holdSec:2, preheatC:60, coolOutC:18, homogP1:80,  homogP2:15, flowFactor:1.20 },
    /* R13 苏打气泡水：CO₂ 必须在基水完成热处理并深冷后注入（温度越低 CO₂ 溶解度越高），
     * 故热处理段取 95℃/10s 的低温短时口径（对象是已 RO/臭氧处理的水基、无糖无果肉，
     * 微生物负荷远低于茶/果汁，不需要 133~137℃ UHT）；均质仅作矿物质分散，压力低；
     * coolOutC=8℃ 对应碳酸化前深冷，flowFactor=1.15（低黏度近水，但低于纯水 1.20）。 */
    soda:   { uhtTempC:95,  holdSec:10, preheatC:70, coolOutC:8,  homogP1:40,  homogP2:10, flowFactor:1.15 }
  },
  asepticStockCap: 30000,       // 无菌罐群总可用库存上限（瓶当量，5 罐均分；满罐时杀菌段 BLOCKED 背压）
  asepticStockInit: 4500
};
/* R96 · 架构重构 Phase 2：CONFIG 单体字面量按 rNN 子块机械拆分——本文件只留基础键，
 * 各轮子块在同目录 rNN.js 以 CONFIG.rNN = {…} 按原序合并（键序/默认值/求值顺序逐字保持，
 * 值文本自原单体逐字摘出未改）；尾部非轮次键在 tail.js。构建顺序见 scripts/build.mjs。 */
