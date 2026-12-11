"use strict";
/* ================================================================
   [M2] V5 新分区 · CIP 清洗站 buildCipStation（独立成区）
   组成：酸罐 / 碱罐 / 热水罐（色带区分）+ 泵组 ×3 + 供/回清洗管路（向南进厂房、
   向东沿墙到 UHT 上方）。可视状态在 D.cip 注册，由 updateScene 按内核派生驱动：
   杀菌 CIP 进行中或换型中 → 泵组转子转、罐液位柱起伏、状态灯亮；本体不存业务状态。
   ================================================================ */
function buildCipStation(){
  var g = new THREE.Group(); scene.add(g);
  var pipeMat = M(0xc9a227,0.45,0.5);
  B(g, 32, 0.25, 19, CONC, -25, 0, -54).castShadow = false;
  var cip = { liquids:[], pumps:[] };
  var tankDefs = [
    { x:-37, band:0xe8d44d, label:"酸" },   // 酸罐（黄带）
    { x:-29, band:0x5b8dd9, label:"碱" },   // 碱罐（蓝带）
    { x:-21, band:0xf87171, label:"热" }    // 热水罐（红带）
  ];
  tankDefs.forEach(function(td){
    CY(g, 1.85, 1.85, 4.8, STEEL, td.x, 0.25, -55);
    CY(g, 1.87, 1.87, 0.55, M(td.band,0.55,0.15), td.x, 3.6, -55).castShadow = false; // 介质色带
    CY(g, 0.4, 0.4, 0.9, DARKSTEEL, td.x, 5.05, -55, 12);
    ladder(g, td.x-2.0, -55, 0.25, 4.9, Math.PI/2);
    handwheel(g, td.x, 0.95, -52.9, 0.36, 0);
    /* 液位视管：液柱高度由 updateScene 在 CIP 运行时驱动起伏 */
    var tube = new THREE.Mesh(new THREE.CylinderGeometry(0.15,0.15,3.6,10), SIGHTTUBE);
    tube.position.set(td.x+1.4, 2.6, -53.05); g.add(tube);
    var liqGeo = new THREE.BoxGeometry(0.17,1,0.17); liqGeo.translate(0,0.5,0);
    var liq = new THREE.Mesh(liqGeo, new THREE.MeshStandardMaterial({ color:td.band, roughness:0.3 }));
    liq.position.set(td.x+1.4, 1.0, -53.05); liq.scale.y = 2.6; g.add(liq);
    cip.liquids.push({ mesh:liq, phase: td.x });
    /* 泵组：基座 + 电机 + 蜗壳 + 前盖转子（CIP 运行时旋转） */
    B(g, 1.5, 0.4, 1.1, DARKSTEEL, td.x, 0.25, -49.5).castShadow = false;
    CY(g, 0.3, 0.3, 1.0, M(0x2b6cb0,0.5,0.3), td.x-0.2, 0.35, -49.5, 12).rotation.z = Math.PI/2; // 泵电机（轴心与蜗壳齐平）
    CY(g, 0.44, 0.44, 0.34, STEEL, td.x+0.55, 0.65, -49.5, 16).rotation.x = Math.PI/2;
    var rotor = new THREE.Group(); rotor.position.set(td.x+0.55, 1.09, -49.28); g.add(rotor);
    var disc = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.07, 14), DARKSTEEL); disc.rotation.x = Math.PI/2; rotor.add(disc);
    for(var bl=0; bl<3; bl++){ var blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.05), ORANGE); blade.rotation.z = bl*Math.PI/3; blade.position.z = 0.05; rotor.add(blade); }
    cip.pumps.push(rotor);
    var tp = CY(g, 0.1, 0.1, 4.6, pipeMat, td.x, 0.9, -52.6, 8); tp.rotation.x = Math.PI/2; tp.position.set(td.x, 0.9, -52.5); // 罐→泵管
  });
  var man = CY(g, 0.15, 0.15, 17, pipeMat, -37, 1.5, -47.6, 10); man.rotation.z = Math.PI/2; man.position.set(-29, 1.65, -47.6); // 泵出口汇管
  /* 清洗液回收罐（扩容细化）：回收碱液过滤后回用，降低 CIP 耗量 */
  CY(g, 1.85, 1.85, 4.8, STEEL, -13, 0.25, -55);
  CY(g, 1.87, 1.87, 0.55, M(0x93a69c,0.55,0.15), -13, 3.4, -55).castShadow = false;
  ladder(g, -15.0, -55, 0.25, 4.9, Math.PI/2);
  handwheel(g, -13, 0.95, -52.9, 0.36, 0);
  var recPipe = CY(g, 0.11, 0.11, 7, pipeMat, -16.5, 1.4, -55, 8); recPipe.rotation.z = Math.PI/2; recPipe.position.set(-16.5, 1.55, -55);
  var sup = CY(g, 0.15, 0.15, 9, pipeMat, -29, 1.65, -43, 10); sup.rotation.x = Math.PI/2; sup.position.set(-29, 1.8, -43.5);      // 供液管向南进厂房
  var toUht = CY(g, 0.13, 0.13, 13, pipeMat, -22, 3.1, -44, 10); toUht.rotation.z = Math.PI/2; toUht.position.set(-22.5, 3.23, -44); // 沿墙向东去 UHT/调配
  CY(g, 0.09, 0.09, 4.6, DARK, -17.5, 0, -47.6).castShadow = false;
  cip.lampMat = lamp(g, -17.5, 5.0, -47.6, 0.3);
  B(g, 0.66, 0.33, 0.66, DARK, -17.5, 4.62, -47.6);
  controlCabinet(g, -39.5, 0.25, -47.2, 0, 0x2fbf8f); alarmTower(g, -39.5, 2.55, -47.2);
  D.cip = cip;
  hitbox(g, 24, 7, 19, -29, 0, -54, { kind:"zone", id:"cip" });
}

