"use strict";
/* ---------------- [M2] 分区 builder · 厂房壳体 buildShell ---------------- */
function buildShell(){
  var g = new THREE.Group(); scene.add(g); D.shellGroup97 = g;   /* R97：外壳/地面/屋面根登记，总览与远区唯一常驻室内层 */
  /* outside ground */
  var out = new THREE.Mesh(new THREE.PlaneGeometry(1000,1000), M(0x59615b,1,0));
  out.rotation.x = -Math.PI/2; out.position.y = -1.06; out.receiveShadow = true; g.add(out);
  /* floor slab with painted markings — R3 分区地面：生产区环氧地坪（深灰绿、带轻微反光）/
   * 仓储与月台水泥（浅灰哑光），两区靠同一张颜色贴图分区 + 一张同构粗糙度贴图区分光泽
   * （roughnessMap 绿通道：环氧区灰度 = CONFIG.mats.epoxy.rough，水泥区近白 = concrete.rough），
   * 不引外部图片、全程序纹理。画布坐标约定：x → 世界 x（左西右东），y 向下 → 世界 z 向南（与月台在南侧一致）。 */
  var FW = CONFIG.factory.floorW, FD = CONFIG.factory.floorD;
  function fx(x){ return (x + FW/2) / FW * 1024; }        // 世界 x → 画布 px
  function fz(z){ return (z + FD/2) / FD * 640; }         // 世界 z → 画布 py
  /* R42 卫生三区整面着色（调研报告 1.1/1.3）：一般作业区 = 水泥基底灰、准清洁区 = 灰绿环氧、
   * 清洁作业区（灌装/封盖）= 浅色环氧，分界与既有功能边界对齐、门口带色带；粗糙度贴图同界。
   * 分区范围只认 CONFIG.r42.zones（rect = 世界 [x0,z0,x1,z1]），改分区先改 CONFIG。 */
  var Z42 = CONFIG.r42.zones;
  function zr42(r){ return [fx(r[0]), fz(r[1]), fx(r[2]), fz(r[3])]; }
  var zoneQuasi = zr42(Z42.quasi.rect), zoneCip = zr42(Z42.quasiCip.rect), zoneClean = zr42(Z42.clean.rect);
  function fillZone42(ctx, z){ ctx.fillRect(z[0], z[1], z[2]-z[0], z[3]-z[1]); }
  var floorTex = canvasTex(1024,640,function(ctx,w,h){
    ctx.fillStyle = Z42.general.color; ctx.fillRect(0,0,w,h);                           /* 一般作业区：仓储/月台/厂周水泥 */
    ctx.fillStyle = Z42.quasi.color; fillZone42(ctx, zoneQuasi); fillZone42(ctx, zoneCip); /* 准清洁区：灰绿环氧（调配/UHT/无菌罐/CIP） */
    ctx.fillStyle = Z42.clean.color; fillZone42(ctx, zoneClean);                        /* 清洁作业区：浅色环氧（灌装/封盖） */
    ctx.fillStyle = "#9aa198"; ctx.fillRect(0, fz(34), w, h-fz(34));                     /* 月台装卸坪：水泥略暖 */
    ctx.lineWidth = 3;                                                                  /* 分区边界色带（与隔墙/功能界对齐） */
    ctx.strokeStyle = Z42.quasi.band; ctx.globalAlpha = 0.55; ctx.strokeRect(zoneQuasi[0], zoneQuasi[1], zoneQuasi[2]-zoneQuasi[0], zoneQuasi[3]-zoneQuasi[1]); ctx.globalAlpha = 1;
    ctx.strokeStyle = Z42.clean.band; ctx.strokeRect(zoneClean[0], zoneClean[1], zoneClean[2]-zoneClean[0], zoneClean[3]-zoneClean[1]);
    ctx.fillStyle = Z42.clean.band; ctx.fillRect(fx(-3), fz(26.6), fx(7)-fx(-3), 5);     /* 清洁区南入口地面色带 */
    ctx.fillStyle = Z42.quasi.band; ctx.fillRect(fx(-40), fz(33.6), fx(-16)-fx(-40), 5); /* 准清洁区南入口地面色带 */
    for(var i=0;i<2600;i++){ ctx.fillStyle = "rgba(0,0,0,"+(Math.random()*0.05)+")"; ctx.fillRect(Math.random()*w, Math.random()*h, 2, 2); }
    for(var s2=0;s2<5;s2++){ ctx.fillStyle = "rgba(255,255,255,.028)"; ctx.fillRect(zoneQuasi[0]+30+s2*110, zoneQuasi[1]+6, 46, zoneQuasi[3]-zoneQuasi[1]-12); } /* 环氧面极淡反光条（模拟顶光在地坪上的拉长反射） */
    ctx.strokeStyle = "rgba(70,78,72,.5)"; ctx.lineWidth = 2;                            /* 伸缩缝网格 */
    for(var x=0;x<=w;x+=128){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,h); ctx.stroke(); }
    for(var y=0;y<=h;y+=128){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke(); }
    ctx.fillStyle = "rgba(242,176,30,.75)";
    ctx.fillRect(0, 118, w, 7); ctx.fillRect(0, 302, w, 7); ctx.fillRect(0, 486, w, 7); /* forklift lanes between lines */
    ctx.fillStyle = "rgba(255,255,255,.5)";
    for(var d=0;d<3;d++) ctx.strokeRect(452+d*88, 596, 70, 36);
  });
  var floorRoughTex = canvasTex(1024,640,function(ctx,w,h){
    ctx.fillStyle = "#f2f2f2"; ctx.fillRect(0,0,w,h);                                    /* 水泥区：粗糙度 ≈ concrete.rough */
    var eg = Math.round(CONFIG.mats.epoxy.rough * 255);
    ctx.fillStyle = "rgb("+eg+","+eg+","+eg+")"; fillZone42(ctx, zoneQuasi); fillZone42(ctx, zoneCip); fillZone42(ctx, zoneClean); /* R42：准清洁/清洁环氧区半光（与颜色图同界） */
    ctx.fillStyle = "#c8c8c8"; ctx.fillRect(0, fz(34), w, h-fz(34));                     /* 月台坪：碾压后略光 */
    for(var i2=0;i2<1800;i2++){ var gv = 200+Math.floor(Math.random()*55); ctx.fillStyle = "rgba("+gv+","+gv+","+gv+",.25)"; ctx.fillRect(Math.random()*w, Math.random()*h, 3, 3); } /* 磨损噪声，避免大面纯色塑料感 */
  });
  var floor = new THREE.Mesh(new THREE.BoxGeometry(CONFIG.factory.floorW,1,CONFIG.factory.floorD), new THREE.MeshStandardMaterial({ map:floorTex, roughnessMap:floorRoughTex, roughness:1, metalness:CONFIG.mats.epoxy.metal }));
  floor.position.y = -0.5; floor.receiveShadow = true; g.add(floor);
  /* columns + roof (roof fades out when camera is high) */
  var roofSteel = new THREE.MeshStandardMaterial({ color:0x86929a, roughness:0.6, metalness:0.4, transparent:true });
  var roofDark = new THREE.MeshStandardMaterial({ color:0x4c585f, roughness:0.65, metalness:0.4, transparent:true });
  D.roofMats.push(roofSteel, roofDark);
  var colGeo = new THREE.BoxGeometry(1.2,CONFIG.factory.roofY,1.2);
  var colInst = new THREE.InstancedMesh(colGeo, M(0x77828a,0.55,0.5), 30);
  var dummy = new THREE.Object3D(); var ci = 0;
  for(var cx=-144; cx<=144; cx+=24){ [-52,52].forEach(function(cz){ dummy.position.set(cx, CONFIG.factory.roofY/2, cz); dummy.rotation.set(0,0,0); dummy.updateMatrix(); colInst.setMatrixAt(ci++, dummy.matrix); }); }
  colInst.count = ci; colInst.castShadow = true; g.add(colInst);
  var roof = new THREE.Group(); g.add(roof); D.roofGroup = roof;
  for(var bx=-144; bx<=144; bx+=24) B(roof, 0.9, 1.1, 112, roofSteel, bx, CONFIG.factory.roofY-0.6, 0);
  [-44,-22,0,22,44].forEach(function(pz){ B(roof, 300, 0.45, 0.5, roofDark, 0, CONFIG.factory.roofY+0.6, pz); });
  /* skylight strips */
  [-28, 28].forEach(function(pz){
    var sk = new THREE.Mesh(new THREE.BoxGeometry(300, 0.15, 5), new THREE.MeshStandardMaterial({ color:0xcfe8f2, roughness:0.2, metalness:0, transparent:true, opacity:0.55 }));
    sk.position.set(0, CONFIG.factory.roofY+0.9, pz); roof.add(sk); D.roofMats.push(sk.material);
  });
  /* R13 夜班灯带：三条沿厂房长向的天花灯带共用一个发光材质（白天近乎不亮、夜班拉高），
   * 挂在墙顶下方（y=13.4）不随顶棚组淡出，材质注册在 D.nightStripMat 供 updateScene 驱动。 */
  var stripMat = new THREE.MeshStandardMaterial({ color:0xdfe7ea, emissive:0xffd9a0, emissiveIntensity:0.05, roughness:0.5, metalness:0.1 });
  D.nightStripMat = stripMat;
  [-36, 0, 36].forEach(function(pz){
    var sm = new THREE.Mesh(new THREE.BoxGeometry(280, 0.12, 0.4), stripMat);
    sm.position.set(0, 13.4, pz); g.add(sm);
  });
  /* overhead crane */
  var crane = new THREE.Group(); roof.add(crane);
  B(crane, 300, 0.7, 0.8, roofDark, 0, CONFIG.factory.roofY-2.4, -44); B(crane, 300, 0.7, 0.8, roofDark, 0, CONFIG.factory.roofY-2.4, 44);
  var bridge = new THREE.Group(); crane.add(bridge);
  B(bridge, 1.1, 1.2, 90, ORANGE, 0, CONFIG.factory.roofY-3.4, 0);
  var trolley = B(bridge, 2.2, 1.0, 2.6, DARK, 0, CONFIG.factory.roofY-4.1, 0);
  var cableGeo = new THREE.CylinderGeometry(0.05,0.05,1,6); cableGeo.translate(0,-0.5,0);
  var cable = new THREE.Mesh(cableGeo, DARK); cable.position.set(0, CONFIG.factory.roofY-4.1, 0); bridge.add(cable);
  var hook = B(bridge, 1.4, 0.9, 1.4, FORKY, 0, CONFIG.factory.roofY-9.4, 0);
  D.crane = { bridge:bridge, trolley:trolley, cable:cable, hook:hook };
  /* walls: north full, west/east, south with 3 dock doors */
  var wallMat = new THREE.MeshStandardMaterial({ color:0xaeb8bc, roughness:0.8, metalness:0.1, transparent:true }); D.wallMat = wallMat;
  var winMat = new THREE.MeshStandardMaterial({ color:0xbfe3ef, roughness:0.15, metalness:0.1, emissive:0x39525e, emissiveIntensity:0.5, transparent:true, opacity:0.9 });
  D.nightWindowMats.push(winMat);   /* R13：窗带注册为夜班窗光（夜里 emissive 拉高成暖黄窗光） */
  D.wallMeshes.push(B(g, 300, CONFIG.factory.wallH, 0.6, wallMat, 0, 0, -58.3));
  var win = new THREE.Mesh(new THREE.BoxGeometry(300, 2.6, 0.2), winMat); win.position.set(0, 12.2, -57.9); g.add(win);
  D.wallMeshes.push(B(g, 0.6, CONFIG.factory.wallH, 116, wallMat, -150.3, 0, 0));
  /* east side: low parapet only, so the camera can look in from the warehouse side */
  D.wallMeshes.push(B(g, 0.6, 2.2, 116, wallMat, 150.3, 0, 0));
  var winW = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.6, 116), winMat); winW.position.set(-149.9, 12.2, 0); g.add(winW);
  /* no east window band: the east side is a low parapet now, a floating band would cross the view */
  /* south wall segments around dock doors at CONFIG.layout.dockBays (8/38/68, 车距 30; door w=6.4, h=5) */
  /* south side: low parapet + slim headers over the dock doors only (no full wall blocking the usual camera side) */
  var segs = [[-150,4.8],[11.2,34.8],[41.2,64.8],[71.2,150]];
  segs.forEach(function(sg){ var wdt = sg[1]-sg[0]; D.wallMeshes.push(B(g, wdt, 2.2, 0.6, wallMat, sg[0]+wdt/2, 0, 58.3)); });
  CONFIG.layout.dockBays.forEach(function(hx){ D.wallMeshes.push(B(g, 8.6, 0.7, 0.6, wallMat, hx, 5.2, 58.3)); });
  CONFIG.layout.dockBays.forEach(function(dx){
    B(g, 6.4, 5, 0.3, DARK, dx, 0, 58.2);
    B(g, 7.2, 0.5, 0.5, ORANGE, dx, 5, 58.1);
  });
  /* no south window band either: the south side is a low parapet + dock headers only */
  /* glass control room on north side */
  var office = new THREE.Group(); g.add(office);
  B(office, 16, 0.4, 7, DARKSTEEL, -52, 5.6, -35);
  var glass = new THREE.Mesh(new THREE.BoxGeometry(15.4, 3.4, 6.4), new THREE.MeshStandardMaterial({ color:0x9fd4e8, roughness:CONFIG.mats.glass.rough, metalness:CONFIG.mats.glass.metal, transparent:true, opacity:CONFIG.mats.glass.opacity, emissive:0x2c4a56, emissiveIntensity:0.6 }));
  D.nightWindowMats.push(glass.material);   /* R13：控制室玻璃同注册夜班窗光 */
  glass.position.set(-52, 7.5, -35); office.add(glass);
  B(office, 16, 0.4, 7, DARKSTEEL, -52, 9.3, -35);
  CY(office, 0.18, 0.18, 5.6, DARKSTEEL, -59, 0, -37.5); CY(office, 0.18, 0.18, 5.6, DARKSTEEL, -45, 0, -37.5);
  var s1 = signMesh("原料罐区", "糖浆 · 水 · 包材储罐", 17, "#60a5fa"); s1.position.set(-88, 13.5, -52); g.add(s1);
  var s2 = signMesh("调配 · 杀菌", "调配罐群 + UHT", 15, "#f5a623"); s2.position.set(-30, 12.5, -52); g.add(s2);
  var s3 = signMesh("成品立体仓库", "高位货架 · 叉车出入库", 17, "#2fbf8f"); s3.position.set(105, 13.5, -52); g.add(s3);
  var s4 = signMesh("装卸月台", "成品出货 · 卡车发运", 15, "#e07b26"); s4.position.set(38, 9.6, 56.6); s4.rotation.y = Math.PI; g.add(s4);
}

