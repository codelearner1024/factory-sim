"use strict";
/* ================================================================
   [M2/M3] 场景层 + 设备层 — 纯程序化建模（无外部资产）
   D = 渲染侧动态对象注册表（液面/转盘/叉车/灯材质…），由 builder 填充、由
   updateScene() 每帧驱动；D 只存「长什么样」，不存业务数值（业务数值在 S/stations/lines）。
   LINE_Z = 各产线 z 坐标，由 CONFIG.lineCount × CONFIG.lineSpacing 居中派生：
   加产线只改 CONFIG.lineCount，这里的坐标、buildLine 循环、碰撞盒、开线控件自动跟随。
   ================================================================ */
var LINE_Z = [];
for(var _lz=0; _lz<CONFIG.lineCount; _lz++) LINE_Z.push((_lz - (CONFIG.lineCount-1)/2) * CONFIG.lineSpacing);
var D = { blendLiquids:[], blendDiscs:[], agitators:[], sightLiquids:[], lineDyn:[], forklifts:[], roofMats:[], stripeMats:[], stLamp:{}, whCases:null, whTarget:CONFIG.whBaseCases, truck:null, crane:null, steam:null, steamPos:null, wallMeshes:[], wallMat:null, rackMeshes:[], rackMats:[], tankMeshes:[], tankMat:null, whTape:null,
  /* V5 新分区动态注册：cip={lampMat,liquids,pumps} 清洗站可视状态 / workers 巡检工人 / agv 送托盘小车 / boilerSmoke 锅炉烟囱烟气 */
  cip:null, workers:[], crew:null, agv:null, boilerSmoke:null, boilerSmokePos:null,
  /* 调配工艺可视注册：blendFlow[source]={mat（管路流动材质）, lampMat（阀门指示）, wheel（阀门手轮组）, pumpMat（来源泵灯）}，由 updateScene 按 BP 阶段驱动 */
  blendFlow:{}, blendMainMat:null,
  /* R1 杀菌链可视注册：sterFlow[seg]={mat,lampMat} 分段管路/段灯（preheat/homog/uht/cooling/aseptic）；
   * asepticLiquids[] 无菌罐液位柱（按 ASEPTIC.stock 顺序充填驱动，不再随机正弦）；sterPlates 动态参数牌（UHT 温度/保持 + 均质压力，画布纹理低频重绘）；
   * STER_DYN 显示值在 updateScene 定义（向工艺目标趋近/待机回落） */
  sterFlow:{}, asepticLiquids:[], sterPlates:{},
  /* R2 联动可视注册：utilDyn = 公用工程动态件（锅炉火焰/表针、空压灯与机组、水处理液位/RO 灯、冷库门/机组灯，由 updateScene 按 UTIL 驱动）；
   * whCasePos/whTapePos = 货架箱位坐标（FIFO 窗口渲染用）；rawTanker = 原料罐车组（按 RAW.tanker 在卸料位/场外间滑动） */
  utilDyn:{}, whCasePos:[], whTapePos:[], rawTanker:null,
  /* R14 码垛机动态注册：palletizer = { bridge / column / gripper / fingers[] / palletG / casesMesh /
   * lampMat }——桥架/抓手/托盘组逐帧位姿、灯材质逐帧改色、箱实例逐帧排布，登记在此使 R7 合并
   * 按注册集排除（门架/围栏/输送带架等未登记静止件照常合并）。 */
  palletizer:null,
  /* R13 夜班视觉注册表：shiftLights{hemi/sun/amb}、nightWindowMats（墙面窗带 + 控制室玻璃，
   * 注册后 merge 逻辑按热材质排除、不会把发光量冻进合并桶）、nightStripMat（天花灯带共用材质）、
   * dayBg/nightBg 两张背景纹理（nightMix>0.5 时切换）。 */
  shiftLights:null, nightWindowMats:[], nightStripMat:null, dayBg:null, nightBg:null, nightBgOn:false,
  /* R5 静态合并注册：staticGroups = 纯静态 builder 根组（backdrop/signage/safety/qcLab/peopleGround），
   * 建场末尾由 mergeAllStaticGroups() 按材质签名合并（见 buildScene 前 R5 一节）；mergeStats = 合并前后网格数实测 */
  staticGroups:[], mergeStats:null };