/* ================================================================
   [M2] V5 新分区 · 质检实验室 buildQcLab
   半开放小间：三面实体墙 + 南面通高玻璃（能看清内部），内设实验台 ×3、
   显微镜 ×2、检测仪（带屏幕）、样品架（彩色样品瓶）、留样柜、圆凳。
   ================================================================ */
function buildQcLab(){
  var g = new THREE.Group(); scene.add(g); D.staticGroups.push({ root:g, label:"质检实验室" });   /* R5：纯静态组，登记待合并（hitbox 与试剂瓶实例化网格在合并时自动跳过） */
  var wallM = M(0xd8dee2,0.7,0.05);
  B(g, 25, 0.22, 13.5, M(0xcfd8d2,0.9,0), 36, 0, -52.5).castShadow = false;       // 室内地坪
  B(g, 24, 4.4, 0.35, wallM, 36, 0, -58.9);                                       // 北墙
  B(g, 0.35, 4.4, 12.5, wallM, 24.2, 0, -52.7);                                   // 西墙
  B(g, 0.35, 4.4, 12.5, wallM, 47.8, 0, -52.7);                                   // 东墙
  B(g, 25, 0.35, 13.5, DARKSTEEL, 36, 4.4, -52.5);                                // 屋顶
  /* 南面：矮墙 + 玻璃带 + 门洞（x≈41） */
  B(g, 24, 0.85, 0.3, wallM, 36, 0, -46.3);
  B(g, 24, 0.5, 0.3, wallM, 36, 3.9, -46.3);
  if(!GLASSMAT) GLASSMAT = new THREE.MeshStandardMaterial({ color:0xbfe6f2, roughness:CONFIG.mats.glass.rough, metalness:CONFIG.mats.glass.metal, transparent:true, opacity:0.22 });
  [28.5, 33.5, 44.5].forEach(function(gx){
    var gp = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.0, 0.06), GLASSMAT);
    gp.position.set(gx, 2.38, -46.3); g.add(gp);
    B(g, 0.14, 3.05, 0.34, DARKSTEEL, gx-2.37, 0.85, -46.3).castShadow = false;
  });
  B(g, 0.14, 3.05, 0.34, DARKSTEEL, 46.9, 0.85, -46.3).castShadow = false;
  B(g, 1.7, 3.0, 0.12, M(0x3f6fb5,0.5,0.3), 41, 0.85, -46.3).castShadow = false;    // 实验室门（蓝）
  /* 实验台 ×3（沿北墙）：台面 + 柜体 + 试剂架 */
  [29, 36, 43].forEach(function(bx, bi){
    B(g, 5.6, 0.12, 1.15, M(0x37424e,0.6,0.2), bx, 0.95, -57.6).castShadow = false;
    B(g, 5.3, 0.95, 0.95, M(0xb9c2c7,0.6,0.2), bx, 0, -57.6);
    B(g, 5.6, 0.08, 0.3, DARKSTEEL, bx, 1.75, -58.05).castShadow = false;
    for(var bt=0; bt<4; bt++) CY(g, 0.06, 0.07, 0.34, M([0xd9534f,0x5b8dd9,0x2fbf8f,0xf5a623][bt],0.4,0), bx-2.2+bt*0.55, 1.83, -58.05, 8).castShadow = false; // 试剂瓶
    if(bi===1){ /* 显微镜 ×2（中台）：底座 + 立柱 + 倾斜镜筒 + 载物台 */
      [-1.5, 1.2].forEach(function(mx){
        B(g, 0.55, 0.1, 0.8, DARK, bx+mx, 1.07, -57.6).castShadow = false;
        B(g, 0.12, 0.62, 0.12, DARK, bx+mx-0.22, 1.17, -57.85).castShadow = false;
        var tube2 = CY(g, 0.075, 0.09, 0.62, DARKSTEEL, bx+mx, 1.5, -57.62, 10); tube2.rotation.x = 0.5;
        B(g, 0.44, 0.05, 0.4, DARKSTEEL, bx+mx, 1.32, -57.55).castShadow = false;
      });
    }
    if(bi===2){ /* 检测仪：机身 + 屏幕 + 样品仓门 */
      B(g, 1.5, 0.95, 0.85, MACH, bx-1.4, 1.07, -57.6);
      var scr = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.5), new THREE.MeshBasicMaterial({ color:0x8fd8f2 }));
      scr.position.set(bx-1.4, 1.72, -57.16); g.add(scr);
      B(g, 0.9, 0.55, 0.1, DARK, bx+0.9, 1.07, -57.3).castShadow = false;
    }
    if(bi===0){ /* 培养箱：带玻璃门 + 内层架 */
      B(g, 1.3, 1.5, 0.9, MACH, bx+1.5, 1.07, -57.65);
      var ido = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.15, 0.05), GLASSMAT); ido.position.set(bx+1.5, 1.5, -57.18); g.add(ido);
      B(g, 0.9, 0.05, 0.6, DARKSTEEL, bx+1.5, 1.45, -57.65).castShadow = false;
    }
  });
  /* 样品架（东墙）：框架 + 3 层彩色样品瓶（实例化小瓶） */
  var shelf = new THREE.Group(); shelf.position.set(46.6, 0, -52.5); shelf.rotation.y = -Math.PI/2; g.add(shelf);
  B(shelf, 6.4, 3.1, 0.08, DARKSTEEL, 0, 0, -0.35).castShadow = false;
  [0.75, 1.55, 2.35].forEach(function(sy){ B(shelf, 6.4, 0.07, 0.7, DARKSTEEL, 0, sy, 0).castShadow = false; });
  var sbGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.34, 8); sbGeo.translate(0, 0.17, 0);
  var sbInst = new THREE.InstancedMesh(sbGeo, new THREE.MeshStandardMaterial({ roughness:0.3 }), 54);
  var sd = new THREE.Object3D(); var sbi = 0;
  var sbPalette = [new THREE.Color(0xd97706), new THREE.Color(0xf97316), new THREE.Color(0x7c2d12), new THREE.Color(0x38bdf8), new THREE.Color(0x2fbf8f), new THREE.Color(0xf5a623)];
  [0.79, 1.59, 2.39].forEach(function(sy2){ for(var sx2=0; sx2<18; sx2++){
    sd.position.set(-2.9 + sx2*0.34, sy2, 0); sd.rotation.set(0,0,0); sd.updateMatrix();
    sbInst.setMatrixAt(sbi, sd.matrix); sbInst.setColorAt(sbi, sbPalette[sbi % sbPalette.length]); sbi++;
  } });
  sbInst.count = sbi; shelf.add(sbInst);
  /* 留样柜（西墙）：钢柜 + 玻璃门 + 层板上的留样瓶 */
  B(g, 0.9, 3.2, 5.4, STEEL, 25.1, 0, -52.5);
  var ldoor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.8, 4.9), GLASSMAT); ldoor.position.set(25.58, 1.75, -52.5); g.add(ldoor);
  [1.0, 1.8, 2.6].forEach(function(sy3){ B(g, 0.7, 0.05, 4.9, DARKSTEEL, 25.1, sy3, -52.5).castShadow = false; });
  /* 圆凳 ×3 + 洗手池 */
  [31, 38, 44].forEach(function(stx){ CY(g, 0.3, 0.3, 0.09, M(0xc22e2e,0.6,0.1), stx, 0.62, -56.2, 12).castShadow = false; CY(g, 0.05, 0.05, 0.62, DARKSTEEL, stx, 0, -56.2, 8).castShadow = false; });
  B(g, 1.8, 0.85, 0.7, STEEL, 26.5, 0, -47.6);
  CY(g, 0.05, 0.05, 0.5, DARKSTEEL, 26.5, 0.85, -47.9, 8).castShadow = false;
  /* 留样冷藏柜（扩容细化）：留样按批次冷藏保存，玻璃门 + 内层架 + 温显小屏 */
  B(g, 1.6, 2.5, 0.8, M(0xe8ebee,0.5,0.2), 30.5, 0, -47.8);
  var frDoor = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.0, 0.05), GLASSMAT); frDoor.position.set(30.5, 1.35, -47.38); g.add(frDoor);
  [0.9, 1.5, 2.1].forEach(function(fy){ B(g, 1.2, 0.05, 0.55, DARKSTEEL, 30.5, fy, -47.8).castShadow = false; });
  B(g, 0.5, 0.3, 0.04, M(0x2fbf8f,0.6,0.1), 30.5, 2.62, -47.39).castShadow = false;
  hitbox(g, 25, 5.5, 13.5, 36, 0, -52.5, { kind:"zone", id:"qc" });
}