/* ---------------- [M2/M3] 分区 builder · 罐区 + 调配 + UHT buildUpstream ---------------- */
function buildUpstream(){
  var g = new THREE.Group(); scene.add(g);
  /* --- tank farm (west) --- */
  var pad = B(g, 58, 0.3, 64, CONC, -88, 0, 0); pad.castShadow = false;
  sightLiquidMat = new THREE.MeshStandardMaterial({ color:product.color, roughness:0.3, metalness:0 });
  D.tankMat = STEEL.clone(); D.tankMat.transparent = true;
  [-100,-88,-76].forEach(function(tx){ [-16,16].forEach(function(tz){
    var tankBody = CY(g, 5, 5, 15.5, D.tankMat, tx, 0.3, tz); D.tankMeshes.push(tankBody);
    var dome = new THREE.Mesh(new THREE.SphereGeometry(5, 24, 12, 0, Math.PI*2, 0, Math.PI/2), D.tankMat); D.tankMeshes.push(dome);
    dome.scale.y = 0.45; dome.position.set(tx, 15.8, tz); dome.castShadow = true; g.add(dome);
    CY(g, 5.25, 5.25, 0.5, DARKSTEEL, tx, 0.3, tz);
    CY(g, 0.5, 0.5, 1.6, DARKSTEEL, tx, 15.9, tz);
    /* sight glass with liquid column */
    var tube = new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.2,11,10), SIGHTTUBE);
    tube.position.set(tx, 6.6, tz+5.35); g.add(tube);
    var liqGeo = new THREE.BoxGeometry(0.24,1,0.24); liqGeo.translate(0,0.5,0);
    var liq = new THREE.Mesh(liqGeo, sightLiquidMat); liq.position.set(tx, 1.1, tz+5.35); g.add(liq);
    D.sightLiquids.push({ mesh:liq, phase: Math.random()*6.28 });
    /* tank details: manhole, breather valve, top rim rail, ladder, outlet valve + wheel, flanges, nameplate */
    CY(g, 0.55, 0.55, 0.35, DARKSTEEL, tx+1.8, 16.6, tz+1.2, 12);
    CY(g, 0.16, 0.16, 0.8, DARKSTEEL, tx-2.2, 16.9, tz-1.4, 8); CY(g, 0.3, 0.3, 0.18, DARKSTEEL, tx-2.2, 17.7, tz-1.4, 10);
    var rimRail = new THREE.Mesh(new THREE.TorusGeometry(4.85, 0.05, 6, 28), FORKY); rimRail.rotation.x = Math.PI/2; rimRail.position.set(tx, 17.15, tz); g.add(rimRail);
    for(var rp2=0; rp2<6; rp2++){ var ra = rp2/6*Math.PI*2; CY(g, 0.04, 0.04, 0.75, FORKY, tx+Math.cos(ra)*4.85, 16.4, tz+Math.sin(ra)*4.85, 6).castShadow = false; }
    ladder(g, tx-5.15, tz, 0.3, 15.6, Math.PI/2);
    CY(g, 0.14, 0.14, 1.1, DARKSTEEL, tx, 0.3, tz+5.1, 8).rotation.x = Math.PI/2;
    handwheel(g, tx, 1.15, tz+5.75, 0.42, 0);
    flange(g, tx, 13.35, tz, 0.42); flange(g, tx, 1.0, tz, 0.5);
    B(g, 1.3, 0.7, 0.06, M(0x2b6cb0,0.6,0.1), tx+2.6, 6.4, tz+5.02).castShadow = false;
  }); });
  /* manifold: multi-valve array where the tank farm meets the pipe bridge */
  [-70,-67.5,-65].forEach(function(mx, mi){
    CY(g, 0.11, 0.11, 3.1, DARKSTEEL, mx, 0, 13.5, 8);
    handwheel(g, mx, 2.2, 14.15, 0.34, 0);
    var gm = gaugeMesh(0.3); gm.position.set(mx, 2.85, 13.95); g.add(gm);
  });
  var maniPipe = CY(g, 0.17, 0.17, 9, M(0xc9a227,0.45,0.5), -70, 2.9, 13.5, 10); maniPipe.rotation.z = Math.PI/2; maniPipe.position.set(-67.5, 3.05, 13.5);
  /* --- 扩容细化 · 原料收料环节：罐车卸料泵台 + 暂存称量罐 + 分路阀组（罐车 → 泵台 → 暂存称量 → 阀组 → 罐区/调配） --- */
  B(g, 10, 0.35, 5, DARKSTEEL, -70, 0, 27).castShadow = false;
  [-72.5, -69.5].forEach(function(px){ /* 卸料泵 ×2：电机 + 蜗壳 + 软管卷盘 */
    CY(g, 0.34, 0.34, 1.1, M(0x2b6cb0,0.5,0.3), px, 0.35, 27, 12).rotation.z = Math.PI/2;
    CY(g, 0.5, 0.5, 0.36, STEEL, px+0.85, 0.75, 27, 14).rotation.x = Math.PI/2;
    var hose = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.09, 6, 16), DARK); hose.position.set(px, 1.9, 29.2); g.add(hose);
  });
  CY(g, 1.7, 1.7, 4.6, STEEL, -63.5, 0.35, 27);                                   // 原料暂存罐（带称量基座）
  B(g, 4.2, 0.5, 4.2, DARK, -63.5, 0, 27).castShadow = false;                      // 称量基座（地磅式）
  var gmW = gaugeMesh(0.3); gmW.position.set(-63.5, 3.6, 29.35); g.add(gmW);
  [-66, -64.5, -63].forEach(function(vx){                                          // 分路阀组：去罐区 / 去调配 两路
    CY(g, 0.09, 0.09, 2.2, DARKSTEEL, vx, 0.35, 23.5, 8);
    handwheel(g, vx, 1.7, 24.05, 0.3, 0);
  });
  var unlPipe = CY(g, 0.15, 0.15, 14, M(0xc9a227,0.45,0.5), -70, 3.1, 20, 10); unlPipe.rotation.x = Math.PI/2; unlPipe.position.set(-70, 3.25, 20.5); // 卸料总管向北接罐区
  /* R2 卸料泵台状态灯：罐车卸料中亮绿呼吸、待命灰（updateScene 按 RAW.tanker 驱动） */
  var unlLampMat = new THREE.MeshStandardMaterial({ color:0x2c3430, emissive:0x8b9a92, emissiveIntensity:0.4, roughness:0.4 });
  var unlLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), unlLampMat); unlLamp.position.set(-70, 1.7, 29.6); g.add(unlLamp);
  D.utilDyn.unloadLampMat = unlLampMat;
  /* pipe bridge from tank farm to blending */
  [-2.5, 2.5].forEach(function(pz){ CY(g, 0.16, 0.16, 10.5, DARKSTEEL, -102, 0, pz); CY(g, 0.16, 0.16, 10.5, DARKSTEEL, -62, 0, pz); });
  var pipeMat = M(0xc9a227,0.45,0.5);
  [-1.2, 1.2].forEach(function(pz){
    var p = CY(g, 0.28, 0.28, 46, pipeMat, -102, 10.2, pz); p.rotation.z = Math.PI/2; p.position.set(-79, 10.2+0.28, pz);
  });
  [-100,-88,-76].forEach(function(tx){ [-16,16].forEach(function(tz){
    var drop = CY(g, 0.15, 0.15, Math.abs(tz), DARKSTEEL, tx, 10.4, tz/2, 8);
    drop.rotation.x = Math.PI/2; drop.position.set(tx, 10.4, tz/2);
  }); });
  /* control cabinet + supply lamp */
  controlCabinet(g, -64, 0, 8, Math.PI/2, 0x60a5fa);
  alarmTower(g, -64, 2.3, 8);
  D.stLamp.supply = lamp(g, -64, 3.9, 8, 0.3);
  hitbox(g, 56, 15, 62, -88, 0, 0, { kind:"st", id:"supply" });
  /* R2 罐车：初始在场外待命（不凭空停在泵台），原料液位跌破阈值才到场卸料——位置由 updateScene 按 RAW.tanker 在卸料位 z=34 / 场外 z=150 间滑动 */
  var tk = new THREE.Group(); tk.position.set(-172, 0, 150); tk.rotation.y = Math.PI/2; g.add(tk);
  D.rawTanker = tk;
  var tankBody = CY(tk, 1.9, 1.9, 10, STEEL, 0, 1.2, -1); tankBody.rotation.x = Math.PI/2; tankBody.position.set(0, 3.1, -1);
  B(tk, 2.4, 2.2, 2.6, M(0x2b6cb0,0.5,0.3), 0, 0.9, 5.6);
  [[-1.1,3.9],[1.1,3.9],[-1.1,-3.4],[1.1,-3.4],[-1.1,-5.2],[1.1,-5.2]].forEach(function(wp){
    var wgeo = new THREE.CylinderGeometry(0.62,0.62,0.4,14); var wm = new THREE.Mesh(wgeo, DARK);
    wm.rotation.z = Math.PI/2; wm.position.set(wp[0], 0.62, wp[1]); tk.add(wm);
  });

  /* --- blending hall --- */
  B(g, 48, 0.25, 68, CONC, -46, 0, 0).castShadow = false;
  blendLiquidMat = new THREE.MeshStandardMaterial({ color:product.color, roughness:0.25, metalness:0 });
  var blendPos = [[-58,-18],[-58,18],[-34,-18],[-34,18]];   // 间距放大轮：罐距 x 16→24 / z 22→36（罐径 6，净间隙 18/30）
  blendPos.forEach(function(bp, bi){
    CY(g, 3, 3, 8.6, STEEL, bp[0], 0.25, bp[1]);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(3, 0.14, 8, 28), DARKSTEEL);
    rim.rotation.x = Math.PI/2; rim.position.set(bp[0], 8.85, bp[1]); g.add(rim);
    var liq = new THREE.Mesh(new THREE.CircleGeometry(2.7, 24), bi===3 ? (D.blendMainMat = new THREE.MeshStandardMaterial({ color:0x8a8f7a, roughness:0.3, metalness:0 })) : blendLiquidMat);   /* bi=3 是主调配罐：独立液面材质，颜色随混合进度渐变到成品色（updateScene 驱动） */
    liq.rotation.x = -Math.PI/2; liq.position.set(bp[0], 4.5, bp[1]); g.add(liq);
    D.blendLiquids.push(liq);
    var ag = new THREE.Group(); ag.position.set(bp[0], 0, bp[1]); g.add(ag);
    CY(ag, 0.13, 0.13, 3.4, DARKSTEEL, 0, 6.4, 0);
    B(ag, 3.6, 0.22, 0.5, DARKSTEEL, 0, 6.5, 0);
    D.agitators.push(ag);
    B(g, 1.3, 0.9, 1.3, DARKSTEEL, bp[0], 8.85, bp[1]);
    /* agitator motor + gearbox, manhole, CIP spray pipe, top rail, outlet valve, ladder */
    CY(g, 0.42, 0.42, 0.85, M(0x2b6cb0,0.5,0.3), bp[0], 9.75, bp[1], 14);
    B(g, 0.95, 0.35, 0.95, DARK, bp[0]-0.48, 10.6, bp[1]-0.48).castShadow = false;
    CY(g, 0.5, 0.5, 0.3, DARKSTEEL, bp[0]+1.7, 8.8, bp[1]+1.1, 12);
    var cipRing = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.07, 6, 18), DARKSTEEL); cipRing.rotation.x = Math.PI/2; cipRing.position.set(bp[0], 8.2, bp[1]); g.add(cipRing);
    var topRail = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.05, 6, 26), FORKY); topRail.rotation.x = Math.PI/2; topRail.position.set(bp[0], 9.7, bp[1]); g.add(topRail);
    CY(g, 0.13, 0.13, 1.0, DARKSTEEL, bp[0], 0.25, bp[1]+3.05, 8).rotation.x = Math.PI/2;
    handwheel(g, bp[0], 1.0, bp[1]+3.6, 0.38, 0);
    ladder(g, bp[0]-3.12, bp[1], 0.25, 8.4, Math.PI/2);
    B(g, 1.15, 0.62, 0.06, M(0xf5a623,0.6,0.1), bp[0]+2.2, 5.6, bp[1]+3.02).castShadow = false;
  });
  /* --- 扩容细化 · 调配子环节：溶糖/化糖罐 + 小料投加罐群 + 倒罐管路与取样点 --- */
  CY(g, 2.2, 2.2, 5.6, STEEL, -46, 0.25, 30);                                   // 溶糖罐（热水化糖后泵入调配罐）
  CY(g, 0.4, 0.4, 0.8, M(0x2b6cb0,0.5,0.3), -46, 5.85, 30, 12);                  // 溶糖罐搅拌电机
  CY(g, 0.11, 0.11, 2.6, DARKSTEEL, -46, 3.1, 30, 8);                           // 搅拌轴
  ladder(g, -48.35, 30, 0.25, 5.5, Math.PI/2);
  handwheel(g, -46, 1.0, 33.35, 0.36, 0);
  B(g, 8.5, 0.35, 3.2, DARKSTEEL, -18, 0.25, 28).castShadow = false;            // 小料投加站台
  [-20.8, -18, -15.2].forEach(function(sx, si2){                                // 小料罐 ×3（香精/酸味剂/色素）
    CY(g, 0.72, 0.72, 1.9, M([0xd9534f,0x5b8dd9,0xf5a623][si2],0.5,0.2), sx, 0.6, 28, 14);
    CY(g, 0.08, 0.08, 0.9, DARKSTEEL, sx, 0.6, 29.3, 6).rotation.x = Math.PI/2;    // 计量泵出料管
  });
  var trPipe = CY(g, 0.13, 0.13, 24, M(0xc9a227,0.45,0.5), -58, 2.2, 23, 8); trPipe.rotation.z = Math.PI/2; trPipe.position.set(-46, 2.35, 23); // 倒罐管路（罐间互倒）
  CY(g, 0.09, 0.09, 1.6, DARKSTEEL, -46, 0.25, 23, 6);                          // 取样点立管
  var gmS = gaugeMesh(0.24); gmS.position.set(-46, 1.95, 23.8); g.add(gmS);
  handwheel(g, -44.8, 1.1, 23.55, 0.28, 0);                                       // 取样阀
  /* ================= 调配罐分工 + 分料管路网（扩容细化核心） =================
   * 罐位角色（与 CONFIG.recipes 的 source 对应）：(-58,-18) 水处理缓冲罐 / (-58,18) 浓缩液罐 /
   * (-34,-18) 糖浆暂存罐 / (-34,18) 主调配罐（按序汇料）/ 溶糖罐 (-46,30) 现溶现供糖浆暂存 /
   * 待杀菌缓冲罐 (-14,-18) 独立小罐。每条来源各走一条独立管到主调配罐（不是一条总管），
   * 每条管在主罐口有编号阀门（手轮 + 红/绿指示灯）与来源泵灯，全部由 BP 阶段驱动（见 updateScene）。 */
  CY(g, 2.4, 2.4, 7, STEEL, -14, 0.25, -18);                                      // 待杀菌缓冲罐
  CY(g, 0.35, 0.35, 0.7, M(0x2b6cb0,0.5,0.3), -14, 7.25, -18, 12);
  ladder(g, -16.55, -18, 0.25, 6.9, Math.PI/2);
  handwheel(g, -14, 1.0, -15.35, 0.36, 0);
  (function(){
    function rolePlate(title, sub, x, y, z){ var p = nameplateMesh(title, sub, 2.7); p.position.set(x, y, z); g.add(p); }
    rolePlate("水处理缓冲罐", "PROCESS WATER", -58, 6.6, -14.85);
    rolePlate("浓缩液罐", "CONCENTRATE", -58, 6.6, 21.15);
    rolePlate("糖浆暂存罐", "SYRUP HOLDING", -34, 6.6, -14.85);
    rolePlate("主调配罐", "MAIN BLENDING · 按序汇料", -34, 6.6, 21.15);
    rolePlate("溶糖罐 · "+CONFIG.blendProcess.sugarTempC+"℃热水", "SUGAR DISSOLVING", -46, 5.2, 33.35);
    rolePlate("待杀菌缓冲罐", "TO STERILIZER", -14, 5.4, -15.45);
    function flowMat(){
      return new THREE.MeshStandardMaterial({ color:0x707880, roughness:CONFIG.mats.steel.rough, metalness:CONFIG.mats.steel.metal, transparent:true, opacity:0.55, emissive:0x000000, emissiveIntensity:1 });
    }
    function seg(mat, x1, z1, x2, z2, y){
      var len = Math.hypot(x2-x1, z2-z1);
      var p = CY(g, 0.17, 0.17, len, mat, x1, y, z1, 10);
      if(Math.abs(x2-x1) > Math.abs(z2-z1)){ p.rotation.z = Math.PI/2; p.position.set((x1+x2)/2, y+0.17, z1); }
      else { p.rotation.x = Math.PI/2; p.position.set(x1, y+0.17, (z1+z2)/2); }
      return p;
    }
    function makeFlow(source, segs, vx, vz, vy, px, pz){
      var mat = flowMat();
      segs.forEach(function(s){ seg(mat, s[0], s[1], s[2], s[3], s[4]); });
      /* 阀门：立柱 + 手轮（开位旋转由 updateScene 驱动） + 红绿指示灯球 */
      CY(g, 0.09, 0.09, 1.0, DARKSTEEL, vx, vy-1.0, vz, 8).castShadow = false;
      var wheel = handwheel(g, vx, vy, vz, 0.34, 0);
      var lampMat = new THREE.MeshStandardMaterial({ color:0x3a2323, emissive:0xd92c2c, emissiveIntensity:0.9, roughness:0.4 });
      var lb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), lampMat); lb.position.set(vx+0.45, vy+0.15, vz); g.add(lb);
      /* 来源泵：泵体 + 状态灯（送料阶段亮绿运转） */
      B(g, 0.9, 0.55, 0.7, DARKSTEEL, px, 0.25, pz).castShadow = false;
      var pumpMat = new THREE.MeshStandardMaterial({ color:0x2c3430, emissive:0x8b9a92, emissiveIntensity:0.4, roughness:0.4 });
      var pb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), pumpMat); pb.position.set(px, 1.05, pz); g.add(pb);
      D.blendFlow[source] = { mat:mat, lampMat:lampMat, wheel:wheel, pumpMat:pumpMat };
    }
    makeFlow("water", [[-58,-18,-30,-18,9.2],[-30,-18,-30,18,9.2],[-30,18,-34,18,9.2]], -31.2, 19.4, 9.4, -58, -13.2);
    makeFlow("syrup", [[-46,30,-46,-18,6.2],[-46,-18,-38,-18,6.2],[-38,-18,-38,18,6.8],[-38,18,-34,18,6.8]], -36.2, 19.4, 7.2, -34, -13.2);
    makeFlow("conc",  [[-58,18,-34,18,9.4]], -39.5, 19.4, 9.6, -58, 22.8);
    makeFlow("minor", [[-18,28,-18,18,9.0],[-18,18,-34,18,9.0]], -28.5, 19.4, 9.2, -18, 25.2);
    makeFlow("out",   [[-34,21.2,-14,21.2,6.6],[-14,21.2,-14,-15.4,6.6]], -29.5, 22.4, 6.8, -34, 23.4);
  })();
  B(g, 32, 0.5, 1.2, DARKSTEEL, -46, 9.6, 0); /* bridge over blend tanks */
  railingRun(g, -62, -0.75, -30, -0.75, 9.85, 0.95); railingRun(g, -62, 0.75, -30, 0.75, 9.85, 0.95);
  controlCabinet(g, -16, 0, 8, -Math.PI/2, 0xf5a623); alarmTower(g, -16, 2.3, 8);
  D.stLamp.blend = lamp(g, -46, 10.6, 0, 0.3);
  hitbox(g, 48, 11, 64, -46, 0, 0, { kind:"st", id:"blend" });
  /* 调配罐单罐点选（kind:"blendTank"）：pickAt 对该 kind 有优先权（穿透整站大 hitbox），点任一罐出调配批次卡 */
  [["water",-58,-18],["conc",-58,18],["syrup",-34,-18],["main",-34,18]].forEach(function(bt){
    hitbox(g, 6.4, 9.2, 6.4, bt[1], 0, bt[2], { kind:"blendTank", role:bt[0] });
  });
  hitbox(g, 5, 6.2, 5, -46, 0, 30, { kind:"blendTank", role:"sugar" });
  hitbox(g, 5.4, 7.6, 5.4, -14, 0, -18, { kind:"blendTank", role:"buffer" });

  /* --- UHT sterilizer --- */
  var uht = new THREE.Group(); g.add(uht);
  uht.position.set(-10, 0, -14); /* 间距放大轮：UHT 柜机整组向西南移开，与管式杀菌机组/冷却段/调配缓冲罐都拉开 ≥7（组内相对坐标不变；蒸汽粒子、总管、铭牌、碰撞盒按新位 (-25,-14) 同步） */
  B(uht, 7.5, 7.6, 9.5, MACH, -15, 0, 0);
  B(uht, 7.7, 0.6, 9.7, ORANGE, -15, 5.9, 0);
  CY(uht, 1.15, 1.15, 3, STEEL, -17.5, 7.6, -2.5); CY(uht, 1.15, 1.15, 3, STEEL, -12.5, 7.6, 2.5);
  for(var f=0; f<6; f++) B(uht, 0.25, 5.6, 8, DARKSTEEL, -18.9, 0.8, -3.4+f*1.35);
  CY(uht, 0.5, 0.5, 4.2, DARKSTEEL, -15, 7.6, 0);
  D.stLamp.sterilize = lamp(uht, -11, 8.3, 0, 0.32);
  /* plate heat exchanger: stacked plates + tie rods + frame, beside the UHT cabinet */
  var hx = new THREE.Group(); hx.position.set(-6.2, 0, 3.4); uht.add(hx);
  B(hx, 0.35, 5.2, 3.4, DARKSTEEL, -1.5, 0, -1.7);
  B(hx, 0.35, 5.2, 3.4, DARKSTEEL, 1.5, 0, -1.7);
  for(var pl=0; pl<15; pl++) B(hx, 0.13, 4.5, 2.9, pl%2 ? STEEL : M(0xb9c2c7,0.4,0.5), -1.25 + pl*0.19 - 0.065, 0.35, -1.45).castShadow = false;
  [-0.9, 0.9].forEach(function(rz){ var rod = CY(hx, 0.06, 0.06, 3.4, DARK, 0, 4.9, rz - 1.7 + 0, 8); rod.rotation.z = Math.PI/2; rod.position.set(-6.2 + 6.2, 4.9, rz); });
  /* steam line: insulated sections, two pressure gauges, valve wheels, condensate leg */
  var steamPipe = CY(uht, 0.22, 0.22, 5.5, M(0xd9c9a8,0.7,0.1), -19.5, 2.2, 5.6, 12);
  CY(uht, 0.3, 0.3, 1.6, M(0xd9c9a8,0.7,0.1), -19.5, 5.2, 5.6, 12);
  var g1 = gaugeMesh(0.42); g1.position.set(-19.5, 6.4, 6.35); uht.add(g1);
  var g2 = gaugeMesh(0.34); g2.position.set(-19.5, 4.4, 6.3); uht.add(g2);
  handwheel(uht, -19.5, 5.6, 6.15, 0.4, 0); handwheel(uht, -19.5, 3.1, 6.15, 0.34, 0);
  CY(uht, 0.09, 0.09, 2.0, DARKSTEEL, -18.6, 0, 5.6, 8);
  B(uht, 0.7, 0.5, 0.7, DARKSTEEL, -18.6, 0, 5.6);
  controlCabinet(uht, -9.8, 0, 5.8, Math.PI/4, 0xf5a623); alarmTower(uht, -9.8, 2.3, 5.8);
  hitbox(uht, 9, 12, 11, -15, 0, 0, { kind:"st", id:"sterilize" });
  /* steam particles */
  var sGeo = new THREE.BufferGeometry();
  var sPos = new Float32Array(40*3); D.steamPos = [];
  for(var si=0; si<40; si++){ D.steamPos.push({ off: Math.random(), x:(Math.random()-0.5)*1.6, z:(Math.random()-0.5)*1.6 }); sPos[si*3]=-25; sPos[si*3+1]=12; sPos[si*3+2]=-14; }
  sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  var steamTex = canvasTex(64,64,function(ctx){ var gr = ctx.createRadialGradient(32,32,2,32,32,30); gr.addColorStop(0,"rgba(255,255,255,.85)"); gr.addColorStop(1,"rgba(255,255,255,0)"); ctx.fillStyle = gr; ctx.fillRect(0,0,64,64); });
  D.steam = new THREE.Points(sGeo, new THREE.PointsMaterial({ size:3.2, map:steamTex, color:0xe6eef2, transparent:true, opacity:0.1, depthWrite:false }));
  scene.add(D.steam);
  /* header pipe UHT -> filling lines */
  var hp = CY(g, 0.3, 0.3, 29, pipeMat, -25, 6.4, -14); hp.rotation.z = Math.PI/2; hp.position.set(-10.5, 6.7, -14);
  var hp2 = CY(g, 0.3, 0.3, 96, pipeMat, 4, 6.4, -48); hp2.rotation.x = Math.PI/2; hp2.position.set(4, 6.7, 0);
  LINE_Z.forEach(function(lz, li){ var dp = CY(g, 0.2, 0.2, 3.4, pipeMat, 4, 3.4, lz); (D.asepticLinePipes = D.asepticLinePipes || []).push(dp); dp.userData.lineIdx = li; });   /* R23：逐线下引管登记——第 4 条线扩容重排时随线位同步偏移 */
}

