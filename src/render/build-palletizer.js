"use strict";
/* ================================================================
   [M2] R14 · 自动码垛机工位 buildPalletizer（包装线末端 · 龙门整层码垛）
   位置在包装下线簇内（缠膜机东侧、暂存位西侧）：进料输送带自中线出瓶端北上 →
   成层台（z=-11.2）→ 托盘位（66.6,-16.5）；龙门双轨沿 z 跨两工位，桥架带整层
   夹持抓手往返：成层台攒满一层 → 下降夹持 → 抬升 → 移至托盘位 → 下降放层 →
   返回。满托沿出托辊道向东滑到下线暂存位（与 PAL.slideT 同步），AGV 再叉走。
   安全围栏三面半围合，进料口与出托口各设一对光栅立柱；状态灯塔与 PAL 同源
   （绿=码垛中 / 琥珀=满托或滑出 / 灰=待机）。动态件登记 D.palletizer（R7 合并
   排除），门架/围栏/输送带架等静止件照常参与合并。箱实例为单个 InstancedMesh
   （R32 扩容后 = 托盘 25 + 成层 5 + 输送带 10 + 缓冲架队列 50），瓶账另走蓝灰
   实例，每帧按 PAL 状态排布，见 updatePalletizerVisual——任何一箱都不会凭空
   出现在托盘上，账上有多少、画面就画多少（PAL.segVis 逐帧回写计数可断言）。
   ================================================================ */
var PAL_LAYER_OFF = [[-1.0,-0.42],[0,-0.42],[1.0,-0.42],[-0.5,0.42],[0.5,0.42]];   /* 一层 5 箱的码放位（相对托盘/成层台中心） */
var PAL_DUMMY = null;
/* R32：箱实例容量（托盘 25 + 成层 5 + 输送带 10 + 缓冲架队列 50 = CONFIG.r32.caseInstCap）
 * 与瓶账实例容量；缓冲架网格坐标（输送带西侧架面，线性序 → 列/行/层，架面 y 与输送带齐平）。 */