var clickables = [];
var scene, camera, renderer, bottleMat, blendLiquidMat, sightLiquidMat;

var matCache = {};
function M(color, rough, metal){
  var key = color+"|"+rough+"|"+metal;
  if(!matCache[key]) matCache[key] = new THREE.MeshStandardMaterial({ color:color, roughness:rough, metalness:metal });
  return matCache[key];
}
/* R3 材质分级：预设材质一律读 CONFIG.mats，禁止在此另写散值——STEEL = 不锈钢（罐体/罐壁，镜面感靠
 * buildScene 的 PMREM 环境反射）、DARKSTEEL = 结构钢件、MACH = 涂装机架设备面；其余为哑光/塑料/木纸类。 */
/* R4 材质去重：视管玻璃管全厂 5 处共用一个实例（静态半透明玻璃，无任何逐机动态改色/改透明度），与 GLASSMAT 同思路懒建共享 */
var SIGHTTUBE = new THREE.MeshStandardMaterial({ color:0xdff2f8, transparent:true, opacity:0.35, roughness:0.1 });
var STEEL = M(0xd8dee2, CONFIG.mats.stainless.rough, CONFIG.mats.stainless.metal),
    DARKSTEEL = M(0x707880, CONFIG.mats.frame.rough, CONFIG.mats.frame.metal),
    MACH = M(0xdfe6e9, CONFIG.mats.machine.rough, CONFIG.mats.machine.metal),
    DARK = M(0x23272b,0.9,0.0), ORANGE = M(0xe07b26,0.6,0.1), FORKY = M(0xf2b01e,0.55,0.15),
    CARDB = M(0xb08954,0.9,0.0), WOOD = M(0x9a7648,0.85,0.0), CONC = M(0xb4bab2,0.95,0.0);

function B(parent,w,h,d,mat,x,y,z){ /* y = bottom */
  var ms = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
  ms.position.set(x, y+h/2, z); ms.castShadow = true; ms.receiveShadow = true;
  parent.add(ms); return ms;
}
function CY(parent,rt,rb,h,mat,x,y,z,seg){ /* y = bottom */
  var ms = new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg||24), mat);
  ms.position.set(x, y+h/2, z); ms.castShadow = true; ms.receiveShadow = true;
  parent.add(ms); return ms;
}
function hitbox(parent,w,h,d,x,y,z,sel){
  var ms = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), new THREE.MeshBasicMaterial({ transparent:true, opacity:0, depthWrite:false, colorWrite:false }));
  ms.position.set(x, y+h/2, z); ms.userData.sel = sel;
  ms.layers.set(1);   /* R7：点选盒移到 1 号图层——相机只启 0 层故永不绘制（省每帧 draw call），pickAt 的射线单独启 1 层照常命中；遮挡射线 occRay 用默认 0 层、不受影响 */
  parent.add(ms); clickables.push(ms); return ms;
}
function canvasTex(w,h,draw){
  var c = document.createElement("canvas"); c.width=w; c.height=h;
  draw(c.getContext("2d"), w, h);
  var t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
/* 双面牌（背靠背双平面）：正面与背面各一块独立牌面、文字各自正向，
 * 从任何一侧看都可读——禁止用单个平面开 DoubleSide，那样背面文字会镜像。
 * signMesh / nameplateMesh 都经此构造，新增牌子不要绕过它。 */
function doubleSidedSign(tex, w, h){
  var grp = new THREE.Group();
  var geo = new THREE.PlaneGeometry(w, h);
  var mat = new THREE.MeshBasicMaterial({ map:tex, side:THREE.FrontSide });
  var board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), M(0x14181c, 0.8, 0.2)); grp.add(board);
  var f = new THREE.Mesh(geo, mat); f.position.z = 0.03; grp.add(f);
  var b = new THREE.Mesh(geo, mat); b.position.z = -0.03; b.rotation.y = Math.PI; grp.add(b);
  return grp;
}
function signMesh(text, sub, w, color){
  var tex = canvasTex(512,160,function(ctx){
    ctx.fillStyle = "#0d1813"; ctx.fillRect(0,0,512,160);
    ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.strokeRect(8,8,496,144);
    ctx.fillStyle = "#f2f7f4"; ctx.font = '900 56px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif'; ctx.textAlign = "center";
    ctx.fillText(text, 256, 74);
    ctx.fillStyle = "#9fb3a8"; ctx.font = '500 29px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(sub, 256, 122);
  });
  return doubleSidedSign(tex, w, w*160/512);
}
/* 设备铭牌：深底黄字小牌（名称 + 英文/型号行），贴在设备正面或立杆上。
 * 与 signMesh（区域大牌）的区别：铭牌 w≈2~3、单行主标题，供近距离辨认单台设备。 */
