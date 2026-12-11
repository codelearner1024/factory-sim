"use strict";
/* ---------------- [M3] 设备 builder · 单条灌装线 buildLine(i)（多线参数化复用同一函数） ---------------- */
function buildLine(i){
  var z = LINE_Z[i];
  var g = new THREE.Group(); scene.add(g);
  var dyn = { group: g, phase: Math.random(), casePhase: Math.random(), stripeMat: new THREE.MeshStandardMaterial({ color:product.color, roughness:0.5, metalness:0.1 }) };   /* R23：dyn.group 登记线组——第 4 条线扩容重排时整组 z 偏移让位、重置时整组移除 */
  /* conveyor */
  B(g, 84, 0.5, 2.1, DARKSTEEL, 29, 0.55, z).castShadow = false;
  var beltTex = canvasTex(128,32,function(ctx){
    ctx.fillStyle = "#20242a"; ctx.fillRect(0,0,128,32);
    ctx.fillStyle = "#31363d";
    for(var s=0;s<4;s++){ ctx.beginPath(); ctx.moveTo(s*32,32); ctx.lineTo(s*32+16,0); ctx.lineTo(s*32+26,0); ctx.lineTo(s*32+10,32); ctx.fill(); }
  });
  beltTex.wrapS = beltTex.wrapT = THREE.RepeatWrapping; beltTex.repeat.set(42,1);
  var belt = new THREE.Mesh(new THREE.PlaneGeometry(84, 1.75), new THREE.MeshStandardMaterial({ map:beltTex, roughness:0.9 }));
  belt.rotation.x = -Math.PI/2; belt.position.set(29, 1.06, z); belt.receiveShadow = true; g.add(belt);
  dyn.beltTex = beltTex;
  B(g, 84, 0.09, 0.09, STEEL, 29, 1.16, z-1.0).castShadow = false;
  B(g, 84, 0.09, 0.09, STEEL, 29, 1.16, z+1.0).castShadow = false;
  for(var lx=-11; lx<=69; lx+=10) B(g, 0.35, 0.55, 1.9, DARK, lx, 0, z).castShadow = false;
  /* buffer / empty-bottle staging table （空瓶暂存转盘，扩容后加大） */
  CY(g, 0.5, 0.6, 1.0, DARKSTEEL, -11.5, 0, z);
  dyn.table = CY(g, 2.9, 2.9, 0.3, STEEL, -11.5, 1.0, z);
  /* 冲瓶/洗瓶转盘（灌装前道）：12 头冲洗星轮 + 风送道双轨（空瓶暂存 → 冲瓶 → 灌装） */
  var rinse = starWheel(1.75, 12); rinse.position.set(-5.2, 1.25, z); g.add(rinse); dyn.starWheels = dyn.starWheels || [];
  CY(g, 0.12, 0.12, 1.25, DARKSTEEL, -5.2, 0, z, 8).castShadow = false;
  [-0.55, 0.55].forEach(function(rz){ B(g, 7.6, 0.09, 0.09, STEEL, -8.6, 2.15, z + rz).castShadow = false; }); // 风送道双轨
  /* ===== 大型旋转灌装一体机（冲瓶-灌装-封盖 monoblock 体感，全厂最大单机之一） =====
   * 主转盘半径 CONFIG.fillerRadius、灌装头 CONFIG.fillerHeads 个沿整圈均布（共享小件、逐头 2 件，控制网格数）；
   * 机身加宽加高 + 大型顶部料缸 + 粗进料总管 + 整圈透明防护罩，拉近要读得出体量。 */
  var FR = CONFIG.fillerRadius;
  B(g, 13.5, 3.1, 7.4, MACH, 5.5, 0, z);
  B(g, 13.5, 1.4, 7.4, DARKSTEEL, 5.5, 4.05, z);
  B(g, 13.56, 0.6, 7.46, dyn.stripeMat, 5.5, 3.3, z).castShadow = false;
  var carousel = new THREE.Group(); carousel.position.set(5.5, 3.85, z); g.add(carousel);
  CY(carousel, FR, FR, 0.42, STEEL, 0, -0.21, 0);
  if(CONFIG.r16.headInstances){
    /* R16：36 个灌装头改 InstancedMesh——阀杆（DARK）与阀头（ORANGE）各一个实例网格
     * 挂在转盘组下随组旋转，逐头矩阵建场时一次写定、永不逐帧更新。每线省 70 次
     * 绘制（三线共 210），外观与旧版逐头双圆柱一致（同几何参数/同材质/同位置）。
     * 实例网格不投阴影（旧版逐头小件本就被 <3.2 规则关掉投射，口径不变）。 */
    var headDummy = new THREE.Object3D();
    var stemInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 1.25, 8), DARK, CONFIG.fillerHeads);
    var tipInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.3, 0.36, 10), ORANGE, CONFIG.fillerHeads);
    for(var hd2=0; hd2<CONFIG.fillerHeads; hd2++){ var aI = hd2/CONFIG.fillerHeads*Math.PI*2; var hxI = Math.cos(aI)*(FR-0.55), hzI = Math.sin(aI)*(FR-0.55);
      headDummy.position.set(hxI, -1.35 + 0.625, hzI); headDummy.rotation.set(0,0,0); headDummy.updateMatrix(); stemInst.setMatrixAt(hd2, headDummy.matrix);
      headDummy.position.set(hxI, -0.42 + 0.18, hzI); headDummy.updateMatrix(); tipInst.setMatrixAt(hd2, headDummy.matrix); }
    stemInst.castShadow = false; tipInst.castShadow = false;
    stemInst.instanceMatrix.needsUpdate = true; tipInst.instanceMatrix.needsUpdate = true;
    carousel.add(stemInst); carousel.add(tipInst);
    dyn.headInstances = (dyn.headInstances || 0) + 2;
  } else {
    for(var hd=0; hd<CONFIG.fillerHeads; hd++){ var a = hd/CONFIG.fillerHeads*Math.PI*2; var hx2 = Math.cos(a)*(FR-0.55), hz2 = Math.sin(a)*(FR-0.55);
      CY(carousel, 0.1, 0.1, 1.25, DARK, hx2, -1.35, hz2, 8);
      CY(carousel, 0.22, 0.3, 0.36, ORANGE, hx2, -0.42, hz2, 10); }
  }
  dyn.carousel = carousel;
  /* filler top tank （大型料缸/料环） + 粗进料总管， transparent safety guard （整圈加高防护罩）, in/out star wheels, cabinet */
  CY(g, 2.7, 2.7, 1.9, STEEL, 5.5, 5.45, z, 24);
  CY(g, 0.28, 0.28, 2.0, DARKSTEEL, 5.5, 7.35, z, 10);
  CY(g, 0.2, 0.2, 3.4, DARKSTEEL, 3.6, 6.0, z, 8).rotation.z = 0.9;
  var feedMain = CY(g, 0.34, 0.34, 9, DARKSTEEL, 5.5, 8.6, z - 3.2, 12); feedMain.rotation.z = Math.PI/2; feedMain.position.set(5.5, 8.6, z - 3.2);
  /* R1 无菌供料联动（每线独立）：供料支管（总管 x=4 → 灌装料缸）+ 供料阀（手轮+红绿灯）+ 供料泵（泵体+状态灯）。
   * 三者的材质登记到 dyn.feed*，由 updateScene 按「该线在灌 + 无菌罐有库存」驱动：开阀绿灯/泵转/管显料色，停线或无菌罐空即关阀停泵回灰。 */
  dyn.feedPipeMat = sterFlowMat();
  var fp1 = CY(g, 0.17, 0.17, 3.2, dyn.feedPipeMat, 4, 6.55, z, 10); /* 总管下引段 */
  var fp2 = CY(g, 0.17, 0.17, 1.8, dyn.feedPipeMat, 4.8, 6.55, z, 10); fp2.rotation.z = Math.PI/2; fp2.position.set(4.85, 6.72, z); /* 横接料缸段 */
  CY(g, 0.09, 0.09, 1.0, DARKSTEEL, 4, 5.6, z+0.55, 8).castShadow = false;
  dyn.feedWheel = handwheel(g, 4, 6.55, z+0.55, 0.34, 0);
  dyn.feedLampMat = new THREE.MeshStandardMaterial({ color:0x3a2323, emissive:0xd92c2c, emissiveIntensity:0.9, roughness:0.4 });
  var flb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), dyn.feedLampMat); flb.position.set(4.5, 6.75, z+0.55); g.add(flb);
  B(g, 0.95, 0.6, 0.75, DARKSTEEL, 1.8, 0, z-4.6).castShadow = false; /* 供料泵基座/泵体（线西端地面） */
  dyn.feedPumpMat = new THREE.MeshStandardMaterial({ color:0x2c3430, emissive:0x8b9a92, emissiveIntensity:0.4, roughness:0.4 });
  var fpb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), dyn.feedPumpMat); fpb.position.set(1.8, 1.15, z-4.6); g.add(fpb);
  CY(g, 0.32, 0.32, 0.9, M(0x2b6cb0,0.5,0.3), 1.8, 0.6, z-4.6, 12).rotation.z = Math.PI/2;
  if(!GLASSMAT) GLASSMAT = new THREE.MeshStandardMaterial({ color:0xbfe6f2, roughness:CONFIG.mats.glass.rough, metalness:CONFIG.mats.glass.metal, transparent:true, opacity:0.22 });
  [-3.75, 3.75].forEach(function(gz){ var gp = new THREE.Mesh(new THREE.BoxGeometry(12.9, 2.7, 0.05), GLASSMAT); gp.position.set(5.5, 2.5, z + gz); g.add(gp); });
  [-6.5, 6.5].forEach(function(gx){ var gp2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.7, 7.5), GLASSMAT); gp2.position.set(5.5 + gx, 2.5, z); g.add(gp2); });
  dyn.starWheels = dyn.starWheels || [];
  [[-1.2],[12.2]].forEach(function(sw){ var wheel = starWheel(1.3, 10); wheel.position.set(sw[0], 1.2, z); g.add(wheel); dyn.starWheels.push(wheel);
    CY(g, 0.09, 0.09, 1.2, DARKSTEEL, sw[0], 0, z, 8).castShadow = false; });
  dyn.starWheels.push(rinse);
  controlCabinet(g, 5.5, 0, z+5.6, 0, 0x2fbf8f); alarmTower(g, 5.5, 2.3, z+5.6);
  B(g, 1.4, 0.7, 0.06, M(0xe07b26,0.6,0.1), 1.8, 4.6, z+3.73).castShadow = false;
  /* capper with rotating turret （封盖转塔同步放大，与灌装出瓶端衔接） */
  B(g, 5.6, 3.6, 4.6, MACH, 16.5, 0, z);
  var turret = new THREE.Group(); turret.position.set(16.5, 3.9, z); g.add(turret);
  CY(turret, 1.6, 1.6, 0.5, M(0x2b6cb0,0.45,0.35), 0, 0, 0);
  if(CONFIG.r16.headInstances){
    /* R16：封盖塔 8 个压头同样实例化（每线省 7 次绘制），随塔组旋转、矩阵一次写定 */
    var capDummy = new THREE.Object3D();
    var capInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.15, 0.7, 8), DARK, 8);
    for(var cp2=0; cp2<8; cp2++){ var aC = cp2/8*Math.PI*2; capDummy.position.set(Math.cos(aC)*1.25, -0.7 + 0.35, Math.sin(aC)*1.25); capDummy.rotation.set(0,0,0); capDummy.updateMatrix(); capInst.setMatrixAt(cp2, capDummy.matrix); }
    capInst.castShadow = false; capInst.instanceMatrix.needsUpdate = true;
    turret.add(capInst);
  } else {
    for(var cp=0; cp<8; cp++){ var a2 = cp/8*Math.PI*2; CY(turret, 0.15, 0.15, 0.7, DARK, Math.cos(a2)*1.25, -0.7, Math.sin(a2)*1.25, 8); }
  }
  dyn.turret = turret;
  var hopper = CY(g, 0.3, 1.15, 1.3, ORANGE, 16.5, 4.3, z+1.9); hopper.rotation.x = Math.PI;
  CY(g, 1.15, 1.15, 0.24, DARKSTEEL, 16.5, 5.55, z+1.9, 18);
  var chute = B(g, 0.5, 0.18, 2.8, DARKSTEEL, 16.5, 4.3, z+0.7); chute.rotation.x = 0.62;
  for(var cs=0; cs<8; cs++){ var ca = cs/8*Math.PI*2; CY(g, 0.05, 0.05, 0.34, DARK, 16.5+Math.cos(ca)*1.25, 3.2, z+Math.sin(ca)*1.25, 6).castShadow = false; }
  controlCabinet(g, 16.5, 0, z+4.4, 0, 0x60a5fa);
  /* labeler with rotating drum */
  B(g, 4.2, 2.6, 3.6, MACH, 26, 0, z);
  dyn.drum = CY(g, 0.85, 0.85, 1.7, DARKSTEEL, 26, 1.15, z-2.0);
  CY(g, 0.62, 0.62, 1.25, M(0xf3e9c8,0.7,0), 24.4, 1.3, z+2.0);
  if(!PAPERMAT) PAPERMAT = M(0xf3e9c8,0.7,0);
  dyn.labelRolls = [];
  [[24.7,-1.05],[27.3,1.05]].forEach(function(rp){
    var roll = new THREE.Group(); roll.position.set(rp[0], 3.15, z + rp[1]); g.add(roll);
    var rc = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.75, 18), PAPERMAT); roll.add(rc);
    var core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.95, 10), DARKSTEEL); roll.add(core);
    dyn.labelRolls.push(roll);
    CY(g, 0.07, 0.07, 0.55, DARKSTEEL, rp[0], 2.6, z + rp[1], 8).castShadow = false;
  });
  var web = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.5), new THREE.MeshBasicMaterial({ color:0xf7efdb, side:THREE.DoubleSide }));
  web.position.set(26, 2.35, z); web.rotation.z = -0.35; g.add(web);
  B(g, 0.28, 1.15, 0.5, M(0x8a6f4d,0.9,0), 26, 1.05, z+1.28).castShadow = false; /* brush */
  var sponge = CY(g, 0.3, 0.3, 1.15, M(0xd8cf9f,0.95,0), 27.6, 1.05, z-1.3, 12); sponge.rotation.x = 0;
  for(var td=0; td<4; td++) CY(g, 0.42, 0.42, 0.1, DARKSTEEL, 22.6 + td*1.7, 1.02, z, 14).castShadow = false;
  controlCabinet(g, 26, 0, z+3.6, 0, 0xf5a623);
  /* --- 扩容细化 · 检重剔除段（贴标后、喷码前）：称重台 + 检测拱门 + 剔除推杆 + 不合格品红箱 --- */
  B(g, 2.6, 0.5, 2.0, DARKSTEEL, 31, 0.55, z).castShadow = false;
  B(g, 0.22, 2.2, 0.22, DARK, 31, 1.05, z-1.3).castShadow = false; B(g, 0.22, 2.2, 0.22, DARK, 31, 1.05, z+1.3).castShadow = false;
  B(g, 0.4, 0.3, 2.9, DARK, 31, 3.25, z).castShadow = false;
  B(g, 0.5, 0.35, 0.9, M(0xd92c2c,0.55,0.2), 31.9, 1.35, z-1.9).castShadow = false;  // 剔除推杆气缸座
  B(g, 1.1, 0.85, 0.9, M(0xc22e2e,0.6,0.15), 31.9, 0, z-3.1);                        // 不合格品收集箱（红）
  /* inkjet coder gantry */
  B(g, 0.25, 2.6, 0.25, DARK, 34, 0, z-1.5).castShadow = false; B(g, 0.25, 2.6, 0.25, DARK, 34, 0, z+1.5).castShadow = false;
  B(g, 0.45, 0.35, 3.4, DARK, 34, 2.6, z).castShadow = false;
  B(g, 0.7, 0.5, 0.7, DARKSTEEL, 34, 2.05, z);
  CY(g, 0.09, 0.13, 0.5, DARK, 34, 1.55, z+0.55, 8);
  for(var cc=0; cc<6; cc++){ var cseg = B(g, 0.3, 0.16, 0.22, DARK, 34 - 0.9 + cc*0.3, 2.95 - Math.sin(cc/5*Math.PI)*0.12, z+1.35); cseg.rotation.z = (cc-2.5)*0.1; cseg.castShadow = false; }
  controlCabinet(g, 34, 0, z+3.4, 0, 0x93a69c);
  /* shrink wrapper tunnel */
  B(g, 5.4, 2.8, 4.0, M(0xdde3e6,0.5,0.25), 44, 0, z);
  B(g, 5.5, 1.55, 2.15, M(0x14181c,0.9,0), 44, 0.72, z).castShadow = false;
  CY(g, 0.35, 0.35, 0.8, DARKSTEEL, 44, 2.8, z-1.2);
  var filmMat = new THREE.MeshStandardMaterial({ color:0xdfeef5, roughness:0.25, transparent:true, opacity:0.65 });
  var fr1 = CY(g, 0.42, 0.42, 1.9, filmMat, 41.6, 3.0, z, 14); fr1.rotation.x = Math.PI/2;
  var fr2 = CY(g, 0.42, 0.42, 1.9, filmMat, 41.6, 0.15, z, 14); fr2.rotation.x = Math.PI/2;
  B(g, 0.18, 0.5, 2.2, DARK, 42.6, 1.6, z).castShadow = false;
  [-2.02, 2.02].forEach(function(wz){ var win2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 0.05), new THREE.MeshStandardMaterial({ color:0x27333a, roughness:0.15, metalness:0.3 })); win2.position.set(44, 1.75, z + wz); g.add(win2); });
  CY(g, 0.28, 0.28, 0.7, DARKSTEEL, 45.6, 2.8, z+1.1, 10); CY(g, 0.28, 0.28, 0.7, DARKSTEEL, 45.6, 2.8, z-1.1, 10);
  /* --- 扩容细化 · 装箱前缓冲积放台（膜包后）：辊道积放台 + 待装箱垛（箱流在此积放缓冲） --- */
  B(g, 3.6, 0.75, 3.4, DARKSTEEL, 49.5, 0.3, z).castShadow = false;
  for(var ar=0; ar<5; ar++) CY(g, 0.09, 0.09, 3.2, STEEL, 48.1 + ar*0.7, 1.05, z, 8).rotation.x = Math.PI/2;
  B(g, 1.05, 0.68, 0.8, CARDB, 48.9, 1.15, z-0.7); B(g, 1.05, 0.68, 0.8, CARDB, 50.1, 1.15, z+0.6); B(g, 1.05, 0.68, 0.8, CARDB, 49.5, 1.83, z);
  /* packer + robot arm */
  B(g, 5, 3.0, 4.2, MACH, 54, 0, z);
  CY(g, 0.55, 0.68, 0.7, ORANGE, 54, 0, z+3.7);
  var armYaw = new THREE.Group(); armYaw.position.set(54, 0.7, z+3.7); g.add(armYaw);
  var armUp = B(armYaw, 0.48, 2.3, 0.48, FORKY, 0, 0, 0); armUp.position.y = 1.15;
  var armFore = new THREE.Group(); armFore.position.set(0, 2.3, 0); armYaw.add(armFore);
  var fore = B(armFore, 0.36, 1.9, 0.36, FORKY, 0, 0, 0); fore.position.y = 0.95;
  B(armFore, 1.1, 0.3, 0.8, DARK, 0, 1.85, 0);
  armFore.rotation.z = 0.55;
  dyn.armYaw = armYaw; dyn.armFore = armFore;
  var wrist = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), DARK); wrist.position.set(0, 1.95, 0); armFore.add(wrist);
  var grip = new THREE.Group(); grip.position.set(0, 2.25, 0); armFore.add(grip);
  B(grip, 0.7, 0.14, 0.5, DARK, 0, 0, 0);
  B(grip, 0.1, 0.5, 0.42, DARKSTEEL, -0.28, -0.5, 0).castShadow = false;
  B(grip, 0.1, 0.5, 0.42, DARKSTEEL, 0.28, -0.5, 0).castShadow = false;
  dyn.gripper = grip;
  /* safety fence around the robot cell: yellow posts + mesh panels */
  if(!FENCEMAT) FENCEMAT = new THREE.MeshBasicMaterial({ color:0xf2b01e, transparent:true, opacity:0.16, side:THREE.DoubleSide, depthWrite:false });
  [[50.5, z+6.4, 8, 0],[58.5, z+6.4, 8, 0],[50.5, z+1.2, 0, 5.2],[58.5, z+1.2, 0, 5.2]].forEach(function(fp){
    if(fp[2] > 0){ var panel = new THREE.Mesh(new THREE.PlaneGeometry(fp[2], 1.9), FENCEMAT); panel.position.set(fp[0], 1.35, fp[1]); g.add(panel);
      B(g, fp[2], 0.08, 0.08, FORKY, fp[0]-fp[2]/2, 2.3, fp[1]).castShadow = false; B(g, fp[2], 0.08, 0.08, FORKY, fp[0]-fp[2]/2, 0.42, fp[1]).castShadow = false; }
    else { var panel2 = new THREE.Mesh(new THREE.PlaneGeometry(fp[3], 1.9), FENCEMAT); panel2.rotation.y = Math.PI/2; panel2.position.set(fp[0], 1.35, fp[1] + fp[3]/2); g.add(panel2); }
  });
  [50.5, 54.5, 58.5].forEach(function(fx){ CY(g, 0.06, 0.06, 2.35, FORKY, fx, 0, z+6.4, 8).castShadow = false; CY(g, 0.06, 0.06, 2.35, FORKY, fx, 0, z+1.2, 8).castShadow = false; });
  /* status lamp pole */
  CY(g, 0.09, 0.09, 5.0, DARK, 0, 0, z+3.3).castShadow = false;
  B(g, 0.72, 0.36, 0.72, DARK, 0, 5.0, z+3.3);
  dyn.lampMat = lamp(g, 0, 4.72, z+3.3, 0.3);
  /* hanging sign */
  var sign = signMesh((i+1)+" 号线", "冲瓶 · 灌装"+CONFIG.fillerHeads+"头 · 封盖 · 贴标 · 检重 · 膜包 · 装箱", 13.5, "#2fbf8f");
  sign.position.set(29, 10.6, z); g.add(sign);
  CY(g, 0.035, 0.035, 3.4, DARK, 24.8, 12.3, z).castShadow = false;
  CY(g, 0.035, 0.035, 3.4, DARK, 33.2, 12.3, z).castShadow = false;
  /* bottles (instanced) */
  var bottleGeo = new THREE.CylinderGeometry(0.155, 0.175, 0.62, 10); bottleGeo.translate(0, 0.31, 0);
  dyn.bottles = new THREE.InstancedMesh(bottleGeo, bottleMat, 110);
  dyn.bottles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dyn.bottleData = [];
  for(var bi=0; bi<110; bi++) dyn.bottleData.push({ off: bi/110, jit: (Math.random()-0.5)*0.72, sp: 0.85+Math.random()*0.3 });
  g.add(dyn.bottles);
  /* cases on outfeed (instanced) */
  var caseGeo = new THREE.BoxGeometry(1.05, 0.68, 0.8); caseGeo.translate(0, 0.34, 0);
  dyn.cases = new THREE.InstancedMesh(caseGeo, CARDB, 7);
  dyn.cases.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  g.add(dyn.cases);
  /* pallet stack beside outfeed：只留空托盘板（设备性陈设）。
   * R32 假垛清除：原 18 箱货物按 floor(l.done/36)%13 循环显隐——与码垛/暂存/库存
   * 任何一本账都无关、涨满又凭空归零、且正压在 AGV 西道 x=73.5 上，看着像下线
   * 堆积却永远等不到车取。货物本体已删（dyn.stack 恒空，updateScene 的显隐循环
   * 随之无对象可操作），下线货物自此只有一条真链：产线箱流 → 码垛机 → 暂存位。 */
  B(g, 3.4, 0.18, 2.6, WOOD, 73.5, 0, z+3.6);
  dyn.stack = [];
  /* conveyor details: guide-rail posts, photo-eye sensors, e-stop boxes, buffer-table guard ring */
  for(var gp3=-10; gp3<=68; gp3+=6.5){ CY(g, 0.04, 0.04, 0.34, DARKSTEEL, gp3, 1.16, z-1.0, 6).castShadow = false; CY(g, 0.04, 0.04, 0.34, DARKSTEEL, gp3, 1.16, z+1.0, 6).castShadow = false; }
  [12, 22, 32, 48].forEach(function(sx){
    B(g, 0.16, 0.3, 0.16, DARK, sx, 1.3, z-0.92).castShadow = false;
    var eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshStandardMaterial({ color:0xff4444, emissive:0xff2222, emissiveIntensity:1.4 }));
    eye.position.set(sx, 1.48, z-0.85); g.add(eye);
  });
  [0, 30, 58].forEach(function(ex){
    B(g, 0.34, 0.44, 0.2, FORKY, ex, 0.75, z+1.5).castShadow = false;
    var eb = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.09, 10), new THREE.MeshStandardMaterial({ color:0xd92c2c, roughness:0.4 }));
    eb.position.set(ex, 1.2, z+1.5); g.add(eb);
  });
  var guard = new THREE.Mesh(new THREE.TorusGeometry(3.02, 0.045, 6, 26), DARKSTEEL); guard.rotation.x = Math.PI/2; guard.position.set(-11.5, 1.72, z); g.add(guard);
  for(var ga=0; ga<4; ga++){ var gaa = ga/4*Math.PI*2 + 0.4; CY(g, 0.04, 0.04, 0.5, DARKSTEEL, -11.5+Math.cos(gaa)*3.02, 1.25, z+Math.sin(gaa)*3.02, 6).castShadow = false; }
  /* operator walkway with railing + steps on the south side of the line */
  B(g, 62, 0.16, 1.5, DARKSTEEL, 28, 0.02, z+5.6).castShadow = false;
  railingRun(g, -3, z+6.3, 59, z+6.3, 0.18, 0.95);
  B(g, 1.6, 0.1, 1.4, DARKSTEEL, -4.5, 0, z+5.6).castShadow = false; B(g, 1.6, 0.1, 1.4, DARKSTEEL, -6.3, 0, z+5.6).castShadow = false;
  hitbox(g, 42, 9, 9, 13, 0, z, { kind:"line", idx:i });
  D.lineDyn.push(dyn); D.stripeMats.push(dyn.stripeMat);
}

