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
  asepticStockInit: 4500,       // 开局无菌罐预存量（瓶当量，约小半批，开工即可灌、随后靠杀菌续供）
  /* ---- R2 仓储物流 + 公用工程联动参数（改联动阈值/节奏只改这里） ----
   * steamStandbyLoad 待机保温负荷（0~1，UHT 满负荷处理时趋近 1）；steamPressureMPa 蒸汽总管压力显示带（分汽缸表同源）。
   * airCompCount 空压机实体台数（buildUtilities 建 2 台）；airPressureMPa 储气压力合理带（运行台数/用气拉扯下在此带内波动）。
   * roRatePerMin RO 产水速率（液位比例/仿真分钟）；waterDrawPerMin 调配进水阶段软水消耗速率；
   * rawWaterInit/softWaterInit 水处理两罐初始液位比例。rawTankBottlesPerFull 原料罐区满罐折合可供应的瓶当量
   * （供应流量按此折算消耗 RAW.level）；rawRefillThreshold 原料低位触发罐车到场阈值；tankerUnloadMinutes 罐车卸料时长；
   * tankerRefillPerMin 卸料时液位回升速率。whCapacityCases 货架总箱位（= 货架实例数 108）；
   * shipWaveOrderStep 每推进多少瓶订单进度形成一个发货波次节点；shipTruckCases 一车装箱数；shipRateCasesPerMin 波次装车速率；
   * coldOnMin/coldOffMin 冷库制冷启停循环（仿真分钟，库存高/入库活跃时停机段缩短）。 */
  r2: {
    steamStandbyLoad: 0.12, steamPressureMPa: [0.82, 1.06],
    airCompCount: 2, airPressureMPa: [0.66, 0.84],
    roRatePerMin: 0.045, waterDrawPerMin: 0.07, rawWaterInit: 0.72, softWaterInit: 0.58,
    rawTankInit: 0.66, rawTankBottlesPerFull: 260000, rawRefillThreshold: 0.30, tankerUnloadMinutes: 6, tankerRefillPerMin: 0.10,
    whCapacityCases: 108, shipWaveOrderStep: 6000, shipTruckCases: 20, shipRateCasesPerMin: 3,   /* R18：一车装量 16→20 托——波次按 6000 瓶 = 20 托形成，16 时每波必留 4 托、长期必然填满货架（R18 诊断：出库均值被钉在 16/波次周期 ≈1.27 托/分钟 < 产量 1.59）；20 = 一波一车，出库天花板与产量齐平 */
    coldOnMin: 7, coldOffMin: 5
  },
  /* ---- R8 室内外物流分工 + 防撞参数（改车道/净距/车速只改这里，路线坐标见 buildPeopleLogistics / buildWarehouseDock） ----
   * 分工：室内（生产区 + 仓库）只准无人托盘车（AGV）行驶；叉车只在月台台面与东侧外场（室外装卸区）活动，
   * 两区在月台内侧交接位（handoverZ / handoverSlots）交接托盘，互不进入对方区域。
   * laneWidth AGV 车道宽；clearanceMin 规划净距下限（所有路线逐点核算 ≥ 此值，实测见 window.__navStats）；
   * agvCount/agvSpeed 托盘车台数与速度；agvFollowDist 跟驰停车距离（前方占用小于此值即减速停车）；
   * forkliftSpeed 叉车速度；dockLaneZ 月台台面叉车车道中心；dockForkliftY 台面高度（叉车在台面上行驶）。 */
  r8: {
    laneWidth: 2.6, clearanceMin: 0.5,
    agvCount: 3, agvSpeed: 4.2, agvFollowDist: 5.5,   /* R17：台数 2→3（入库 2 台 + 出库 1 台，见 buildWarehouseDock 的 R17 注） */
    forkliftSpeed: 5.2, dockLaneZ: 35.8, dockForkliftY: 1.1,
    handoverSlots: [58, 64, 70, 76, 82], handoverZ: 31.4   /* R19：交接位 3→5（向西/东各扩一垛）——出库 AGV 落托与叉车取托的解耦缓冲加深，AGV 不再因 3 个垛位全满/全预订而在巷道口空等；垛位几何/播报/守恒计数全部按本数组长度派生（LOGI.handover 同长） */
  },
  /* ---- R9 仓储可视物流参数（逐货位模型 + 任务制 AGV + 物流播报，改节奏/车道只改这里） ----
   * stagePos 下线暂存位坐标（包装下线簇东侧、西车道西沿 x=70.2）：前 stageMarked 个是带框「下线暂存位」，
   * 其余是「地面暂存区」（橙框）——成品折箱先在这里码成托盘，暂存位满 = 码托积压（可见瓶颈），
   * 内核 producedCases 不再越过暂存空位推进（下线被托盘堵住，与真实工厂一致）。
   * serviceLaneX 三排货架各自的取货车道（贴货架西面 4.5 取货距）：A 排沿用东道 79.5，B/C 排走巷道内侧车道；
   * northZ/southZ 东西向横道（北 -31 在货架北端外、南 31.4 即交接横道），AGV 动态路线只由这组车道拼成。
   * agvSpeed 任务制车速（原环线 4.2 跟不上码托节奏，提至 6.0）；xferSeconds 叉取/放货转移时长
   * （托盘在车 ↔ 货位/暂存位/交接位之间可见移动的时长，全场共用一台转移托盘动画，其余车排队等）。
   * R17 单趟耗时压缩（码垛旁堆积修复的第二味药，与入库车增至 2 台并行）：实测单车往返 ≈28 秒中
   * 转移占 2×1.3 秒、其余为行驶——车速 6.0→6.8（潜入式托盘车高速档）、转移 1.3→0.9 秒（叉举
   * 机构提速），单趟压至约 24 秒，车队入库交付间隔须 < 码垛出托间隔才有清空积压的盈余。 */
  r9: {
    stagePos: [[70.2,-19],[70.2,-23.5],[70.2,-14.5],[70.2,-27.5],[70.2,-10],[70.2,-5.5]],
    stageMarked: 3,
    serviceLaneX: [79.5, 95.5, 111.5],
    northZ: -31, southZ: 31.4,
    agvSpeed: 9.2, xferSeconds: 4.0,   /* R18：车辆改挂仿真时钟后单位为仿真秒（见 [M1] R18 节）——xfer 0.9 真实秒 → 6 仿真秒，转移滑动仍可见。R19 出库链提速：车速 6.8→8.0→9.2（高速档两段提速：首轮后 2× 长跑仍有约 8% 节拍损耗，再 +15%）、转移 6→4.5→4.0 仿真秒（双叉同步升降），见 CONFIG.r19 与交接文档 R19 节 */
    yieldEscapeSec: 4, sideStep: 2.4   /* R10 补证修复：跟驰会车死锁解开——出库车让行超时后靠边（横移 sideStep，x 钳制 71.6..80.6），入库车先行 */
  },
  /* ---- R10 打包轮参数（多订单队列 / 质检抽检 / 交期，改节奏只改这里） ----
   * orderDueMinutes 每单交期（R10 旧口径：入队时刻 + 480；R12 起已被 CONFIG.r12 的按量/产能核定取代，本字段保留仅作对照、不再被引用）；
   * qcIntervalMinutes 实验室抽检间隔（仿真分钟）；qcFailProb / qcMarginalProb 单次抽检
   * 不合格 / 临界概率；qcHoldMax 不合格时从无菌库存隔离报废的上限（瓶）；
   * qcFailPenalty / qcMarginalPenalty 整改期内有效良品率扣减（绝对值），
   * qcFailRectifyMin / qcMarginalRectifyMin 整改期时长（仿真分钟）。 */
  r10: {
    orderDueMinutes: 480,
    qcIntervalMinutes: 45, qcFailProb: 0.08, qcMarginalProb: 0.17,
    qcHoldMax: 120, qcFailPenalty: 0.006, qcMarginalPenalty: 0.003,
    qcFailRectifyMin: 30, qcMarginalRectifyMin: 20
  },
  /* ---- R11 打包轮参数（界面偏好会话内保持 / SMED 换型计时 / 人员任务化，改节奏只改这里） ----
   * crewSpeed 任务人员步行速度（场景单位/秒，巡检工人 2.0~2.6 同量级）；maintSpeed 维修工
   * 赶赴故障点略快；qcSampleSec 质检员在取样点的取样停留（真实秒，纯视觉，与抽检事件同源、
   * 不产生第二次随机）；smedHistoryCap SMED 换型记录保留条数。 */
  r11: {
    crewSpeed: 2.6, maintSpeed: 3.1,
    qcSampleSec: 3.5,
    smedHistoryCap: 10
  },
  /* ---- R12 打包轮参数（订单交期罚金 / ECO 节能 / 故障备件体系，改节奏只改这里） ----
   * 交期：dueOffset = (排队在前量 + 本单量) ÷ 名义瓶颈产能 × dueSlack 富余系数，下限 dueMinMinutes；
   * 名义瓶颈产能 = min(供应, 调配, 杀菌, 灌装合计) 的当前设定值（见 nominalCapPerMin）。
   * 罚金口径 = 每逾期 1 仿真分钟 penaltyPerMinute 元（ flat 按分钟计，不按瓶），订单完成
   * 时一次性结算进该产品台账 fine 字段、从总利润扣。dueWarnMinutes = 当前单/队列单剩余
   * 交期低于此值时订单卡变黄预警，逾期变红。
   * ECO：开启后流量电耗 ×(1−ecoPowerSave)、汽耗 ×(1−ecoSteamSave)（只作用于 step 的按
   * 流量入账，CIP/换产事件整场消耗不打折）；代价 fillRate ×(1−ecoCapCut)（灌装上限打折，
   * 控制台按钮与抽屉明示百分比）。节省额按反事实口径累计（实际 ÷ (1−折扣) 还原毛耗 − 实际）。
   * 备件：spareInit 初始库存 / sparePrice 补货单价（补货按钮收费进当前产品台账 spare 字段）/
   * spareMax 库存上限；故障时有备件领用 1 件走标准时长，无备件时长 ×noSpareTimeFactor
   * 且收 emergencyFee 紧急采购费（进台账 spare），多出的时长即维修工现场等待备件期。 */
  r12: {
    dueSlack: 1.5, dueMinMinutes: 30, dueWarnMinutes: 60, penaltyPerMinute: 12,
    ecoPowerSave: 0.18, ecoSteamSave: 0.12, ecoCapCut: 0.06,
    spareInit: 3, sparePrice: 350, spareMax: 9,
    noSpareTimeFactor: 2.2, emergencyFee: 1200
  },
  /* ---- R13 打包轮参数（第五产品 / 班次与夜班 / 原料供应链预警，改节奏只改这里） ----
   * 班次：dayStartMinute=480（08:00）起白班，dayMinutes / nightMinutes 各 720（12 小时两班倒）；
   * 班次只按 S.simMin 派生，不重置任何在制/批次/物流任务。人工成本按班折算到分钟计入
   * 当前产品台账 fixedCost（与既有 fixedCostPerHour 的折旧/基础人工并行，不互相替代）：
   * 夜班每班 ¥6,760 = 白班 ¥5,200 × 1.30 夜班津贴系数；夜班产能系数 nightCapacityFactor
   * 乘到供应/调配/杀菌/灌装四处额定速率（人员密度低、巡检间隔长，取 0.92）。
   * 原料预警：safetyFrac=安全库存线（42%）；criticalFrac=0.30 沿用 R2 既有低位阈值作红线；
   * 下单触发 = 液位 ≤ safetyFrac 或预计耗尽 ETA ≤ leadMinutes + orderEtaBufferMinutes；
   * leadMinutes=罐车下单后到场提前期（18 分钟，到场前状态 ordered、车在场外）；
   * ETA = 罐存瓶当量 ÷ 平滑后的当前供应消耗速率（forecastSmoothing 为指数平滑系数）。
   * 液位真到 emptyFrac=0 时供应被实物库存截断（step 的 supMove 按罐存封顶），断料计时入账。 */
  r13: {
    shifts: {
      dayStartMinute: 480, dayMinutes: 720, nightMinutes: 720,
      dayName: "白班", nightName: "夜班",
      dayLaborCostPerShift: 5200, nightLaborCostPerShift: 6760,
      dayCapacityFactor: 1.0, nightCapacityFactor: 0.92,
      visualTransitionMinutes: 30
    },
    raw: {
      safetyFrac: 0.42, criticalFrac: 0.30,
      leadMinutes: 18, orderEtaBufferMinutes: 12, forecastSmoothing: 0.25,
      emptyFrac: 0
    },
    night: {
      sunIntensity: 0.16, hemiIntensity: 0.30, ambientIntensity: 0.05, exposure: 0.78,
      fogColor: 0x1d2a3a, skyTop: "#0d1b2e", skyHorizon: "#1d2a3a", skyGround: "#141c22",
      windowEmissive: 2.1, stripEmissive: 2.6
    }
  },
  /* ---- R14 码垛机参数（包装线末端 · 龙门整层码垛，改规格/速率只改这里） ----
   * 起因：此前成品瓶按产量直接「折托」出现在下线暂存位——没有码垛环节，托盘处理
   * 速度无从谈起（用户点名：线末应有码垛机）。本轮在包装下线簇建一台龙门式整层
   * 码垛机：整箱经进料输送带 → 成层台攒满一层 → 龙门抓手整层夹持 → 放到托盘上
   * 逐层码齐 → 满托沿出托辊道滑到下线暂存位，之后仍由入库 AGV 叉走上架（R9 链不变）。
   * 托盘规格（与既有守恒口径严格一致，改规格必须同步核对）：
   *   bottlesPerCase 12 瓶/箱 × casesPerLayer 5 箱/层 × layersPerPallet 5 层
   *   = 25 箱/托 × 12 = 300 瓶/托 = CONFIG.whBottlesPerCase（内核 PAL 有运行断言）。
   * 速率对齐：rateCasesPerMin 460 箱/分 ≥ 包装下线峰值——三线同开时 packRate
   *   1600 瓶/分/线 × 3 ÷ 12 瓶/箱 = 400 箱/分，运力比 1.15；默认负荷（2 线 ×
   *   灌装 800 瓶/分 = 1600 瓶/分 = 133 箱/分）运力比 3.45。成层与抓手周期并行
   *   （夹层后成层台立即续攒下一层，见 stepPalletizer 的 gripperLayer），故额定
   *   速率近乎即有效速率；满托滑出 slideDurMin 已计入运力核算（每托 25 箱的
   *   周期 5×(5/460)+0.008 ≈ 0.062 分 → 持续运力 400 箱/分量级，与下线峰值同级；
   *   且全厂可持续下线速率受上游调配/杀菌上限约束、远低于包装名义峰值，码垛机
   *   留有数倍余量）。故正常负荷下码垛机永远追得上、进料队列有界且可清空，
   *   不成为新瓶颈（证据口 window.__palletizer()）。
   * caseBufferCap 进料缓冲上限（箱，输送带 + 成层台可视容量）：满时未成箱的瓶暂存
   *   于 PAL.bottleBank（不丢瓶、不越过缓冲凭空成托），腾空后按额定速率追赶清空。
   * cycleClampAt / cycleReleaseAt 抓手周期内夹层 / 整层落托的时刻（0~1）；
   * slideDurMin 满托沿出托辊道滑到暂存位的时长（仿真分钟）。
   * pos = 码垛工位坐标（托盘位/成层台）。 */
  r14: {
    bottlesPerCase: 12, casesPerLayer: 5, layersPerPallet: 5,
    rateCasesPerMin: 460, caseBufferCap: 60,
    cycleClampAt: 0.3, cycleReleaseAt: 0.8, slideDurMin: 0.008,
    pos: { x: 66.6, palletZ: -16.5, formZ: -11.2 }
  },
  /* ---- R15 打包轮参数（批次追溯谱系 + 预测性维护，改节奏/阈值只改这里） ----
   * 追溯：traceArchiveCap 谱系归档保留批数（超出后最老一批移出可查列表，但 yieldByKey
   *   逐批产量账保留，谱系↔台账一致性抽查口径不因此失效）；原料批号取批次开批时
   *   RAW.arrivals（罐车累计到场车次）+1，即该批投料时罐区正在用的来料车次。
   * 健康度：healthStart 开局/保养后满值；decayPerMin 基础劣化速率（健康/仿真分钟，
   *   实际衰减 = decayPerMin × (0.35 + 负荷率)，负荷率 = lastMove/(lastCap×lastDt) 钳 0~1.2）；
   *   warnThreshold 跌破即黄色预警（调度台/看板/点选卡同源）；faultThreshold 跌破且
   *   设备空闲时触发劣化故障（走 R12 备件判定与维修工链）；repairHealth 故障修复后
   *   健康度只回到此值（不保养就会再次预警，形成「预警→保养→免故障」闭环）；
   *   maintMinutes / maintCost 保养停机时长与费用（计入当前产品 fixedCost，不耗备件）；
   *   maintHealth 保养完成恢复到的健康度；faultBaseMinutes 劣化故障基础时长（再叠 faultSpan 随机量）。 */
  r15: {
    traceArchiveCap: 60,
    healthStart: 100, decayPerMin: 0.055,
    warnThreshold: 70, faultThreshold: 28, repairHealth: 72,
    maintMinutes: 4, maintCost: 450, maintHealth: 100,
    faultBaseMinutes: 5
  },
  /* ---- R16 打包轮参数（DrawCall 实测攻坚 + 原料价格与采购决策，改口径只改这里） ----
   * DrawCall 攻坚（A 项）：目标口径与 R15 相同——全厂俯瞰机位、桌面档、
   * window.__perfSnapshot() 读 renderer.info.render.calls（含阴影通道）：
   * idleTarget 待机目标 / stretchTarget 冲刺目标。手段开关：headInstances =
   * 灌装转盘 36 头与封盖塔 8 头改 InstancedMesh（随转盘组整体旋转，逐头位姿
   * 一次写定、永不逐帧更新）；casterAuditMaxEdge = 阴影投射体审计上限边长——
   * 最大边小于此值的非实例网格不投阴影（R3 旧线 3.2，本轮按实测分布上调：
   * 这类小件在俯瞰口径下阴影不可辨，但每件都要在阴影通道多画一次）；
   * casterAuditKeepBig = 无论如何保留投射的大件下限（罐体/机身/车辆等）。
   * 原料市场（B 项）：价格指数以 1.00 为基准（= 各产品 rawCostPerBottle 基准价的
   * 乘数），每 tickMinutes 仿真分钟跳一期：指数游走 = 均值回归 reversion×(1−idx)
   * + 随机冲击 (rand×2−1)×vol，钳在 [idxFloor, idxCeil]。rawCostPerBottle =
   * 每瓶原料成本（元/瓶当量）：生产结算时 varCost 只记 product.cost − 本值，
   * 原料部分改由罐车实际补料按「到货量 × 基准价 × 当期指数」在卸料完成点计价
   * 进台账 procure 字段（ledgerCost 同源扣除）——指数 =1 时全周期口径与旧版
   * 逐瓶全成本一致，涨价期多付、跌价期省钱，低买高省从此是真账。
   * 采购量模式 fillModes：full 补到 fillFullFrac / half 在到货时液位上再加
   * fillHalfFrac（封顶 full) / emergency 只补到 fillEmergencyFrac 应急线；
   * 模式作用于下一次下单（自动或手动），自动下单触发条件沿用 R13 不变。
   * 建议阈值：指数 ≤ lowPriceIdx 且库存低于安全线 → 「建议补满」；
   * 指数 ≥ highPriceIdx 且库存高于红线 → 「可等价」；只提示、永不自动买。 */
  r16: {
    idleTarget: 650, stretchTarget: 600,
    headInstances: true,
    casterAuditMaxEdge: 5.2, casterAuditKeepBig: 9,
    market: {
      tickMinutes: 30, historyCap: 48,
      vol: 0.055, reversion: 0.10, idxFloor: 0.70, idxCeil: 1.42, idxInit: 1.0,
      rawCostPerBottle: { lemon: 0.42, orange: 0.98, cola: 0.38, water: 0.12, soda: 0.30 },
      fillFullFrac: 0.95, fillHalfFrac: 0.30, fillEmergencyFrac: 0.25,
      lowPriceIdx: 0.92, highPriceIdx: 1.10
    }
  },
  /* ---- R17 打包轮参数（DrawCall 活页面实测清零 + 大屏总览模式 + 市场账目核对，改口径只改这里） ----
   * DrawCall 实测（A 项）：口径与 R15/R16 完全一致——全厂俯瞰机位 · 桌面档 ·
   * window.__perfSnapshot() 读 renderer.info.render.calls（含阴影通道），待机目标沿用
   * CONFIG.r16.idleTarget（≤650）；实测由构建环境内同栈 Chromium 自跑活页面取得
   * （不再依赖平台审计服务），待机/生产中两值 + 分区贡献前五写当轮交付汇报与
   * #perfSource 来源说明，不在本节预填。
   * 大屏模式（B 项）：bigScreen.orbitSecondsPerLoop = 沿导览轨迹（tourCurvePos/Tgt）
   * 低速环视一圈的真实秒数（导览全程约 72 秒且带解说停留，大屏关停留、只匀速巡航，
   * 取 96 秒更慢）；warnDueMinutes = 当前单剩余交期低于此值时大屏 KPI 带出临近提示。
   * 进入大屏不暂停生产（step 照常），退出恢复进入前的面板显隐（只加/去 body.big-mode，
   * 不碰 R6 独立隐藏与 UIPREFS）。
   * 市场核对（C 项）：marketAudit.tolYuan = 逐笔重算 procure 与台账/日报对账的容差（元，
   * 覆盖浮点累加误差）；核对口径见 [M1] R17 节：procure 台账 = Σ（实到量 × 基准价 ×
   * 完成时指数）（MARKET.buysLog 逐笔留痕重算）；varCost 差值构成 = 质检隔离报废与
   * 换型清线报废按 product.cost 全额计入 varCost 时内嵌的原料部分（AUDIT17 留痕），
   * 正常产量部分 varCost 只含非原料成本——两项相加与 varCost 总额的残差应 ≈ 0。 */
  r17: {
    bigScreen: { orbitSecondsPerLoop: 96, warnDueMinutes: 60 },
    marketAudit: { tolYuan: 0.5 }
  },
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
  r18: {
    vehCompCap: 2.2, palCompCap: 1.35,
    vehPowerKw: { agv: 2.4, forklift: 5.5 },
    sat: {
      wOnTime: 0.62, wQc: 0.38, orderWindow: 12, qcWindow: 40,
      fineDragPerYuan: 1 / 150, fineDragCap: 12, fineWindowMin: 1440,
      priorOnTime: [1, 1, 1, 1, 1, 1, 1, 1, 0, 0], priorQc: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0.5],
      arrivalBaseMin: 210, queueCap: 4, sizeMin: 16000, sizeMax: 46000
    },
    farCull: { distance: 165, maxEdge: 2.7 }   /* R19：阈值 2.4→2.7——交接位扩容新增 2 个垛位约 +8 次绘制，远景剔除多收一档小件抵消，待机 DrawCall 守回 ≤620（实测见 R19 节） */
  },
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
  r19: {
    shipTargetPerMin: 1.75,
    wavePressureStock: 30,   /* 压力成波阈值（托）：70→45→30 两段下调——中库存区靠订单进度成波时占空比不足、货架会爬进钉满区才被接住；30 托起即凭实存连续成波（高周转工厂的常态发货），订单进度成波仍是主路径，本阀只补占空比（12h 长跑实测见 R19 节） */
    dockForkSpeed: 11.5,
    truckDepartSpeed: 15, truckArriveSpeed: 11, truckAwaySec: 3
  },
  /* ---- R20 · 仓库扩容投资 + 库龄/滞销预警 ----
   * expand：货架从固定 3 排（99 位）变可投资变量。单次扩容 = 新增一整排
   * （slotsPerRack = 3 层 × 11 位 = 33，与基础排同构），费用 costYuan 进当前产品
   * 成本台账（fixedCost 口径，与保养/备件同源）+ 日报当日做差；工期 buildMinutes
   * 走仿真时钟（时间基准总表第 18 项），施工期新货位不存在于 SLOTS/渲染位——
   * 入库按 freeSlotForPut 只能落既有货位，结构上不可能落进新排；完工事件点才
   * 追加货位（SLOTS 与 D.whCasePos 同步 +33），逐货位/FIFO/谱系零改动自动兼容。
   * 排位：rackX0 起向东续排（间距 rackSpacing 与基础列距 16 一致），取货车道 =
   * 排面西侧 4.5（与基础三排同式 serviceLaneOf 派生）。上限 maxExpansions 次。
   * age：库龄与谱系同源——起算点 = AGV 落位事件（putXfer 写 slot.inAtMin =
   * S.simMin，谱系 traceOnSlot 同一事件点）；期初种子托以建账时刻起算。
   * shelfLifeDays 各产品保质期（仿真天）；warnFrac/staleFrac = 库龄占保质期
   * 比例阈值（临期预警 / 滞销重警），货架上该托改醒目色 + 顶部红标记。
   * turnover：库存周转天数 = 在库托数 ÷ 日均出库托数（会话累计口径，开局
   * 0.5 天内不判定）；turnoverWarnDays 以上且持续 turnoverSustainMin 分钟 →
   * 「建议减产/促销出货」提示（只提示、不自动动作）。 */
  r20: {
    slotsPerRack: 33,
    expand: { costYuan: 48000, buildMinutes: 240, maxExpansions: 2, rackX0: 132, rackSpacing: 16,
              levels: [0.55, 3.55, 6.55], zStart: -24, zStep: 4.4, zCount: 11 },
    age: { shelfLifeDays: { lemon: 180, orange: 90, cola: 270, water: 365, soda: 120 },
           warnFrac: 0.5, staleFrac: 0.75,
           turnoverWarnDays: 20, turnoverSustainMin: 360 }
  },
  /* ---- R21 打包轮参数（4 倍速分段补偿曲线 + 促销出货） ----
   * comp：车辆补偿分段曲线——倍速 ≤ compLinearTo(2.2) 与 R18 逐值一致（comp = 倍速）；
   *   2.2–4 区间线性放大到 compCurveMax(3.2)：comp = 2.2 +（倍速−2.2）/（4−2.2）×（3.2−2.2），
   *   4× 残余失配由 R18 的 1.8× 降到 4/3.2 = 1.25×（仍存在、如实标注）。高速附加电耗：
   *   放大段 A = comp / min(倍速, 2.2)，车辆电耗再 ×（A^powerSurchargeExp − 1）附加计入
   *   电耗台账（VEH.surchargeKwh 累计、抽屉物流区可见）——高速不是免费的。
   * palCompCap：码垛联动上限 1.35 → 1.5 小幅上调。
   * promo：限时促销——discount 让利（成交价 = 原价 ×(1−discount)，让利额进产品台账
   *   promo 字段单列）；durationMin 时长（仿真分钟、到期自动恢复原价）；intervalFactor /
   *   sizeFactor / productShare 调制该产品客户单到达（间隔 ×、规模 ×、选品概率倾斜）。
   *   满意度公式与回路不动，两者并存。 */
  r21: {
    compLinearTo: 2.2, compCurveMax: 3.2, compCurveTopSpeed: 4, powerSurchargeExp: 2, palCompCap: 1.5,
    promo: { discount: 0.15, durationMin: 480, intervalFactor: 0.55, sizeFactor: 1.35, productShare: 0.6 }
  },
  /* ---- R22 打包轮参数（压力测试场景包 + 排班人力深化） ----
   * stress：四场景——rawCutHours 罐车停运时长（仿真小时，期间罐车状态机冻结、禁下单，
   *   罐存硬撑、断料如实发生）；powerOutMin 全厂停电时长（仿真分钟，触发瞬间产线在制
   *   按 powerScrapFrac 报废走例外报废口径、杀菌队列与无菌库存/调配在制保压保留，
   *   复电后 powerRampMin 分钟爬坡期产能 ×powerRampFactor 按开机顺序恢复）；
   *   powerScrapFrac 的报废池 = 未灭菌全在制（产线 queue+capQ + 杀菌/调配队列），
   *   已灭菌 ASEPTIC.stock 保压不报（见 startStress 的 power 分支注释）；
   *   surgeDurationMin 爆单时长（到达间隔 ×surgeIntervalFactor、单规模 ×surgeSizeFactor，
   *   与满意度/促销因子并存相乘）；chainGapMin 连环故障第二台滞后分钟、两台时长
   *   chainDurMin。恢复耗时 = 触发 → 效果结束且恢复判据达成（见 stressTick），与损失
   *   （Δ报废×现价全成本 + Δ罚金 + Δ备件费，全部既有台账量做差）一并进 STRESS.records、
   *   日志与日报。场景计时全走仿真分钟（时间基准总表第 21 项）。
   * staffing：白/夜班各三档——labor 人工成本系数（accrueShiftLabor 按段乘）、repair
   *   故障/保养倒计时速度系数（精简慢、加强快）、qc 抽检节拍系数（elapsed 按系数累计，
   *   精简班抽检变稀）。默认双班 standard（系数全 1，与 R21 及以前逐值一致）。 */
  r22: {
    stress: { rawCutHours: 3, powerOutMin: 45, powerScrapFrac: 0.5, powerRampMin: 10, powerRampFactor: 0.5,
              surgeDurationMin: 480, surgeIntervalFactor: 0.5, surgeSizeFactor: 2,
              chainGapMin: 10, chainDurMin: [26, 34] },
    staffing: { tiers: {
      lean:       { name: "精简", labor: 0.7,  repair: 0.6, qc: 0.6 },
      standard:   { name: "标准", labor: 1.0,  repair: 1.0, qc: 1.0 },
      reinforced: { name: "加强", labor: 1.45, repair: 1.5, qc: 1.4 }
    } }
  },
  /* ---- R23 打包轮参数（告警中心 + 班次产量目标 + 停机原因分析） ----
   * targetUtilization：班次产量目标 = 当前产品名义瓶颈产能（nominalCapPerMin，与交期
   *   核定同源、含班次产能系数）× 班长（720 分）× 此利用率——目标随产品/开线数/班次
   *   自动核定，不写死瓶数；进度按班次实例起点对 S.finished 做差（交接自动换班重计）。
   * satWarnBelow：满意度低于此值进告警中心；stageFullPallets：下线暂存达到此托数
   *   进告警（码垛出托快于入库节拍的钉满预警）；alertLogDedupeMin：同一严重告警
   *   写生产日志的去重窗（仿真分钟，文本数字归一后同键才算同一条）。 */
  r23: {
    targetUtilization: 0.62,
    satWarnBelow: 60,
    stageFullPallets: 6,
    alertLogDedupeMin: 240,
    /* line4（A 项 · 产能扩容投资）：只许建一次——费用进当前产品台账、工期走仿真时钟；
     * 开工先把既有三线按 spacingAfter 重排让位（LINE_Z 由 [-40,0,40] 变 [-40.5,-13.5,13.5,40.5]），
     * 新线在南侧新线位（z=40.5）施工（围挡+施工人员、该线位不可用），完工 buildLine(3) 原位建线。
     * trend（B 项 · 多日经营趋势）：日报归档上限（旧口径 7），归档条目带结构化 data（与摘要同源做差）。 */
    line4: { costYuan: 120000, buildMinutes: 360, spacingAfter: 27 },
    trend: { historyCap: 30 }
  },
  /* ---- R24 打包轮参数（码垛机高速化改造 + 告警处置闭环，改费用/工期/速率只改这里） ----
   * palletUpgrade：与扩容系列同模式（确认弹窗 → 扣款进当前产品台账 → 工期走仿真时钟 →
   * 完工生效，只许一次）。rateBefore = 改造前额定（= CONFIG.r14.rateCasesPerMin 现值，
   * 重置时按此复原）；rateAfter = 改造后额定 640 箱/分 ≥ 620 下限——对四线包装下线
   * 峰值 533 箱/分（4 × packRate 1600 ÷ 12）の运力比 1.20，重新回到 ≥1.15 的健康区。
   * 改造期间码垛机停机：stepPalletizer 只入账不推进，成品箱在进料缓冲（caseBufferCap
   * 60 箱）与瓶账 bottleBank 如实积压，走既有 queuePeak 证据与告警中心积压告警。
   * 为何选「改造」不选「加第二台码垛机」：第二台需要第二条进料带与第二个出托口，
   * 必然改动包装下线簇的单路拓扑与下线暂存位（stagePos）的单入口口径，入库 AGV 的
   * 取托点、码垛位 hitbox 与谱系「成托」事件点都要分叉成双口——破坏 R9/R14 已验过的
   * 物流拓扑与守恒事件链；高速化改造只换抓手驱动与成层节拍（额定速率一个数），
   * 占地、路径、AGV 衔接、托盘规格（25 箱/托）全部不动，风险与工期都更小。
   * alerts：historyCap = 已确认告警留痕保留条数（处置历史，超出淘汰最老）。 */
  r24: {
    palletUpgrade: { costYuan: 68000, buildMinutes: 300, rateBefore: 460, rateAfter: 640 },
    alerts: { historyCap: 40 }
  },
  /* ---- R25 打包轮参数（一键演示日 + 存档导出/导入 + 性能复检，改这里） ----
   * demo：speed = 演示倍速（浓缩一天，退出恢复演示前倍速）；healthSet = 健康预警
   * 阶段把目标设备健康度定点压到的值（须 < R15 预警线 70 且 > 故障线 28，由
   * stepPM 真实预警）；phaseTimeoutMin = 换型/波次阶段的仿真分钟超时（超时如实
   * 记录并继续，不假装完成）。
   * save：存档格式标识与版本（导入只认 magic 相同且 version 相同的存档）。
   * perf：idleTarget = 四线满配状态待机 DrawCall 护栏（与 R16/R23 同口径）。 */
  r25: {
    demo: { speed: 4, healthSet: 65, phaseTimeoutMin: 1500 },
    save: { magic: "FSIM_SAVE", version: 1 },
    perf: { idleTarget: 650 }
  },
  /* ---- R26 打包轮参数（ESG 碳排/废水台账 + 产品组合建议，改这里） ----
   * esg.gridKgPerKwh：电网排放因子 0.5703 kg CO₂/kWh——生态环境部公布的 2021 年度
   * 全国电网平均排放因子（0.5703 t CO₂/MWh，全国平均口径，非区域电网因子）。
   * esg.steamKgPerKg：蒸汽排放因子 0.17 kg CO₂/kg 蒸汽——天然气锅炉折算：燃气排放
   * 56.1 kg CO₂/GJ × 每 kg 蒸汽耗热（蒸汽焓 2.76 MJ/kg ÷ 锅炉效率 92% ≈ 3.0 MJ）
   * ≈ 0.168，取 0.17（估算口径，换锅炉/燃料须同步改这里）。
   * esg.wasteFactor：CIP / 换产清洗用水的废水排放系数 0.95（少量蒸发与残留不排出）；
   * 废水只拆分清洗水（cipEvent / changeoverEvent 两事件，与既有用水同源），工艺水
   * 入产品不计废水——不新造任何水量。
   * mix：建议取近 days 天带分产品数据的日报归档打分，归档 < minDays 天或各产品
   * 产量 < minBottles 瓶如实报样本不足；weights 四分量权重（单瓶毛利 / 库龄周转 /
   * 库存水位 / 满意度贡献=分产品按时交付率）。 */
  r26: {
    esg: { gridKgPerKwh: 0.5703, steamKgPerKg: 0.17, wasteFactor: 0.95 },
    mix: { days: 7, minDays: 2, minBottles: 500, weights: { margin: 0.5, turn: 0.2, stock: 0.15, sat: 0.15 } }
  },
  /* ---- R27 打包轮参数（P0 防撞回归定案，改这里） ----
   * 定位结论（__navStats.worst 取证，详见交接文档 R27 节）：审计的两个负值
   * 全部是真穿模、无一例合法对接侵入——① agvMinEquip −0.75：会车靠边点
   * 只按全局范围钳制、未按障碍钳制，且可从已靠边位置再次触发逐级棘轮外扩，
   * 把车推入货架/月台台体矩形（实测 aside 路点头 (83.8,−3.0) 在货架内、
   * (69.3,33.5) 在台体内）；② minVehicle −1.50：两台 AGV 驶向同一共用
   * 路点（NW 角 (73.5,−31) / 同巷同 z 取货点）时跟驰投影漏判，中心距实测
   * 0.00 完全重叠。对接动作（暂存叉取/货位存取/交接落托/叉车装车）全部由
   * 转移托盘与货叉完成、车体中心从不进入设备矩形，故车辆侧不设豁免包络：
   * 修法是 asideClear 障碍钳制 + guardMargin 车车硬间隔（见 agvDrive /
   * moveVehicle / 靠边构造段）。人员侧仅一处作业接触：维修工供应站作业位
   * (−79,−13) 恰在原料罐区矩形东缘上（站位点与矩形边重合、表面距离 0），
   * crewWork 豁免只认「mode=work 且距派单站位 < crewWorkRadius」的样本，
   * 行走（go/back）样本照常计入——行走擦边另由 crewWalk 步长钳制修复。 */
  r27: {
    guardMargin: 0.15,     /* 车车硬间隔：候选位置中心距 < 半径和 + 此值且非分离方向 → 本步不走（yield） */
    asideClear: 0.35,      /* 靠边点障碍净空：候选靠边点到任一 AGV 障碍矩形的表面距离须 ≥ 车体半径 + 此值 */
    crewWorkRadius: 0.45,  /* 人员作业接触豁免半径：mode=work 且距站位小于此值才算作业接触 */
    stallEscapes: 3,       /* R32 结内后退：同一行驶段内靠边逃逸连续插入达此次数仍无进展（未驶过任何普通路点）→ 改沿车头反向后退脱困 */
    retreatSteps: [7, 5, 3.5]   /* R32 结内后退距离候选（依次试、过 asidePointClear 障碍钳制者用） */
  },
  /* ---- R28：作业态 DrawCall 攻坚 + 防撞断言常驻化 ----
   * workTarget/idleTarget = R25 复检口径（全厂俯瞰 · 桌面档 · __perfSnapshot 读
   * renderer.info.render.calls 含阴影通道）：作业态 = 四线满配生产 + 装车进行中。
   * runtimePostProcess：运行时新建的几何（第 4 条线完工事件点）必须补走建场后
   * 处理三件（阴影投射体审计 / 静态子件深合并 / farCull 重收），与建场三线同口径。
   * navGate（B 项）：防撞断言常驻口径——车辆侧无豁免（vehicleExempt 恒 false），
   * 人员仅 crewWork 作业接触单列（半径 = r27.crewWorkRadius）；判定读 __r27Probe
   * .navRun() 两段的最小值与 neg 计数，豁免外任一负值即不通过（见 __r28Probe.navGate）。 */
  r28: {
    workTarget: 800, idleTarget: 650,
    runtimePostProcess: true,
    truckLoadInstances: 8,   /* 卡车装载箱实例数（与原逐件网格同位同序：count = 应显数） */
    navGate: { vehicleExempt: false, crewExemptKey: "crewWork" }
  },
  /* ---- R29：现金流与贷款（CASH）+ 季节性需求（SEASON29） ----
   * 现金账是汇总层：余额为派生值 = 期初现金 + 累计利润（totalProfit，全台账口径）
   * + 净借款（放款 − 已还本金）+ 应付未付利息（已计提进成本台账、现金未出）。
   * 利息按仿真日计提（本金 × 年化 ÷ 365 × 仿真天数）进当前产品 fixedCost；
   * 到期自动还款：先息后本，还款最多把余额压到 cashFloor（授信下限），不足部分
   * 转逾期（逾期利率 ×overdueRateMult 继续计提、告警中心 bad 级、禁新贷），
   * 后续每步有可用现金即优先补还——不凭空扣成负无下限，处置口径如上写明。
   * 季节：年长 yearDays 天、需求峰值在 peakDoy（盛夏），需求因子调制客户单到达
   * 间隔（÷因子）与规模（×因子）、价格因子作市场指数均值回归目标，各调制来源
   * （满意度/促销/爆单/季节）在订单生成处留 SEASON29.lastFactors 明细可查。 */
  r29: {
    initialCash: 500000,
    cashWarnBelow: 80000,          /* 现金低于此值 → 告警中心「资金紧张」warn；<0 → bad */
    cashFloor: -150000,            /* 自动还款下限：还款绝不把余额压到此线以下，余款转逾期 */
    overdueRateMult: 1.5,          /* 逾期利率倍数（按原年化 × 此倍计提） */
    maxLoans: 2,                   /* 同时未偿笔数上限；有逾期未清禁新贷 */
    loanTiers: [
      { principal: 100000, days: 30, annualRate: 0.072 },
      { principal: 300000, days: 60, annualRate: 0.084 },
      { principal: 600000, days: 90, annualRate: 0.096 }
    ],
    season: { yearDays: 360, peakDoy: 135, demandAmp: 0.30, priceAmp: 0.15 }
  },
  /* ---- R30：经营复盘（REVIEW30）+ 新手任务链（TASKS30） ----
   * 复盘区间：当日 = dayrepDelta 实时做差；近 N 天 = 日报归档 data 求和。
   * 任务链判定全挂既有事件点（TASK_DEFS30.src 注明），不另设计数。 */
  r30: {
    reviewDays7: 7, reviewDays30: 30
  },
  /* ---- R31：移动端专项 + 导览扩容 + 复盘环比 + 唤回钮 display 硬切换 ----
   * 环比口径：当日 → 最近 1 个归档日；近 N 天 → 紧邻的上一个 N 天归档窗，
   * 全部读 DAYREP.history 的 data 字段同源求和，不新造数据源。
   * 移动总规矩（与 R11 安全区合并）：贴底元素一律走 --bottom-lift；
   * ≤900px 下全部可点元素热区 ≥ touchMinPx（40）。导览站数以 tourStops 为准，
   * TOUR_STOPS 长度与 UI/读数口计数都读它校验，不再各写一份。 */
  r31: {
    momMetrics: ["finished", "profit", "cashFlow", "fine", "carbonKg"],
    touchMinPx: 40,
    tourStops: 24,   /* R57：导览自 13 站扩至 24 站（R44–R56 新节补站），站数判据仍以此为准 */
    dispatchMaxVh: 46, controlMaxVh: 42
  },
  /* ---- R32：码垛旁堆积定案（分段埋点 + 瓶账/队列全量可视化 + 假垛清除 + 暂存满位增援） ----
   * 埋点口径：PAL 的分段峰值（bankPeak / fullCount / fullWaitMin）在 stepPalletizer /
   * palletizerReleaseLayer 内随仿真步更新（与既有 queuePeak / stagePeak 同点同钟），
   * 探针 __r32Probe.stage60 以 __pumpSim 同口径泵 stage60Min 仿真分钟逐段取 now/peak。
   * 缓冲架网格：bufferCols × bufferRows 每层、bufferLayers 层（每层 16、共 96 格）——
   * 输送带 10 箱之外的 caseQueue（上限 caseBufferCap = 60）全量上架显示，瓶账折箱
   * （ceil(bottleBank / 12)）紧随其后同架续排、用蓝灰箱体与整箱区分（瓶账 = 尚未
   * 成箱的瓶料折箱计，播报与信息卡文案明示）；两实例网格容量 caseInstCap / bankInstCap。 */
  r32: {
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
  },
  r33: {
    /* ---- R33 打包轮 A：批次召回演练（谱系实战应用）----
     * 召回成本单价（进台账新字段 recall、单列「召回损失」）：
     * 在库托按物流转运费 ¥/托 计（AGV 送隔离区封存的人力/车辆/复检工时打包价）；
     * 已流出托按赔付 ¥/瓶 计（整托瓶数 = CONFIG.whBottlesPerCase = 300 瓶/托）。 */
    recallLogisticsPerPallet: 180,   /* 在库隔离转运物流费 ¥/托 */
    recallCompPerBottle: 1.2,        /* 已流出赔付 ¥/瓶（× 300 瓶/托 = ¥360/托） */
    recallSatPoints: 6,              /* 每次召回事件的满意度拖累点数（走 SAT 召回事件项） */
    recallSatWindowMin: 1440,        /* 拖累窗 = 24 仿真小时（与罚金拖累同窗） */
    recallSatCap: 15,                /* 召回拖累封顶点数 */
    /* 隔离垛位：仓库北侧空地（北横道 z=-31 以北、货架北端 z=-28 以北的净空带，
     * 与质检实验室同在厂区北区；AGV 沿巷道纵线北上直达，路线全程在车道网上）。
     * 每垛位可叠放 quarPerPos 托（垛体按层显隐，与 stage/handover 垛同口径）。 */
    quarPos: [[88, -38], [96, -38], [104, -38], [112, -38], [120, -38]],
    quarPerPos: 4,
    /* ---- R33 打包轮 B：峰谷分时电价（TOU）----
     * 档位按仿真钟点（simMin 的小时）：峰 = 08–11 / 18–22 时，谷 = 00–06 时，
     * 其余为平。倍率乘基准电价 CONFIG.utilities.power.pricePerKwh（0.72 ¥/kWh）。
     * 台账按「发生时刻档位价」逐次累计（ledger.powerCost），电量口径一字不变；
     * 碳账按电量（kWh）算、与电价无关——涨价不涨碳、谷段不减碳。 */
    touPeakHours: [[8, 11], [18, 22]],
    touValleyHours: [[0, 6]],
    touPeakMult: 1.6,
    touValleyMult: 0.55
  },
  /* ---- R34 打包轮：谱系完整性审计与常驻自检 + 原料批次上游召回 ----
   * A 项自检口径：字段填充率的分母一律取「应有该字段的群体」（见 traceAudit34
   * 各字段 population 定义），不拿全体批次稀释；已发货批次的波次/车次、在库批次
   * 的货位一致性为硬断言（须 100%），抽检率以「生产窗口覆盖抽检时刻的应检批次」
   * 为分母。B 项上游损失两段分别列账：成品段走 R33 同口径进台账 recall 字段；
   * 上游段（在制冻结批检费 + 罐存隔离处置费）进台账新字段 rawRecall，
   * ledgerCost 并入、日报做差单列——两段之和与事件记录逐分对账。 */
  r34: {
    rawInspectFeePerBatch: 350,      /* 在制冻结批次批检费 ¥/批（上游段损失之一） */
    rawTankHandlePerBottle: 0.15,    /* 罐存隔离处置费 ¥/瓶当量（上游段损失之二，按发起时该批罐存余量计） */
    auditFieldCount: 12,             /* 谱系完整性审计字段数（R34 十项：配方/原料批/灭菌实测/灌装线/灌装时段/抽检/成托号/货位/波次车次/召回状态 + R36 两项：无菌罐单产品/灌装线字段；R42 回归复跑发现 R36 增项后本常量未同步、auditRun 的 ok 恒假，已对齐字段表实数） */
    auditEveryMin: 360               /* 谱系自检常驻触发间隔（仿真分钟）：每批出料归档后跑一次 + step 内每 360 仿真分钟跑一次（traceAuditTick34） */
  },
  /* ---- R35 打包轮：双供应商体系 + 一键审计包导出 ----
   * A 项供应商口径：甲 = 现行口径（价格倍率 1.00、提前期 = CONFIG.r13.raw.leadMinutes
   * 18 分定版、无抖动/延迟/少送——与 R13–R34 行为逐值一致，默认选中甲时全厂采购
   * 行为不变）；乙 = 价格倍率 0.88（卸料计价 × priceMult，buysLog 逐笔带 pm，市
   * 场核对 marketAudit 重算式同步乘 pm）、名义提前期 34 分 + 抖动 16 分（下单时
   * 抽定「承诺提前期」）、延迟概率 0.35（实际提前期 = 承诺 + 24×(0.5~1.5) 分，
   * 到场判定迟到并记台账/日志）、少送概率 0.30（到场时抽定短缺比例 ≤25%，实到
   * 量 = 应到量 ×(1−短缺)，按实到量计价、事件记台账/日志，绝不静默）。
   * 风险口径：断货预警/自动下单的提前期一律取「所选供应商风险提前期」= leadMin
   * + leadJitterMin（甲 18 / 乙 50）——选乙后 ETA 触发线自动加宽 32 分。
   * R22 断供演练与供应商叠加口径：断供期间 orderRawNow 照旧整体冻结（不下单、
   * 在途不倒计时），供应商的延迟/少送只作用于真实发出的订单，两者不冲突、
   * 不互相抵消（演练结束后按所选供应商参数恢复）。
   * 统计口径（探针 supRun）：准时 = 实际提前期 ≤ 承诺提前期 + 1 分；缺斤率 =
   * 1 − Σ实到量/Σ应到量（按完成交付累计）；样本 <5 单时准时率只报计数不下结论。 */
  r35: {
    suppliers: {
      a: { id: "a", name: "甲 · 华源食品原料（标准）", short: "甲", priceMult: 1.00, leadMin: 18, leadJitterMin: 0,  delayProb: 0,    delayExtraMin: 0,  shortProb: 0,    shortMaxFrac: 0 },
      b: { id: "b", name: "乙 · 恒通贸易（低价）",     short: "乙", priceMult: 0.88, leadMin: 34, leadJitterMin: 16, delayProb: 0.35, delayExtraMin: 24, shortProb: 0.30, shortMaxFrac: 0.25 }
    },
    defaultSupplier: "a",
    onTimeTolMin: 1,                 /* 准时判定容差（仿真分钟）：实际提前期 ≤ 承诺 + 此值记准时 */
    statsMinSample: 5                /* 供应商实测统计的最小样本（单）：低于此数只报计数、准时率标「样本不足」 */
  },
  /* ================= R37 · 灭菌排队可视化 + 第二灭菌链 =================
   * ster2 第二灭菌链投资（与扩容/改造同模式：确认弹窗 → 扣款进当前产品台账 → 施工
   * 走仿真时钟 → 完工事件上线）；建成后灭菌段有两条链、各自独立处理一个批次段。
   * priority 排队优先规则：默认先到先服务（FCFS）；当某产品对应的灌装线已等料、
   * 或其无菌分区预计断供 ≤ starveEtaMin 分钟时，该产品批次可越过队首上链——每次
   * 插队必须写日志 + 记入 STER37.jumps 结构化留痕，不许静默插队。
   * eta 口径：某线预计断供 = 该产品无菌分区余量 ÷ 该线当前灌装速率（满速口径；
   * 线停/换型/故障时不外推、如实标「未在消耗」）。 */
  r37: {
    ster2: { costYuan: 95000, buildMinutes: 300 },
    priority: { starveEtaMin: 12 },
    doneSegKeep: 12                  /* 已完成批次段留痕条数（队列卡/探针回看用） */
  },
  /* ================= R38 · 排产建议（只建议：订单临期 × 无菌水位 × 灭菌队列） =================
   * 建议打分全在这里（改权重先改这里）：urgency 按剩余交期在 urgentWindowMin 内
   * 线性加急、逾期拉满 ×1.25；demand 按订单缺口 / needScaleBottles 归一；stay/switch
   * 是「无理由不动线」的惯性与换型代价；covered = 另一条线已在产该产品（逾期单除外）；
   * thin/noSupply = 无菌分区现存不足/为空的罚分。硬拦截（不进打分）：某产品无菌
   * 现存 + 灭菌在途 = 0 且灭菌排队段数 ≥ queueLongSegs —— 切过去也只能等料，绝不建议。
   * 采纳只预置该线选品（SCHED38.preset），不自动换型、不自动下单。 */
  r38: {
    sched: {
      urgentWindowMin: 240,     /* 临期窗口（仿真分钟）：剩余交期在此内按比例加急 */
      supplyOkBottles: 1500,    /* 无菌分区现存 ≥ 此值 = 有料可立即灌装 */
      queueLongSegs: 3,         /* 灭菌排队段数 ≥ 此值 = 队列长（与无菌为空叠加成硬拦截） */
      needScaleBottles: 20000,  /* 订单缺口打分归一量（瓶） */
      wUrgency: 100, wDemand: 40, wStay: 30, wSwitch: 25, wCovered: 20, wThin: 45, wNoSupply: 200
    }
  },
  /* ================= R42 · 真实感对表（一）：卫生三区 / 地面划线 / 管道介质标识 / Andon 三色塔灯 =================
   * 依据：同轮调研报告《真实工厂与优秀 3D 案例参考》（2026-10-23，源：GB 12695-2016 / GB 14881-2013 /
   * GB 7231-2003（内容已并入 GB 2894-2025）/ 洁净行业惯例 / OSHA 划线解读 / Krones·PepsiCo·图扑案例）。
   * 口径标注：三区划分与压差梯度 = 规范分区原则 + 许可审查惯例（灌装间 ISO 7 背景 / +10 Pa、准清洁 +5 Pa）；
   * 划线线宽 100 mm 与人行净宽 1.2–1.5 m = 中国工厂 5S 惯例值（非国标强制）；管道色 Hex = 报告给出的
   * Three.js 近似渲染值（国标只给色名/色号，不当规范值引用）。实现全在 buildRealism42 + 地面贴图分区，
   * 读数口 window.__r42()、探针 window.__r42Probe、回归包 window.__r42Check()。 */
  r42: {
    zones: {   /* rect = [x0, z0, x1, z1] 世界坐标，边界对齐既有功能分区（罐区垫/杀菌链垫/产线带） */
      clean:   { color: "#c9d6c4", band: "#2fbf8f", rect: [-14, -27, 24, 27],  label: "清洁作业区 · 灌装/封盖" },
      quasi:   { color: "#87977f", band: "#7fb069", rect: [-74, -44, 46, 34],  label: "准清洁区 · 调配/UHT/无菌罐" },
      quasiCip:{ rect: [-42, -58, -8, -44] },                                   /* CIP 站（清洗液侧）同属准清洁区 */
      general: { color: "#969e97", label: "一般作业区 · 包装/仓储/月台" }        /* = 地面水泥基底色 */
    },
    markings: { defaultOn: true,           /* 大屏模式默认开（= 默认值），抽屉可显隐 */
      lineW: 0.1,                          /* 主车道黄边线宽 100 mm（1:1 米制） */
      walkW: 1.4,                          /* 人行绿道净宽（惯例区间 1.2–1.5 m） */
      yellow: 0xF5C518, walkGreen: 0x2E9E5B, white: 0xF2F2F2, red: 0xD32F2F, black: 0x23272b, corridor: 0x9fb6bd },
    pipes: { steam: 0xE60012, air: 0xB5B5B5, water: 0x00A651, gas: 0xFFD200,  /* GB 7231：蒸汽大红/空气淡灰/水艳绿/气体中黄 */
             cip: 0x7D3C98,               /* 酸/碱 = 紫 */
             ringLen: 0.22,               /* 色环长（规范 150 mm，略放大保可读） */
             hazardLen: 0.5 },            /* 浓酸碱危险带：黄带 + 两侧黑环 */
    cleanroom: { x0: -2, x1: 22, halfD: 5.2, h: 5.6, doorX0: -3.2, doorX1: -0.2 },  /* 灌装 Bloc 玻璃罩（每线，x 覆盖灌装+封盖、南墙留人员气锁门洞） */
    corridor: { x0: -4, x1: 24, z0: 25.6, z1: 28.0 },                              /* 2 号线洁净间外侧参观走廊（宽 2.4 m） */
    andon: { segH: 0.34, segW: 0.36, poleH: 2.7,                                  /* 塔灯：emissive 小几何批量合并、零点光源 */
             on:  { r: 0xff2213, y: 0xffc400, g: 0x00c853 },
             off: { r: 0x38120d, y: 0x38300e, g: 0x10301c }, pole: 0x23272b }
  },
  /* ================= R43 · 真实感对表（二）：人员净化动线 / 工人分区 PPE / CIP 四罐对表 =================
   * 依据：同轮调研报告（2026-10-23，源：GB 14881-2013 人员净化与分区着装条款 / 食品人员净化操作
   * 规范实例 / CIP 厂商标准配置）。口径标注：净化动线序列（更衣→洗手消毒→风淋）与「穿与区域清洁
   * 程度相匹配的工作服」为规范硬原则；风淋 ≥30 s、洗手池数量、CIP 罐容 500–4,000 L 为行业惯例值。
   * 实现全在 buildRealism43 + makeWorker 的 ppe 参数，读数口 window.__r43()、探针 window.__r43Probe、
   * 回归包 window.__r43Check()。净化间为纯视觉隔断：不登记障碍、不改任何人员/车辆既有路线。 */
  r43: {
    suite: { x0: -13.5, x1: -5.5, z0: 27, z1: 43, wallH: 2.7,          /* 净化间群：南接人行道、北出风淋接洁净间气锁门 */
             rooms: ["一更 · 换鞋更衣", "二更 · 洁净服", "洗手消毒", "风淋室 · 双门互锁"] },
    ppe: { hairnet: 0xd7e6f5,                                          /* 发网帽色（浅蓝白，贴合扁帽替代安全盔） */
           clean:  { vest: 0xf5f2e8, suit: true,  mask: true  },       /* 清洁区：白连体服 + 发网 + 口罩 */
           quasi:  { vest: 0x5b8dd9, suit: false, mask: false } },     /* 准清洁区：蓝工装 + 发网 */
    cip: { concX: [-36, -33], concZ: -44.6, valves: 6,                  /* 浓酸/浓碱配制小罐位 + 阀阵阀门数 */
           tankPlates: ["酸罐", "碱罐", "热水罐", "回收水罐"],          /* 标准四罐（与 buildCipStation 罐位同序） */
           /* CIP 程序阶段（报告 1.4 标准时序）：按 cipLeft 占总时长比例派生，阶段色脉冲挂此表——
            * 预冲洗（水绿）→ 碱洗（紫）→ 中间水冲（水绿）→ 酸洗（浅紫）→ 终冲洗（水蓝）→ 热水消毒（红） */
           phases: [ { to: 1.00, id: "pre",    name: "预冲洗 · 常温水", color: 0x00A651 },
                     { to: 0.88, id: "alkali", name: "碱洗 1–2% NaOH · 60–80℃", color: 0x7D3C98 },
                     { to: 0.55, id: "mid",    name: "中间水冲", color: 0x00A651 },
                     { to: 0.45, id: "acid",   name: "酸洗 · 60–80℃", color: 0xb07cc6 },
                     { to: 0.25, id: "final",  name: "终冲洗 · 纯水至中性", color: 0x38bdf8 },
                     { to: 0.12, id: "hot",    name: "热水消毒 >90℃", color: 0xE60012 },
                     { to: 0.00, id: "hot",    name: "热水消毒 >90℃", color: 0xE60012 } ] },
    ppeZones: {   /* B 项动态换装（巡逻人员按当前所在区即时换色，简化说明见 R43 文档节） */
      clean:   { vest: 0xe8f1f2, leg: 0xe8f1f2, head: "hairnet", mask: true  },   /* 清洁区：连体洁净服浅色 + 发网 + 口罩 */
      quasi:   { vest: 0xf5f2e8, leg: 0xd8dee2, head: "hairnet", mask: false },   /* 准清洁区：白工装 + 发网 */
      general: { vest: 0x3f6fb5, leg: 0x2e3a42, head: "helmet",  mask: false }    /* 一般区：蓝工装 + 安全盔 */
    },
    util: { dryerX: [-55.8, -54.2], dryerZ: -47, coolRoofY: 9.35, coolX: [70, 82, 94], coolZ: -56, roShellRows: 3 },  /* D 动力站辨识件 */
    tags: { states: ["运行中", "已清洁", "待清洗"] }                     /* E 状态挂牌三态（纹理预生成、按真实状态切换） */
  },
  r44: {
  light: {
  panelY: 11.6, cleanPanel: 0xeaf3fb, cleanGlow: 0xf4faff, warmPanel: 0xffc98a, warmGlow: 0xffe3b0, cleanTint: 0xdcebf5,
  cleanPanelPos: [[-6,-13],[6,-13],[18,-13],[-6,13],[6,13],[18,13]],
  warmBayPos: [[100,-20],[100,10],[100,40],[62,0]],
  stainlessRough: 0.16, epoxyRough: 0.42 },
  link: { pulseSec: 2.4, pulseColor: 0x2fbf8f, camDur: 1.35 },
  areas: {
  workshop: { label: '生产车间（罐区/调配/UHT/灌装/包装）', rect: [-118,-58,66,44] },
  finishedWh: { label: '成品库（货架区+下线暂存）', rect: [66,-34,134,34] },
  rawWh: { label: '原辅料库（原料罐区+卸料）', rect: [-150,-30,-118,30] },
  power: { label: '动力站（水处理/空压/锅炉/冷库北带）', rect: [-118,-58,110,-44] },
  target: { workshop: 10, finishedWh: 4, rawWh: 1.5, power: 0.8 } }
  },
  /* ================= R45 · 细节互动与探针治理 =================
   * 口径（详见交接文档 R45 节）：doors = 调研报告 2.2 第 10 条「可开合件」与案例 2/6 的
   * 交互分水岭（铰链门扇点选/联动开合、风淋双门互锁演示、传递窗）；navDet = B 项探针
   * 确定性治理（种子 RNG 只包裹 navGate 探针场景的同步执行窗，模拟本体随机行为零改动）；
   * draw = C 项余量回收目标（图集化合并牌面，不删任何内容）。 */
  r45: {
    doors: { swingSec: 1.15,          /* 门扇全程开合时长（真实秒，呈现层缓动） */
             openAngle: 1.85,          /* 洁净间门扇开启角（rad，≈106°，向罩内开启） */
             passboxAngle: 1.65,       /* 传递窗门开启角（rad，向走廊侧开启） */
             airlockSlideSec: 0.9,     /* 风淋门扇滑动全程时长 */
             airlockHoldSec: 0.8,      /* 互锁演示进/出停留 */
             airlockBlowSec: 1.6,      /* 互锁演示吹淋段（双门锁闭）时长 */
             passbox: { x: 14, w: 1.3, h: 1.05, sillY: 1.12, depth: 0.62 } },  /* 传递窗：2 号线洁净间南墙 · 参观走廊侧 */
    navDet: { seed: 45045, gateRuns: 5 },   /* B：navGate 确定性种子与连跑次数（判定口径不变） */
    draw: { idleTarget: 620, workTarget: 800 }   /* C：待机回收目标 / 作业守线（与 CONFIG.r28.workTarget 同值） */
  },
  /* ================= R46 · 功能间补完 + 陈旧崩溃清剿 =================
   * lab = QA 实验室补完（微生物室 annex / 留样格柜 / 理化台水槽，挨既有 buildQcLab 落位）；
   * co2 = 气瓶间（黄肩钢瓶成排 + 防倒链 + 汇流排接 R42 中黄支管，阀位灯与碳酸产品在产弱联动）；
   * dock = 月台门封/挡鼠板（60 cm · 防鼠细节）/叉车充电区；drains = 湿区地沟盖板线。
   * A 项 completeLine4 清剿口径见 STALE46 登记表（源码 R46 节）。全部参数只改这里。 */
  r46: {
    lab: { annexX: 54.5, annexZ: -52.5, annexW: 10, annexD: 11, retentionBottles: 24, incubators: 2 },
    co2: { cageX: 16, cageZ: -40, bottles: 8, shoulder: 0xFFD200, body: 0x3a4149 },
    dock: { ratBoardH: 0.6, chargeCabinets: 4, chargeX: 148.2, chargeZ: [-9, -5, -1, 3] },
    drains: { strips: [[-42, -44.5, -12, -44.5], [-50, 16.5, 25, 16.5]] }
  },
  /* ================= R47 · 厂区外围与能源 =================
   * pv = 屋面光伏：装机 capacityKw = panels × perPanelKw（288 kWp）；发电量为
   * 「装机 × 日照曲线（sunrise–sunset 正弦）× derate 保守系数」按仿真分钟积分的
   * 估算值（非实测），自用抵减外购电、碳排按净外购电量计（三行对账见 esgFromDelta）。
   * gate = 厂门综合体：南厂界 z=fenceZ，原料门（罐车道 x=tankerGateX）与成品门
   * （卡车道 x=truckGateX）分设（报告 1.1 生料入口与成品出口分设）；道闸挂既有车辆
   * 状态（RAW.tanker 位置 / D.truck.rstate），不改任何车辆路线。
   * fire = 消防点：红色安全色口径（GB 2894 红=禁止/防火）进图例数据源。 */
  r47: {
    pv: { panels: 60, perPanelKw: 4.8, capacityKw: 288, derate: 0.8, sunrise: 6, sunset: 18,
          panelColor: 0x1d3a6e, frameColor: 0x9aa4ab, combiner: 2 },
    gate: { fenceZ: 110, fenceX: 176, fenceNorthZ: -110, tankerGateX: -172, truckGateX: 8, gateHalfW: 5.5,
            guardX: -158, guardZ: 100, scaleX: -172, scaleZ: 88, scaleLen: 14,
            parkX: 143, parkZ: 94, parkBays: 10, parkCars: 6, trees: 14,
            barrierOpen: 1.35, barrierSpeed: 1.7 },
    fire: { color: 0xd32f2f, hydrantPos: [[-100, -57.4], [30, -57.4], [-40, 57.4], [110, 57.4], [149.4, -20], [-149.4, 10]],
            extPos: [[-16, -43.4], [20, -43.4], [52, 51.4], [80, 19.4], [-60, -43.4]], sandPos: [26, -49.6] }
  },
  /* ================= R48 · 数字孪生：情景推演 + 昼夜节律 =================
   * whatif = 情景推演（对标调研报告案例 1 PepsiCo×Siemens 孪生 what-if）：纯读当前台账
   * 基线、用模拟自身公式（nominalCapPerMin 名义瓶颈产能 / dueOffsetMin 交期核定 /
   * CONFIG.r12.penaltyPerMinute 罚金 / satArrivalInterval+satSizeFactor 到达期望 /
   * CONFIG.r35 乙供应商提前期 / marketUnitPrice 原料现价）向前推演 horizonMin 一个
   * 生产日；推演零副作用（不写任何台账/状态），输出逐项标注假设来源、明示非实测。
   * daynight = 昼夜光照节律：与 R47 光伏曲线 pvDaylightFactor47 同源（正午满发=昼间
   * 峰值、夜间发电 0=夜间氛围），只调既有 3 盏基础光源与既有材质参数，零新增光源。 */
  r48: {
    whatif: { horizonMin: 1440,                       /* 推演周期：一个生产日（仿真分钟） */
              demandMultMin: 0.7, demandMultMax: 1.5, /* 需求倍率范围（乘到达率期望） */
              rawFluctMin: -0.20, rawFluctMax: 0.30,  /* 原料价波动范围（乘原料单价） */
              supDelayMaxMin: 30,                     /* 乙供应商延迟加码上限（分钟） */
              defMult: 1.0, defFluct: 0, defDelay: 0 },
    daynight: { duskWarm: 0xff9448,                   /* 黄昏暖调目标色（日光 lerp 目标） */
                warmBand: 0.45,                       /* 暖调带：日光因子 < 此值且 >0 时按比例染暖 */
                warmLerp: 0.6,                        /* 暖调最大混合比 */
                lampBoost: 0.40 }                     /* 夜间灯面相对醒目：灯面色倍增上限（×(1+此值×夜混)） */
  },
  /* ---- R49 打包轮参数（班次交接记录 + 审计包清单刷新，改这里） ----
   * handover = 交接班记录：换班时刻（R13 班制：白班 08:00 / 夜班 20:00 交界）由 step
   * 的跨界判定点调用 handoverMake49 生成结构化记录，内容全部取自交接当时真实状态
   * （未结故障/维修、BP 在制批次与阶段、双线产品与无菌罐水位、临期/已迟订单、
   * 待执行 CIP、原料告警）——生成只读、零副作用；keepMax = 交接节保留条数（倒序可查，
   * 超出移出最老一条，存档往返同口径）；接班确认只在最新记录上记 ackedMin，不阻塞
   * 任何生产判定。订单临期阈值沿用 CONFIG.r12.dueWarnMinutes（60 分，与订单卡同口径），
   * 不在此另立第二套。 */
  r49: {
    handover: { keepMax: 30 }
  },
  /* ================= R50 · 水平衡台账 + 月度经营目标 + 出库链速标准窗 =================
   * water = 水平衡分项分摊口径（与 R47 光伏三行同构：总表 S.waterM3 为唯一总量，
   * 分项全部挂既有真实事件源——CIP 用水 = chargeUtilities 在 CIP/换产事件点的实入账水量
   * （ESG.cipM3 精确累计）；锅炉补水 = 蒸汽台账 S.steamKg × boilerMakeupPerSteamKg 分摊；
   * 冷却塔补水 = 制冷运行分钟 ESG.coldMin（stepR2 冷库启停同点累计）× coolMakeupPerColdMin
   * 分摊；生活与清洗 = 仿真时长 ESG.elMin × domesticPerHour 分摊；损耗 = 总进水 × lossRate；
   * 产品配料/工艺水 = 余量（avail − 其余四项），构造上恒等：总进水 ≡ Σ分项 + 损耗。
   * 废水沿 R26 既有口径（CIP+换产清洗水 × wasteFactor 0.95），与 CIP 分项交叉核对差应为 0。
   * 分摊系数为建模口径（非实测分表），图例与交接文档均明示。
   * targets = 月度经营目标（只显示与建议，永不自动改任何生产参数）：monthDays 为月
   * 周期天数；finished/revenue 为累计型目标（达成率 = 当月累计 ÷ 目标；月底预计 =
   * 累计 ÷ 已过天数 × monthDays，已过天数 = 归档天数 + 当日已过比例）；lateRateMax /
   * unitEnergyMax 为上限型目标（当前值 ≤ 上限为达标，预计 = 当前口径持平外推）。
   * unitEnergy = 综合能耗当量（kWh/千瓶）=（电 kWh + 蒸汽 kg × steamKwhEq）÷ 产量 × 1000，
   * steamKwhEq = 蒸汽热值折电当量（建模系数）。迟交率 = 迟交单 ÷ 已结算单（结算事件点
   * ORD50 计数，与 SAT/MIXSTAT 同一事件点 satOnOrderSettled）。
   * shipStd = 出库链速标准窗（定案口径）：shipRun(simHours=3, speed=1)，与 R47/R48 交
   * 付口径一致；R49 的 shipRun(3,2) 读数 1.41 为 2× 窗口峰值、与标准窗不可直接比。 */
  r50: {
    water: { lossRate: 0.02, boilerMakeupPerSteamKg: 0.00115, coolMakeupPerColdMin: 0.004, domesticPerHour: 0.06 },
    targets: { monthDays: 30, finished: 3600000, revenue: 10000000, lateRateMax: 0.15, unitEnergyMax: 68, steamKwhEq: 0.74 },
    shipStd: { simHours: 3, speed: 1, passPerMin: 1.75 }
  },
  /* ================= R51 · 探针治理与源码瘦身 =================
   * recallVerdict = recallRun 拆旗定案号（R51-A）：实质旗为收口判据、采样旗
   * （stillMarkedOk，在途托伪影）单列读数。slim = 源码瘦身口径：基线字节 =
   * R50 定版源码（v48），只删有不可达证据的守卫后旧体，逐项登记 SLIM51。
   * vis = R50 新节视觉补证口径（自有无头路线开抽屉截两节核验，结论入 VIS51）。 */
  r51: {
    recallVerdict: "R51-A",
    slim: { baselineBytes: 1789489 },
    vis: { sections: ["wbTotal50", "mtFin50"] }
  },
  /* ================= R52 · 双线 OEE 设备综合效率 + ecoCarbonRun 定案 =================
   * weekDays = 近 7 日窗口天数（当日 + 日报归档最近 6 天，OEE52 子账随 archiveDay
   * 落账、三率由分子分母汇算现算）。faultInjectMin = oeeRun 探针经 applyFaultStart
   * 注入的已知时长（备件/排班系数口径与生产同源，期望停机由探针按同式折算）。
   * ecoVerdict = ecoCarbonRun 定案号（R52-B）：R51 挂账的 ok=false 定案为探针方法
   * 三处陈旧——① 未固定倍速（环境 4× 残留时 on 段产量 52 瓶、单瓶口径爆炸）；
   * ② 碳口径停留在 R26 毛电量，R47 起现行口径为净外购（扣光伏自用）；③ 两段
   * 窗口未对齐生产相位（冷启 1× 复跑 on 段 13.09 瓶 = 上游产苏打、双线等料，
   * 与 R51 记录同值、与 ECO 无关）。探针已更新（固定 1× + 净口径判定 + 毛口径
   * 对照列 + 段前对齐上游产品并确认在产），ESG 本体未动、carbonAudit 差仍 0。 */
  r52: {
    weekDays: 7,
    faultInjectMin: 30,
    ecoVerdict: "R52-B"
  },
  /* ================= R53 · 经营分析深化（班次绩效 + 库位周转） =================
   * shiftKeep/shiftShow = 班次绩效历史保留/展示条数（班次边界沿用 R49：白班 08:00 /
   * 夜班 20:00，SHIFT53 在 step 交接同点以累计量快照做差切分，跨班合计与全日台账
   * 望远镜对齐）；slotTopN = 库位周转滞留 Top 条数；slotZeroMin = 长期零周转阈值
   * （仿真分钟：货位自建账/上次出入库后超过此时长且从未或长期无周转、当前空置时
   * 标零周转——种子占用位不算空置零周转，见 slotTurn53 口径）。 */
  r53: {
    shiftKeep: 12,
    shiftShow: 6,
    slotTopN: 5,
    slotZeroMin: 1440
  },
  /* ================= R54 · 预测维护计划 + 原料覆盖天数预测 =================
   * maintIntervalMin = 保养间隔（仿真分钟，自上次保养完成时刻——或建账时刻——起算，
   * 到期即应保养）；nominalUtil = 健康到期推算的名义负荷率：应保养时点取
   * min(间隔到期, 健康衰减到预警线时刻)，后者 = 现时 + (健康 − warnThreshold) ÷
   * (decayPerMin × (0.35 + nominalUtil))，衰减式与 stepPM 同构（R15 口径）。
   * priHigh/priMid = 建议优先级分数阈值：分数 = (100 − 健康) + 紧迫项（应保养时点
   * 已过 +50、距今 priHorizonMin 内按比例 0~50）。窗口建议 = 下一个谷电段起点
   * （CONFIG.r33.touValleyHours，不另立口径）+ 该线无临期订单（CONFIG.r12.
   * dueWarnMinutes 内无本线产品订单）双条件。采纳只标记 + 记日志（R38 同纪律）。
   * coverWindowMin/coverSampleMin = 覆盖天数滚动口径：消耗在 stepR2 扣罐同点累计
   * COVER54.cum 并按 coverSampleMin 采样成环，日均消耗 = 窗口内消耗 ÷ 窗口天数
   * （窗口 = min(coverWindowMin, 建账以来时长)）；覆盖天数 = 罐存瓶当量 ÷ 日均；
   * 预计断料 = 现时 + 覆盖天数 × 1440；最晚下单 = 断料 − 现行供应商风险提前期
   * supLeadEff35；低于安全线（CONFIG.r13.raw.safetyFrac）标红且与 rawAlertState
   * 同源（不另建告警）。两项均为只读预测/建议、零副作用（探针指纹自证）。 */
  r54: {
    maintIntervalMin: 4320,
    nominalUtil: 0.75,
    priHorizonMin: 1440,
    priHigh: 80,
    priMid: 45,
    coverWindowMin: 2880,
    coverSampleMin: 60,
    coverMinSpanMin: 120
  },
  /* ================= R55 · 需求预测（S&OP） + 单瓶成本构成 =================
   * fcWindowMin = 到达率修正的滚动窗口（仿真分钟，与 R54 覆盖窗口同为 2 天）：
   * 修正系数 = 窗口内实际到达瓶数 ÷ 同窗模型期望瓶数（期望逐日按当日季节因子
   * 积分、满意度取窗口终点值近似）；fcMinSpanMin = 窗口可用跨度下限（不足时
   * 修正 = 1 并标注样本不足，不硬算）；fcCorrLo/fcCorrHi = 修正系数钳制（防小
   * 样本极端值带偏预测）。预测 = 到达模型期望（CONFIG.r18.sat 同式取期望：
   * 间隔 arrivalBaseMin × 满意度间隔因子、规模 [sizeMin,sizeMax] 均值 × 满意度
   * 规模因子）× 目标日季节需求因子（seasonInfo29，间隔与规模各乘一次、瓶数
   * 口径合计 × 需求²）× 修正系数；产品结构按目录均匀混合（模型本式）。
   * ucWeekDays = 单瓶成本近 7 日窗口（当日 + UC55.hist 最近 6 天，与 R52
   * OEE52 weekDays 同口径）。两项均为只读汇算/预测、零副作用（探针指纹自证）。 */
  r55: {
    fcWindowMin: 2880,
    fcMinSpanMin: 120,
    fcCorrLo: 0.5,
    fcCorrHi: 2.0,
    ucWeekDays: 7
  },
  /* ================= R56 · 分级报警管理（ISA-18.2 风格） + 事件时间轴回放 =================
   * shelveMin = 搁置时长（仿真分钟，到期且条件仍在自动回未确认）；keepRecovered
   * = 已恢复留痕保留条数；evKeep = 事件流保留上限；evShowMax = 时间轴展示上限。
   * 分级映射（节内明示）：alerts23 的 bad → 紧急（红）/ warn → 警告（黄）；
   * 派生提示源 → 提示（灰）：灭菌队列 ≥ sterQueueInfoBottles、CIP 距下次
   * ≤ cipDueInfoMin；无菌罐断供风险（lineEta37 ≤ r37 断供阈值）为警告级。
   * 报警只做管理层：确认/搁置只写 ALM56 + 一条日志，不动任何生产状态。 */
  r56: {
    shelveMin: 120,
    keepRecovered: 40,
    evKeep: 600,
    evShowMax: 120,
    sterQueueInfoBottles: 4000,
    cipDueInfoMin: 240
  },
  /* ================= R57 · 今日驾驶舱（聚合不造数） + 导览/任务链补新 =================
   * 驾驶舱八项全部搬运既有源读数、聚合层零重算：当日产量/完成单/迟交单/罚金/
   * 当日利润 = dayrepDelta()（生产日报同源）；双线 OEE = oee52Agg("day") +
   * oee52Rates（R52 节同路）；现金余额 = cashBalance29()（资金节同源）；
   * 未确认紧急数 = almCritUnacked56()（R56 同源）；覆盖天数 = cover54()
   * （R54 同源，单一罐区池口径）；下一日预测 = fc55Forecast()（R55 同源）；
   * 班次/下一交接 = currentShift() + remain（R49 班次表同源）。点格直达源节
   * 走 cmdkFlash32 同路（找 h3 → 开抽屉 → 滚动高亮）。导览扩至 tourStops57
   * 站（CONFIG.r31.tourStops 同步改判据源）；新手任务新增 5 项目标挂既有
   * 事件点（驾驶舱直达 OEE / almAck56 / wi48Render / handoverAck49 /
   * ev56Focus），进度随 tasks30 既有 payload 往返、不新增存档字段。 */
  r57: {
    tourStops57: 24
  },
  /* ================= R58 · 审计包二刷 + 大屏补卡 + 组跑纪律固化 =================
   * auditPackVersion = 审计包清单口径版本（R35 建 v1 / R49 刷 v2 / R58 二刷 v3）；
   * auditNewFiles = R58 纳入包的三份新台账（R53 班次汇算 shifts53 / R55 预测台账
   * forecast55 / R56 报警与事件流 alarms56），关键合计与源台账对账差 = 0 由
   * auditPackVerify35 逐份复核；bigCards58 = 大屏第二行三卡的源函数口径（双线
   * OEE = oee52Agg("day")+oee52Rates、未确认紧急 = almCritUnacked56、明日预测 =
   * fc55Forecast，只搬运不重算，与 R57 驾驶舱同纪律）；probeDiscipline = 组跑
   * 场景探针的独立页执行口径（固化条款原文见验收清单 R58 条与 __r58()）。 */
  r58: {
    auditPackVersion: 3,
    auditNewFiles: ["shifts53.json", "forecast55.json", "alarms56.json"],
    bigCards58: ["oee", "alm", "fc"],
    probeDiscipline: "independent-page"
  },
  /* ================= R59 · 冷启动性能治理 =================
   * idleFlushMs = 首帧后 idle 冲刷懒构建的延时口径（requestIdleCallback 的
   * timeout 与 setTimeout 替身同值）；lazySections59 = 受懒构建门管理的抽屉节
   * 清单（渲染器本体/签名守卫/刷新节奏零改动，门只决定「激活前不构建」）；
   * registryCache59 = 联动注册表共享缓存开关（③ 重复构建合并，见
   * linkRegistry44）；resume59 = 欢迎层续档提示（B 项）开关，检测口径 =
   * 本会话内经导出/导入留存且通过 saveValidate 的 FSIM_SAVE 信封（沿 R10
   * 结论：不冒充跨刷新持久化）。基线（治理前，本轮自有无头路线同口径 3 次
   * 中位）：DCL 1,011 ms / 首帧可交互 11,438 ms / buildScene 自报 2,282 ms。 */
  r59: {
    idleFlushMs: 1200,
    lazySections59: ["legend44", "link44", "area44", "sup35", "recall33", "rawRecall34", "traceChips", "handover49", "water50", "month50", "oee52", "shift53", "slot53", "maint54", "cover54", "fc55", "uc55", "alm56", "ev56", "cockpit57", "traceAudit34", "trend60", "weekly61", "monthly72", "tank73", "sup74", "ord63", "co64", "age65", "bn66", "lu67", "fn68", "ba76", "ot79", "ho82", "hc84", "int88", "pack89", "fefo90"],
    registryCache59: true,
    resume59: true
  },
  /* ================= R60 · KPI 趋势可视化 =================
   * windows = 趋势窗口三档（复用复盘既有窗口口径：近 7 日 / 近 30 日 与
   * 「全部」——复盘的当日档在趋势里对应全部已落账日，趋势只画已落账日、
   * 不含未归档的当日）；series = 五条序列的源台账口径（finished/fine 取
   * DAYREP.history 归档 data、carbon 取同条 data.carbonKg（R47 起净外购
   * 口径、与 ESG 三行同源）、unitCost 取 UC55.hist 当日 cats.total ÷ good
   * （R55 口径）、oee 取 OEE52.hist 当日双线计数汇算后 oee52Rates（R52
   * 口径）——三本 hist 在 archiveDay 同点同序落账、按归档序位对齐）；
   * chartW/chartH = 每图 SVG viewBox（DOM 层绘制、不占 DrawCall）。 */
  r60: {
    windows: [{ key: "d7", label: "近 7 日", days: 7 }, { key: "d30", label: "近 30 日", days: 30 }, { key: "all", label: "全部已落账日", days: 0 }],
    series: ["finished", "fine", "unitCost", "oee", "carbon"],
    chartW: 640, chartH: 118
  },
  /* ================= R61 · 一键经营周报 =================
   * days = 周报窗口（与复盘近 7 天同一口径 = CONFIG.r30.reviewDays7，取日报
   * 归档已落账日汇算）；ucTopN = 单瓶成本构成前三项；dlFormat = 下载选型
   * ——自包含 HTML：周报是分节排版文档，HTML 原样保留分节/来源标注且与
   * 页内版共用同一份分节行文本（数字天然同源同值）、浏览器直开可读可
   * 打印；Markdown 表格在中文金额列对齐与符号转义上易错位，故不选。 */
  r61: {
    days: 7,
    ucTopN: 3,
    dlFormat: "html"
  },
  /* ================= R62 · 场景分级构建 =================
   * enabled = 分级构建总开关（关 = 全同步构建，与 R61 及以前逐字同路）；
   * groupsPerBatch = 首帧后 idle 每批补建的装饰组数；batchIdleTimeoutMs /
   * batchFallbackMs = idle 回调超时与无 idle API 时的定时替身；decorGroups =
   * 装饰级清单（登记顺序即补建顺序，atlas45 恒为末项后处理）；baseline* =
   * R61 独立页口径基线（PERF59 可交互 2,515 ms / DrawCall 待机 619 · 作业
   * 626），settle 后对等断言的对照值，只作对照不参与构建。 */
  r62: {
    enabled: true,
    groupsPerBatch: 2,
    batchIdleTimeoutMs: 600,
    batchFallbackMs: 160,
    decorGroups: ["cool43", "lab46", "co246", "pv47", "park47", "green47", "fire47", "atlas45"],
    baselinePerfInteractiveMs: 2515,
    baselineDrawIdle: 619,
    baselineDrawWork: 626
  },
  /* ================= R63 · 订单结构分析 =================
   * windows = 窗口两档，复用复盘既有定义（当日 / 近 7 日）落到订单台账的
   * simMin 日界上（与 R55 到达台账 FC55 的日界 floor(t/1440) 同界：当日 =
   * 当前生产日、近 7 日 = 当前日 + 此前 6 个生产日）；bucketEdges = 单量
   * 分档档界（瓶，升序）——自动单规模 [16,000, 46,000] × 满意度/促销/爆单/
   * 季节四路因子与手动单上限 120,000 的实际分布落在 <1 万 … ≥5 万六档内；
   * 占比以窗口内到达单数/瓶数为分母（与 R26 产品组合建议的结算口径分工：
   * 本节产品占比为到达口径 = 需求结构，组合建议为结算口径，不混）。 */
  r63: {
    windows: [{ key: "day", label: "当日", days: 1 }, { key: "week", label: "近 7 日", days: 7 }],
    bucketEdges: [10000, 20000, 30000, 40000, 50000]
  },
  /* ================= R64 · 换型成本矩阵（SMED 口径） + 挑战第三季 =================
   * topN = 最贵换型对榜单条数；事件流 CO64.events 在既有换型事件点同点落账
   * （全厂换型 startChangeover 与 CO_STATS 同点、按线换型 startLineCo36 与本线
   * 清线报废同点），字段全取事件点当刻既有量：起止产品 / 模式 / 排空分钟
   * （排空预约 t0 → 触发的实测仿真分钟，立即换型恒 0，与 SMED 同口径）/ 损失
   * 瓶数（清线报废当刻量，与 ledger.rejected 同点同值）/ 换型用水（全厂换型按
   * CONFIG.utilities.changeoverEvent.waterM3 定额、入账在 completeChangeover
   * 与 ESG.coN 同点同额；按线单独换型既有账本不单独计清洗水，记 0 不新造）。
   * 挑战第三季阈值：chalOeeShiftMin = 单班双线 OEE 线（R52 三率、班次结算点
   * 判定）、chalOeeShiftPlanMin = 完整班次的计划分钟下限（防小样本冒领）；
   * chalAlmShifts / chalAlmTimeoutMin = 报警纪律（连续班次数 / 紧急报警未确认
   * 超时阈值，R56 报警账 raisedMin/ackMin/recoveredMin 判定）；chalCoverDaysMin
   * = 生产日结束（日报归档点）原料覆盖天数线（R54 cover54 口径）；
   * chalFcMinSamples / chalFcMapeMax = 预测达标（R55 回测样本下限 / MAPE 上限，
   * 样本不足只显示进度不判负）。判定全挂既有事件/结算点，不新建第二套计数。 */
  r64: {
    topN: 3,
    chalOeeShiftMin: 0.70,
    chalOeeShiftPlanMin: 60,
    chalAlmShifts: 3,
    chalAlmTimeoutMin: 120,
    chalCoverDaysMin: 1.0,
    chalFcMinSamples: 5,
    chalFcMapeMax: 0.40
  },
  /* ================= R65 · 成品库龄分析 =================
   * ageBucketsMin = 库龄分档档界（仿真分钟）：<360 分（6 小时）/ 360–1440
   * （6–24 小时）/ 1440–4320（1–3 天）/ >4320（3 天以上），标签与档界一一
   * 对应（ageBucketLabels 比档界多一段）；库龄 = 当前 S.simMin − SLOTS
   * inAtMin（落位事件点落账、种子托为建账时刻，与 R20 库龄 / R53 滞留
   * 同源同口径），单位为仿真分钟换算（60 分 = 1 小时、1440 分 = 1 天）。
   * topN = 长尾托盘榜条数（与 R53 库位周转滞留 Top 5 同值同源）；
   * turnWindowDays = 分产品周转的出库统计窗口（仿真日），出库托数取
   * SLOT53.events 出库流水在窗口内计数（R65 起事件带 pid 产品字段）。 */
  r65: {
    ageBucketsMin: [360, 1440, 4320],
    ageBucketLabels: ["<6 小时", "6–24 小时", "1–3 天", ">3 天"],
    topN: 5,
    turnWindowDays: 7
  },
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
  r66: {
    segments: ["supply", "blend", "ster", "aseptic", "fill0", "fill1", "pack", "out"],
    segmentLabels: { supply: "原料供应", blend: "调配", ster: "灭菌", aseptic: "无菌缓冲", fill0: "灌装 · 1 号线", fill1: "灌装 · 2 号线", pack: "包装（码垛）", out: "出库" },
    asepticLowFrac: 0.05,
    auditPackVersion: 4,
    auditNewFiles: ["orders.json", "changeover.json", "age.json"]
  },
  /* ================= R67 · 物流设备利用率（沿 R66 忙时账范式） =================
   * 对象 = 室内 AGV 群（D.agvs 4 台）/ 月台叉车群（D.forklifts 2 台：dock 装车 +
   * yard 外场短驳）/ 龙门码垛机（PAL 单台）。忙时账 LU67 在既有事件/步进点同点
   * 累计：AGV/叉车在车辆步进点（updateScene 车辆段，vdt = 车辆时钟仿真秒）按
   * 「步前位置 → 步后位置」实测位移与步后任务/载荷状态增记（忙 = AGV 有在途
   * 任务、叉车位移中或持托作业中；移动 = 本步实测位移 > 0；载荷移动 = 移动且
   * 载荷在车），码垛在 step 内与 bn66Tick66 同点按 palletizerState 增记；任务
   * 计数在既有完成事件点同点落账（AGV = agvFinishTask、叉车装车 = 月台叉车
   * truck 装车兑现点与 WH.outCases 同点、外场短驳 = yard pick 放托点、码垛 =
   * PAL.completed 增量点），事件流 LU67.events 同点追加（上限 evCap 滚动）。
   * 窗口 = 当日（archiveDay 翻页点 lu67ArchiveDay67 与 bn66ArchiveDay66 同点
   * 快照 dayBase + 车辆窗口时长清零；码垛窗口时长复用 BN66.dayElapsed 同钟）。
   * 利用率 = 当日忙时 ÷ 当日窗口时长（仿真分钟），钳 [0,1]；空驶占比 = 空载
   * 移动 ÷ 总移动（空载 + 载荷 = 总移动恒等）。读数时绝不瞬时采样回算忙时。 */
  r67: {
    evCap: 600,
    fleetNames: { agv: "室内 AGV 群", fork: "月台叉车群", pal: "龙门码垛机" }
  },
  /* ================= R68 · 订单履约漏斗 =================
   * 窗口 = 近 7 日（复用既有窗口定义：simMin 日界 floor(t/1440)，当前生产日 +
   * 此前 6 日，与 R55 到达台账 / R63 订单结构同界）。漏斗台账 FN68 在既有订单
   * 事件点同点落账（到达 = satTickArrivals 自动单 / enqueueCurrentOrder 手动单
   * 入队点；排产 = advanceOrderQueue 接单点；完工 = satOnOrderSettled 结算点，
   * 与 ORD50/MIXSTAT/ORD63 同点；撤销 = 队列撤销点只打标）。第四段「已出库」
   * 无逐单实测源（出库走 FIFO 波次、不逐单绑单），读数时以 FIFO 分摊口径纯
   * 派生：SLOT53 出库事件流（每事件 1 托 = CONFIG.whBottlesPerCase 瓶）按时序
   * 分摊给「已完工且未出满」的订单（先完工先分摊），节内明示此口径。
   * 滞留三段 = 等待排产（到达→排产）/ 生产（排产→完工）/ 待出库（完工→出库）。 */
  r68: {
    windowDays: 7,
    recCap: 400,
    stageNames: ["到达", "已排产", "已完工", "已出库"],
    segNames: ["等待排产", "生产", "待出库"]
  },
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
  r69: {
    overtimeHours: [0, 1, 2],
    defOvertimeHours: 0,
    ster2Factor: 1.95,
    ster2SingleMin: 16.0,
    ster2DualMin: 8.2,
    ster2CostYuan: 95000,
    ster2BuildMin: 300
  },
  /* ================= R70 · 预测精度台账（R55 预测的事后对账本） =================
   * 起因：R55 回测精度至今只有冷启动单样本级证据（MAPE 77.4%→28.1% 均为单样本
   * 口径），且回测是「读数时以当日之前数据重演」——证明公式自洽、不能证明当
   * 时真报了这个数。本轮把精度变成随游玩累积的真台账：每个生产日在开工时点
   * （step 内日界判定点、与 FC55 日界同界）把当日预测留存冻结（fc70Capture70
   * 走 fc55ForecastDay 同式、只用当日 00:00 原点之前的数据——fc55SatAt /
   * fc55Corr 的窗口右端 = 原点，构造上不含当日数据，留存后永不改写）；日终
   * （跨日判定点 + archiveDay 翻页点同点）与到达台账 FC55.days 对账落账一行
   * （逐产品预测/实际/误差 + 当日汇总）。
   * rollDays = 滚动精度窗口（已落账日）；tableDays = 逐日精度表展示天数；
   * minSamples = 样本可信下限（N < 此值标注「样本积累中，精度读数仅供
   * 参考」）；rowsCap = 精度行保留上限（滚动，防长会话无界增长）。
   * 公式口径（节内明示）：MAPE = 逐日 |预测−实际| ÷ 实际 的均值；平均偏差
   * bias = Σ(预测−实际) ÷ Σ实际（正 = 系统性高估、负 = 系统性低估，与 R55
   * 回测偏差同式）；实际为 0 的日子跳过并计数披露（skippedZero）。汇算纯
   * 只读、零副作用（探针指纹自证）；落账只在跨日/archiveDay 两个既有日结
   * 点发生。计时走仿真分钟/日界（时间基准总表第 68 项）。 */
  r70: {
    rollDays: 7,
    tableDays: 10,
    minSamples: 5,
    rowsCap: 120
  },
  /* R71 预测校准建议口径（详见交接文档 R71 节）：在 R70 精度台账「测得准」
   * 之上做「校得动」——把滚动偏差变成一条可执行的校准建议，闭合预测
   * PDCA。顾问式：只建议、绝不自动改动 R55 预测函数（fc55Forecast /
   * fc55ForecastDay）的任何输出，建议是否采纳由人决定。
   * winDays = 校准窗口（最近的已落账日数，与 r70.rollDays 同值同窗）；
   * minSamples = 给系数的样本下限（与 r70.minSamples 同值）：窗口内已落账
   * 日数 N < 此值只显「样本不足，暂不给校准建议」、不给系数；
   * coefLo / coefHi = 建议系数钳制区间 [0.5, 2.0]——沿用 R55 修正系数
   * （fcCorrLo / fcCorrHi）的钳制传统同值同界：修正类系数一律不许出此带，
   * 防小样本极端比值把预测带飞；biasTol = 偏差容差 0.05：窗口 |bias| <
   * 5% 时判「偏差在容差内，无需校准」（5% 以下的系统性偏差与单日随机波
   * 动同量级，硬校准只拟合噪声；方向标定仍沿 R70 的 ±2% 口径、两者分工
   * 在节内明示）。建议系数 = 窗口内有效行（实际 > 0、与 R70 统计同口径）
   * Σ实际 ÷ Σ预测（总量比，非逐日比均值——与 bias 的 Σ 口径同源），钳制
   * 后套回同窗有效行逐日重算校准后 MAPE / bias 作样本内回测对照，节内
   * 明文标注「样本内回测，效果待新样本验证」、禁止当作未来精度承诺。
   * 全部汇算只读 FCA70.rows 既有落账行、不新采数据、无新落账、无存档新
   * 字段（校准是台账的纯派生读数）；计时无新增（时间基准总表第 69 项）。 */
  r71: {
    winDays: 7,
    minSamples: 5,
    coefLo: 0.5,
    coefHi: 2.0,
    biasTol: 0.05
  },
  /* ================= R72 · 月度经营评审（R61 周报的月度姊妹篇） =================
   * 月界定义（模拟日历口径）：生产日序号 dayIdx = floor(simMin / 1440)（第 1
   * 个生产日 dayIdx = 0）；每 daysPerMonth = 30 个生产日为一个自然月——与
   * CONFIG.r50.targets.monthDays 同值同界（断言链把关两值相等）；第 N 月
   * （N 从 1 起）覆盖 dayIdx ∈ [(N−1)×30, N×30−1]。归档条目按归档时点的
   * 生产日归属月份：archiveDay 自 R72 起落 dayIdx 字段；R72 之前的旧归档
   * 无此字段，按归档序位推定（第 i 条（最新为 0）= 当前生产日 −1 −i，与
   * 全厂各日账的序位对齐口径一致）。目标达成节直读 monthAgg50()（R50 同
   * 一汇算、只搬运不重算）；分节汇编沿 R61 周报九节的同一源函数在月窗口
   * 重算（OEE/单瓶成本按归档序位与 DAYREP 对齐的 OEE52/UC55 日账汇算）；
   * 环比 = 本月与上一自然月同节读数之比（momPct31 同式，上月无已落账日
   * 时如实「首月无环比」）；未满月投影 = 月累计 ÷ 本月已过天数（已归档日
   * 数 + 当日已过比例，与 monthAgg50 的 daysElapsed 同式）× daysPerMonth，
   * 标注投影口径、非实测。ucTopN / dlFormat 与 R61 同值同选型（自包含
   * HTML、页内版与下载版共用同一份分节行文本）。汇编纯只读零副作用。 */
  r72: {
    daysPerMonth: 30,
    ucTopN: 3,
    dlFormat: "html"
  },
  /* ================= R73 · 罐组运营分析（TK73 罐级运营台账） =================
   * 起因：罐群此前只有液位与分区总量（R36 罐级模型），答不出「每台罐周转
   * 快不快、料在罐里停多久、多久没洗、罐容利用率多少」——真实工厂的罐组
   * 运营正是按罐记周转/驻留/清洗/利用率的。数据全取既有事件点同点落账、
   * 不新建第二套账（沿 R63 结算台账 / R66 忙时账 / R68 漏斗先例）：
   * 注/排事件在罐级唯一突变点 asepticAdd36 内按罐记录（注满 = qty 升至
   * 罐容 cap、排空 = qty 降至 0、注料开始 = qty 由 0 升起）；罐级 CIP =
   * 排空罐被异产品认领时的净罐事件（与 asepticAdd36 认领日志同点同源）；
   * 灭菌链 CIP / 换产清洗在 ESG.cipN / ESG.coN 的既有落账点同点记
   * stationEv（窗口计数与 ESG 全程累计并列展示、口径不混）；调配罐组
   * 代表罐（主调配罐）的开批/出料在 advanceBlendBatch 出料完成点同点
   * 配对（与 traceOnDischarge 同点）、换产重置在 resetBlendBatch 同点收口
   * （中断批次不算周转）；产品驻留直读批次谱系 TRACE 既有时间戳（入罐 =
   * dischargeMin 调配出料完成/灭菌接收、出罐完成 = fillEnd），不新采。
   * windowDays = 统计窗口（近 7 日，simMin 日界 floor(t/1440)：当前生产
   * 日 + 此前 6 日，与 R55/R63/R68 同界）；dwellWarnMin = 驻留运营参考线
   * （仿真分钟，720 = 12 仿真小时）——只是运营参考线、非质量判定：超线
   * 只计数提示、不触发任何质量/召回动作；evCap = 单罐事件流保留上限
   * （滚动，另保留窗口左界前最近一条作占用积分边界）；fullEps = 注满/
   * 排空判定的量差容差（瓶当量）。利用率 = 非空区间（建账种子态 + on/off
   * 事件流）与窗口交集 ÷ 窗口有效时长——事件积分、非瞬时采样（沿 R66
   * 铁律）；窗口左端 = max(窗口日界, 建账时刻)，开局窗口未满 7 日时分母
   * 按实际已积累时长计、节内明示。周转 = 窗口内发生排空、且此前（窗口内
   * 事件或建账种子）曾注满的完整注满→排空循环（按排空落窗计数）。
   * 汇算 tk73Agg 纯只读零副作用（探针指纹自证）；存档新增 tk73 字段往返
   * （旧档无此字段时以恢复后罐态重新建账积累）；重置随 tanksReset36 同点
   * 重建种子。计时走仿真分钟（时间基准总表第 71 项）。 */
  r73: {
    windowDays: 7,
    dwellWarnMin: 720,
    evCap: 800,
    fullEps: 0.01,
    occFrac: 0.01   /* R73：占用迟滞带 = 罐容 ×1%（60 瓶 @6000）——双线以每步小量拉料、灭菌以每步小量入罐，液位在 0 界附近每步抖动跨零（实测 495 仿真分钟跨零 2647 次），裸跨零计数无运营含义；占用 = qty 升至 occFrac×cap 记占用、降至 fullEps 记排空（工业历史库死区/摆动门压缩同理，节内明示）。注满/排空/周转/CIP 定义不变，利用率按迟滞占用段积分 */
  },
  /* ================= R74 · 供应商绩效记分卡（SUP74） =================
   * 起因：R35 双供应商只有参数设定与全程累计的实测滚动统计（供应商台账
   * 节），答不出「近 30 日两家各交了多少、谁更准时、谁的价差是真便宜」——
   * 真实工厂的供应商绩效记分卡正是按窗口、按供应商逐笔交付汇算的。
   * 数据全取既有采购事件流 MARKET.buysLog（卸料完成计价点逐笔落账：
   * supplier / planQty 订购量 / qty 到货量 / leadPromised 承诺交期 /
   * leadActual 实际交期 / spent 成交额 / base·idx·pm 计价三元组 / t 交
   * 付落账时刻），读数时纯派生、不新建第二套账。下单时刻 ordMin 自本轮
   * 起在下单事件点 orderRawNow 同点增记（RAW.ordMin → 完成点落 buysLog
   * 同笔），R74 前旧笔无此字段为 null、明细尾如实标「未记」不回溯编造。
   * windowDays = 近 30 日窗口（按交付落账时刻 t 以 simMin 日界入窗：当
   * 前生产日 + 此前 29 日，与 R55/R63 同界）；另一档为全部已落账。
   * 准时判定 = leadActual ≤ leadPromised + CONFIG.r35.onTimeTolMin（与
   * R35 台账 / buysLog.onTime 同判，节内明示）；shortEps = 短装判定阈
   * （到货量 < 订购量 ×(1 − shortEps) 记短装，与 R35 少送事件 0.005 同
   * 值同源）；minSample = 比率类指标最小样本（与 CONFIG.r35.statsMin-
   * Sample 同值同纪律：不足只报计数、标「样本不足」）；tailN = 履约事
   * 件明细尾笔数。均价对照与 marketAudit 同口径（市场对照价 = Σ(到货
   * 量 × base × idx) ÷ Σ到货量，不含供应商倍率 pm）。汇算 sup74Agg 纯
   * 只读零副作用；存档零新增字段（buysLog 随 MARKET 整体往返、ordMin
   * 随笔保留）。计时走仿真分钟（时间基准总表第 72 项）。 */
  r74: {
    windowDays: 30,
    tailN: 10,
    minSample: 5,
    shortEps: 0.005
  },
  /* ================= R75 · 挑战第四季（CHAL75，挂 R50–R74 新系统） =================
   * 四条全挂既有台账与既有结算点判定、不新建第二套计数（沿 R64 第三季先例）：
   * monthNeed = 月度达标所需达成项数（R50 四项目标中至少两项达成率 ≥100%；
   * 达成率口径：产量/收入 = 实际 ÷ 目标，迟交率/单瓶能耗为上限型指标、达成率
   * = 上限 ÷ 实际，与 R50 目标节 lateOk/energyOk 同判）；月份口径沿 R72（每
   * 30 个生产日一自然月、与 r50.targets.monthDays / r72.daysPerMonth 同值），
   * 只对已结束月份在月末结算判定、进行中月份只显进度。
   * supWinDays/supMinSample = 供应商纪律窗口与最小样本（与 r74.windowDays /
   * r74.minSample 同值同界，窗口汇算直读 sup74Agg("d30") 甲乙合计口径）；
   * supOnTimeMin / supShortMax = 准时率下限 / 短装率上限（比率口径，判定沿
   * R74 记分卡逐笔口径：准时 = 实际交期 ≤ 承诺 + r35.onTimeTolMin、短装 =
   * 到货 < 订购 ×(1 − r74.shortEps)）；样本不足只显进度不判负（沿 R74 纪律）。
   * tankWeekDays = 罐组卫生生产周长度（7 个生产日，与 r73.windowDays 同值；
   * 生产周 = dayIdx 按 7 日分段 [w×7, w×7+6]，每台无菌罐在周内至少 1 次罐级
   * CIP，直读 TK73.tankEv 的 cip 事件、与 R73 分罐清洗台账同源）。
   * fcWinDays / fcMinSamples = 预测进步滚动窗口与样本下限（与 r70.rollDays /
   * r70.minSamples 同值同界）；fcDropPts = 进步门槛（百分点，比率值 0.20）：
   * 滚动窗口 MAPE 首次达到 N ≥ fcMinSamples 的窗口为基线窗口（其 MAPE 与
   * 落账日留存在 CHAL75.fcBase、卡面明示、随存档往返），其后任一窗口 MAPE
   * ≤ 基线 − fcDropPts 即达标。MAPE 沿 R70 fca70Stats70 同式。 */
  r75: {
    monthNeed: 2,
    supWinDays: 30,
    supMinSample: 5,
    supOnTimeMin: 0.90,
    supShortMax: 0.10,
    tankWeekDays: 7,
    fcWinDays: 7,
    fcMinSamples: 5,
    fcDropPts: 0.20
  },
  /* ================= R76 · 批次全生命周期档案 + 审计包四刷 =================
   * archive 落点 = 数据抽屉「批次追溯」区内、谱系卡之后（追溯区，交接文档
   * R76 节注明）：ba76Archive(key) 对单个批次只读汇算其全生命周期——调配
   * 段（开批 bornMin / 出料 dischargeMin 为 TRACE 谱系落账；八段序列与各段
   * 标称时长取 CONFIG.blendProcess 工艺定版，各段起止时刻谱系未落账、如
   * 实标「无落账」不推算）、灭菌段（STER37 段账 bornMin 入队 / startedMin
   * 上链 / doneMin 完成，等待 = 上链 − 入队两落账之差；链号只在段在链时
   * 有落账——段完成收口时 chain 复位、已完成段链号未留存，如实标无落账）、
   * 无菌罐驻留（入罐 = dischargeMin、出罐完成 = fillEnd，驻留 = 两者之差，
   * 与 R73 tk73Dwell73 同式；罐号按产品分区记账、未逐批落账，如实标无落
   * 账）、灌装（TRACE lines/fillStart/fillEnd/bottles）、质检（TRACE qc 谱
   * 系 12 字段之一的抽检落账）、码垛与入库（TRACE pallets 托号/货位 + 在
   * 库托直读 SLOTS 实存 inAtMin 按 R65 口径算当前库龄）、出库（pallets 的
   * wave/trip 落账；逐托出库时刻未落账、归属订单只有订单级 R68 FIFO 分摊
   * 口径（非逐单实测、更非逐批实测），批次级均如实标无落账不编造）。
   * 铁律：档案只读汇算零副作用、字段直读源台账既有落账、不重算不推测；
   * 存档零新增字段（全部数据源 TRACE/STER37/SLOTS 均已随档往返）。
   * auditPackVersion / auditNewFiles = 审计包四刷（R35 v1 / R49 v2 /
   * R58 v3 / R66 v4 沿革）：新纳 tanks.json（R73 罐组四格 tk73Agg）/
   * monthly.json（R72 月度十一节 monthly72Build）/ challenges.json（挑战
   * 二/三/四季状态与进度——本厂无独立「第一季」系统、另有 R30 新手任务
   * 链非挑战季，文件内 note 明示不编造）/ batches76.json（本项批次档案全
   * 量），共 23 份；auditUpgradedFiles = suppliers.json 为 R49 既有文件
   * 名、本轮按规格升级内嵌 R74 记分卡双窗口汇算（sup74Agg），不重复计
   * 数。verify 新增四项对账 tankDiff/supDiff/monthDiff/chalDiff 并入既
   * 有对账组。计时走仿真分钟（时间基准总表第 74 项）。 */
  r76: {
    auditPackVersion: 5,
    auditNewFiles: ["tanks.json", "monthly.json", "challenges.json", "batches76.json"],
    auditUpgradedFiles: ["suppliers.json"]
  },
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
  r77: {
    winDays: 7,
    peakWinMin: 60,
    floodWinMin: 10,
    floodMinCount: 10,
    chatterGapMin: 10,
    chatterTopN: 5,
    logKeep: 4000,
    auditPackVersion: 6,
    csvTables: ["cash", "procure", "esg", "water", "oee", "accuracy"]
  },
  /* ================= R78 · 情景剧本开局（欢迎层预置开局） =================
   * 三个预置剧本全部由既有参数与既有机制拼装、不引入新系统（详见交接
   * 文档 R78 节）：peakDoy = 旺季相位落点（年内日序，与 CONFIG.r29.season
   * .peakDoy 同值——开局 simMin 设到该日 08:00，季节需求/价格因子由
   * seasonInfo29 纯派生达峰值）；peakOrders = 预置大单清单（单量取既有
   * 客户单规模上限带 sizeMax=46,000 附近，逐单走 satTickArrivals 同一到
   * 达落账点生成：dueOffsetMin 核交期 + fn68OnArrival68 漏斗到达 +
   * fc55Record 到达台账 + SAT.arrivals，绝不手写台账）；旺季局开局现金
   * 与原料不设增量（= 标准局 initialCash / rawTankInit，选局界面如实列
   * 示「与标准局同」）。crisisRawLevel = 原料初始液位（< 安全线
   * safetyFrac 0.42、> 0 不见底）；crisisMarketIdx = 市场价格指数开局
   * 值（≤ idxCeil 1.42、> highPriceIdx 1.10 高价带）；crisisBlockSupplier
   * = 危机期不可用供应商（走既有供应商选择机制封选：选局与下单同口径
   * 回落甲，解除随重置/换局）。agingHealth = 五台保养对象（HEALTH =
   * 3 工位 + 2 产线，R54 口径）开局健康度（warnThreshold=70 附近、远高
   * 于 faultThreshold=28，不开局即故障）；agingSpareDivisor = 备件减半
   * 除数（开局备件 = floor(spareInit / 此值) = 1）。剧本元状态 SCEN78
   * 随存档 scen78 字段往返（FSIM_SAVE v1 不变；旧档无此字段按标准局）。
   * 计时走仿真分钟（时间基准总表第 76 项）。 */
  r78: {
    peakDoy: 135,
    peakOrders: [
      { pid: "lemon", target: 46000 }, { pid: "orange", target: 44000 },
      { pid: "cola", target: 42000 }, { pid: "soda", target: 40000 }
    ],
    crisisRawLevel: 0.20,
    crisisMarketIdx: 1.25,
    crisisBlockSupplier: "b",
    agingHealth: 72,
    agingSpareDivisor: 2
  },
  /* ================= R79 · 订单满足率（供应链 OTIF / Fill-Rate 口径） =================
   * windows = 两档窗口（近 7 日 / 近 30 日，simMin 日界 floor(t/1440)：当前
   * 生产日 + 此前 days−1 日，与 R55/R63/R68 同界），按订单交期 dueMin 入窗
   * 且 dueMin ≤ 当前时刻（已到期）才计入人口；minSample = 到期样本不足标
   * 注线（样本 < 此值时比率如实标「样本不足」、只报计数与瓶数）。
   * 数据零新增落账：人口与订购量直读 FN68 履约台账（到达事件点同点落账
   * 的 pid/target/dueMin，与 SAT.arrivals 到达口径同源）；归属出库走 R68
   * 漏斗 FIFO 分摊同式扩展（ot79Alloc79 与 fn68Alloc68 同一分摊规则、另记
   * 逐单已分摊瓶数）——出库波次不逐单绑单，分摊口径非逐单实测，节内明示。
   * 整单达成 = 分摊出满时刻 tShip ≤ dueMin；未满足 = 读数时分摊未足额，
   * 按现状分未完工 / 已完工未出库 / 部分出库三类；迟交标 = FN68.late
   * （结算点逾期 > 0，与罚金台账 settleOrderDue / ORD63 同式同点）。 */
  r79: {
    windows: [{ key: "d7", label: "近 7 日", days: 7 }, { key: "d30", label: "近 30 日", days: 30 }],
    minSample: 3
  },
  /* ================= R80 · 七日现金流展望（司库口径 · 只读推演） =================
   * horizonDays = 向前推演的生产日数；lookbackDays = 采购/罚金日均的回看窗
   * 口（simMin 日界：当前生产日 + 此前 lookbackDays−1 日，与 R55/R63/R68
   * 同界，日均 = 窗口总额 ÷ lookbackDays）。现金下限不另立第二套：直读
   * CONFIG.r29.cashFloor（¥−150,000 既有授信下限口径）。
   * 五分项口径（cf80Agg，全部只读既有台账/公式、零新增落账、零存档字段）：
   * ① 流入 = 窗口内到期订单（当前单剩余 + ORDERQ 队列、dueMin ≤ 窗口末）
   * 的预计结算收入——沿 R48 推演同式：队列 FIFO、逐单按 nominalCapPerMin
   * 名义产能排时，预计完成瓶数（窗口内可完成部分）× 产品标价，完成比例
   * 逐单留痕；收入按标价计、未扣促销让利（让利已在实账收入净额中、推演
   * 不重扣）与迟交罚金（罚金在 ⑤ 单列）；② 采购流出 = 近 lookbackDays 日
   * buysLog 成交额日均 × 逐日平摊；③ 人力流出 = 逐推演日 shiftSegments
   * 逐段 minutes × laborPerMin × 排班系数（accrueShiftLabor 同式）；④ 贷款
   * 还本付息 = 逐笔未偿贷款的台账计划原值（本金余额 + 读数时已计提应付
   * 利息、到期日 dueMin 逐笔同源，不估算到期前新增计提），到期落入窗口
   * 才计入、逾期笔计入第 1 推演日；⑤ 罚金流出 = 近 lookbackDays 日
   * ORD63.settled 罚金日均 × 逐日平摊。展望仅含此五分项，未含能耗/备件/
   * 固定费/投资等其他收支，节内明示；整节为推演值、非实测/非承诺。 */
  r80: {
    horizonDays: 7,
    lookbackDays: 7
  },
  /* ================= R81 · 报警治理：同源重复抑制（ISA-18.2 治理口径） =================
   * 起因 = R77 洪水分析第一把实测：抖动报警 Top 1「仓储库龄」33 次触发
   * 里 32 次是重复、最短重复间隔 0.03 分——噪声大头是同源连珠炮式自
   * 激。本轮在 almTick56 触发同点加一道治理判定（supp81Decide81）：
   * enabled = 治理开关（默认 false——关态时判定恒不抑制、触发落账路径
   * 与既有基线逐值不变，探针以关态指纹自证）；winMin = 抑制窗宽（仿真
   * 分钟）：同一报警源距上次「通过触发」不足此宽的重复触发不再记为新
   * 触发（不 count++、不入 log77 逐次日志、不刷新 raisedMin），而是落
   * 账为「被抑制」——逐源计数 bySrc（按来源 source 键，与 R77 抖动分
   * 组同口径）+ 总计 suppressed + 逐次抑制日志
   * log{ min, key, source, level }（上限 logKeep 滚动，与 log77 同式）。
   * 恒等：attempts（尝试总次数）= passed（通过）+ suppressed（被抑制），
   * 任意时刻可查（supp81Agg）。首次触发与窗外触发照旧通过。被抑制不
   * 是被删除：洪水节新增抑制读数行（窗口内逐源抑制数 + 抑制率），且
   * 抑制开启时节内明示洪水四项 KPI 改按「通过触发」口径（log77 只含
   * 通过触发，口径由构造即如此、未开启时与 R77 基线同口径）。治理状
   * 态 SUPP81 随 alm56 存档整体往返（开关/窗宽/计数/逐源/末次通过时
   * 刻/抑制日志，FSIM_SAVE v1 不变；旧档无此字段按默认关重新起算）。
   * 计时走仿真分钟（时间基准总表第 79 项）。 */
  r81: {
    enabled: false,
    winMin: 10,
    logKeep: 4000
  },
  /* ================= R82 · 交接班报告（工厂交接班制度口径） =================
   * 复盘区月度评审后新增「交接班报告」节：以当前所在班次为窗口（班次定
   * 义沿 R13 shiftInfoAt——dayStartMinute 起白班 720 分 + 夜班 720 分，
   * 与排班账 SHIFT53 快照链同一边界），一键汇编本班七节并可下载自包含
   * HTML（沿 R61 周报选型：页内版与下载版共用同一份分节行文本、同源
   * 同值）。窗口归属与排班账同界：事件时刻 ∈ [班起点, 现时] 归本班——
   * 恰在交接边界分钟的落账归新班（shift53 跨界步快照取跨界前已结算量、
   * 边界当刻起新班累计，与此一致）；窗口上界放一个 0.01 量子容差（时
   * 刻按 0.01 取整落账，沿 R81 修正口径）。
   * 七节数据源（全部既有台账同窗截取、只搬运不重算）：① 产量——班次
   * 快照链 SHIFT53 本班做差（总量 + 双线良品分列）+ 批次谱系 TRACE 在
   * 册批次按灌装完成 fillEnd 落窗逐产品 Σ bottles（谱系滚动上限外的老
   * 批次不在册、节内明示口径）；② 订单——履约台账 FN68 同窗（到达 =
   * tArr、结算 = tDone、迟交 = 结算中 late 标），金额 = 逐单 target ×
   * 产品标价的结算货值（未扣促销让利与迟交罚金、节内明示）+ 罚金 =
   * 结算台账 ORD63 同窗 Σ fine；③ 报警——逐次触发日志 log77 同窗通过
   * 数 + R81 抑制日志同窗被抑制数 + 抖动 Top 源（R77 口径：同源相邻触
   * 发间隔 < CONFIG.r77.chatterGapMin 计一次重复）；④ 设备——HEALTH
   * 现读健康度跌破预警线（CONFIG.r15.warnThreshold）清单 + 上次保养时
   * 刻 lastMaintMin 落窗的完成保养（TPM 台账同源、逐设备最近一次）；
   * ⑤ 物料——采购事件流 buysLog 按交付落账时刻 t 同窗（笔数/到货量/
   * 成交额）+ 当前罐区库存对安全线（RAW.level × 罐容瓶当量 vs
   * CONFIG.r13.raw.safetyFrac）；⑥ 资金——现金净变动 = 现金账派生余额
   * 现值 − 班次快照链在本班起点同点增记的现金基线（shift53Snap 自
   * R82 起增记 cash / capMin 两字段、随 shift53 存档往返；旧存档快照
   * 无此字段时本节如实标注待下个交接起算、不回溯编造）；⑦ 待办交
   * 接——进行中的召回（RECALL.active 成品段 + RAWREC34 上游段）、已
   * 到期未结订单（FN68 未结算且 dueMin 已过）、周期中段的罐（无菌罐
   * qty > 0 逐罐 + 调配在制批次阶段），逐项列示、无则如实显无。附上
   * 一班产量对照：SHIFT53.hist 末班 endMin 与本班起点紧邻才给增减，
   * 无完整上一班窗口如实标注不编造。汇编纯只读零状态改动（探针指纹
   * 自证）；按 R59 懒渲染口径接入（lazySections59 登记 ho82）。计时：
   * 无独立计时（时间基准总表第 80 项）。 */
  r82: {
    dlFormat: "html",
    todoCap: 12            /* 待办交接单类列示上限（超出给总数、节内明示） */
  },
  /* ================= R83 · 审计包生成即校验（数据治理口径） =================
   * 审计包导出流程改「生成即校验」：24 份产出（包内 23 份文件 + R77 的
   * CSV 台账包）在序列化成字节后、触发下载前，逐份从字节重新解析
   * （JSON.parse / CSV 逐行），并按每份文件既有探针口径抽取关键合计
   * 与当前活台账独立重算核对（audit83Samples：每份 ≥ samplesPerFile=3
   * 个关键值，容差 tol——包内值为 r2/r3 取整、活值同式取整后比对）。
   * 全部一致才放行下载；任一不一致即阻断下载、在界面点名出问题的文件
   * 与字段（audit83BadText），不静默降级。校验结果写回 manifest
   * （auditPackFinalize83：version 升 auditPackVersion=7 / round R83，
   * 新增 verification 块 = 逐文件抽查结果 + 总 verdict + 校验时刻的
   * sim 时间）；包内文件集合、文件名与既有结构不变，仅 manifest 新增
   * 此块。CSV 捆绑下载同理先从字节重解析抽查（csvBundleVerify83）。
   * 校验纯只读核对、不回写任何台账（探针以指纹自证）；计时走仿真分钟
   * （时间基准总表第 81 项：校验时刻以 sim 时间入 manifest）。 */
  r83: {
    auditPackVersion: 7,
    samplesPerFile: 3,
    tol: 0.02
  },
  /* ================= R84 · 数据体检（七项只读自检面板） =================
   * 复盘区交接班报告后新增「数据体检」节：一键运行七项只读自检，逐项
   * 列示名称 / 结论（通过 / 异常）/ 实测值，异常点名到具体检查与数值：
   * ① 守恒残差——常驻守恒口径 __whCheck（仓库恒等式 库存 = 期初 + 入
   * − 出）+ 瓶账（累计成品 S.finished vs 分产品台账 Σfinished）；
   * ② 五本账交叉残差（逐本列示）——罚金账（产品台账 Σfine vs 结算台
   * 账 ORD63 逐单 Σfine）/ 现金账（派生余额 cashBalance29 vs 期初 +
   * Σ产品利润 + 净借款 + 应付利息逐项重算）/ 采购账（marketAudit 常驻
   * 对账三方 + 变动成本残差）/ 召回账（成品段 totalRecallLoss vs
   * RECALL.events Σloss、上游段 totalRawRecallLoss34 vs RAWREC34 事
   * 件流 ΣlossUpstream）/ 成本账（uc55Agg 当日段分类合计 vs 台账成本
   * 做差，R55 常驻口径）；③ 谱系完整率——常驻自检 traceAudit34 既有
   * 结论（六项硬断言 + 字段填充率），直调既有函数不另算第二份；
   * ④ 订单台账一致（R63 口径）——到达侧 SAT.arrivals vs 到达台账
   * FC55（同点落账两路）、结算侧 ORD63.settled vs ORDERS_DONE /
   * ORD50 / MIXSTAT 逐产品与迟交三路互证；⑤ 报警日志完整——log77 逐
   * 次触发时刻落账率（带时刻条数 ÷ 日志条数）+ R81 抑制恒等
   * attempts = passed + suppressed（supp81Agg 既有汇算 + 逐源合计复
   * 核）；⑥ 存档格式健全——当前状态经 saveBuildEnvelope 内存序列化
   * → JSON 重解析往返，saveValidate 全口径 + 字段数与关键值一致；
   * ⑦ 断言链总状态——__r83Check() 聚合 r36–r83 全部 rXXassert（45
   * 键，chainKeys），全真才算通过、本轮 r84assert 不自含防递归。
   * 架构铁律：能复用常驻检查函数的（守恒 / 谱系 / 采购 / 成本 / 抑制
   * / 断言链）一律直调既有函数取数，不另写会漂移的第二份口径；仅外
   * 部探针才有的交叉（罚金 / 现金 / 召回 / 订单三路）在面板内按同口
   * 径只读汇算，并由探针 healthRun84 证明面板读数与外部独立重算差
   * = 0。面板纯只读（指纹自证）；体检含断言链全量聚合为重型汇算，
   * 只在点「运行」时执行，平时节内只显最近一次结论（renderKpis 懒构
   * 建门内只渲染缓存结果、不自动重跑）。计时：无独立计时（时间基准
   * 总表第 82 项）。 */
  r84: {
    tol: 0.02,          /* 金额类交叉残差容差（¥，与 R83 校验 tol 同值） */
    bottleTol: 0.01,    /* 瓶账守恒残差容差（瓶，两路浮点累加序位尾差） */
    chainKeys: 45       /* 断言链聚合键数（r36–r83 的 rXXassert 在册数） */
  },
  /* ================= R85 · 挑战第五季（CHAL85，挂 R76–R84 新系统） =================
   * 四条全挂既有台账读数时判定、不新建第二套计数（沿 R64/R75 先例），窗口
   * 均为近 winDays=7 个生产日（simMin 日界，与第四季罐组生产周同界口径）：
   * fillMinRate / fillMinOrders = 履约达标——R79 订单满足率 d7 窗（到期未
   * 撤销订单、FIFO 分摊归属口径）瓶数满足率 ≥ 0.90；到期订单 < 5 单判样
   * 本不足、只显进度不判负（沿第四季供应商卡先例；样本门为本季自有值，
   * 与 r79.minSample 的节内标注门槛分开）。
   * chatMaxRatio / chatMinTriggers = 报警治理见效——R77 逐次触发日志
   * （log77 只含通过触发、被抑制不入账，R81 口径）窗口内按来源分组，
   * 重复数 = 触发数 − 来源数（每来源首触不计重复），抖动重复占比
   * ≤ 0.20；通过触发 < 10 次判样本不足不判负。
   * 现金纪律为双判据（无参数、阈值同为 0）：(a) 窗口内现金余额最低点
   * ≥ 0——DAYREP.history 归档 data.cashEnd（R29 落账、dayIdx 在窗口内）
   * 逐点取最小并入当前派生余额 cashBalance29()；(b) R80 展望窗口最低
   * 点 cf80Agg().minBal ≥ 0（展望现值）。两条独立成立才达标。
   * archNodes = 档案完整——窗口内灌装完成（TRACE.fillEnd 落入窗口）的
   * 批次逐批走 R76 ba76Archive 取九节点（开批 / 八段出料 / 灭菌段完成 /
   * 驻留 / 灌装 / 质检 / 码垛 / 入库 / 出库）落账齐全度，齐全率 = 100%
   * 才达标；完成批次为 0 判样本不足不判负。判定全为纯函数 + 只读汇算、
   * 零副作用（探针指纹自证），进度随存档 chal85 字段往返。计时走仿真
   * 分钟（时间基准总表第 83 项）。 */
  r85: {
    winDays: 7,
    fillMinRate: 0.90,
    fillMinOrders: 5,
    chatMaxRatio: 0.20,
    chatMinTriggers: 10,
    archNodes: 9
  },
  /* ================= R86 · 报警搁置（ISA-18.2 shelving 口径 · 与 R81 抑制双杠杆） =================
   * 起因 = ISA-18.2 报警治理有两根杠杆：R81 已落「同源重复抑制」（系统自
   * 动按窗判定）；另一根是操作员主动的「搁置 shelving」——已知原因的报
   * 警源（如已派工维修的设备、已知的库龄积压）在一段时间内不再逐次打
   * 扰值班，但账不能消失。本轮在 almTick56 触发同点、R81 抑制判定之
   * 前加搁置判定（搁置优先于抑制）：按「来源 source」设搁置（与 R77/
   * R81 分组同口径），时长三档 = durMin1（240 仿真分钟）/ durMin2
   * （720 仿真分钟）/ 至本班结束（shiftInfoAt 当刻 remain 推得班末）。
   * 搁置期内该源触发尝试落账为「搁置中」：逐源计数 bySrc + 总计
   * shelved + 逐次搁置日志 log{ min, key, source, level }（上限
   * logKeep 滚动），不记通过（不 count++、不入 log77、不刷新
   * raisedMin）、不记抑制（不更新 R81 的 st81.last）。治理恒等扩为
   * 三路：attempts = passed + suppressed + shelved（supp81Agg.
   * identOk 已扩三路，洪水节新增搁置读数行同式可查）。搁置的开始、
   * 手动提前解除、到期自动解除三类事件都写入搁置事件流 events
   * { min, type, source, untilMin }（上限 evKeep 滚动）并同步生产日
   * 志留痕（审计可查）；到期解除由 almTick56 每拍扫描生效集（simMin
   * ≥ untilMin 即解除），多源可独立搁置。铁律：无任何搁置生效时判
   * 定恒不搁置、触发落账与既有基线逐值不变（探针 shelveRun86 以无
   * 搁置基线段 + 指纹自证）。搁置状态（逐源计数 / 生效集 / 日志 /
   * 事件流）随 alm56 存档整体往返（saveRestore 显式回填 shelve86；
   * FSIM_SAVE v1 不变，旧档无此字段按全空重新起算）。与 R56 单条报
   * 警「搁置 120 分」（items 状态 shelved、管单条显示生命周期）分
   * 工：本轮管整源触发治理，两者互不改写。计时走仿真分钟（时间基
   * 准总表第 84 项）。 */
  r86: {
    durMin1: 240,       /* 搁置时长档一（仿真分钟） */
    durMin2: 720,       /* 搁置时长档二（仿真分钟）；档三 = 至本班结束（无数值、读数时按班次推得） */
    logKeep: 4000,      /* 逐次搁置日志保留上限（与 R81 logKeep 同式滚动） */
    evKeep: 400         /* 搁置事件流保留上限（start/manual/auto 三类） */
  },
  /* ================= R87 · 剧本扩容（R78 剧本系统续册 · 两新剧本） =================
   * 沿 R78 全部规矩：只用既有参数与既有机制拼装、无新系统无后门、增量
   * 清单在选局界面逐条明示（scen78Defs78 由本 CONFIG 现场生成）、剧本存
   * 档与标准局同格式互通（FSIM_SAVE v1 不变、scen78 元状态同字段往返）、
   * 标准局零增量逐值不变（scen78Apply 仍先走真实复位路径再施增量）。
   * ④ 极寒淡季 winter：winterDoy = 冬季谷底日序——seasonInfo29 需求因子
   * = 1 + demandAmp·cos(2π(doy−peakDoy)/360)，doy = peakDoy + 180 时 cos
   * 恰 −1、需求 = 1 − demandAmp = ×0.70、价格 = 1 − priceAmp = ×0.85（纯
   * 派生、与旺季达峰同式对称）；winterStockPallets = 成品库存预置（逐产
   * 品托数，走既有入库落账路径 scen87PostPallets87——与 AGV putXfer 落
   * 位同点同式：taken/seq/productId/batchKey=null 期初库存/inAtMin/
   * slot53OnPut/WH.inCases++/syncWhStock，仅无物理运单与谱系托记录、
   * 与种子托 batchKey=null 同口径）；winterRawLevel = 原料开局液位（充
   * 裕、> 安全线 safetyFrac，批账由 rawLotResync34 既有 resync 收敛）；
   * 现金与订单不设增量（= 标准局，清单如实列示）。
   * ⑤ 产线会战 battle：预购 = 开局即调用既有购买函数 startSter2Build37
   * 本人（与手动点「新建第二灭菌链 → 确认投资」逐字同一代码路径：费用
   * CONFIG.r37.ster2.costYuan 计入当前产品台账 fixedCost、现金派生同额
   * 扣减、工期 buildMinutes 走既有 stepSter2 施工推进），不直接改
   * STER2 状态绕过台账；battleLinePids = 双线预设产品（[1 号线, 2 号
   * 线]，走既有本线换型 setLineProduct36——开局在制为零、无清线报废，
   * 本线停 CO_MINUTES 换型后生效）；battleOrders = 中等规模预置单（逐
   * 单走 scen78Enqueue78 既有到达落账点，合计 70,000 瓶 vs 旺季
   * 172,000 瓶）。计时走仿真分钟（时间基准总表第 85 项）。 */
  r87: {
    winterDoy: 315,
    winterRawLevel: 0.92,
    winterStockPallets: [
      { pid: "lemon", pallets: 16 }, { pid: "orange", pallets: 12 },
      { pid: "cola", pallets: 8 }, { pid: "soda", pallets: 6 }
    ],
    battleLinePids: ["cola", "soda"],
    battleOrders: [
      { pid: "cola", target: 28000 }, { pid: "soda", target: 26000 }, { pid: "lemon", target: 16000 }
    ]
  },
  /* ================= R88 · 单位产品强度（单位产品能耗限额口径 · ESG 子账） =================
   * 起因 = ESG 此前只有总量与单瓶当日口径，看不出「每千瓶成品到底耗多少
   * 电 / 汽 / 碳 / 水、比上一周期变好还是变差」——真实工厂的单位产品能耗
   * 限额管理正是按窗口强度考核。本轮在 ESG 区水平衡节后新增「单位产品
   * 强度」节（#int88Seg / #int88Meta / #int88Power / #int88Steam /
   * #int88Carbon / #int88Water，R59 懒渲染登记 int88）。
   * 窗口 = 已归档生产日（DAYREP.history，与 R60 KPI 趋势同口径、不含当日
   * 未归档段）：windows 两档（近 7 日 / 近 30 日）；主窗 = 最近 days 个
   * 已归档日，对照窗 = 紧邻其前的同长 days 个已归档日，两窗按归档序位
   * 切分、不重叠（与 R30/R31 复盘环比的 slice 口径同式）。
   * 四项强度均以「每千瓶成品」计（perBottles = 1000）：分子全部取
   * archiveDayData 既有日粒度落账，不新造计量——① 电耗 = 净购电
   * netGridKwh（R47 净外购口径：总用电 − 光伏自用抵减）；② 蒸汽 =
   * steamKg（ESG 账既有落账项）；③ 碳排 = carbonKg（R47 净口径）；
   * ④ 水耗 = waterM3（全厂用水总表当日量、水平衡总进水同源）。分母 =
   * 同窗成品 finished（同一归档字段）。强度 = 分子 ÷ 分母 × perBottles。
   * 每项附对照窗同式强度与增减幅 %（(主 − 对照) ÷ |对照| × 100；对照为
   * 0 或无样本时不计增幅、如实标注）。铁律：某项分子字段在窗内某日缺
   * 失（R47 前旧归档无 netGridKwh 等）时，该日分子与分母同剔除、覆盖
   * 天数在格内明示，不补零不编造；窗口成品为 0 时该项强度 = null、显
   * 「无产量样本」，绝不出 NaN / ∞；强度只做全厂总体口径，不做分产品
   * 分摊（归档日表无分产品能耗落账，强行分摊即编造，节内明示）。
   * 纯只读汇算、零新状态：窗口切换为会话内面板态（与 R79 OT79.win 同
   * 例），无新存档字段、FSIM_SAVE v1 不变。读数口 window.__r88()，探
   * 针口 window.__r88Probe.intRun88，回归包 window.__r88Check()（断
   * 言链扩至 50 键 r36–r88，r88assert 八项）。计时：无独立计时（时间
   * 基准总表第 86 项）。 */
  r88: {
    windows: [{ key: "d7", label: "近 7 日", days: 7 }, { key: "d30", label: "近 30 日", days: 30 }],
    perBottles: 1000    /* 强度折算基数：每千瓶成品 */
  },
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
  r89: {
    trendDays: 30,              /* KPI 趋势要点窗口（生产日，与 r60 d30 窗同值同界） */
    trendWinKey: "d30",         /* 读数所用 R60 窗口键 */
    dlFormat: "html",           /* 下载格式（沿 R61/R82 自包含 HTML 先例） */
    advisorNote: "建议性 · 非指令",
    advisorIds: ["mixText", "schedCard38", "fcal71Out"]   /* 三位顾问的源节 DOM（R26/R38/R71 现行输出） */
  },
  /* ================= R90 · 原料批次效期与 FEFO 清单（仓储 FEFO 先到期先出原则） =================
   * 起因 = 原料批次台账（R34 建账、R35 带供应商、上游批次体系）此前只服务
   * 谱系反查与原料召回，看不见「哪批料快到期了」——真实仓储的批次管理
   * 正是按效期 FEFO（First-Expired-First-Out，先到期先出）排队与预警。
   * 本轮在仓储/原料区原料覆盖节后新增「批次效期」节（#fefo90Meta /
   * #fefo90List，R59 懒渲染登记 fefo90）。
   * 数据源铁律：人口 = RAWLOTS34.lots 既有落账——入库时刻 arrivedMin 与
   * 剩余量 qty 只读既有值、不回溯编造（汇算不调 rawLotInit34 /
   * rawLotResync34，不触发任何收敛改写）；某批 arrivedMin 无落账
   * （null / 非有限）时该批如实列「无落账」、到期/剩余/状态不编造且不
   * 计入到期统计（计数口径在节内注明）。
   * 到期时刻 = arrivedMin + 保质期 × 1440；保质期 = 本 CONFIG 按物料
   * 类别给值（shelfDaysByCat）——为模型参数、非实测，节内明示。类别由
   * fefo90CatOf 派生：本厂原料为单一罐区池（R2/R34/R54 既有口径、多
   * 产品共用同一原料罐），当前仅 rawSyrup 一类，保质期表按类别预留
   * 多值结构、新增类别只改此表与派生函数。
   * 剩余天数 = (到期 − S.simMin) ÷ 1440（生产日）；状态：剩余 ≤ 0 =
   * 已过期、≤ nearDays（7 生产日）= 临期、其余 = 正常（恰界按含等号判，
   * 探针以恰 7.00 天与已过期合成批次验判定）。清单默认按到期时刻升序
   * = FEFO 序（无落账批次殿后、同到期按批号升序）。
   * 本节只做清单与预警显示，不改变既有出库/消耗机制：领料 FIFO 在
   * R34 rawLotDrain34（同类别同保质期下 FIFO 序与 FEFO 序一致，若类
   * 别保质期不同导致两序不一致，本节以 FEFO 序提示、不动出库）。纯只
   * 读汇算、零新状态、零新存档字段（RAWLOTS34 随 raw34 既有字段往
   * 返，r90assert.saveOk 以存档信封无 fefo90 字段把关）。读数口
   * window.__r90()，探针口 window.__r90Probe.fefoRun90，回归包
   * window.__r90Check()（断言链扩至 r36–r90）。计时：无独立计时（时
   * 间基准总表第 88 项）。 */
  r90: {
    shelfDaysByCat: { rawSyrup: 180 },   /* 保质期（生产日）· 按物料类别给值 · 模型参数非实测 */
    catNames: { rawSyrup: "罐区原料" },
    defaultCat: "rawSyrup",              /* 单一罐区池当前唯一类别（fefo90CatOf 派生口） */
    nearDays: 7,                         /* 临期阈值：剩余 ≤ 7 生产日 */
    listCap: 60                          /* 节内清单列示上限（FEFO 序前 N 批；计数与读数口走全集） */
  },
  /* ================= R92 · 零产出哨兵 + 瓶颈纠偏 + 状态实流化 + 改名消歧 =================
   * 起因 = 用户 2026-12-06 在公开链接实玩报障「一直不在生产」：第 1 天
   * 14:52、累计产量 0、瓶颈显示调配、利润 −112,588，而调配卡显示运行中、
   * 累计处理 25,280、当前批 #13。代码通读定根因：累计产量 S.finished 的
   * 唯一增加点是 settleLineProd36（灌装封盖拉出计数）；25,280 有逐瓶恒等
   * 式——无菌分区冰红茶可灌入空间 21,000 + 灭菌队列顶满 4,160 + 质检隔离
   * 腾容 120 = 25,280，证明两条灌装线全程零拉料、上游跑到物理顶死后冻
   * 结。能整场关死的闸门只有两类用户动作型：灌装线停用（l.on=false，含
   * 启用线数控制关线），或在灌批被原料召回冻结（feedFrozen34）。生产内
   * 核没坏（同字节 R91 soak 新鲜状态产出 991,264 瓶）。三处误导源：① 批
   * 次 BP 是视觉工艺时钟、与产量队列解耦（412 分 ÷ 33 分单批 ≈ 12.5，
   * #13 必然出现）；② bottleneck() 按队列积压评分，回堵的调配队列必然
   * 排第一、冒名顶替灌装入口的真实约束；③ 工位「运行中」只是未故障/未
   * CIP 的状态标签、不担保有流量。
   * 本轮只修呈现与告警，不动生产内核流量逻辑、不动任何数值口径、不动
   * 存档格式（GATE92/FLOW92 为会话内呈现状态、不进 FSIM_SAVE 信封，
   * r92assert.saveOk 把关）。现场判据：区分两道候选闸门要看灌装线卡片
   * 状态——「已停线」= 停用闸门、「冻结待检」= 召回冻结闸门。
   * 读数口 window.__r92()，探针口 window.__r92Probe.gateRun92（三态），
   * 回归包 window.__r92Check()（断言链扩至 r36–r92、53 键）。计时：哨兵
   * 运行时长与实流窗口全在 step 内按 dtMin 累计（时间基准总表第 90 项）。 */
  r92: {
    sentinelMin: 30,        /* 哨兵阈值：运行累计 ≥30 仿真分钟、成品恒 0、上游积压 >0 才触发 */
    flowWindowMin: 5,       /* 实流窗口 N：近 N 仿真分钟内有 lastMove 才算有实流（状态实流化口径） */
    backlogMin: 0           /* 积压判定下限（瓶）：上游队列/无菌分区合计 > 此值算有积压 */
  },
  /* R44 口径（详见交接文档 R44 节）：light=报告2.2-13光照材质分区（零新增实时光源、灯面自发光示意）；link=案例5双向联动；areas=报告1.2经验比例10:4:1.5:0.8只报告不改布局；图例由renderLegend44从CONFIG.r42/r43拼装 */
  
  /* ---- 布局参数（间距放大轮：各区间距/设备坐标收敛到这里，接手改间距先改这里再核对 builder 内的硬坐标） ----
   * 厅内墙体跨度 hallW×hallD = 300×116（x ±150 / z ±58，buildShell 按此写线）；杀菌工艺链沿 chainZ 一字拉开：
   * 预热 preheatX → 均质 homogenizer（偏南 homogenizerZ，与链主线错开一台位）→ 管式杀菌 sterilizerSkidX → 冷却 coolingX，
   * 相邻机组中心距 ≥20（旧版仅 7~9，设备贴设备）；无菌罐排 asepticTankZ，罐距 asepticTankSpacing（罐径 9.6，净间隙 ≈9.4）；
   * 货架列 rackX（列距 16，巷道净宽 ≈13）；月台车位 dockBays（车距 30）。调配罐位/产线坐标仍在各 builder 内（见交接文档布局节）。 */
  layout: {
    hallW: 300, hallD: 116,
    chainZ: 8, preheatX: -54, homogenizerX: -32, homogenizerZ: 22, sterilizerSkidX: -6, coolingX: 20,
    asepticTankX0: -58, asepticTankSpacing: 19, asepticTankZ: -30,
    rackX: [84, 100, 116], dockBays: [8, 38, 68]
  },
  queueCap: 2600,               // 上游工位队列可视上限（调配/杀菌缓冲按 upstreamBufferFactor 倍计）
  upstreamBufferFactor: 1.6,    // 上游缓冲容量 = queueCap × 此系数（调配/杀菌队列的实际注水上限）
  lineQueueCap: 1500,           // 单线灌装队列上限
  capRate: 1500,                // 封盖工位额定速度（瓶/分，各线共用同一工艺值）
  packRate: 1600,               // 膜包/装箱出瓶速度（瓶/分）
  blendPerTank: 240,            // 每台调配罐贡献的调配速度（瓶/分）× 产品 blendFactor
  changeoverMinutes: 15,        // 真实换产停线时长
  changeoverFee: 1500,          // 换型费，计入新产品账本
  /* R6 排空换型（预约换型）：预约后停新料注入，调配/杀菌队列 + 无菌库存 + 产线在制全部顺流
   * 灌装成成品，totalWip 降到 epsilonBottles 以下即自动执行换型（清洗时长/换型费仍走上面两项，
   * 排空省的是料不是清洗）。口径详见交接文档 R6 节与 reserveChangeover/step 的注释。 */
  drainChangeover: { epsilonBottles: 1 },
  repairFee: 800,               // 点选抢修单次费用，计入当前产品账本
  fixedCostPerHour: 1450,       // 全厂固定成本（元/仿真小时）：人工+折旧，停线/换型期间照走
  /* 公用工程三分账（V6 修复：原来只有一个 energyKwh 却按电价折算水/蒸汽，单位与计价失真）。
   * perFlow = 每「瓶次流量」（totalFlow，见 step）的消耗量；价格各自独立，改价只改这里。
   * cipEvent / changeoverEvent = 一次 CIP / 一次换产清洗的整场消耗（水冲洗 + 蒸汽加热 + 泵电）。 */
  utilities: {
    water: { perFlow: 0.00006, pricePerM3: 4.5 },   // 用水：m³/瓶次流量 · 元/m³（工艺水+洗瓶+CIP 摊分）
    power: { perFlow: 0.008,   pricePerKwh: 0.72 }, // 用电：kWh/瓶次流量 · 元/kWh
    steam: { perFlow: 0.006,   pricePerKg: 0.30 },  // 蒸汽：kg/瓶次流量 · 元/kg（UHT 杀菌加热为主）
    cipEvent:        { waterM3: 2.4, powerKwh: 9,  steamKg: 160 },
    changeoverEvent: { waterM3: 6.0, powerKwh: 25, steamKg: 450 }
  },
  /* 性能预算（V6）：像素比上限 / 阴影贴图 / 动画 LOD / 自适应降级阈值，详见 buildScene 与 loop 的注释 */
  cameraMoveSpeed: 30,          // 前进/后退移动速度（世界单位/真实秒，updateCamera 的 moveDir 平移段引用）
  perf: {
    pixelRatioCap: 1.75, mobilePixelRatioCap: 1.25, // 桌面/移动像素比上限（帧率友好优先于极致锐利）
    shadowMapSize: 2048, mobileShadowMapSize: 1024, // 旧版双档阴影贴图边长（R3 起仅作对照：阴影分级统一由 CONFIG.light.shadowTiers 管理，改档改那一处）
    lodDistance: 150, lodSkip: 3,                   // 相机距产线 > lodDistance 时，该线动画每 lodSkip 帧才更新一次（步长等比放大，速度不变）
    particleFactor: { high: 1, mid: 0.6, eco: 0.3, low: 0.3 }, // R4：粒子保留比例随画质档（__setShadowTier 同步 setDrawRange + 缩短每帧粒子更新循环）；R5 加 eco（移动低端档，与 low 同量级）
    /* R5 移动端独立低端档 mobileLow：触屏（pointer:coarse）或视口 <820 时整档生效——像素比上限 1.0、
     * 初始阴影 eco 档（512，见 CONFIG.light.shadowTiers.eco）、粒子 eco 0.3、LOD 距离收紧到 110；
     * 桌面判定与三档（high/mid/low）行为不变。判定在 buildScene 一次完成（window.__perfTier），
     * 自动降级从本档起步（mobileLow → 关阴影 → 像素比 0.85），手动恢复回本档（见 sampleFps / restoreQuality）。 */
    mobileLow: { pixelRatioCap: 1.0, shadowTier: "eco", lodDistance: 110 },
    /* R7 深砍 Draw Call：设备静态子件深合并开关与分桶阈值（mergeEquipmentStatic，见 buildScene 前 R7 一节）。
     * mergeMinBucket = 同组同材质签名至少几个网格才值得合并（1 件合并无收益反增一次构建开销）。 */
    mergeEquipmentStatic: true, mergeMinBucket: 2,
    lowFpsThreshold: 45, fpsSampleSeconds: 2        // 每 fpsSampleSeconds 采样一次帧率，低于阈值逐级降质（像素比→关阴影），只降不升
  },
  /* ---- R3 视觉真实感：光影体系 light + 材质分级 mats（改光影/材质只改这里，builder 禁止再散写魔法值） ----
   * 色温取向 = 工业冷白：主光略偏冷白、半球光天蓝/地灰绿，ACESFilmic 色调映射 + sRGB 输出，曝光 exposure 可调。
   * shadowTiers 阴影分级：high/mid = 阴影贴图边长，low = 0 表示关阴影；初始档按设备选（桌面 high / 移动 mid），
   * 自适应降级 1 级降 mid、2 级关阴影（loop 的 sampleFps 调 window.__setShadowTier，只降不升，与既有降级链一致）。
   * fog 与天空必须同源：fogColor 必须等于 skyHorizon，否则厂界处会出现雾色与天空的断层色带；
   * silhouette 远景剪影色略深于地平线，被雾冲淡后只剩空间参照、不抢主体。
   * envIntensity：buildScene 用程序渐变画布生成 PMREM 环境反射（无外部资源），全场 Standard 材质共用此强度——
   * 没有环境反射时高金属度只会发黑，不锈钢的镜面感全靠它，关掉它必须同步降低 mats 的 metal 值。 */
  light: {
    exposure: 1.02, sunColor: 0xf3f7ff, sunIntensity: 1.05,
    hemiSky: 0xdfeaf2, hemiGround: 0x565a4c, hemiIntensity: 0.75, ambientIntensity: 0.12,
    skyTop: "#5d87a0", skyHorizon: "#a9c2cf", skyGround: "#c7d5d3",
    fogColor: 0xa9c2cf, fogNear: 470, fogFar: 1000,
    silhouette: 0x8ba3b1,
    shadowTiers: { high: 2048, mid: 1024, eco: 512, low: 0 },   /* R5：eco=512 为移动低端档初始阴影（R5 前移动端只有 mid 1024 一档） */
    envIntensity: 0.55
  },
  /* 材质分级（粗糙度 rough / 金属度 metal）：M() 预设与各 builder 的独立材质一律从这里取——
   * stainless 不锈钢罐体（高金属低粗糙）/ steel 管道阀门 / machine 涂装机架 / frame 结构钢件 /
   * plastic 塑料件（瓶/箱）/ glass 玻璃（视镜/窗/护罩）/ epoxy 环氧地坪（生产区，带轻微反光）/ concrete 水泥（仓储/月台）。 */
  mats: {
    stainless: { rough: 0.16, metal: 0.85 }, /* R44:粗糙再降一档强化环境反射,与CONFIG.r44.light.stainlessRough同值 */
    steel:     { rough: 0.34, metal: 0.6 },
    machine:   { rough: 0.45, metal: 0.25 },
    frame:     { rough: 0.52, metal: 0.55 },
    plastic:   { rough: 0.55, metal: 0.0 },
    glass:     { rough: 0.08, metal: 0.1, opacity: 0.38 },
    epoxy:     { rough: 0.42, metal: 0.04 }, /* R44:环氧中粗糙带轻微反光,与CONFIG.r44.light.epoxyRough同值 */
    concrete:  { rough: 0.95, metal: 0.0 }
  },
  faultProbPerMin: 0.0016,      // 每工位每分钟随机故障概率（期望约每 10 小时一台次）
  faultMinMinutes: 2, faultSpanMinutes: 4, // 故障时长 = Min + random × Span
  cipIntervalMinutes: 90,       // CIP 触发间隔（杀菌机累计运行）
  cipDurationMinutes: 8,        // 单次 CIP 时长
  simMinutesPerRealSecond: 0.55,// 1× 速时：1 真实秒 = 0.55 仿真分钟（× S.speed 倍速）
  historySamples: 72,           // 产能曲线保留点数
  sampleSteps: 5,               // 产能采样聚合步数：每 sampleSteps 个 step 聚合 1 个曲线点（勿在 pushSample 写死）
  oeeAvailFloor: 0.55,          // OEE 开动率下限：故障再多，开动率也不低于此值（避免早期样本把 OEE 压到 0）
  oeeFaultPenalty: 0.012,       // OEE 开动率扣减：每发生 1 次故障，开动率 −此值
  oeePerfFloor: 0.55,           // OEE 性能率下限：已有产出时性能率不低于此值（爬坡期不把 OEE 打穿）
  starvedRatio: 0.3,            // 「饥饿」判定阈值：实际流量 < 额定能力 × 此比例且队列见底 → STARVED
  whBaseCases: 26,              // 仓库初始存箱数（视觉）
  whExtraCases: 82,             // 仓库随产量最多再增长的箱数（视觉）
  whBottlesPerCase: 300,        // 每累计产出多少瓶，仓库视觉 +1 箱
  bottleneckWeights: { util:300, queue:0.6, fault:15000 }, // 瓶颈评分权重（利用率/积压/故障置顶）
  defaults: { filler:800, tanks:2, supply:1600, sterilize:1600, orderTarget:30000, activeLines:2 },
  ranges: {                     // 调度台滑杆范围（min/max/step）：HTML 不写死，init 时由 applyRange() 注入
    filler:    { min:200,  max:1400,   step:50 },
    tanks:     { min:1,    max:4,      step:1 },   // max 受调配区实体罐数（4 台）限制，加罐需同步 buildUpstream 的 blendPos
    sterilize: { min:600,  max:2600,   step:100 },
    supply:    { min:300,  max:2600,   step:50 },
    order:     { min:5000, max:120000, step:5000 }
  }
};
/* 状态枚举（集中定义，禁止在业务代码里散写字符串）：
 * key 同时用作 STATUS_COLORS 的键与灯光/信息卡的语义标识，改名需全码同步。 */
var STATUS = { RUNNING:"run", FAULT:"fault", STARVED:"starved", BLOCKED:"blocked", CHANGEOVER:"changeover", IDLE:"idle", OFF:"off" };