function nameplateMesh(title, sub, w){
  var tex = canvasTex(512,128,function(ctx){
    ctx.fillStyle = "#1c2320"; ctx.fillRect(0,0,512,128);
    ctx.strokeStyle = "#f2b01e"; ctx.lineWidth = 5; ctx.strokeRect(6,6,500,116);
    ctx.fillStyle = "#f5f2e8"; ctx.font = '900 52px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif'; ctx.textAlign = "center";
    ctx.fillText(title, 256, 62);
    ctx.fillStyle = "#a8b5ad"; ctx.font = '500 27px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(sub, 256, 104);
  });
  return doubleSidedSign(tex, w, w*128/512);
}
/* 区域立牌：双立柱 + signMesh 大牌，立在分区入口地面（不依附设备，巡游/俯瞰时也能读）。 */
function zoneStand(parent, title, sub, color, x, z, ry){
  var grp = new THREE.Group(); grp.position.set(0, 0, 0); parent.add(grp);
  CY(grp, 0.07, 0.07, 3.1, DARKSTEEL, x-1.5, 0, z, 8).castShadow = false;
  CY(grp, 0.07, 0.07, 3.1, DARKSTEEL, x+1.5, 0, z, 8).castShadow = false;
  var s = signMesh(title, sub, 7.5, color);
  s.position.set(x, 3.55, z); s.rotation.y = ry || 0; grp.add(s);
  return grp;
}
/* ---------------- [M2] 标识系统 buildSignage（V4 新增） ----------------
 * 为什么集中一处：区域牌与设备铭牌只依赖「坐标 + 名称」，与设备 builder 解耦，
 * 接手人对图索骥/改名/挪位只改本函数；坐标系与厂房一致（x 西→东，z 北→南）。
 * 已有标识（buildShell 内）：原料罐区/调配·杀菌/成品仓库/月台 挂牌 + 每线挂牌，本函数补齐其余分区与单机铭牌。 */
