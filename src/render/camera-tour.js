"use strict";
/* ================================================================
   [M4] 相机层 — 轨道阻尼 / 预设机位 / 样条巡游 / 碰撞 / 遮挡淡出 / 顶棚模式
   数据流：输入或 flyTo/巡游只写 desiredPos/desiredTgt；updateCamera 每帧做
   惯性→碰撞修正→指数阻尼，得到实际 camPos/camTgt，避免镜头跳变与穿模。
   ================================================================ */
var camPos = new THREE.Vector3(-205, 155, 260);
var camTgt = new THREE.Vector3(0, 0, 2);
/* desired = where input/flight/tour wants the camera; camPos/camTgt are the damped, rendered values */
var desiredPos = camPos.clone(), desiredTgt = camTgt.clone(), smoothTgt = camTgt.clone();
var camGoal = null, touring = false, tourT = 0;
var tourCurvePos = null, tourCurveTgt = null;
var camVelTh = 0, camVelPh = 0, camDragging = false;
var moveDir = 0; /* 前进/后退移动：+1 前进 / -1 后退 / 0 停；由 W/S·↑/↓ 键与前进后退按钮（长按）驱动，updateCamera 每帧沿视线水平方向整体平移 desired 机位+目标 */
var roofMode = "auto"; /* auto | hide | show */
function easeInOutCubic(x){ return x < 0.5 ? 4*x*x*x : 1 - Math.pow(-2*x + 2, 3)/2; }
function flyTo(px,py,pz, tx,ty,tz, dur){
  camGoal = { fp: desiredPos.clone(), ft: desiredTgt.clone(), tp: new THREE.Vector3(px,py,pz), tt: new THREE.Vector3(tx,ty,tz), t:0, dur: dur || 1.55 };
  camVelTh = 0; camVelPh = 0;
}
function stopTour(){
  if(touring){ touring = false; tourDwell = 0; tourStopIdx = -1; hideTourCaption(); $("tourBtn").classList.remove("live"); $("tourBtn").textContent = "🎬 自动巡游"; }
}
window.__cycleRoof = function(){
  roofMode = roofMode === "auto" ? "hide" : roofMode === "hide" ? "show" : "auto";
  $("roofBtn").textContent = "🏠 顶棚：" + (roofMode === "auto" ? "自动" : roofMode === "hide" ? "隐藏" : "显示");
  return roofMode;
};
/* preset viewpoints: pulled back + raised, down the main aisles, so the target area reads at first glance */
var PRESETS = {
  overview:  [-205, 155, 260,    0, 0, 2],   /* 间距放大轮：全厂 360×230，后退拉高才装得下 */
  blending:  [2, 36, 58,     -44, 3, 4],    /* 调配特写：东南高位俯看拉开后的罐群（罐距 24×36） + 阀阵 + 分料管路网 */
  filling:   [-2, 34, 88,      30, 3, 0],
  packaging: [24, 26, 64,      52, 2, 4],
  tanks:     [-28, 42, 86,    -84, 7, -2],
  warehouse: [36, 42, 92,      100, 5, 0],   /* 货架列距 16 后的仓库全貌 */
  logistics: [52, 20, 40,      88, 3, -6],   /* R10 物流特写：包装下线暂存位 + AGV 车道 + 货架巷道口同框，看托盘被叉起、送进具体货位 */
  dock:      [38, 28, 150,     38, 3, 46],   /* 月台车位 8/38/68（车距 30） */
  utilities: [2, 15, 4,       -12, 3, -54],   /* V5：厂房内北望公用工程带（低机位，顶棚自动让开） */
  aseptic:   [42, 36, 52,     -18, 7, -16]    /* 杀菌无菌区——第一眼整排大无菌罐（罐距 19） + 拉开的杀菌链（预热→均质→杀菌→冷却） */
};
function goPreset(name){
  var p = PRESETS[name]; if(!p) return;
  if(typeof UIPREFS !== "undefined") UIPREFS.view = name;   /* R11：选中机位登记（重置模拟后保留，巡游/拖动接管不清登记） */
  stopTour();
  flyTo(p[0],p[1],p[2], p[3],p[4],p[5], 1.55);
  document.querySelectorAll("#viewSeg button").forEach(function(b){ b.classList.toggle("on", b.dataset.view===name); });
}
/* ================= [M4] 巡游解说点 TOUR_STOPS（文案集中区，接手改文案只改这里） =================
 * u = 在巡游曲线上的弧长位置（0~1）。R5 起不再手估：每站带 wp（= buildTour 路点序号），
 * buildTour 建曲线后由 alignTourStops() 按曲线弧长表把该路点的精确弧长占比回填到 u，
 * 触发时再把 tourT 吸附到 u（见 updateCamera），停留点位与解说触发误差 <0.2 秒；
 * 手写的 u 只作对齐前的兜底值。dwell = 到达后停留秒数（真实秒），停留时镜头保持当前机位、字幕显示，可「跳过」或「退出巡游」。
 * 改路线（buildTour 的 pts/tgts）时同步核对 u 的顺序与区域对应关系。 */
