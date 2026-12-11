"use strict";
/* ================================================================
   [M2] V5 新分区 · 北侧公用工程带 buildUtilities
   布局（厂房北墙外 z≈-44..-66 的空地，自西向东）：水处理 → 空压站 →（CIP 见
   buildCipStation）→ 锅炉/蒸汽站 →（实验室见 buildQcLab）→ 冷库。
   各区独立垫层 + 管路向南接入厂房北墙，与主厂区连通；锅炉蒸汽总管沿北墙上方
   向南接到 UHT 区。各区注册 hitbox（kind:"zone"），信息卡分支在 renderInfo()。
   ================================================================ */
function buildUtilities(){
  var g = new THREE.Group(); scene.add(g);
  var pipeMat = M(0xc9a227,0.45,0.5);

  /* ---------- 水处理区（原水罐 / 过滤 / RO 反渗透 / 软水罐） ---------- */
  B(g, 36, 0.25, 21, CONC, -91, 0, -54).castShadow = false;
  CY(g, 3.1, 3.1, 7.2, STEEL, -102, 0.25, -54);                                   // 原水罐
  /* R2 原水罐液位视管：液柱由 UTIL.rawWaterLevel 驱动（RO 产水时下降、罐车补水不在此罐） */
  var rwTube = new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.16,5.6,10), SIGHTTUBE);
  rwTube.position.set(-102, 3.2, -50.55); g.add(rwTube);
  var rwGeo = new THREE.BoxGeometry(0.2,1,0.2); rwGeo.translate(0,0.5,0);
  var rwLiq = new THREE.Mesh(rwGeo, new THREE.MeshStandardMaterial({ color:0x5b8dd9, roughness:0.3 })); rwLiq.position.set(-102, 0.55, -50.55); g.add(rwLiq);
  D.utilDyn.rawWaterLiq = rwLiq;
  var wdome = new THREE.Mesh(new THREE.SphereGeometry(3.1, 20, 10, 0, Math.PI*2, 0, Math.PI/2), STEEL);
  wdome.scale.y = 0.4; wdome.position.set(-102, 7.45, -54); g.add(wdome);
  ladder(g, -105.3, -54, 0.25, 7.2, Math.PI/2);
  handwheel(g, -102, 1.0, -50.4, 0.4, 0);
  [-49, -59].forEach(function(fz){                                                // 砂滤/碳滤罐 ×2（立式压力过滤器）
    CY(g, 1.15, 1.15, 3.6, M(0x3f6fb5,0.5,0.35), -95, 0.9, fz);
    CY(g, 1.15, 1.15, 0.25, DARKSTEEL, -95, 4.5, fz);
    for(var lg=0; lg<3; lg++){ var la = lg/3*Math.PI*2; CY(g, 0.07, 0.07, 0.9, DARKSTEEL, -95+Math.cos(la)*0.95, 0, fz+Math.sin(la)*0.95, 6).castShadow = false; }
    var gm = gaugeMesh(0.26); gm.position.set(-95, 3.4, fz+1.25); g.add(gm);
  });
  /* RO 反渗透机组：框架 + 4 支横置膜壳 + 高压泵 */
  B(g, 6.4, 0.35, 2.4, DARKSTEEL, -84, 0.25, -54).castShadow = false;
  [-1, 1].forEach(function(rz){ [1.15, 1.85].forEach(function(ry2){
    var tube = CY(g, 0.27, 0.27, 5.6, M(0xe8e2cf,0.45,0.1), -86.8, ry2, -54 + rz*0.55, 12);
    tube.rotation.z = Math.PI/2; tube.position.set(-84, ry2 + 0.27, -54 + rz*0.55);
  }); });
  CY(g, 0.42, 0.42, 1.1, M(0x2b6cb0,0.5,0.3), -88.6, 0.6, -52.6, 12).rotation.z = Math.PI/2; // 高压泵电机
  B(g, 0.9, 0.7, 0.9, DARKSTEEL, -88.6, 0.6, -55.6);
  controlCabinet(g, -80.2, 0.25, -51.8, 0, 0x60a5fa);
  /* R2 RO 运行灯 + 产水管流动材质（独立材质不走 M 缓存，避免污染全场黄管） */
  var roLampMat = new THREE.MeshStandardMaterial({ color:0x2c3430, emissive:0x8b9a92, emissiveIntensity:0.4, roughness:0.4 });
  var roLamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), roLampMat); roLamp.position.set(-80.2, 2.85, -51.8); g.add(roLamp);
  D.utilDyn.roLampMat = roLampMat;
  D.utilDyn.roFlowMat = new THREE.MeshStandardMaterial({ color:0x707880, roughness:CONFIG.mats.steel.rough, metalness:CONFIG.mats.steel.metal, transparent:true, opacity:0.55, emissive:0x000000, emissiveIntensity:1 });
  CY(g, 1.7, 1.7, 4.6, STEEL, -75.5, 0.25, -54);                                   // 软水罐
  CY(g, 1.85, 1.85, 0.4, DARKSTEEL, -75.5, 0.25, -54);
  /* R2 软水罐液位视管：UTIL.softWaterLevel 驱动（RO 产水升、调配进水降） */
  var swTube = new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.13,3.4,10), SIGHTTUBE);
  swTube.position.set(-75.5, 2.0, -52.15); g.add(swTube);
  var swGeo = new THREE.BoxGeometry(0.16,1,0.16); swGeo.translate(0,0.5,0);
  var swLiq = new THREE.Mesh(swGeo, new THREE.MeshStandardMaterial({ color:0x38bdf8, roughness:0.3 })); swLiq.position.set(-75.5, 0.45, -52.15); g.add(swLiq);
  D.utilDyn.softWaterLiq = swLiq;
  var wp = CY(g, 0.16, 0.16, 27, M(CONFIG.r42.pipes.water,0.5,0.3), -102, 3.4, -54, 10); wp.rotation.z = Math.PI/2; wp.position.set(-88.5, 3.56, -54); // 区内母管（R42：水 = 艳绿 GB 7231）
  var wpIn = CY(g, 0.18, 0.18, 12, D.utilDyn.roFlowMat, -84, 2.6, -44.5, 10); wpIn.rotation.x = Math.PI/2; wpIn.position.set(-84, 2.78, -50.5); // 产水管向南进厂房（R2：RO 运行时显水蓝流动）
  hitbox(g, 36, 9, 21, -91, 0, -54, { kind:"zone", id:"water" });

  /* ---------- 空压站（空压机 ×2 / 冷干机 / 储气罐） ---------- */
  B(g, 22, 0.25, 19, CONC, -58, 0, -54).castShadow = false;
  D.utilDyn.airComps = [];
  [-56.5, -51.5].forEach(function(cz, ci){
    var compBox = B(g, 3.4, 2.1, 2.6, M(0xe8b13c,0.55,0.15), -63, 0.25, cz);                    // 螺杆空压机箱体（黄）
    /* R2 空压机状态灯：运行绿/停机灰，机组运行时箱体轻微振动（updateScene 按 UTIL.airRunning 驱动） */
    var acLampMat = new THREE.MeshStandardMaterial({ color:0x2c3430, emissive:0x8b9a92, emissiveIntensity:0.4, roughness:0.4 });
    var acLamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), acLampMat); acLamp.position.set(-61.2, 2.62, cz); g.add(acLamp);
    D.utilDyn.airComps.push({ box:compBox, basePosY:compBox.position.y, lampMat:acLampMat });
    B(g, 3.0, 0.5, 2.2, DARK, -63, 2.35, cz).castShadow = false;
    var cmotor = CY(g, 0.5, 0.5, 1.7, DARKSTEEL, -63, 2.85, cz, 14); cmotor.rotation.z = Math.PI/2; cmotor.position.set(-63, 3.32, cz); // 顶部电机
    var fan = new THREE.Mesh(new THREE.CircleGeometry(0.62, 20), M(0x23272b,0.9,0));
    fan.position.set(-61.25, 1.35, cz); fan.rotation.y = Math.PI/2; g.add(fan);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 20), DARKSTEEL);
    ring.position.set(-61.24, 1.35, cz); ring.rotation.y = Math.PI/2; g.add(ring);
    if(ci===0) controlCabinet(g, -60.2, 0.25, -49.2, Math.PI/2, 0xf5a623);
  });
  B(g, 2.0, 2.4, 1.8, MACH, -57.5, 0.25, -59);                                    // 冷干机
  var ag2 = gaugeMesh(0.24); ag2.position.set(-57.5, 2.0, -58.05); g.add(ag2);
  D.utilDyn.airGauge = ag2;   /* R2：冷干机压力表复用为储气压力表，表针由 UTIL.airPressure 驱动 */
  /* 后处理过滤组（扩容细化）：三级过滤罐（粗/精/除菌）串联在冷干机后 */
  [-59.5, -57.5, -55.5].forEach(function(fx2, fi2){
    CY(g, 0.42, 0.42, 1.7, M([0x8a94a6,0x5b8dd9,0x2fbf8f][fi2],0.5,0.3), fx2, 0.25, -49.3, 12);
    CY(g, 0.44, 0.44, 0.18, DARKSTEEL, fx2, 1.95, -49.3, 12).castShadow = false;
  });
  CY(g, 1.5, 1.5, 5.0, M(0xdde3e6,0.45,0.3), -52.5, 0.25, -54);                    // 储气罐
  var adome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 18, 9, 0, Math.PI*2, 0, Math.PI/2), M(0xdde3e6,0.45,0.3));
  adome.scale.y = 0.5; adome.position.set(-52.5, 5.25, -54); g.add(adome);
  handwheel(g, -52.5, 0.9, -52.3, 0.34, 0);
  var ap = CY(g, 0.14, 0.14, 12, M(CONFIG.r42.pipes.air,0.5,0.4), -63, 3.6, -54, 10); ap.rotation.z = Math.PI/2; ap.position.set(-57.5, 3.74, -54); // 压缩空气母管（R42：空气 = 淡灰 GB 7231）
  var apIn = CY(g, 0.14, 0.14, 12, M(CONFIG.r42.pipes.air,0.5,0.4), -52.5, 3.0, -44.5, 10); apIn.rotation.x = Math.PI/2; apIn.position.set(-52.5, 3.14, -50.5); // 向南供气（吹瓶/气动阀）
  hitbox(g, 22, 7, 19, -58, 0, -54, { kind:"zone", id:"air" });

  /* ---------- 锅炉 / 蒸汽站（卧式锅炉 + 烟囱 + 蒸汽总管 → UHT） ---------- */
  B(g, 30, 0.25, 20, CONC, 4, 0, -54).castShadow = false;
  var boiler = CY(g, 2.1, 2.1, 8.4, M(0xb8524a,0.55,0.3), 0, 1.5, -54, 22);        // 卧式锅炉本体（红褐）
  boiler.rotation.z = Math.PI/2; boiler.position.set(0, 3.6, -54);
  B(g, 1.6, 1.5, 2.6, DARKSTEEL, -2.6, 0.25, -54); B(g, 1.6, 1.5, 2.6, DARKSTEEL, 2.6, 0.25, -54); // 鞍座
  CY(g, 0.8, 0.8, 1.6, DARK, 5.2, 2.8, -54, 16).rotation.z = Math.PI/2;            // 燃烧机
  var bfan = new THREE.Mesh(new THREE.CircleGeometry(0.55, 18), DARKSTEEL);
  bfan.position.set(6.05, 3.6, -54); bfan.rotation.y = Math.PI/2; g.add(bfan);
  /* R2 炉膛火焰：燃烧机口的火焰盘，大小/亮度随 UTIL.steamLoad（大火冲天 ↔ 保温小火 ↔ 熄火只剩底色） */
  var flameMat = new THREE.MeshStandardMaterial({ color:0xff7b24, emissive:0xff5a00, emissiveIntensity:0.4, roughness:0.6 });
  var flame = new THREE.Mesh(new THREE.CircleGeometry(0.42, 18), flameMat);
  flame.position.set(6.14, 3.6, -54); flame.rotation.y = Math.PI/2; g.add(flame);
  D.utilDyn.flame = flame; D.utilDyn.flameMat = flameMat;
  var drum = CY(g, 0.62, 0.62, 2.6, STEEL, 0, 5.7, -54, 16); drum.rotation.z = Math.PI/2; drum.position.set(0, 6.25, -54); // 汽包（骑在锅炉顶部）
  CY(g, 0.2, 0.2, 1.2, M(CONFIG.r42.pipes.steam,0.62,0.12), 0, 6.8, -54, 10);     // 汽包 → 蒸汽总管立管（R42：蒸汽 = 大红 GB 7231）
  var bg1 = gaugeMesh(0.4); bg1.position.set(-3.4, 4.6, -51.7); g.add(bg1);
  D.utilDyn.boilerGauge = bg1;   /* R2：锅炉压力表与分汽缸表同源 UTIL.steamPressure */
  handwheel(g, -4.6, 3.4, -51.8, 0.4, 0); handwheel(g, 3.8, 2.2, -51.9, 0.34, 0);
  /* 分汽缸（扩容细化）：蒸汽经分汽缸稳压后分两路去 UHT 与 CIP */
  var sep = CY(g, 0.62, 0.62, 4.2, M(0xd9c9a8,0.7,0.1), 8.5, 2.2, -51, 14); sep.rotation.z = Math.PI/2; sep.position.set(8.5, 2.85, -51);
  [-1.4, 1.4].forEach(function(sx2){ CY(g, 0.11, 0.11, 1.6, M(0xd9c9a8,0.7,0.1), 8.5+sx2, 3.45, -51, 8); });
  var sepGauge = gaugeMesh(0.3); sepGauge.position.set(8.5, 4.15, -51); g.add(sepGauge);
  D.utilDyn.sepGauge = sepGauge;   /* R2：分汽缸压力表，表针 = UTIL.steamPressure（与锅炉表/抽屉总览同源） */
  B(g, 0.5, 2.2, 0.5, DARKSTEEL, 6.8, 0.25, -51).castShadow = false; B(g, 0.5, 2.2, 0.5, DARKSTEEL, 10.2, 0.25, -51).castShadow = false;
  controlCabinet(g, -7.6, 0.25, -49.5, 0, 0xf87171); alarmTower(g, -7.6, 2.55, -49.5);
  /* 烟囱：红白分段 + 航空障碍灯，顶部烟气粒子（updateScene 驱动） */
  CY(g, 1.25, 1.6, 23, M(0xc9ced2,0.6,0.2), 13, 0.25, -58);
  [5.5, 11.5, 17.5].forEach(function(by){ CY(g, 1.32 - by*0.008, 1.36 - by*0.008, 2.6, M(0xc22e2e,0.6,0.15), 13, by, -58).castShadow = false; });
  var avLight = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshStandardMaterial({ color:0xff3333, emissive:0xff2222, emissiveIntensity:1.6 }));
  avLight.position.set(13, 23.6, -58); g.add(avLight);
  var sGeo2 = new THREE.BufferGeometry();
  var sPos2 = new Float32Array(26*3); D.boilerSmokePos = [];
  for(var si2=0; si2<26; si2++){ D.boilerSmokePos.push({ off: Math.random(), x:(Math.random()-0.5)*1.4, z:(Math.random()-0.5)*1.4 }); sPos2[si2*3]=13; sPos2[si2*3+1]=24; sPos2[si2*3+2]=-58; }
  sGeo2.setAttribute("position", new THREE.BufferAttribute(sPos2, 3));
  var smokeTex = canvasTex(64,64,function(ctx){ var gr = ctx.createRadialGradient(32,32,2,32,32,30); gr.addColorStop(0,"rgba(200,205,200,.8)"); gr.addColorStop(1,"rgba(200,205,200,0)"); ctx.fillStyle = gr; ctx.fillRect(0,0,64,64); });
  D.boilerSmoke = new THREE.Points(sGeo2, new THREE.PointsMaterial({ size:4.2, map:smokeTex, color:0xd3dde2, transparent:true, opacity:0.27, depthWrite:false }));
  scene.add(D.boilerSmoke);
  /* 蒸汽总管：锅炉汽包 → 向西沿北墙上方 → 向南下行到 UHT 顶部（与 UHT 自带蒸汽管在 -15 列对接） */
  var steamMat = M(CONFIG.r42.pipes.steam,0.62,0.12);   /* R42：蒸汽总管整管大红（GB 7231）；分汽缸/机组进汽管保留保温色 + 红色环（见 buildRealism42 色环表） */
  var sm1 = CY(g, 0.24, 0.24, 26, steamMat, -13, 7.6, -54, 12); sm1.rotation.z = Math.PI/2; sm1.position.set(-13, 7.84, -54);
  var sm2 = CY(g, 0.24, 0.24, 44, steamMat, -25, 7.6, -32, 12); sm2.rotation.x = Math.PI/2; sm2.position.set(-25, 7.84, -32);
  CY(g, 0.24, 0.24, 2.2, steamMat, -25, 5.6, -12.2, 12);
  [-44, -28, -12].forEach(function(sz){ CY(g, 0.09, 0.09, 7.6, DARKSTEEL, -25, 0, sz, 8).castShadow = false; }); // 总管支吊架
  hitbox(g, 30, 24, 20, 4, 0, -54, { kind:"zone", id:"boiler" });

  /* ---------- 冷库（冷藏库房 + 制冷机组） ---------- */
  B(g, 42, 0.25, 22, CONC, 82, 0, -54).castShadow = false;
  var coldMat = M(0xc7d5da,0.6,0.25);
  B(g, 36, 8.6, 17, coldMat, 82, 0.25, -54);
  for(var rb=-16.5; rb<=16.5; rb+=2.36) B(g, 0.16, 8.6, 17.06, M(0xaebec4,0.65,0.2), 82+rb, 0.25, -54).castShadow = false; // 库板竖肋
  B(g, 37.5, 0.5, 18.5, DARKSTEEL, 82, 8.85, -54);                                 // 库顶
  D.utilDyn.coldDoors = [];
  [74, 90].forEach(function(dx){                                                  // 保温门 ×2（南面）
    var cdoor = B(g, 4.6, 5.2, 0.25, M(0x8fa5ad,0.5,0.3), dx, 0.25, -45.35);
    D.utilDyn.coldDoors.push({ mesh:cdoor, baseX:dx, dir: dx < 82 ? -1 : 1 });   /* R2：库门按 UTIL.coldDoor 向两侧滑开（与制冷/出入库节奏大致同步） */
    B(g, 4.9, 0.3, 0.7, DARK, dx, 0.25, -45.1).castShadow = false;
    CY(g, 0.07, 0.07, 1.4, DARKSTEEL, dx+1.7, 2.2, -45.15, 8).castShadow = false;
  });
  B(g, 20, 0.18, 3.2, DARKSTEEL, 82, 5.9, -44.2).castShadow = false;              // 门楣雨棚
  var tempPlate = nameplateMesh("库内 −22℃", "COLD STORE · 低温周转", 3.4);
  tempPlate.position.set(82, 7.3, -45.32); g.add(tempPlate);
  D.utilDyn.coldUnits = [];
  [70, 82, 94].forEach(function(ux, ui){                                              // 制冷机组 ×3（库房北侧）：箱体 + 风机 + 冷媒管
    B(g, 3.4, 2.3, 1.6, MACH, ux, 0.25, -64.5);
    var ufan = new THREE.Mesh(new THREE.CircleGeometry(0.78, 20), M(0x23272b,0.9,0));
    ufan.position.set(ux, 1.45, -65.32); ufan.rotation.y = Math.PI; g.add(ufan);
    var uring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.06, 6, 22), DARKSTEEL);
    uring.position.set(ux, 1.45, -65.33); g.add(uring);
    /* R2 制冷机组：风机叶轮（运行旋转）+ 状态灯，启停台数 = UTIL.coldUnitsRunning */
    var spinner = new THREE.Group(); spinner.position.set(ux, 1.45, -65.36); g.add(spinner);
    B(spinner, 1.35, 0.15, 0.04, DARKSTEEL, 0, -0.075, 0).castShadow = false;
    var spin2 = B(spinner, 0.15, 1.35, 0.04, DARKSTEEL, -0.075, -0.675, 0); spin2.castShadow = false;
    var cuLampMat = new THREE.MeshStandardMaterial({ color:0x2c3430, emissive:0x8b9a92, emissiveIntensity:0.4, roughness:0.4 });
    var cuLamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), cuLampMat); cuLamp.position.set(ux+1.35, 2.75, -64.5); g.add(cuLamp);
    D.utilDyn.coldUnits.push({ spinner:spinner, lampMat:cuLampMat });
    CY(g, 0.09, 0.09, 2.2, pipeMat, ux+1.2, 2.55, -63.6, 8).rotation.x = 0.7;
  });
  B(g, 3.4, 0.18, 2.6, WOOD, 68, 0.25, -42.5);                                     // 门前待转托盘 + 箱垛
  for(var cb=0; cb<4; cb++) B(g, 1.05, 0.68, 0.8, CARDB, 67.3 + (cb%2)*1.15, 0.43 + Math.floor(cb/2)*0.7, -42.5);
  hitbox(g, 42, 10, 24, 82, 0, -54, { kind:"zone", id:"coldstore" });
}