var PAL_CASE_CAP = 90, PAL_BANK_CAP = 46;
function palBufPos32(idx){
  var C = CONFIG.r32, per = C.bufferCols * C.bufferRows;
  var layer = Math.floor(idx / per), k = idx % per, col = k % C.bufferCols, row = Math.floor(k / C.bufferCols);
  return [64.35 + col * 1.0, 0.78 + layer * 0.62, -9.4 + row * 0.84];
}
function buildPalletizer(){
  var g = new THREE.Group(); scene.add(g);
  var PX = CONFIG.r14.pos.x, FORM_Z = CONFIG.r14.pos.formZ, PAL_Z = CONFIG.r14.pos.palletZ;
  /* 单元地面框线（黄框，与暂存位同语言） */
  [[63.4,-22.6,6.4,0.18],[63.4,-10.08,6.4,0.18],[63.4,-22.6,0.18,12.7],[69.62,-22.6,0.18,12.7]].forEach(function(fr){
    var fm = new THREE.Mesh(new THREE.PlaneGeometry(fr[2], fr[3]), new THREE.MeshBasicMaterial({ color:0xf2b01e, transparent:true, opacity:0.7 }));
    fm.rotation.x = -Math.PI/2; fm.position.set(fr[0]+fr[2]/2, 0.04, fr[1]+fr[3]/2); g.add(fm);
  });
  /* --- 进料输送带（辊道床 + 导轨 + 头端分流罩：箱子从罩下出来，不凭空出现） --- */
  B(g, 1.5, 0.8, 8.0, DARKSTEEL, PX, 0, -6.6).castShadow = false;
  for(var rz=-10.2; rz<=-3.2; rz+=0.8){ var rl = CY(g, 0.07, 0.07, 1.3, STEEL, PX, 0.8, rz, 8); rl.rotation.z = Math.PI/2; rl.castShadow = false; }
  B(g, 0.08, 0.3, 8.0, STEEL, PX-0.79, 0.8, -6.6).castShadow = false;
  B(g, 0.08, 0.3, 8.0, STEEL, PX+0.79, 0.8, -6.6).castShadow = false;
  [[-0.6,-10.2],[0.6,-10.2],[-0.6,-3.0],[0.6,-3.0]].forEach(function(lp){ B(g, 0.12, 0.85, 0.12, DARK, PX+lp[0], 0, lp[1]).castShadow = false; });
  B(g, 2.0, 1.6, 1.7, MACH, PX, 0.85, -2.75);                                   /* 分流罩（对接中线出瓶端） */
  B(g, 1.5, 1.05, 0.06, DARK, PX, 0.85, -3.62).castShadow = false;              /* 罩口暗面（箱由此出） */
  B(g, 0.7, 0.6, 0.5, DARKSTEEL, PX+1.15, 0, -3.4).castShadow = false;          /* 带侧电机箱 */
  /* --- R32 进料缓冲架（输送带西侧，架面与输送带齐平）：caseQueue 超出输送带 10 箱的
   * 部分与瓶账折箱（蓝灰）在此全量上架——修前画面最多画 10 箱、瓶账完全不可见，
   * 账上有多少画面看不出来；网格坐标 palBufPos32，容量见 CONFIG.r32。 --- */
  B(g, 2.4, 0.75, 7.0, DARKSTEEL, 64.8, 0, -6.45).castShadow = false;
  B(g, 0.08, 0.3, 7.0, STEEL, 63.68, 0.75, -6.45).castShadow = false;
  B(g, 0.08, 0.3, 7.0, STEEL, 65.92, 0.75, -6.45).castShadow = false;
  var bufPlate = nameplateMesh("进料缓冲架", "待码整箱 · 蓝灰 = 瓶账待成箱", 4.4);
  bufPlate.position.set(63.0, 0, -6.4); bufPlate.rotation.y = Math.PI/2; g.add(bufPlate);
  /* --- 成层台（辊道台面 + 后挡板 + 侧导板） --- */
  B(g, 3.4, 0.75, 2.3, DARKSTEEL, PX, 0, FORM_Z).castShadow = false;
  for(var fr2=-0.8; fr2<=0.8; fr2+=0.4){ var frl = CY(g, 0.06, 0.06, 3.1, STEEL, PX, 0.75, FORM_Z+fr2, 8); frl.rotation.z = Math.PI/2; frl.castShadow = false; }
  B(g, 3.4, 1.0, 0.1, DARK, PX, 0.75, FORM_Z-1.2).castShadow = false;
  B(g, 0.1, 0.5, 2.3, DARK, PX-1.75, 0.75, FORM_Z).castShadow = false;
  B(g, 0.1, 0.5, 2.3, DARK, PX+1.75, 0.75, FORM_Z).castShadow = false;
  /* --- 出托辊道（托盘位 → 暂存位，向东） --- */
  B(g, 4.8, 0.3, 2.0, DARKSTEEL, 68.4, 0, PAL_Z).castShadow = false;
  for(var ox=66.3; ox<=70.5; ox+=0.7){ var orl = CY(g, 0.07, 0.07, 1.8, STEEL, ox, 0.3, PAL_Z, 8); orl.rotation.x = Math.PI/2; orl.castShadow = false; }
  /* --- 龙门架（4 立柱 + 双纵梁 + 端梁 + 线槽） --- */
  [[64.5,-21.6],[64.5,-10.4],[68.7,-21.6],[68.7,-10.4]].forEach(function(lg){
    B(g, 0.34, 5.2, 0.34, FORKY, lg[0], 0, lg[1]);
    B(g, 0.7, 0.1, 0.7, DARKSTEEL, lg[0], 0, lg[1]).castShadow = false;
  });
  B(g, 0.3, 0.4, 12.6, FORKY, 64.5, 5.2, -16.0); B(g, 0.3, 0.4, 12.6, FORKY, 68.7, 5.2, -16.0);
  B(g, 4.9, 0.4, 0.3, FORKY, PX, 5.2, -21.6); B(g, 4.9, 0.4, 0.3, FORKY, PX, 5.2, -10.4);
  B(g, 0.18, 0.18, 12.6, DARK, 64.5, 5.68, -16.0).castShadow = false;
  /* --- 桥架 + 升降柱 + 整层夹持抓手（动态，登记 D.palletizer） --- */
  var bridge = new THREE.Group(); bridge.position.set(PX, 5.05, FORM_Z); scene.add(bridge);
  B(bridge, 4.9, 0.42, 0.55, MACH, 0, -0.42, 0);
  B(bridge, 0.5, 0.5, 0.7, DARKSTEEL, -2.1, -0.5, 0).castShadow = false;
  B(bridge, 0.5, 0.5, 0.7, DARKSTEEL, 2.1, -0.5, 0).castShadow = false;
  B(bridge, 1.3, 0.55, 1.1, ORANGE, 0, -0.97, 0);
  var colGeo = new THREE.BoxGeometry(0.34, 1, 0.34); colGeo.translate(0, -0.5, 0);
  var column = new THREE.Mesh(colGeo, DARKSTEEL); column.position.set(0, -0.9, 0); column.castShadow = true; bridge.add(column);
  var gripper = new THREE.Group(); gripper.position.set(0, -4.2, 0); bridge.add(gripper);
  B(gripper, 3.3, 0.22, 2.05, DARK, 0, 0, 0);                                    /* 夹持板（整层压板） */
  B(gripper, 1.0, 0.5, 0.8, DARKSTEEL, 0, 0.22, 0);
  for(var sc=0; sc<6; sc++) CY(gripper, 0.09, 0.09, 0.12, DARK, -1.25 + (sc%3)*1.25, -0.12, sc<3 ? -0.5 : 0.5, 8).castShadow = false;   /* 压板下吸盘垫 */
  var fingers = [];
  [[-1.68,0,"x"],[1.68,0,"x"]].forEach(function(fp){
    var f = B(gripper, 0.12, 0.66, 1.95, DARKSTEEL, fp[0], -0.66, 0); f.castShadow = false;
    fingers.push({ m:f, base:fp[0], axis:"x" });
  });
  [[-1.0],[1.0]].forEach(function(fp){
    var f = B(gripper, 3.2, 0.66, 0.12, DARKSTEEL, 0, -0.66, fp[0]); f.castShadow = false;
    fingers.push({ m:f, base:fp[0], axis:"z" });
  });
  /* --- 安全围栏（网片三面半围合，进料口/出托口留缺口）+ 光栅立柱 --- */
  var fenceMat = new THREE.MeshBasicMaterial({ color:0xf2b01e, transparent:true, opacity:0.14, side:THREE.DoubleSide, depthWrite:false });
  function fencePanel(w, x, z, ry){
    var p = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.9), fenceMat);
    p.position.set(x, 1.35, z); p.rotation.y = ry || 0; g.add(p);
    B(g, ry ? 0.07 : w, 0.07, ry ? w : 0.07, FORKY, x - (ry ? 0 : w/2), 2.3, z - (ry ? w/2 : 0)).castShadow = false;
  }
  fencePanel(12.3, 63.5, -16.25, Math.PI/2);        /* 西面 */
  fencePanel(6.2, 66.6, -22.4, 0);                  /* 南面 */
  fencePanel(2.2, 64.6, -10.1, 0); fencePanel(2.2, 68.6, -10.1, 0);   /* 北面（中间是进料口） */
  fencePanel(3.8, 69.7, -20.5, Math.PI/2); fencePanel(4.3, 69.7, -12.25, Math.PI/2);   /* 东面（中间是出托口） */
  [[63.5,-22.4],[63.5,-10.1],[69.7,-22.4],[69.7,-18.6],[69.7,-14.4],[69.7,-10.1],[65.7,-10.1],[67.5,-10.1]].forEach(function(pp){
    CY(g, 0.06, 0.06, 2.35, FORKY, pp[0], 0, pp[1], 8).castShadow = false;
  });
  /* 光栅：进料口与出托口各一对立柱 + 红色光点列 */
  var curtMat = new THREE.MeshStandardMaterial({ color:0x3a2323, emissive:0xff2222, emissiveIntensity:1.2, roughness:0.4 });
  [[65.7,-10.1],[67.5,-10.1],[69.7,-18.6],[69.7,-14.4]].forEach(function(cp){
    B(g, 0.14, 1.7, 0.14, DARK, cp[0], 0, cp[1]).castShadow = false;
    for(var cd=0; cd<3; cd++){ var dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), curtMat); dot.position.set(cp[0], 0.5 + cd*0.5, cp[1]); g.add(dot); }
  });
  /* --- 状态灯塔（材质逐台独立，updatePalletizerVisual 按 PAL 驱动） --- */
  CY(g, 0.07, 0.07, 3.4, DARK, 69.3, 0, -22.0, 8).castShadow = false;
  B(g, 0.5, 0.3, 0.5, DARK, 69.3, 3.4, -22.0).castShadow = false;
  var lampMat = lamp(g, 69.3, 3.12, -22.0, 0.17);
  /* --- 空托盘垛（待用，工位西侧） --- */
  for(var ep=0; ep<3; ep++) B(g, 2.9, 0.14, 1.7, WOOD, 64.3, ep*0.16, -13.6).castShadow = false;
  /* --- 托盘组（动态：滑台 + 木托盘，随满托滑出/复位） --- */
  var palletG = new THREE.Group(); palletG.position.set(PX, 0, PAL_Z); scene.add(palletG);
  B(palletG, 3.3, 0.08, 2.1, DARKSTEEL, 0, 0.36, 0).castShadow = false;
  B(palletG, 3.0, 0.14, 1.8, WOOD, 0, 0.44, 0).castShadow = false;
  /* --- 箱实例（动态：托盘 25 + 成层 5 + 输送带 10 + 缓冲架队列 50 = PAL_CASE_CAP；
   * R32 前容量 40、输送带只画 10 箱，caseQueue 11..60 与瓶账在画面上不存在） --- */
  var caseGeo = new THREE.BoxGeometry(0.95, 0.62, 0.78); caseGeo.translate(0, 0.31, 0);
  var casesMesh = new THREE.InstancedMesh(caseGeo, new THREE.MeshStandardMaterial({ color:0xb08954, roughness:0.9 }), PAL_CASE_CAP);
  casesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  casesMesh.frustumCulled = false; casesMesh.castShadow = false;
  scene.add(casesMesh);
  /* --- R32 瓶账实例（蓝灰箱体：未成箱瓶料的折箱计，与整箱同架续排、颜色区分） --- */
  var bankGeo = new THREE.BoxGeometry(0.95, 0.62, 0.78); bankGeo.translate(0, 0.31, 0);
  var bankMesh = new THREE.InstancedMesh(bankGeo, new THREE.MeshStandardMaterial({ color:0x87a7c7, roughness:0.85 }), PAL_BANK_CAP);
  bankMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bankMesh.frustumCulled = false; bankMesh.castShadow = false;
  scene.add(bankMesh);
  PAL_DUMMY = new THREE.Object3D();
  /* --- 铭牌 + 点选 --- */
  var pPlate = nameplateMesh("自动码垛机", "龙门整层码垛 · 460 箱/分", 5.2);
  pPlate.position.set(62.4, 0, -16.2); pPlate.rotation.y = Math.PI/2; g.add(pPlate);
  hitbox(g, 6.4, 5.6, 12.7, PX, 0, -16.25, { kind:"palletizer" });
  D.palletizer = { bridge:bridge, column:column, gripper:gripper, fingers:fingers, palletG:palletG,
                   cases:casesMesh, bankCases:bankMesh, lampMat:lampMat, x:PX, formZ:FORM_Z, palZ:PAL_Z };
}
/* R14 码垛机视觉驱动（updateScene 调用，真实 dt）：姿态全部是 PAL 状态的函数——
 * 桥架 z / 夹持板高度 / 指爪开合由 cycleT 分段插值；箱实例按 caseQueue（输送带）/
 * forming（成层台或抓手夹持中）/ curCases（托盘逐层）/ slideT（满托滑出）排布。 */