var TOUR_STOPS = [
  { wp:1, u:0.10, dwell:3.4, title:"原料罐区", text:"6 台大储罐存原浆与糖浆，液位随供应消耗变化。仿真里它是全厂的源头：供应速度被锁死时，再快的产线也只能等料。" },
  { wp:2, u:0.20, dwell:3.4, title:"调配区", text:"调配罐群各有分工：溶糖罐以约 80℃ 热水化糖，糖浆暂存、浓缩液、水处理缓冲各就其位，按配方顺序汇入主调配罐（点任一调配罐可看批次卡：当前第几步、每料投没投、搅拌还剩几分钟）。罐数在调度台可调——罐太少，这里就是全厂第一个瓶颈。" },
  { wp:3, u:0.30, dwell:3.4, title:"杀菌 UHT 区", text:"半成品在这里依次经预热、均质、管式杀菌与冷却，再进成排大型无菌罐无菌暂存后送灌装（「杀菌无菌区」机位可看整排大罐）。各段管路随料流逐段亮起料色，UHT 牌与均质牌显示随运行/待机变化的温度、保持时间与均质压力（点无菌罐区看信息卡，含当前在制批次与无菌库存）；无菌罐存量被灌装耗空时产线会饥饿待料，不会无料空转。开启 CIP 后它会周期性停机清洗，全线一起等料，北侧 CIP 站同步供酸、碱与热水。" },
  { wp:4, u:0.40, dwell:3.4, title:"灌装车间", text:"全厂的心脏：两条灌装线各自独立选产品并行生产——一条跑冰红茶、另一条可以同时跑橙汁，饰条颜色就是各自产品的标签色。每条线只抽自己产品的无菌罐分区，分区抽空就等料、不会串抽别的产品；给一条线换产品也只停那一条线。点任意一条线可以单独停用或抢修，故障只停单线。" },
  { wp:5, u:0.50, dwell:3.2, title:"包装区", text:"灌装好的瓶子在这里膜包、装箱，再汇集到线末的龙门码垛机：整箱经输送带上成层台，抓手整层夹起、逐层码上托盘（12 瓶/箱 × 5 箱/层 × 5 层 = 一托 300 瓶），满托才滑到下线暂存位等无人车取走。码垛额定 460 箱/分（可投资改造到 640），与包装下线峰值的运力比在数据抽屉和告警中心有实时口径——产线全开时它会成为瓶颈，下一站就停在它跟前看。" },
  { wp:6, u:0.60, dwell:3.2, title:"立体仓库", text:"货架逐货位存放成品（初始 3 排 99 个货位，可投资扩容、最多 165 位），库存随产销增减。仓库里只走无人驾驶托盘车：沿黄色专用车道按逐个货位存放成品：包装下线的托盘先在下线暂存位码好，无人托盘车叉起、沿黄色车道送进具体货位，库存才增加；出库永远取批次最老的那一托（颜色越深批次越老，取货时货位会亮橙色框），送到月台内侧交接位给叉车装车。叉车不再进仓库。数据抽屉有各台 AGV 的实时任务播报。" },
  { wp:7, u:0.65, dwell:3.2, title:"智慧物流", text:"把镜头停在仓库与包装线之间看一会儿：成品先经码垛机整层码成托、滑到下线暂存位（黄框），入库 AGV 开过来叉起、沿专用车道送进货架的具体货位——货架上多一托，必然对应码垛机码了一托、车跑了一趟；发货波次到了，出库 AGV 进巷道取走最老批次那托，送到交接位，月台叉车只在外侧取货装车。暂存位积压 = AGV 运力瓶颈，和真实工厂一样摆在明面上（「物流特写」机位就是停在这里）。" },
  { wp:8, u:0.68, dwell:3.4, title:"码垛与物流枢纽", text:"贴近看这台龙门码垛机：整箱在成层台攒满一层（5 箱），抓手整层夹起、逐层码上托盘，5 层 25 箱成一托；基础额定 460 箱/分，调度台花 ¥68,000 改造后到 640 箱/分。满托沿出托辊道滑到下线暂存位（6 个位），入库 AGV 随到随取；出库侧 AGV 从货架取最老批次、送交接位给月台叉车。暂存位长期钉满从来不是码垛机慢——是车辆往返节拍跟不上，物流播报里码垛速率、暂存占用和每台车的任务都对得上账。" },
  { wp:9, u:0.70, dwell:3.2, title:"装卸月台", text:"成品从这里装车出厂：托盘车把货放到月台内侧交接位就离开，叉车只在月台台面与外场活动、从交接位取货装车，卡车倒车进位、停留装货、再驶离循环——车辆分区行驶，不再有车钻进车间撞设备。顶部一条状态只保留产量、产能、瓶颈和利润，其余数字都在数据抽屉。" },
  { wp:10, u:0.76, dwell:3.4, title:"扩容与投资", text:"这一片是花钱买来的产能：仓库可再扩两排货架（每排 +33 货位 · ¥48,000，初始 99 位、上限 165 位），灌装线自 R36 起定版为两条独立线（各自选产品并行），不再扩线；码垛机可改造提速（¥68,000）。每笔投资都先弹确认、明示费用与工期，走施工期、完工才投产，支出进成本台账与现金账。先看复盘的瓶颈归因再决定投哪儿——瓶颈不在这儿，钱就白花。" },
  { wp:11, u:0.82, dwell:3.4, title:"公用工程区", text:"厂房北带：水处理、空压站、锅炉蒸汽站与冷库。水、电、蒸汽在账本里分开计量计价（数据抽屉有三行明细），锅炉蒸汽主要供 UHT 杀菌。" },
  { wp:12, u:0.92, dwell:3.4, title:"质检实验室", text:"理化与微生物检测在这里完成，取样台、培养箱、试剂柜一应俱全。良品率按产品计入账本——实验室不直接产瓶，但决定多少瓶算合格品。" },
  { wp:13, u:0.97, dwell:3.6, title:"经营驾驶舱", text:"回到全厂俯瞰。经营这间厂的仪表都在右上「📊 数据」抽屉里：账本与班次日报同源、经营复盘带自动归因与环比、现金账与贷款、ESG 碳排与废水、批次谱系从调配到出库车辆全链可查；控制台「🖥 大屏模式」把核心 KPI 挂上墙、沿这条巡游轨迹自动环视。产量、利润、满意度、现金四个数一起看，才算真懂这间厂。R57 起抽屉顶部有「今日驾驶舱」聚合卡一屏看全当日——接下来十一站逐个走一遍 R44 到 R56 补上的新功能。" },
  { wp:14, u:0.972, dwell:3.4, title:"全厂图例与联动", text:"R44 补的统一图例在数据抽屉「全厂图例」节：卫生三区地面色、管道介质色、Andon 三色、PPE 分区着装、地面划线五类口径全从同一份配置拼装，图例与实物不会两张皮。联动是双向的——点抽屉里的设备行，镜头飞抵并脉冲高亮；点 3D 设备，抽屉对应行滚动定位。先看懂这套色标，后面每一站的现场都读得懂。" },
  { wp:15, u:0.976, dwell:3.4, title:"设备综合效率 OEE", text:"镜头贴近两条灌装线。R52 的 OEE 看板在抽屉里按线分列：可用率、性能率、合格率三率相乘，计划分钟与停机四桶（故障/保养/换型/停电）的分子分母全摊开。性能率通常是短板——理论产量按名义产能算，实际产出被待料与降速吃掉的部分，在这里一目了然；当日与近 7 日两档对照着看。" },
  { wp:16, u:0.980, dwell:3.4, title:"水平衡台账", text:"北带的水处理与公用工程是水平衡的源头。R50 把用水做成和光伏同构的三段对账：总进水 = 五分项（CIP/换产/制冷/锅炉/工艺）+ 损耗，废水另行交叉核对。CIP 用水只认真实清洗事件——清洗 8 次就该是 8 次的量，分毫不差才算账实相符；哪一段用水在涨，台账里看得见。" },
  { wp:17, u:0.983, dwell:3.4, title:"班次交接", text:"控制室在无菌罐区旁。R49 把交接班做成真事件：白班 08:00、夜班 20:00 换班时刻自动生成结构化记录——未结故障、在制批次走到第几阶段、双线产品与逐罐水位、临期订单、待执行 CIP、原料告警，全取交接当刻的真实状态，不是模板话。接班人在抽屉「交接班」节点确认入档，不确认也不阻塞生产。" },
  { wp:18, u:0.986, dwell:3.4, title:"保养计划", text:"贴近杀菌机组看一眼。R54 的保养计划是 TPM 口径：每台设备的应保养时点取「固定间隔到期」与「健康度衰减到预警线的时刻」两者较早者，优先级分数和建议窗口（优先谷电时段、避开临期订单的线）逐条写明理由。它只建议、永不自动停机——采纳只做标记，真保养仍走既有保养链。" },
  { wp:19, u:0.989, dwell:3.4, title:"原料覆盖天数", text:"回到原料罐区。R54 的覆盖天数预测算的是：当前罐存 ÷ 滚动实测的日均消耗 = 还能撑几天，并按现行供应商的风险提前期倒推出最晚下单时点与预计断料日。日均消耗是在扣罐同一点滚动采样的真数，不是估的；覆盖紧张时读数如实紧张，并与原料告警同源同判、标红提示。" },
  { wp:20, u:0.991, dwell:3.4, title:"需求预测", text:"镜头转到成品库与月台一侧——需求是从这里出厂的订单反推的。R55 的预测用模拟自己的到达模型期望，乘季节系数与近段实际到达率修正，给出下一生产日的单数与瓶数；更重要的是它带回测：用历史台账逐日重演预测对实际，MAPE 与系统性偏差方向都摆在明面上，样本不足时如实标注，不拿机制正确冒充预测准确。" },
  { wp:21, u:0.993, dwell:3.4, title:"单瓶成本", text:"再看北带公用工程——电、汽、水的每一分钱最后都摊到每一瓶上。R55 的单瓶成本把既有台账的十个成本科目（原料/电/汽/水/罚金/召回分摊/变动/固定/换型/备件）逐项拆到每瓶，两条独立聚合路径对账差为零才算数。哪项成本压得最重、产量翻倍时哪项被摊薄，看这一节最清楚。" },
  { wp:22, u:0.995, dwell:3.4, title:"分级报警管理", text:"看灌装线上方的 Andon 塔灯——绿运行、黄待料预警、红停机故障，颜色背后要有数据理由。R56 把散在日志里的告警统一收成分级管理：紧急/警告/提示三级，确认留痕、搁置到期自动回未确认、条件消除转已恢复留痕，未确认紧急数在顶栏有红徽标。它只做管理层，确认和搁置都不动任何生产状态。" },
  { wp:23, u:0.997, dwell:3.4, title:"事件回放", text:"回到俯瞰位。R56 的事件时间轴把当日关键事件（故障/换型/CIP/交接班/召回/迟交/开工八类）按发生时刻落账，每条都带着事件当刻的真实快照读数——当时的产量、利润、原料液位、订单进度。点任意一条，镜头飞回关联设备并脉冲高亮，快照与现场对照着看，事后复盘不用再靠翻日志猜当时发生了什么。" },
  { wp:24, u:0.999, dwell:3.8, title:"情景推演", text:"最后一站。R48 对标数字孪生案例做的 what-if 推演：需求倍率、原料价波动、供应商延迟、旺季开关四个参数，用模拟自己的公式从当前台账基线向前推演一个生产日，给出完成单数、迟交罚金、灭菌等待与毛利区间，与基线逐项对照，每条标注假设来源并明示推演非实测。先在模型里试，再决定要不要动真线——巡游到此结束，点「▶ 开始生产」接管它。" }
];
var tourDwell = 0, tourPrevT = 0, tourStopIdx = -1;
function showTourCaption(stop){
  $("tcTitle").textContent = "📍 " + stop.title;
  $("tcText").textContent = stop.text;
  $("tourCap").classList.add("show");
}
function hideTourCaption(){ $("tourCap").classList.remove("show"); }
function buildTour(){
  /* route stays over the main aisles with generous clearance above equipment；
   * 路点顺序与 TOUR_STOPS 一一对应（R31 扩至 13 站；R57 续扩至 24 站，wp14–24 追加在经营驾驶舱之后）：
   * 俯瞰→罐区→调配→UHT→灌装→包装→仓库→智慧物流→码垛枢纽→月台→扩容投资→公用工程→实验室→经营驾驶舱
   * →图例联动→OEE→水平衡→交接班→保养计划→覆盖天数→需求预测→单瓶成本→报警管理→事件回放→情景推演→回俯瞰 */
  var pts = [
    [-205,155,260],[-76,40,80],[-40,32,64],[-18,28,52],[8,26,62],[54,27,66],[88,36,76],[58,22,44],[50,17,16],[46,32,142],[126,36,92],[-28,30,6],[32,26,6],[-150,120,215],
    [30,15,44],[22,13,20],[-84,22,-14],[-36,13,-2],[-2,15,28],[-122,28,64],[122,32,94],[12,20,-14],[54,19,-26],[-64,64,124],[152,92,192]
  ].map(function(a){ return new THREE.Vector3(a[0],a[1],a[2]); });
  var tgts = [
    [0,0,2],[-86,5,0],[-44,4,4],[-20,5,-8],[24,2,0],[54,2,4],[100,4,0],[84,3,-4],[68,3,-12],[38,3,42],[102,3,8],[-40,3,-54],[36,3,-52],[0,0,0],
    [16,3,-6],[30,3,-4],[-100,4,-54],[-52,4,-33],[-18,4,-10],[-95,6,-6],[96,4,10],[-30,4,-54],[20,4,-4],[0,0,0],[0,0,0]
  ].map(function(a){ return new THREE.Vector3(a[0],a[1],a[2]); });
  tourCurvePos = new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.3);
  tourCurveTgt = new THREE.CatmullRomCurve3(tgts, true, "catmullrom", 0.3);
  tourPointCount = pts.length;
  alignTourStops();   /* R5：建曲线后立即按弧长表回填每站精确 u（清 R4 遗留 ②） */
}
var tourPointCount = 0;
/* R5 漂移修法（清 R4 遗留 ②）：旧版 u 按「路点序号/路点数」手估，但 getPointAt 走的是弧长参数——
 * 各段路长悬殊（俯瞰→罐区一段就占全程近三成），手估 u 与路点真实弧长占比差出约 0.01~0.03，
 * 按全程约 72 秒折算就是约 1 秒的早/晚触发。现按定义反算：闭合 Catmull-Rom 的第 i 个路点精确
 * 位于参数 t=i/N，查曲线弧长表（getLengths(2000)，t 等分累计弧长）得该点弧长占比即为精确 u。
 * 采样步长 1/2000 → u 误差 <0.0005 → 时间误差 <0.04 秒，远低于 0.2 秒目标；触发侧再吸附 tourT
 * 消除帧步进过冲（见 updateCamera）。改路线只改 pts/wp 对应关系，本函数自动重算，勿再手写 u。 */