function buildSignage(){
  var g = new THREE.Group(); scene.add(g); D.staticGroups.push({ root:g, label:"标识牌面" });   /* R5：纯静态组，登记待合并（立柱/牌板按材质合并，牌面按各自贴图保留） */
  /* --- 区域立牌（分区入口） --- */
  zoneStand(g, "灌装车间", "FILLING HALL · "+CONFIG.lineCount+" 线并行", "#2fbf8f", -14, 54, Math.PI);       // 灌装区南入口
  zoneStand(g, "包装区", "膜包 · 装箱 · 机械臂", "#e07b26", 62, 54, Math.PI);            // 包装区南入口
  zoneStand(g, "杀菌 UHT 区", "UHT + 板式换热器", "#f87171", -6, 31, 0);              // UHT 前
  zoneStand(g, "调配区", "BLENDING · 调配罐群", "#f5a623", -46, 39, 0);                // 调配区南侧
  /* --- V5 北侧公用工程带立牌（各分区南入口，面朝厂房） --- */
  zoneStand(g, "水处理区", "原水 · 过滤 · RO 反渗透", "#60a5fa", -91, -43.2, 0);
  zoneStand(g, "空压站", "AIR COMPRESSOR · 螺杆机组", "#f5a623", -58, -43.2, 0);
  zoneStand(g, "CIP 清洗站", "酸 · 碱 · 热水 · 就地清洗", "#2fbf8f", -29, -43.2, 0);
  zoneStand(g, "锅炉 · 蒸汽站", "STEAM · 供 UHT 杀菌", "#f87171", 4, -43.2, 0);
  zoneStand(g, "质检实验室", "QC LAB · 理化 / 微生物", "#b48ce8", 36, -44.2, 0);
  zoneStand(g, "冷库", "COLD STORE · −22℃ 低温周转", "#7dd3fc", 82, -41.8, 0);
  /* --- 设备铭牌（单机辨认，朝南即朝常用机位） --- */
  function plate(title, sub, w, x, y, z, ry){
    var p = nameplateMesh(title, sub, w); p.position.set(x, y, z); p.rotation.y = ry || 0; g.add(p); return p;
  }
  plate("原料储罐", "RAW TANK · ×6", 3.2, -88, 8.6, 20.6, 0);
  plate("调配罐", "BLENDING TANK", 2.6, -34, 6.6, 21.2, 0);
  plate("UHT 杀菌机", "UHT STERILIZER", 3.0, -25, 8.9, -8.9, 0);
  plate("板式换热器", "PLATE HEAT EXCHANGER", 2.8, -16.2, 6.1, -5.2, 0);
  LINE_Z.forEach(function(lz, i){
    plate("旋转灌装机", "ROTARY FILLER · "+CONFIG.fillerHeads+" 头", 3.2, 5.5, 7.8, lz+4.7, 0);
    plate("封盖机", "CAPPER", 2.2, 16.5, 5.6, lz+3.2, 0);
    plate("贴标机", "LABELER", 2.2, 26, 4.2, lz+1.9, 0);
    plate("检重剔除", "CHECKWEIGHER", 2.2, 31, 4.4, lz+3.3, 0);
    plate("膜包机", "SHRINK WRAPPER", 2.4, 44, 3.9, lz+2.1, 0);
    plate("装箱机 · 机械臂", "PACKER + ROBOT", 2.6, 54, 4.4, lz+2.2, 0);
  });
  plate("立体货架", "HIGH-BAY RACK · 3排×3层", 3.4, 100, 10.6, -30, -Math.PI/2);
  /* --- V5 新分区设备铭牌 --- */
  plate("原水罐", "RAW WATER TANK", 2.6, -102, 5.6, -50.75, 0);
  plate("RO 反渗透", "REVERSE OSMOSIS", 2.6, -84, 2.8, -52.72, 0);
  plate("螺杆空压机", "AIR COMPRESSOR · ×2", 2.8, -63, 1.55, -50.12, 0);
  plate("储气罐", "AIR RECEIVER", 2.2, -52.5, 4.4, -52.35, 0);
  plate("CIP 酸罐", "ACID TANK", 2.0, -37, 4.5, -53.05, 0);
  plate("CIP 碱罐", "CAUSTIC TANK", 2.0, -29, 4.5, -53.05, 0);
  plate("CIP 热水罐", "HOT WATER TANK", 2.2, -21, 4.5, -53.05, 0);
  plate("卧式锅炉", "BOILER · 蒸汽发生", 2.8, 0, 4.2, -51.72, 0);
  plate("留样柜", "SAMPLE RETENTION", 2.2, 25.65, 2.9, -52.5, Math.PI/2);
  plate("制冷机组", "REFRIGERATION · ×3", 3.0, 82, 5.6, -62.62, Math.PI);
  /* --- 扩容细化轮新增设备铭牌 --- */
  plate("罐车卸料泵台", "UNLOADING PUMPS", 2.8, -70, 3.0, 30.2, 0);
  plate("原料暂存称量罐", "WEIGHING TANK", 2.6, -63.5, 5.8, 29.6, 0);
  plate("高压均质机", "HOMOGENIZER", 2.6, -32, 5.4, 26.4, 0);
  plate("分拣复核工位", "SORTING & CHECK", 2.8, 74, 4.6, 20.6, 0);
  plate("托盘缠绕膜机", "PALLET WRAPPER", 2.6, 73, 4.4, -15.6, 0);
  plate("分汽缸", "STEAM HEADER", 2.4, 8.5, 5.0, -48.7, 0);
  plate("CIP 回收罐", "RECOVERY TANK", 2.4, -13, 5.9, -52.7, 0);
  plate("留样冷藏柜", "SAMPLE FRIDGE · 2-8℃", 2.4, 30.5, 3.6, -46.9, 0);
}