function updatePalletizerVisual(dt, t){
  var P = D.palletizer; if(!P || !PAL_DUMMY) return;
  var R = CONFIG.r14, st = palletizerState();
  function seg(u, a, b){ return Math.max(0, Math.min(1, (u - a) / (b - a))); }
  function ease(u){ return u*u*(3 - 2*u); }
  /* 状态灯：码垛中绿脉冲 / 满托琥珀闪 / 滑出琥珀常亮 / 待机灰 */
  if(P.lampMat){
    if(st === "working"){ P.lampMat.emissive.set(0x2fbf8f); P.lampMat.emissiveIntensity = 1.5 + Math.sin(t*7)*0.5; }
    else if(st === "full"){ P.lampMat.emissive.set(0xf5a623); P.lampMat.emissiveIntensity = 1.4 + Math.sin(t*9)*0.9; }
    else if(st === "sliding"){ P.lampMat.emissive.set(0xf5a623); P.lampMat.emissiveIntensity = 1.3; }
    else { P.lampMat.emissive.set(0x8b9a92); P.lampMat.emissiveIntensity = 0.35; }
  }
  /* 抓手周期姿态：0-.25 成层台上方下降 → .25-.35 夹持 → .35-.5 抬升 → .5-.65 桥架移至托盘位
   * → .65-.85 下降放层（.8 内核落托）→ .85-1 抬升并返回成层台。非周期时停在成层台上方待命。 */
  var layerIdx = Math.floor(PAL.curCases / R.casesPerLayer);
  var pickY = 0.81 + 0.62, placeY = 0.58 + (layerIdx + 1) * 0.62, travelY = 4.05;
  var bridgeZ = P.formZ, gripY = travelY, clampAmt = 0;
  if(PAL.cycling){
    var u = PAL.cycleT;
    if(u < 0.5) bridgeZ = P.formZ; else if(u < 0.65) bridgeZ = P.formZ + (P.palZ - P.formZ) * ease(seg(u, 0.5, 0.65));
    else if(u < 0.9) bridgeZ = P.palZ; else bridgeZ = P.palZ + (P.formZ - P.palZ) * ease(seg(u, 0.9, 1));
    if(u < 0.25) gripY = travelY + (pickY - travelY) * ease(seg(u, 0, 0.25));
    else if(u < 0.35) gripY = pickY;
    else if(u < 0.5) gripY = pickY + (travelY - pickY) * ease(seg(u, 0.35, 0.5));
    else if(u < 0.65) gripY = travelY;
    else if(u < 0.85) gripY = travelY + (placeY - travelY) * ease(seg(u, 0.65, 0.85));
    else gripY = placeY + (travelY - placeY) * ease(seg(u, 0.85, 1));
    clampAmt = (u >= 0.3 && u < 0.8) ? 1 : 0;
  }
  P.bridge.position.z = bridgeZ;
  P.gripper.position.y = gripY - 5.05;
  P.column.scale.y = Math.max(0.3, (5.05 - 0.9) - (gripY + 0.6));
  P.fingers.forEach(function(f){
    if(f.axis === "x") f.m.position.x = f.base + (f.base < 0 ? 1 : -1) * clampAmt * 0.1;
    else f.m.position.z = f.base + (f.base < 0 ? 1 : -1) * clampAmt * 0.1;
  });
  /* 托盘组：滑出时沿辊道移到目标暂存位（并微微落到地面高度）；其余时间在托盘位 */
  var pg = P.palletG;
  if(PAL.state === "sliding" && PAL.slideEntry){
    var sp = CONFIG.r9.stagePos[PAL.slideEntry.posIdx], e2 = ease(Math.max(0, Math.min(1, PAL.slideT)));
    pg.position.set(P.x + (sp[0] - P.x) * e2, -0.44 * e2, P.palZ + (sp[1] - P.palZ) * e2);
  } else pg.position.set(P.x, 0, P.palZ);
  /* 箱实例排布：同一批实例按状态分槽——托盘垛 / 成层（或抓手夹持）/ 输送带队列 /
   * R32 缓冲架队列（输送带之外的待码整箱，全量）；瓶账折箱走独立蓝灰实例、同架续排。
   * 每帧回写 PAL.segVis 绘制计数，探针据此断言画面 = 账本（queueDrawn 须 = caseQueue、
   * bankDrawn 须 = min(bankCases, 架位余量)，溢出量单列不藏）。 */
  var idx = 0, dm = PAL_DUMMY;
  function putCase(x, y, z){
    if(idx >= PAL_CASE_CAP) return;
    dm.position.set(x, y, z); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); dm.updateMatrix();
    P.cases.setMatrixAt(idx++, dm.matrix);
  }
  var i, j, off;
  for(i = 0; i < PAL.curCases && idx < PAL_CASE_CAP; i++){
    var ly = Math.floor(i / R.casesPerLayer); off = PAL_LAYER_OFF[i % R.casesPerLayer];
    putCase(pg.position.x + off[0], pg.position.y + 0.58 + ly * 0.62, pg.position.z + off[1]);
  }
  for(j = 0; j < PAL.gripperLayer && idx < PAL_CASE_CAP; j++){
    off = PAL_LAYER_OFF[j];
    putCase(P.x + off[0], gripY - 0.62, bridgeZ + off[1]);   /* 抓手夹持中的整层：随桥架横移、随夹持板升降 */
  }
  for(j = 0; j < PAL.forming && idx < PAL_CASE_CAP; j++){
    off = PAL_LAYER_OFF[j];
    putCase(P.x + off[0], 0.81, P.formZ + off[1]);          /* 成层台上正在攒的下一层（与抓手作业并行） */
  }
  var nConv = Math.min(PAL.caseQueue, 10);
  for(j = 0; j < nConv && idx < PAL_CASE_CAP; j++) putCase(P.x, 0.94, -3.4 - j * 0.82);
  var qRack = Math.max(0, PAL.caseQueue - nConv), qDrawn = nConv;
  for(j = 0; j < qRack && idx < PAL_CASE_CAP; j++){ var bp32 = palBufPos32(j); putCase(bp32[0], bp32[1], bp32[2]); qDrawn++; }
  for(; idx < PAL_CASE_CAP; idx++){ dm.position.set(0, -10, 0); dm.scale.set(0.001, 0.001, 0.001); dm.updateMatrix(); P.cases.setMatrixAt(idx, dm.matrix); }
  P.cases.instanceMatrix.needsUpdate = true;
  /* 瓶账折箱（蓝灰）：自缓冲架队列末尾续排，格位与队列共用 palBufPos32 网格 */
  var bankCases = Math.ceil(PAL.bottleBank / R.bottlesPerCase), bDrawn = 0;
  if(P.bankCases){
    var gridCap32 = CONFIG.r32.bufferCols * CONFIG.r32.bufferRows * CONFIG.r32.bufferLayers;
    var bRoom = Math.max(0, Math.min(PAL_BANK_CAP, gridCap32 - qRack));
    for(j = 0; j < bankCases && j < bRoom; j++){
      var bpB = palBufPos32(qRack + j);
      dm.position.set(bpB[0], bpB[1], bpB[2]); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); dm.updateMatrix();
      P.bankCases.setMatrixAt(bDrawn++, dm.matrix);
    }
    for(j = bDrawn; j < PAL_BANK_CAP; j++){ dm.position.set(0, -10, 0); dm.scale.set(0.001, 0.001, 0.001); dm.updateMatrix(); P.bankCases.setMatrixAt(j, dm.matrix); }
    P.bankCases.instanceMatrix.needsUpdate = true;
  }
  PAL.segVis = { queueDrawn: qDrawn, bankDrawn: bDrawn, bankCases: bankCases,
                 queueOverflow: Math.max(0, PAL.caseQueue - qDrawn), bankOverflow: Math.max(0, bankCases - bDrawn) };
}