function alignTourStops(){
  if(!tourCurvePos || !tourPointCount) return;
  var divisions = 2000;
  var lengths = tourCurvePos.getLengths(divisions);
  var total = lengths[divisions];
  if(!total) return;
  TOUR_STOPS.forEach(function(st){
    if(st.wp === undefined) return;
    var idx = Math.min(divisions, Math.round(st.wp / tourPointCount * divisions));
    st.u = lengths[idx] / total;
  });
  window.__tourStopUs = TOUR_STOPS.map(function(s){ return Math.round(s.u*10000)/10000; });   /* 验收/调试读数 */
}
/* ---------------- collision: keep the camera out of big equipment ---------------- */
var COLLIDERS = [];
(function buildColliders(){
  function box(x1,y1,z1, x2,y2,z2){ COLLIDERS.push(new THREE.Box3(new THREE.Vector3(x1,y1,z1), new THREE.Vector3(x2,y2,z2))); }
  box(80,0,-30, 120,9.6,30);                       /* warehouse racks（列距 16） */
  [-100,-88,-76].forEach(function(tx){ [-16,16].forEach(function(tz){ box(tx-5.6,0,tz-5.6, tx+5.6,17.8,tz+5.6); }); });
  [[-58,-18],[-58,18],[-34,-18],[-34,18]].forEach(function(bp){ box(bp[0]-3.6,0,bp[1]-3.6, bp[0]+3.6,10.9,bp[1]+3.6); });
  box(-30,0,-20, -15,12.2,-8);                    /* UHT 柜机 + 板换（间距放大轮新位 -25,-14） */
  box(-64,0,-36, 24,CONFIG.asepticHeight+2.5,-24);   /* 无菌罐区（5 罐，罐距/体量读 CONFIG.layout + CONFIG） */
  box(-64,0,2, 30,10.5,27);                       /* 杀菌链整段：预热/均质/管式机组/冷却（逐台拉开后） */
  box(-60,0,-38.5, -44,9.8,-31.5);                /* control room */
  box(63.4,0,-22.6, 69.8,5.6,-10.0);               /* R14 码垛机单元（龙门架高 5.6） */
  /* V5 北侧公用工程带（z≈-44..-66）：水处理罐 / 空压储气罐 / CIP 罐组 / 锅炉+烟囱 / 实验室 / 冷库 */
  box(-105.5,0,-57.5, -98.5,7.5,-50.5);            /* 原水罐 */
  box(-54.5,0,-55.5, -50.5,5.5,-52.5);            /* 储气罐 */
  box(-39.5,0,-57.5, -18.5,5.5,-52.5);            /* CIP 罐组 */
  box(-4.5,0,-56.5, 4.5,6.2,-51.5);               /* 锅炉本体 */
  box(11.4,0,-59.6, 14.6,23.5,-56.4);             /* 烟囱 */
  box(23.5,0,-59.5, 48.5,4.9,-45.5);              /* 质检实验室 */
  box(63,0,-63, 101,9.4,-44.5);                  /* 冷库（含北侧制冷机组） */
  LINE_Z.forEach(function(lz){
    box(-16,0,lz-4.8, 62,8,lz+4.8);               /* line equipment row（灌装一体机放大后） */
    box(49,0,lz+0.5, 60,3.2,lz+7.2);               /* robot cell + fence */
    box(70,0,lz+1.8, 77,3.4,lz+5.4);               /* pallet stacks */
  });
})();
var _cbox = null;
function resolveCollision(p){
  p.y = Math.max(p.y, 2.0);
  for(var ci=0; ci<COLLIDERS.length; ci++){
    _cbox = COLLIDERS[ci];
    var ex = 1.8, ey = 0.8;
    if(p.x > _cbox.min.x-ex && p.x < _cbox.max.x+ex && p.y > _cbox.min.y-ey && p.y < _cbox.max.y+ey && p.z > _cbox.min.z-ex && p.z < _cbox.max.z+ex){
      /* R4：五向推离取最小者——标量比较代替每帧 new 数组 + sort（resolveCollision 每帧调用 2 次，命中才进此分支也要零分配） */
      var bd = p.x - (_cbox.min.x-ex), ba = 0, bv = _cbox.min.x-ex;
      var d2c = (_cbox.max.x+ex) - p.x; if(d2c < bd){ bd = d2c; ba = 0; bv = _cbox.max.x+ex; }
      d2c = (_cbox.max.y+ey) - p.y;     if(d2c < bd){ bd = d2c; ba = 1; bv = _cbox.max.y+ey; }
      d2c = p.z - (_cbox.min.z-ex);     if(d2c < bd){ bd = d2c; ba = 2; bv = _cbox.min.z-ex; }
      d2c = (_cbox.max.z+ex) - p.z;     if(d2c < bd){ bd = d2c; ba = 2; bv = _cbox.max.z+ex; }
      if(ba === 0) p.x = bv; else if(ba === 1) p.y = bv; else p.z = bv;
    }
  }
  return p;
}
/* ---------------- occlusion fade: whatever blocks camera->target turns translucent ---------------- */
var OCC_MESHES = null, OCC_MATS = [], occRay = null, occFrame = 0;
function collectOccluders(){
  OCC_MESHES = []; OCC_MATS = [];
  function reg(mat, base, isRoof){
    if(!mat) return null;
    mat.transparent = true;
    for(var i=0;i<OCC_MATS.length;i++) if(OCC_MATS[i].mat === mat) return OCC_MATS[i];
    var e = { mat: mat, base: base, cur: base, target: base, isRoof: !!isRoof };
    OCC_MATS.push(e); return e;
  }
  if(D.roofGroup){ D.roofGroup.traverse(function(o){ if(o.isMesh) OCC_MESHES.push(o); }); }
  D.roofMats.forEach(function(m){ reg(m, m.opacity, true); });
  (D.wallMeshes||[]).forEach(function(m){ OCC_MESHES.push(m); });
  reg(D.wallMat, 1, false);
  (D.rackMeshes||[]).forEach(function(m){ OCC_MESHES.push(m); });
  (D.rackMats||[]).forEach(function(m){ reg(m, 1, false); });
  (D.tankMeshes||[]).forEach(function(m){ OCC_MESHES.push(m); });
  reg(D.tankMat, 1, false);
  occRay = new THREE.Raycaster();
}
var _occDir = null, _occBlocked = null;
/* R4 每帧零分配：遮挡扇形射线的临时向量/盒/命中点全部预分配复用（此前每 3 帧 new 十余个 Vector3/Box3）；
 * 材质反查表 _occMatIx 在 collectOccluders 后按 OCC_MATS 顺序建一次，命中时 O(1) 查表，不再 filter 全表。 */