/* ---------- [M3] 设备层 · 共享部件工厂（所有设备小件从这里取，禁止各 builder 内重复造） ----------
 * 清单：gaugeMesh 仪表盘 / handwheel 阀门手轮 / flange 法兰 / controlCabinet 电控柜 /
 * alarmTower 三色报警灯柱 / railingRun 平台护栏 / ladder 爬梯 / starWheel 进瓶星轮 /
 * lamp 状态灯球（材质由 setLamp 按 STATUS 着色）。新增通用小件请加到本节并登记到此清单。 */
var GLASSMAT = null, SCREENMAT = null, PAPERMAT = null, FENCEMAT = null;
function gaugeMesh(r){
  var grp = new THREE.Group();
  var faceTex = canvasTex(128,128,function(ctx){
    ctx.fillStyle = "#f4f6f2"; ctx.beginPath(); ctx.arc(64,64,60,0,6.29); ctx.fill();
    ctx.strokeStyle = "#2b3430"; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = "#2b3430";
    for(var a=0;a<12;a++){ var th = a/12*6.283; ctx.save(); ctx.translate(64+Math.cos(th)*46, 64+Math.sin(th)*46); ctx.rotate(th+1.571); ctx.fillRect(-2,-9,4,18); ctx.restore(); }
    ctx.fillStyle = "#c0392b"; ctx.beginPath(); ctx.arc(64,64,7,0,6.29); ctx.fill();
  });
  var face = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshBasicMaterial({ map:faceTex }));
  face.position.z = 0.07; grp.add(face);
  var rim = new THREE.Mesh(new THREE.TorusGeometry(r, r*0.14, 8, 20), DARKSTEEL); grp.add(rim);
  var body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.12, 20), DARKSTEEL); body.rotation.x = Math.PI/2; grp.add(body);
  var needle = new THREE.Mesh(new THREE.BoxGeometry(0.05, r*0.78, 0.03), new THREE.MeshBasicMaterial({ color:0xc0392b }));
  needle.geometry.translate(0, r*0.32, 0); needle.position.z = 0.1; needle.rotation.z = -0.7 + Math.random()*1.1; grp.add(needle);
  grp.userData.needle = needle;   /* R2：动态仪表（分汽缸/储气压力）经此句柄驱动表针，静态表保持随机初位 */
  return grp;
}
function handwheel(parent, x, y, z, r, ry){
  var grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = ry || 0; parent.add(grp);
  var rim = new THREE.Mesh(new THREE.TorusGeometry(r, r*0.16, 8, 18), M(0xc0392b,0.5,0.3)); grp.add(rim);
  for(var sp=0; sp<3; sp++){ var bar = new THREE.Mesh(new THREE.BoxGeometry(r*1.9, r*0.16, r*0.16), M(0xc0392b,0.5,0.3)); bar.rotation.z = sp*Math.PI/3; grp.add(bar); }
  var hub = new THREE.Mesh(new THREE.CylinderGeometry(r*0.24, r*0.24, 0.16, 10), DARKSTEEL); hub.rotation.x = Math.PI/2; grp.add(hub);
  return grp;
}
function flange(parent, x, y, z, r){
  var f = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.14, 14), DARKSTEEL);
  f.position.set(x, y, z); f.castShadow = false; parent.add(f); return f;
}
function controlCabinet(parent, x, y, z, ry, accent){
  if(!SCREENMAT) SCREENMAT = new THREE.MeshBasicMaterial({ color:0x8fd8f2 });
  var grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = ry || 0; parent.add(grp);
  B(grp, 1.5, 2.3, 0.55, DARKSTEEL, 0, 0, 0);
  B(grp, 1.34, 2.14, 0.04, M(0x5d686e,0.6,0.4), 0, 0.08, 0.28).castShadow = false;
  var scr = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.62), SCREENMAT); scr.position.set(0, 1.62, 0.31); grp.add(scr);
  var scrBar = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.14), new THREE.MeshBasicMaterial({ color: accent || 0x2fbf8f })); scrBar.position.set(0, 1.38, 0.31); grp.add(scrBar);
  [0xf87171, 0x2fbf8f, 0xf5a623].forEach(function(c, bi){
    var btn = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 10), new THREE.MeshStandardMaterial({ color:c, roughness:0.4, emissive:c, emissiveIntensity:0.35 }));
    btn.rotation.x = Math.PI/2; btn.position.set(-0.38 + bi*0.38, 1.08, 0.3); grp.add(btn);
  });
  for(var v=0; v<4; v++) B(grp, 1.0, 0.05, 0.03, DARK, 0, 0.22 + v*0.13, 0.29).castShadow = false;
  B(grp, 0.5, 0.28, 0.04, M(accent || 0x2fbf8f, 0.6, 0.1), -0.38, 0.62, 0.29).castShadow = false;
  return grp;
}
function alarmTower(parent, x, y, z){
  CY(parent, 0.05, 0.05, 0.55, DARK, x, y, z, 8).castShadow = false;
  [0xf87171, 0xf5a623, 0x2fbf8f].forEach(function(c, li){
    var seg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 12), new THREE.MeshStandardMaterial({ color:c, emissive:c, emissiveIntensity: li===2 ? 1.1 : 0.25, roughness:0.35, transparent:true, opacity:0.92 }));
    seg.position.set(x, y + 0.65 + li*0.21, z); parent.add(seg);
  });
}
function railingRun(parent, x1, z1, x2, z2, y, h){
  var len = Math.hypot(x2-x1, z2-z1), n = Math.max(1, Math.round(len/2.2));
  for(var rp=0; rp<=n; rp++){
    var px = x1 + (x2-x1)*rp/n, pz = z1 + (z2-z1)*rp/n;
    CY(parent, 0.045, 0.045, h, FORKY, px, y, pz, 6).castShadow = false;
  }
  [h, h*0.55].forEach(function(hh){
    var bar = B(parent, Math.abs(x2-x1) > Math.abs(z2-z1) ? len : 0.07, 0.07, Math.abs(z2-z1) >= Math.abs(x2-x1) ? len : 0.07, FORKY, (x1+x2)/2, y + hh - 0.07, (z1+z2)/2);
    bar.castShadow = false;
  });
}
function ladder(parent, x, z, y0, h, ry){
  var grp = new THREE.Group(); grp.position.set(x, y0, z); grp.rotation.y = ry || 0; parent.add(grp);
  B(grp, 0.07, h, 0.07, DARKSTEEL, -0.28, 0, 0).castShadow = false;
  B(grp, 0.07, h, 0.07, DARKSTEEL, 0.28, 0, 0).castShadow = false;
  for(var rg=0.4; rg<h; rg+=0.42) B(grp, 0.56, 0.05, 0.05, DARKSTEEL, 0, rg, 0).castShadow = false;
  return grp;
}
function starWheel(r, teeth){
  var grp = new THREE.Group();
  var disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.16, 24), M(0xe8e2cf,0.5,0.05)); grp.add(disc);
  for(var tw=0; tw<teeth; tw++){
    var a = tw/teeth*Math.PI*2;
    var tooth = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.34), M(0xe8e2cf,0.5,0.05));
    tooth.position.set(Math.cos(a)*(r+0.1), 0, Math.sin(a)*(r+0.1)); tooth.rotation.y = -a; grp.add(tooth);
  }
  var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 10), DARKSTEEL); grp.add(hub);
  return grp;
}