/* ---------------- [M2] R1 · 杀菌链分段可视工厂（管路材质 / 段灯 / 动态参数牌） ----------------
 * sterFlowMat：与调配管路同一颜色语义——流动时显料色+脉冲发光、停/待机暗灰半透，由 updateScene 按段驱动。
 * makeDynPlate：可重绘的双面参数牌（CanvasTexture 低频更新，只在显示值变化时重绘，避免每帧开销）；
 * 牌面仍经 doubleSidedSign 构造，背面文字正向不镜像。 */
function sterFlowMat(){
  return new THREE.MeshStandardMaterial({ color:0x707880, roughness:CONFIG.mats.steel.rough, metalness:CONFIG.mats.steel.metal, transparent:true, opacity:0.55, emissive:0x000000, emissiveIntensity:1 });
}
function makeDynPlate(w){
  var cv = document.createElement("canvas"); cv.width = 512; cv.height = 192;
  var ctx = cv.getContext("2d");
  var tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
  var grp = doubleSidedSign(tex, w, w*192/512);
  var api = { group: grp, last: "", redraw: function(title, line1, line2, accent){
    var key = title+"|"+line1+"|"+line2;
    if(key === api.last) return; api.last = key;
    ctx.fillStyle = "#141a17"; ctx.fillRect(0,0,512,192);
    ctx.strokeStyle = accent || "#f2b01e"; ctx.lineWidth = 6; ctx.strokeRect(8,8,496,176);
    ctx.textAlign = "center";
    ctx.fillStyle = "#f5f2e8"; ctx.font = '900 44px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(title, 256, 58);
    ctx.fillStyle = accent || "#f2b01e"; ctx.font = '700 40px "JetBrains Mono",ui-monospace,Menlo,monospace';
    ctx.fillText(line1, 256, 116);
    ctx.fillStyle = "#a8b5ad"; ctx.font = '500 30px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(line2, 256, 162);
    tex.needsUpdate = true;
  }};
  api.redraw("—", "—", "待机");
  return api;
}