var _occRight = null, _occUp = null, _occTP = null, _occHitP = null, _occSlab = null, _occWorldUp = null, _occOffs = [[0,0],[7,0],[-7,0],[0,5],[0,-5]], _occMatIx = null;
function updateOcclusion(dt){
  if(!OCC_MESHES) collectOccluders();
  occFrame++;
  if(occFrame % 3 === 0){
    if(!_occDir){ _occDir = new THREE.Vector3(); _occBlocked = {}; _occRight = new THREE.Vector3(); _occUp = new THREE.Vector3(); _occTP = new THREE.Vector3(); _occHitP = new THREE.Vector3(); _occWorldUp = new THREE.Vector3(0,1,0);
      _occSlab = new THREE.Box3(new THREE.Vector3(-151, CONFIG.factory.roofY-1.2, -59), new THREE.Vector3(151, CONFIG.factory.roofY+1.6, 59));
      _occMatIx = new Map(); OCC_MATS.forEach(function(e, ix){ _occMatIx.set(e.mat, ix); }); }
    _occDir.subVectors(camTgt, camPos);
    var dist = _occDir.length();
    _occDir.normalize();
    for(var bk in _occBlocked) delete _occBlocked[bk];
    /* 5-ray fan (centre + offsets): a beam grid counts as blocking even when the centre ray threads a gap */
    _occRight.crossVectors(_occDir, _occWorldUp).normalize();
    _occUp.crossVectors(_occRight, _occDir).normalize();
    for(var oi=0; oi<_occOffs.length; oi++){
      var of = _occOffs[oi];
      _occTP.copy(camTgt).addScaledVector(_occRight, of[0]).addScaledVector(_occUp, of[1]);
      _occTP.sub(camPos); var d2 = _occTP.length(); _occTP.normalize();
      occRay.set(camPos, _occTP);
      occRay.far = Math.max(0, d2 - 2.5);
      var hits = occRay.intersectObjects(OCC_MESHES, false);
      for(var hi=0; hi<hits.length; hi++){ if(hits[hi].object.material){ var ix = _occMatIx.get(hits[hi].object.material); if(ix !== undefined) _occBlocked[ix] = true; } }
    }
    /* whole-roof slab test: crossing the roof volume anywhere fades the roof, gaps between beams included */
    occRay.set(camPos, _occDir); occRay.far = Math.max(0, dist - 2.5);
    if(occRay.ray.intersectBox(_occSlab, _occHitP)){
      OCC_MATS.forEach(function(e, idx){ if(e.isRoof) _occBlocked[idx] = true; });
    }
    /* roof allowance by mode + camera position (auto: interior / low camera => roof gone) */
    var inside = Math.abs(camPos.x) < 152 && Math.abs(camPos.z) < 60 && camPos.y < CONFIG.factory.roofY+2;
    var roofAllow = roofMode === "hide" ? 0 : roofMode === "show" ? 1 :
      (inside || camPos.y < CONFIG.factory.roofY+4) ? 0 : camPos.y > 72 ? 0.07 : camPos.y > 50 ? 0.4 : 1;
    OCC_MATS.forEach(function(e, idx){
      var t = _occBlocked[idx] ? 0.16 : e.base;
      if(e.isRoof){
        if(_occBlocked[idx]) t = 0.16;                    /* blocking the view always wins */
        else if(roofMode === "show") t = e.base;
        else t = Math.min(e.base, roofAllow);             /* auto / hide allowance */
      }
      e.target = t;
    });
    if(D.roofGroup) D.roofGroup.visible = OCC_MATS.some(function(e){ return e.isRoof && (e.cur > 0.04 || e.target > 0.04); });
  }
  var k = Math.min(1, dt*6);
  OCC_MATS.forEach(function(e){
    e.cur += (e.target - e.cur)*k;
    e.mat.opacity = e.cur;
    e.mat.depthWrite = e.cur > 0.6;
  });
}
/* ---------------- per-frame camera update: tour / flight / inertia, then damping ---------------- */
var _tourP0 = null, _tourP1 = null, _tourP2 = null;
function updateCamera(dt){
  /* R17 大屏环视：沿巡游曲线匀速低速推进 desired 机位（无解说停留、不吸附站点），
   * 之后照常走碰撞/阻尼，所以画面是平滑巡航；touring 保持 false，两套机制互不干扰。 */
  if(typeof BIG !== "undefined" && BIG.on && tourCurvePos) bigOrbitStep(dt);
  if(touring && tourCurvePos){
    if(!_tourP0){ _tourP0 = new THREE.Vector3(); _tourP1 = new THREE.Vector3(); _tourP2 = new THREE.Vector3(); }
    if(tourDwell > 0){
      /* 解说点停留中：不推进曲线，镜头保持当前机位（阻尼会让它稳稳停住），字幕计时结束自动继续 */
      tourDwell -= dt;
      tourCurvePos.getPointAt(tourT, desiredPos);
      tourCurveTgt.getPointAt(tourT, desiredTgt);
      if(tourDwell <= 0) hideTourCaption();
    } else {
      /* slow into corners, run faster on straights */
      tourCurvePos.getPointAt(tourT, _tourP0);
      tourCurvePos.getPointAt((tourT + 0.01) % 1, _tourP1);
      tourCurvePos.getPointAt((tourT + 0.02) % 1, _tourP2);
      _tourP1.sub(_tourP0); _tourP2.sub(_tourP1);
      var curv = _tourP1.lengthSq() > 0 && _tourP2.lengthSq() > 0 ? _tourP1.angleTo(_tourP2) : 0;
      var speedF = THREE.MathUtils.clamp(1.15 - curv*2.4, 0.38, 1.1);
      tourPrevT = tourT;
      tourT = (tourT + dt/84*speedF) % 1;   /* R31：站数 10 → 13，全程行程 72 → 84 秒，保持每站行程节奏（停留 dwell 独立不变） */
      tourCurvePos.getPointAt(tourT, desiredPos);
      tourCurveTgt.getPointAt(tourT, desiredTgt);
      /* 解说点触发：本帧跨过某个 stop.u（处理曲线回绕）且不是正在显示的那个 → 停留 + 上字幕 */
      for(var tsi=0; tsi<TOUR_STOPS.length; tsi++){
        var su = TOUR_STOPS[tsi].u;
        var crossed = tourT >= tourPrevT ? (su > tourPrevT && su <= tourT) : (su > tourPrevT || su <= tourT);
        if(crossed && tsi !== tourStopIdx){
          tourStopIdx = tsi; tourDwell = TOUR_STOPS[tsi].dwell || 3.2;
          /* R5：触发即吸附——tourT 精确落到该站 u 并重算机位，消除帧步进过冲（低帧率下单帧步进
           * 可达 0.001+，吸附后停留点位与路点严格重合，停留/解说时长不再被过冲吃掉） */
          tourT = su;
          tourCurvePos.getPointAt(tourT, desiredPos);
          tourCurveTgt.getPointAt(tourT, desiredTgt);
          showTourCaption(TOUR_STOPS[tsi]);
          break;
        }
      }
    }
  } else if(camGoal){
    camGoal.t += dt/camGoal.dur;
    var kk = camGoal.t >= 1 ? 1 : easeInOutCubic(camGoal.t);
    desiredPos.lerpVectors(camGoal.fp, camGoal.tp, kk);
    desiredTgt.lerpVectors(camGoal.ft, camGoal.tt, kk);
    if(camGoal.t >= 1) camGoal = null;
  } else if(!camDragging && (Math.abs(camVelTh) > 0.002 || Math.abs(camVelPh) > 0.002)){
    /* release inertia: keep gliding, ease out */
    var o = desiredPos.clone().sub(desiredTgt);
    var r = Math.max(1, o.length());
    var th = Math.atan2(o.x, o.z) + camVelTh*dt;
    var ph = THREE.MathUtils.clamp(Math.acos(THREE.MathUtils.clamp(o.y/r, -1, 1)) + camVelPh*dt, 0.12, 1.45);
    desiredPos.set(desiredTgt.x + r*Math.sin(ph)*Math.sin(th), desiredTgt.y + r*Math.cos(ph), desiredTgt.z + r*Math.sin(ph)*Math.cos(th));
    var decay = Math.exp(-dt*2.6); camVelTh *= decay; camVelPh *= decay;
  }
  /* 前进/后退：沿视线水平方向整体平移机位与目标（不是缩放），速度 CONFIG.cameraMoveSpeed 单位/秒，
   * 之后仍走 resolveCollision + 边界钳制，阻尼在下方 lerp 统一完成，所以移动是顺滑的 */
  if(moveDir !== 0){
    var _mv = desiredTgt.clone().sub(desiredPos); _mv.y = 0;
    if(_mv.lengthSq() > 0.001){
      _mv.normalize().multiplyScalar(moveDir * CONFIG.cameraMoveSpeed * dt);
      desiredPos.add(_mv); desiredTgt.add(_mv);
      desiredTgt.x = THREE.MathUtils.clamp(desiredTgt.x, -155, 155);
      desiredTgt.z = THREE.MathUtils.clamp(desiredTgt.z, -100, 125);
      desiredTgt.y = THREE.MathUtils.clamp(desiredTgt.y, 0, 30);
    }
  }
  resolveCollision(desiredPos);
  var kPos = 1 - Math.exp(-dt*7.5), kTgt = 1 - Math.exp(-dt*8.5);
  camPos.lerp(desiredPos, kPos);
  camTgt.lerp(desiredTgt, kTgt);
  resolveCollision(camPos);
  smoothTgt.lerp(camTgt, 1 - Math.exp(-dt*10));
  camera.position.copy(camPos);
  camera.lookAt(smoothTgt);
  updateOcclusion(dt);
}
function initControls(){
  var el = renderer.domElement;
  el.style.touchAction = "none";
  var pointers = new Map();
  var moved = 0, downTime = 0, lastPinch = 0, prevMid = null, lastMoveT = 0;
  function sph(){
    var o = desiredPos.clone().sub(desiredTgt);
    var r = Math.max(1, o.length());
    return { r:r, th: Math.atan2(o.x, o.z), ph: Math.acos(THREE.MathUtils.clamp(o.y/r, -1, 1)) };
  }
  function applySph(s){
    s.ph = THREE.MathUtils.clamp(s.ph, 0.12, 1.45);   /* never under the floor, never inside a machine */
    s.r = THREE.MathUtils.clamp(s.r, 18, 460);   // 场地放大，俯瞰距离上限同步放开
    desiredPos.set(desiredTgt.x + s.r*Math.sin(s.ph)*Math.sin(s.th), desiredTgt.y + s.r*Math.cos(s.ph), desiredTgt.z + s.r*Math.sin(s.ph)*Math.cos(s.th));
  }
  function pan(dx, dy){
    var s = sph();
    var right = new THREE.Vector3().subVectors(desiredPos, desiredTgt).cross(new THREE.Vector3(0,1,0)).normalize().negate();
    var fwd = new THREE.Vector3().subVectors(desiredTgt, desiredPos); fwd.y = 0; fwd.normalize();
    var k = s.r*0.0016;
    var delta = right.multiplyScalar(-dx*k).add(fwd.multiplyScalar(dy*k));
    desiredTgt.add(delta); desiredPos.add(delta);
    desiredTgt.x = THREE.MathUtils.clamp(desiredTgt.x, -155, 155);
    desiredTgt.z = THREE.MathUtils.clamp(desiredTgt.z, -100, 125);
    desiredTgt.y = THREE.MathUtils.clamp(desiredTgt.y, 0, 30);
  }
  function userTakeover(){
    camGoal = null;
    if(touring) stopTour();
    document.querySelectorAll("#viewSeg button").forEach(function(b){ b.classList.remove("on"); });
  }
  el.addEventListener("pointerdown", function(e){
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x:e.clientX, y:e.clientY, btn:e.button });
    moved = 0; downTime = performance.now(); lastMoveT = performance.now();
    camVelTh = 0; camVelPh = 0; camDragging = true; prevMid = null;
    userTakeover();
  });
  el.addEventListener("pointermove", function(e){
    if(!pointers.has(e.pointerId)) return;
    var prev = pointers.get(e.pointerId);
    var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x:e.clientX, y:e.clientY, btn:prev.btn });
    moved += Math.abs(dx) + Math.abs(dy);
    if(pointers.size === 2){
      var arr = Array.from(pointers.values());
      var dist = Math.hypot(arr[0].x-arr[1].x, arr[0].y-arr[1].y);
      var mid = { x:(arr[0].x+arr[1].x)/2, y:(arr[0].y+arr[1].y)/2 };
      if(lastPinch > 0){
        var s2 = sph(); s2.r *= lastPinch/dist; applySph(s2);
        if(prevMid) pan(mid.x - prevMid.x, mid.y - prevMid.y);
      }
      lastPinch = dist; prevMid = mid;
      return;
    }
    if(prev.btn === 2 || e.shiftKey){ pan(dx, dy); return; }
    var s = sph();
    s.th -= dx*0.0052; s.ph -= dy*0.0052;
    applySph(s);
    var now = performance.now(), dtE = Math.max(8, now - lastMoveT)/1000; lastMoveT = now;
    camVelTh = camVelTh*0.6 + THREE.MathUtils.clamp(-dx*0.0052/dtE, -3.2, 3.2)*0.4;
    camVelPh = camVelPh*0.6 + THREE.MathUtils.clamp(-dy*0.0052/dtE, -3.2, 3.2)*0.4;
  });
  function endPointer(e){
    var wasClick = pointers.size === 1 && moved < 6 && performance.now() - downTime < 450;
    pointers.delete(e.pointerId);
    if(pointers.size < 2){ lastPinch = 0; prevMid = null; }
    if(pointers.size === 0) camDragging = false;
    if(wasClick && !pickAt(e.clientX, e.clientY) && S.selected){ S.selected = null; renderInfo(); }   /* R96 面板关闭修复：点画布空白处关闭信息面板（点中设备 pickAt 命中则切换不关；拖拽 wasClick=false 不关） */
  }
  el.addEventListener("pointerup", endPointer);
  el.addEventListener("pointercancel", endPointer);
  el.addEventListener("wheel", function(e){
    e.preventDefault();
    userTakeover();
    var s = sph(); s.r *= Math.exp(e.deltaY*0.0011); applySph(s);
  }, { passive:false });
  el.addEventListener("contextmenu", function(e){ e.preventDefault(); });
  /* 画布触摸拖动再拦截一层（全局守卫已在 body 后注册 document 捕获拦截，这里是画布本地兜底，配合 CSS touch-action:none） */
  el.addEventListener("touchmove", function(e){ e.preventDefault(); }, { passive:false });
  /* R4：resize 节流——同一帧内多次 resize 只在下一帧合并处理一次，避免拖拽窗口时反复 setSize/投影重算 */
  var resizeQueued = false;
  addEventListener("resize", function(){
    if(resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(function(){
      resizeQueued = false;
      if(!camera || !renderer) return;
      camera.aspect = innerWidth/innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    });
  });
}