function lamp(parent, x, y, z, r){
  var mat = new THREE.MeshStandardMaterial({ color:0x2c3430, emissive:0x8b9a92, emissiveIntensity:0.7, roughness:0.4 });
  var s = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat);
  s.position.set(x, y, z); parent.add(s);
  return mat;
}

/* ---------- [M3] 安全标识小件（V5 新增，全厂统一复用） ----------
 * hazardBarrier 黄黑警戒围栏 / firePoint 消防点位（器材柜+灭火器） / exitSign 安全出口绿标。
 * 与 FENCEMAT 的区别：hazardBarrier 是地面独立围栏（双面斜纹板），用于危险区隔离。 */
var HAZARDTEX = null;
function hazardBarrier(parent, x1, z1, x2, z2){
  if(!HAZARDTEX){
    HAZARDTEX = canvasTex(128,64,function(ctx){
      ctx.fillStyle = "#f2b01e"; ctx.fillRect(0,0,128,64);
      ctx.fillStyle = "#191919";
      for(var s=-1; s<4; s++){ ctx.beginPath(); ctx.moveTo(s*48,64); ctx.lineTo(s*48+32,0); ctx.lineTo(s*48+56,0); ctx.lineTo(s*48+24,64); ctx.fill(); }
    });
    HAZARDTEX.wrapS = THREE.RepeatWrapping;
  }
  var len = Math.hypot(x2-x1, z2-z1), n = Math.max(1, Math.round(len/2.4));
  for(var hp=0; hp<=n; hp++){
    CY(parent, 0.05, 0.05, 1.05, FORKY, x1+(x2-x1)*hp/n, 0, z1+(z2-z1)*hp/n, 6).castShadow = false;
  }
  var tex = HAZARDTEX.clone(); tex.needsUpdate = true; tex.repeat.set(Math.max(1, Math.round(len/1.6)), 1);
  var panel = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.52), new THREE.MeshBasicMaterial({ map:tex, side:THREE.DoubleSide }));
  panel.position.set((x1+x2)/2, 0.76, (z1+z2)/2);
  panel.rotation.y = Math.atan2(-(z2-z1), x2-x1);
  parent.add(panel);
  var rail = B(parent, Math.abs(x2-x1) > Math.abs(z2-z1) ? len : 0.06, 0.06, Math.abs(z2-z1) >= Math.abs(x2-x1) ? len : 0.06, FORKY, (x1+x2)/2, 1.02, (z1+z2)/2);
  rail.castShadow = false;
  return panel;
}
function firePoint(parent, x, z, ry){
  var grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry || 0; parent.add(grp);
  B(grp, 0.95, 1.5, 0.42, M(0xc22e2e,0.55,0.2), 0, 0, 0);                       // 消防器材柜（红）
  B(grp, 0.8, 0.34, 0.05, M(0xf5f2e8,0.7,0), -0.4+0.4, 0.95, 0.22).castShadow = false; // 柜面白标区（左半）
  var cross1 = B(grp, 0.3, 0.09, 0.05, M(0xc22e2e,0.6,0.1), 0, 1.06, 0.23); cross1.castShadow = false;
  var cross2 = B(grp, 0.09, 0.3, 0.05, M(0xc22e2e,0.6,0.1), 0, 1.06, 0.23); cross2.castShadow = false;
  CY(grp, 0.11, 0.13, 0.52, M(0xd92c2c,0.45,0.2), 0.72, 0, 0.1, 10);            // 手提灭火器
  CY(grp, 0.05, 0.05, 0.16, DARK, 0.72, 0.52, 0.1, 8).castShadow = false;
  CY(grp, 0.16, 0.16, 0.75, M(0xc22e2e,0.5,0.3), -0.75, 0, 0.1, 12);            // 消防栓立管
  CY(grp, 0.2, 0.2, 0.12, DARKSTEEL, -0.75, 0.75, 0.1, 12).castShadow = false;
  return grp;
}
function exitSign(parent, x, y, z, ry){
  var grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = ry || 0; parent.add(grp);
  B(grp, 1.7, 0.52, 0.12, M(0x0d5136,0.6,0.1), -0.85, -0.26, 0).castShadow = false;
  var tex = canvasTex(256,80,function(ctx){
    ctx.fillStyle = "#0e7a44"; ctx.fillRect(0,0,256,80);
    ctx.fillStyle = "#ffffff"; ctx.font = '900 40px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif'; ctx.textAlign = "center";
    ctx.fillText("安全出口", 118, 55);
    ctx.beginPath(); ctx.moveTo(196,26); ctx.lineTo(238,40); ctx.lineTo(196,54); ctx.fill(); // 箭头
  });
  var face = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5), new THREE.MeshBasicMaterial({ map:tex }));
  face.position.z = 0.07; grp.add(face);
  var faceB = new THREE.Mesh(face.geometry, face.material); faceB.position.z = -0.07; faceB.rotation.y = Math.PI; grp.add(faceB); // 背面同文正向（不镜像）
  var glow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5), new THREE.MeshBasicMaterial({ color:0x2fe07c, transparent:true, opacity:0.25 }));
  glow.position.z = 0.075; grp.add(glow);
  return grp;
}

