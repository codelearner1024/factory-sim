"use strict";
/* ================= R43 · 真实感对表（二）buildRealism43 =================
 * 落地调研报告三项：A 人员净化动线（一更→二更→洗手消毒→风淋室小房间序列，置于南侧人行道与
 * 2 号线洁净间气锁门之间，动线单向：南入北出）/ B 工人分区 PPE（makeWorker 的 ppe 参数，本函数
 * 只补入口指令牌，着装在各岗位建人处）/ C CIP 四罐对表（既有四罐逐罐铭牌 + 浓酸/浓碱配制小罐 +
 * 阀阵排 + 板式换热器 + 洗眼器 + 罐区围堰）。全部静态件进 D.staticGroups 走既有合并；
 * 净化间与围堰不登记 NAV/PERSON 障碍、不 cut 任何既有路线（与 R42 洁净间同口径）。 */
var SUITE43 = { plates: 0, fixtures: 0 };
var ASDOOR43 = { group: null, south: null, north: null };   /* R45：风淋双门改挂可动组（不入静态合并），由 buildRealism45 的互锁演示驱动 */
var CIP43 = { valves: 0, conc: 0, plates: 0, pulseMat: null, phase: null, _idle: 0 };
var TAGS43 = { aseptic: [], blend: null, cleaned: [], prevCip: 0 };
function buildRealism43(){
  var C = CONFIG.r43, S43 = C.suite;
  var wallM = M(0xd8dee2, 0.7, 0.05), H = S43.wallH, cx = (S43.x0 + S43.x1) / 2;
  /* ---------- A 人员净化间群（静态组） ---------- */
  var g = new THREE.Group(); scene.add(g); D.staticGroups.push({ root: g, label: "R43人员净化间" });
  ASDOOR43.group = new THREE.Group(); scene.add(ASDOOR43.group);   /* R45：风淋门扇独立可动组 */
  B(g, 0.15, H, S43.z1 - S43.z0, wallM, S43.x0, 0, (S43.z0 + S43.z1) / 2);                    /* 西墙 */
  B(g, 0.15, H, S43.z1 - S43.z0, wallM, S43.x1, 0, (S43.z0 + S43.z1) / 2);                    /* 东墙 */
  B(g, 3.1, H, 0.15, wallM, -11.95, 0, S43.z1); B(g, 3.5, H, 0.15, wallM, -7.25, 0, S43.z1);  /* 南墙两段（入口缺口 x −10.4..−9.0） */
  B(g, 6.1, H, 0.15, wallM, -10.45, 0, S43.z0); B(g, 0.5, H, 0.15, wallM, -5.75, 0, S43.z0);  /* 北墙两段（风淋出口缺口 x −7.4..−6.0） */
  ASDOOR43.north = B(ASDOOR43.group, 1.3, 2.2, 0.06, M(0x3f6fb5, 0.5, 0.3), -8.05, 0, S43.z0 - 0.05); ASDOOR43.north.castShadow = false;   /* R45：风淋北门（建场位 = 滑开位，互锁演示滑动驱动） */
  B(g, 6.5, H, 0.15, wallM, -10.25, 0, 38.5);                                                 /* 隔断 一更|二更（东侧门洞） */
  B(g, 5.6, H, 0.15, wallM, -8.3, 0, 34);                                                     /* 隔断 二更|洗手（西侧门洞，S 形强制动线） */
  B(g, 6.5, H, 0.15, wallM, -10.25, 0, 30.5);                                                 /* 隔断 洗手|风淋（东侧门洞） */
  ASDOOR43.south = B(ASDOOR43.group, 1.15, 2.2, 0.06, M(0x3f6fb5, 0.5, 0.3), -6.42, 0, 30.5); ASDOOR43.south.castShadow = false;   /* R45：风淋南门（建场位 = 闭位，互锁演示滑动驱动） */
  /* 风淋室：顶箱 + 风机 + 两侧喷嘴墙 + 互锁指示灯（红/绿小球，静态示意） */
  B(g, 8.3, 0.18, 3.8, DARKSTEEL, cx, H, 28.75).castShadow = false;
  B(g, 1.2, 0.5, 1.2, MACH, cx, H + 0.18, 28.75).castShadow = false;
  [-13.3, -5.7].forEach(function(px){
    B(g, 0.08, 1.9, 2.6, DARKSTEEL, px, 0.4, 28.75).castShadow = false;
    for(var nz = 0; nz < 3; nz++) for(var ny = 0; ny < 3; ny++){
      var noz = CY(g, 0.045, 0.055, 0.22, STEEL, px + (px < -9 ? 0.14 : -0.14), 0.75 + ny * 0.55, 28.1 + nz * 0.65, 8);
      noz.rotation.z = Math.PI / 2; noz.castShadow = false;
    }
  });
  var lampR = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2213 }));
  lampR.position.set(-7.55, 2.35, S43.z0 - 0.15); g.add(lampR);
  var lampG = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0x00c853 }));
  lampG.position.set(-5.85, 2.35, S43.z0 - 0.15); g.add(lampG);
  B(g, 7.6, 0.03, 0.3, DARKSTEEL, cx, 0.01, 28.75).castShadow = false;                        /* 风淋室地沟盖板 */
  /* 一更器具：鞋柜（双层：私鞋/工鞋）+ 更衣长凳 + 更衣柜排 */
  B(g, 0.5, 1.9, 3.4, M(0x9c7a54, 0.8, 0), -13.05, 0, 40.7).castShadow = false;
  [0.75, 1.35].forEach(function(sy){ B(g, 0.54, 0.05, 3.3, DARKSTEEL, -13.05, sy, 40.7).castShadow = false; });
  for(var sh = 0; sh < 6; sh++) B(g, 0.34, 0.22, 0.42, M(sh % 2 ? 0xe8ebee : 0x5b6470, 0.7, 0), -13.0, sh < 3 ? 0.8 : 1.4, 39.35 + (sh % 3) * 1.05).castShadow = false;
  B(g, 2.4, 0.09, 0.45, WOOD, -9.5, 0.45, 41.6).castShadow = false;
  B(g, 0.12, 0.45, 0.4, DARKSTEEL, -10.5, 0, 41.6).castShadow = false; B(g, 0.12, 0.45, 0.4, DARKSTEEL, -8.5, 0, 41.6).castShadow = false;
  for(var lk = 0; lk < 4; lk++) B(g, 0.45, 1.9, 0.78, M(0x7f8c99, 0.5, 0.3), -5.82, 0, 39.3 + lk * 0.86).castShadow = false;
  /* 二更器具：洁净服柜（白）+ 长凳 + 发网/口罩发放盒 */
  for(var lk2 = 0; lk2 < 4; lk2++) B(g, 0.5, 1.9, 0.78, M(0xeef1f3, 0.5, 0.1), -13.05, 0, 35.35 + lk2 * 0.86).castShadow = false;
  B(g, 2.4, 0.09, 0.45, WOOD, -9.5, 0.45, 36.4).castShadow = false;
  B(g, 0.12, 0.45, 0.4, DARKSTEEL, -10.5, 0, 36.4).castShadow = false; B(g, 0.12, 0.45, 0.4, DARKSTEEL, -8.5, 0, 36.4).castShadow = false;
  B(g, 0.28, 0.42, 0.55, M(0xd7e6f5, 0.6, 0.05), -5.68, 1.45, 36.2).castShadow = false;
  /* 洗手消毒：水槽台 + 4 感应龙头 + 消毒槽 + 干手机 */
  B(g, 0.65, 0.88, 3.0, STEEL, -13.02, 0, 32.4).castShadow = false;
  B(g, 0.75, 0.06, 3.2, M(0xe8ebee, 0.35, 0.2), -13.02, 0.88, 32.4).castShadow = false;
  [31.55, 32.15, 32.75, 33.35].forEach(function(fz){
    B(g, 0.45, 0.05, 0.45, M(0x37424e, 0.4, 0.3), -13.02, 0.94, fz).castShadow = false;
    CY(g, 0.035, 0.035, 0.34, DARKSTEEL, -13.28, 0.94, fz, 8).castShadow = false;
    var arm = CY(g, 0.028, 0.028, 0.42, DARKSTEEL, -13.1, 1.26, fz, 8); arm.rotation.z = Math.PI / 2; arm.castShadow = false;
    SUITE43.fixtures++;
  });
  B(g, 1.7, 0.72, 0.55, STEEL, -11.9, 0, 33.55).castShadow = false;                            /* 消毒液浸泡槽 */
  B(g, 1.5, 0.05, 0.4, M(0x9fd8c9, 0.25, 0.05), -11.9, 0.72, 33.55).castShadow = false;
  B(g, 0.25, 0.55, 0.42, M(0xe8ebee, 0.5, 0.1), -5.66, 1.3, 32.4).castShadow = false;          /* 干手机 */
  SUITE43.fixtures += 3;
  /* 标识：入口立牌 + PPE 指令牌 + 逐间铭牌 */
  zoneStand(g, "人员净化通道", "更衣 → 洗手消毒 → 风淋 · 单向不逆行", "#5b8dd9", cx, 44.6, Math.PI);
  function plate43(title, sub, w, x, y, z){ var p = nameplateMesh(title, sub, w); p.position.set(x, y, z); g.add(p); SUITE43.plates++; return p; }
  plate43("必须戴发网 · 口罩", "洗手消毒 30 秒 · 风淋 30 秒后进入", 2.6, cx, 2.0, 42.78);
  plate43("一更", "换鞋 · 脱外衣 · 私鞋入柜", 1.9, -10.25, 2.35, 38.32);
  plate43("二更", "穿洁净服 · 戴发网口罩", 1.9, -8.3, 2.35, 33.82);
  plate43("洗手消毒", "感应水龙头 · 消毒液浸泡 30 秒", 1.9, -10.25, 2.35, 30.32);
  plate43("风淋室", "双门互锁 · 两侧喷嘴吹淋", 1.9, -6.7, 2.35, 26.78);
  /* ---------- C CIP 四罐对表（静态组）：逐罐铭牌 + 浓酸碱小罐 + 阀阵 + 换热器 + 洗眼器 + 围堰 ---------- */
  var gc = new THREE.Group(); scene.add(gc); D.staticGroups.push({ root: gc, label: "R43 CIP对表" });
  var cipX = [-37, -29, -21, -13], cipSub = ["CIP ACID · 酸洗循环", "CIP ALKALI · 碱洗循环", "HOT WATER · 热水消毒", "RECLAIM · 末冲水回收"];
  cipX.forEach(function(tx, ti){
    var p = nameplateMesh(CONFIG.r43.cip.tankPlates[ti], cipSub[ti], 2.4); p.position.set(tx, 3.35, -52.55); gc.add(p); CIP43.plates++;
  });
  CONFIG.r43.cip.concX.forEach(function(px){                                                  /* 浓酸/浓碱配制小罐 + 计量泵 */
    B(gc, 1.5, 0.15, 1.5, DARKSTEEL, px, 0, C.cip.concZ).castShadow = false;
    CY(gc, 0.62, 0.62, 2.1, STEEL, px, 0.15, C.cip.concZ);
    CY(gc, 0.64, 0.64, 0.3, M(CONFIG.r42.pipes.cip, 0.55, 0.15), px, 1.45, C.cip.concZ).castShadow = false;   /* 紫环 = 酸碱 */
    B(gc, 0.5, 0.42, 0.42, M(0x2b6cb0, 0.5, 0.3), px + 0.88, 0, C.cip.concZ).castShadow = false;
    CY(gc, 0.05, 0.05, 0.75, M(CONFIG.r42.pipes.cip, 0.5, 0.2), px, 2.25, C.cip.concZ, 8).castShadow = false;
    CIP43.conc++;
  });
  var cp = nameplateMesh("浓酸 · 浓碱", "配制罐 · 计量泵加药", 2.2); cp.position.set(-34.5, 2.75, -43.9); gc.add(cp); CIP43.plates++;
  CIP43.pulseMat = new THREE.MeshBasicMaterial({ color: 0x8a6d1f });                            /* CIP 阶段色脉冲材质（__cipTick43 按真实阶段驱动，非 CIP 时暗琥珀待机色） */
  for(var vi = 0; vi < CONFIG.r43.cip.valves; vi++){                                           /* 阀阵排：汇管上一排气动蝶阀（CIP 站视觉特征） */
    var vx = -36 + vi * 2.8;
    CY(gc, 0.045, 0.045, 0.5, DARKSTEEL, vx, 1.65, -47.6, 8).castShadow = false;
    B(gc, 0.36, 0.28, 0.36, M(0x37424e, 0.5, 0.3), vx, 2.15, -47.6).castShadow = false;
    CY(gc, 0.15, 0.15, 0.05, CIP43.pulseMat, vx, 2.43, -47.6, 12).castShadow = false;          /* 阀顶碟 = 阶段脉冲点 */
    CIP43.valves++;
  }
  var cipSleeve = CY(gc, 0.19, 0.19, 15, CIP43.pulseMat, -36.5, 1.65, -47.6, 12);              /* 汇管阶段色套管（整段回路随阶段脉冲） */
  cipSleeve.rotation.z = Math.PI / 2; cipSleeve.position.set(-29, 1.65, -47.6); cipSleeve.castShadow = false;
  B(gc, 1.7, 2.0, 0.5, MACH, -17, 0, -52.6);                                                   /* 板式换热器（蒸汽加热清洗液） */
  for(var hx = 0; hx < 4; hx++) B(gc, 1.74, 0.07, 0.54, DARKSTEEL, -17, 0.35 + hx * 0.45, -52.6).castShadow = false;
  CY(gc, 0.055, 0.055, 1.05, STEEL, -31.5, 0, -45.3, 8).castShadow = false;                    /* 洗眼器：立柱 + 绿盆 + 双喷头 */
  CY(gc, 0.34, 0.26, 0.14, M(0x2fbf8f, 0.5, 0.2), -31.5, 1.05, -45.3, 14).castShadow = false;
  CY(gc, 0.03, 0.03, 0.16, DARKSTEEL, -31.62, 1.18, -45.3, 8).castShadow = false;
  CY(gc, 0.03, 0.03, 0.16, DARKSTEEL, -31.38, 1.18, -45.3, 8).castShadow = false;
  var ep = nameplateMesh("洗眼器", "EYEWASH · 应急冲洗", 1.8); ep.position.set(-31.5, 1.8, -44.92); gc.add(ep); CIP43.plates++;
  var curbM = M(0x9aa39d, 0.9, 0);                                                             /* 罐区围堰（南侧留作业缺口） */
  B(gc, 33, 0.18, 0.25, curbM, -25, 0, -59.2).castShadow = false;
  B(gc, 21, 0.18, 0.25, curbM, -31, 0, -44.3).castShadow = false;
  B(gc, 8.5, 0.18, 0.25, curbM, -12.75, 0, -44.3).castShadow = false;
  B(gc, 0.25, 0.18, 15.15, curbM, -41.5, 0, -51.75).castShadow = false;
  B(gc, 0.25, 0.18, 15.15, curbM, -8.5, 0, -51.75).castShadow = false;

  /* —— A2 PPE 蓝色指令牌（GB 2894 指令色：蓝底白字白圈）+ 缓冲走廊带 ——
   * 净化动线视觉闭合：人行道(z44) → 净化间群 → 缓冲带(z 25.6–28) → 参观走廊 → 洁净间气锁门(x −3.2..−0.2)，
   * 人员入口轴线全程对齐；新建筑/地带不登记任何障碍，车辆路线零改动。 */
  function bluePlate43(line1, line2){
    return canvasTex(256, 256, function(c){
      c.fillStyle = "#1e50c8"; c.fillRect(0, 0, 256, 256);
      c.strokeStyle = "#fff"; c.lineWidth = 10; c.beginPath(); c.arc(128, 88, 56, 0, Math.PI * 2); c.stroke();
      c.fillStyle = "#fff"; c.font = "bold 44px sans-serif"; c.textAlign = "center";
      c.fillText("必 须", 128, 104);
      c.font = "bold 34px sans-serif"; c.fillText(line1, 128, 190); c.fillText(line2, 128, 232);
    });
  }
  var bp1 = doubleSidedSign(bluePlate43("戴发网", "戴口罩"), 1.15, 1.15); bp1.position.set(-12.6, 1.95, 43.3); gc.add(bp1);
  var bp2 = doubleSidedSign(bluePlate43("洗手消毒", "入室必洗"), 1.15, 1.15); bp2.position.set(-5.9, 1.95, 43.3); gc.add(bp2);
  var bp3 = doubleSidedSign(bluePlate43("风淋除尘", "停留 30 秒"), 1.15, 1.15); bp3.position.set(-5.9, 1.95, 26.6); gc.add(bp3);
  SUITE43.bluePlates = 3;
  B(gc, 3.9, 0.045, 2.4, M(0xdfe7ea, 0.85, 0), -5.85, 0.01, 26.8).castShadow = false;          /* 缓冲走廊带：风淋北出口 → 参观走廊西端 */
  B(gc, 3.9, 0.05, 0.12, M(0xf5f7f8, 0.8, 0), -5.85, 0.01, 25.66).castShadow = false;
  SUITE43.corridor = 1;

  /* —— D 动力站辨识件（报告 1.4）：分汽缸阀门排 / 双塔干燥机 / 屋面冷却塔群 / RO 第 3 排膜壳 —— */
  var gu = new THREE.Group(); scene.add(gu); D.staticGroups.push({ root: gu, label: "R43动力站辨识" });
  var UTIL43L = { steamValves: 0, dryerTowers: 0, coolTowers: 0, roShells: 4, plates: 0 };   /* roShells 基数 4 = 既有两排 */
  [7.3, 8.5, 9.7].forEach(function(svx){                                                       /* 分汽缸（既有卧筒 @8.5,2.85,−51）顶部阀门排 */
    CY(gu, 0.04, 0.04, 0.5, DARKSTEEL, svx, 3.42, -51, 8).castShadow = false;
    CY(gu, 0.16, 0.16, 0.05, M(0xc22e2e, 0.5, 0.2), svx, 3.92, -51, 12).castShadow = false;
    UTIL43L.steamValves++;
  });
  CONFIG.r43.util.dryerX.forEach(function(dx){                                                /* 空压站双塔干燥机（冷干机旁） */
    CY(gu, 0.55, 0.55, 2.6, M(0xb5b5b5, 0.45, 0.35), dx, 0.3, CONFIG.r43.util.dryerZ, 14);
    CY(gu, 0.58, 0.58, 0.16, DARKSTEEL, dx, 2.9, CONFIG.r43.util.dryerZ, 14).castShadow = false;
    B(gu, 1.0, 0.3, 1.0, DARKSTEEL, dx, 0, CONFIG.r43.util.dryerZ).castShadow = false;
    UTIL43L.dryerTowers++;
  });
  var dryPipe = CY(gu, 0.06, 0.06, 1.6, DARKSTEEL, -55.8, 2.3, CONFIG.r43.util.dryerZ, 8);
  dryPipe.rotation.z = Math.PI / 2; dryPipe.position.set(-55, 2.35, CONFIG.r43.util.dryerZ);
  var dryPlate = nameplateMesh("吸附式干燥机 · 双塔", "DESICCANT DRYER", 2.6); dryPlate.position.set(-55, 3.55, -46.5); gu.add(dryPlate); UTIL43L.plates++;
  var airPlate = nameplateMesh("储气罐", "AIR RECEIVER · 压缩空气 淡灰 GB 7231", 2.4); airPlate.position.set(-52.5, 3.6, -52.1); gu.add(airPlate); UTIL43L.plates++;
  /* R62 分级构建：冷却塔群 = 装饰级——计数口径（coolTowers/plates）在核心级
   * 先按 CONFIG 定值就位（数据不晚到），塔体/风机/铭牌网格 idle 补建进同组。 */
  UTIL43L.coolTowers = CONFIG.r43.util.coolX.length; UTIL43L.plates++;
  function buildCool43(){
    CONFIG.r43.util.coolX.forEach(function(cx){                                                 /* 冷库屋面冷却塔群（方形塔 + 顶部风机圆件） */
      B(gu, 3.4, 2.8, 3.4, M(0xdde3e6, 0.6, 0.2), cx, CONFIG.r43.util.coolRoofY, CONFIG.r43.util.coolZ);
      for(var sl = 0; sl < 3; sl++) B(gu, 3.0, 0.16, 0.06, M(0x9fb2ba, 0.6, 0.2), cx, CONFIG.r43.util.coolRoofY + 0.5 + sl * 0.55, CONFIG.r43.util.coolZ + 1.72).castShadow = false;
      CY(gu, 0.95, 0.95, 0.4, DARKSTEEL, cx, CONFIG.r43.util.coolRoofY + 2.8, CONFIG.r43.util.coolZ, 16).castShadow = false;
      var fan = new THREE.Mesh(new THREE.CircleGeometry(0.8, 20), M(0x5b6a72, 0.5, 0.3));
      fan.rotation.x = -Math.PI / 2; fan.position.set(cx, CONFIG.r43.util.coolRoofY + 3.21, CONFIG.r43.util.coolZ); gu.add(fan);
      CY(gu, 0.22, 0.22, 0.18, DARKSTEEL, cx, CONFIG.r43.util.coolRoofY + 3.2, CONFIG.r43.util.coolZ, 10).castShadow = false;
    });
    var coolPlate = nameplateMesh("冷却塔群", "COOLING TOWER ×3 · 屋面", 2.4); coolPlate.position.set(82, 10.4, -54.2); gu.add(coolPlate);
  }
  if(!stage62Defer("cool43", "屋面冷却塔群", gu, buildCool43, "utilities")) buildCool43();
  [-1, 1].forEach(function(rz){                                                               /* RO 第 3 排膜壳（既有 2 排 4 支 → 共 6 支） */
    var tube = CY(gu, 0.27, 0.27, 5.6, M(0xe8e2cf, 0.45, 0.1), -86.8, 2.55, -54 + rz * 0.55, 12);
    tube.rotation.z = Math.PI / 2; tube.position.set(-84, 2.82, -54 + rz * 0.55);
    UTIL43L.roShells++;
  });
  var roPlate = nameplateMesh("RO 反渗透机组", "RO MEMBRANE ×6 · 不锈钢架", 2.6); roPlate.position.set(-84, 3.95, -51.1); gu.add(roPlate); UTIL43L.plates++;
  window.__UTIL43 = UTIL43L;

  /* —— E 状态挂牌（报告 2.2 第 6 条）：调配罐 + 无菌罐群三态牌，纹理预生成、状态切换只换 map —— */
  var gt = new THREE.Group(); scene.add(gt);   /* 状态挂牌组不登记静态合并：牌面材质运行时换 map（三态切换），合并会把六块牌并成同一材质 */
  function tagTex43(label, sub, bg){
    return canvasTex(256, 80, function(c){
      c.fillStyle = bg; c.fillRect(0, 0, 256, 80);
      c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 3; c.strokeRect(4, 4, 248, 72);
      c.fillStyle = "#fff"; c.textAlign = "center";
      c.font = "bold 34px sans-serif"; c.fillText(label, 128, 42);
      c.font = "15px sans-serif"; c.fillText(sub, 128, 66);
    });
  }
  window.__TAGTEX43 = {
    run:   tagTex43("运行中", "IN SERVICE", "#1d7a4f"),
    clean: tagTex43("已清洁", "CIP CLEANED", "#3f6fb5"),
    dirty: tagTex43("待清洗", "TO BE CLEANED", "#c2610a")
  };
  function tagMesh43(x, y, z){
    var m = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.9),
      new THREE.MeshBasicMaterial({ map: window.__TAGTEX43.clean, side: THREE.DoubleSide }));
    m.position.set(x, y, z); gt.add(m);
    B(gt, 0.5, 0.07, 0.22, DARKSTEEL, x, y + 0.48, z - 0.1).castShadow = false;
    return m;
  }
  TAGS43.blend = { mesh: tagMesh43(-34, 5.4, 21.2), state: "clean" };                          /* 主调配罐南面 */
  for(var ti = 0; ti < 5; ti++){
    var tx = CONFIG.layout.asepticTankX0 + ti * CONFIG.layout.asepticTankSpacing;
    TAGS43.aseptic.push({ mesh: tagMesh43(tx, 8, CONFIG.layout.asepticTankZ + 4.86), state: "clean" });
    TAGS43.cleaned.push(false);
  }
}
/* —— R43 帧奏：PPE 分区换装 / CIP 阶段脉冲 / 状态挂牌（均挂真实状态、变化才写入） —— */
function zoneOf43(x, z){
  var c = CONFIG.r42.zones.clean.rect, q = CONFIG.r42.zones.quasi.rect, qc = CONFIG.r42.zones.quasiCip.rect;
  if(x >= c[0] && x <= c[2] && z >= c[1] && z <= c[3]) return "clean";
  if((x >= q[0] && x <= q[2] && z >= q[1] && z <= q[3]) || (x >= qc[0] && x <= qc[2] && z >= qc[1] && z <= qc[3])) return "quasi";
  return "general";
}
window.__ppeTick43 = function(){   /* B 动态换装：巡逻人员（ppe.dynamic）按当前所在区即时换色/换头套——简化口径见 R43 文档节 */
  if(!D.workers) return;
  for(var i = 0; i < D.workers.length; i++){
    var w = D.workers[i];
    if(!w.ppe || !w.ppe.dynamic || !w.mats) continue;
    var z = zoneOf43(w.g.position.x, w.g.position.z);
    if(w.zone === z) continue;
    w.zone = z;
    var o = CONFIG.r43.ppeZones[z];
    w.mats.vest.color.setHex(o.vest); w.mats.leg.color.setHex(o.leg);
    if(w.netGrp) w.netGrp.visible = (o.head === "hairnet");
    if(w.hatGrp) w.hatGrp.visible = (o.head !== "hairnet");
    if(w.maskMesh) w.maskMesh.visible = !!o.mask;
  }
};
function cipPhase43(){   /* CIP 程序阶段：按双链 cipLeft 占总时长比例派生（CONFIG.r43.cip.phases 时序表） */
  var total = CONFIG.cipDurationMinutes || 30, L = 0, i;
  if(typeof stations !== "undefined" && stations[2]) L = Math.max(L, stations[2].cipLeft || 0);
  if(typeof STER2 !== "undefined" && STER2) L = Math.max(L, STER2.cipLeft || 0);
  if(L <= 0) return null;
  var f = Math.min(1, L / total), ph = null, arr = CONFIG.r43.cip.phases;
  for(i = 0; i < arr.length; i++){ if(arr[i].to >= f) ph = arr[i]; }
  return ph ? { id: ph.id, name: ph.name, color: ph.color, frac: Math.round(f * 100) / 100 } : null;
}
window.__cipTick43 = function(t){   /* C 阶段色脉冲：阀顶碟 + 汇管套管随当前 CIP 阶段呼吸变色；无 CIP → 暗琥珀待机（绝不常亮假装） */
  if(!CIP43.pulseMat) return;
  var ph = cipPhase43();
  CIP43.phase = ph;
  if(!ph){ if(CIP43._idle !== 1){ CIP43.pulseMat.color.setHex(0x8a6d1f); CIP43._idle = 1; } return; }
  CIP43._idle = 0;
  CIP43.pulseMat.color.setHex(ph.color).multiplyScalar(0.68 + 0.32 * Math.sin((t || 0) * 5));
};
window.__tagsTick43 = function(){   /* E 状态挂牌：无菌罐按罐级 qty/lastPid + CIP 完成事件派生；调配罐按换型/批次状态派生 */
  if(!TAGS43.blend) return;
  var cipNow = ((typeof stations !== "undefined" && stations[2]) ? (stations[2].cipLeft || 0) : 0) +
               ((typeof STER2 !== "undefined" && STER2) ? (STER2.cipLeft || 0) : 0);
  if(TAGS43.prevCip > 0 && cipNow <= 0){   /* 任一链 CIP 刚完成：空罐视为已清洁 */
    for(var ci = 0; ci < 5; ci++) if(ASEPTIC_TANKS36[ci].qty <= 0.5) TAGS43.cleaned[ci] = true;
  }
  TAGS43.prevCip = cipNow;
  function setTag(tag, st){
    if(tag.state === st) return;
    tag.state = st;
    if(tag.uvCell45 && typeof tagUvSet45 === "function"){ tagUvSet45(tag, st); return; }   /* R45：挂牌已图集化——切换改写 UV 单元，不再换 map */
    tag.mesh.material.map = window.__TAGTEX43[st]; tag.mesh.material.needsUpdate = true;
  }
  for(var i = 0; i < TAGS43.aseptic.length; i++){
    var tk = ASEPTIC_TANKS36[i], st;
    if(tk.qty > 0.5){ st = "run"; TAGS43.cleaned[i] = false; }
    else st = TAGS43.cleaned[i] ? "clean" : (tk.lastPid ? "dirty" : "clean");
    setTag(TAGS43.aseptic[i], st);
  }
  var bst = "clean";
  if(typeof S !== "undefined" && S.changeover) bst = "dirty";                                   /* 换型排空待处理 → 待清洗 */
  else if((typeof BP !== "undefined" && BP && BP.left > 0) || (stations[0] && stations[0].lastMove > 0)) bst = "run";
  setTag(TAGS43.blend, bst);
};

window.__r43 = function(){
  function ppeOf(w){ return w ? (w.ppe ? { hairnet: !!w.ppe.hairnet, mask: !!w.ppe.mask, suit: !!w.ppe.suit, dynamic: !!w.ppe.dynamic } : null) : null; }
  var zones = { clean: 0, quasi: 0, general: 0 };
  if(D.workers) D.workers.forEach(function(w){ if(w.zone && zones[w.zone] !== undefined) zones[w.zone]++; });
  return { cfg: CONFIG.r43, suite: SUITE43,
    cip: { valves: CIP43.valves, conc: CIP43.conc, plates: CIP43.plates, phase: CIP43.phase },
    util: window.__UTIL43 || null,
    tags: { aseptic: TAGS43.aseptic.map(function(t){ return t.state; }), blend: TAGS43.blend ? TAGS43.blend.state : null },
    ppeZones: zones, forkliftDrivers: (D.forklifts || []).length,
    ppe: { patrolClean: ppeOf(D.workers && D.workers[0]), qc: ppeOf(D.crew && D.crew.qc), cipCrew: ppeOf(D.crew && D.crew.cip[0]),
           warehouse: ppeOf(D.workers && D.workers[1]), utilities: ppeOf(D.workers && D.workers[2]), maint: ppeOf(D.crew && D.crew.maint) },
    legend: "净化动线 一更→二更→洗手消毒→风淋→缓冲（单向不逆行）· 巡逻人员按所在区即时换装（清洁=连体+发网+口罩 / 准清洁=白工装+发网 / 一般=蓝工装+盔）· CIP 标准四罐 + 阶段色脉冲 · 状态挂牌三态" };
};
/* R43 探针：suiteRun 验净化间建成与器具计数；ppeRun 验动态换装三区实测（挪人→刷区→验色/头套/口罩→还原）+ 固定岗位着装；
 * cipRun 验 CIP 罐组构成；cipPulseRun 验阶段脉冲随真实 cipLeft 派生变色；utilRun 验动力站辨识件；tagsRun 验挂牌三态随罐级状态切换。 */
window.__r43Probe = {
  suiteRun: function(){
    var r = window.__r43();
    return { plates: r.suite.plates, fixtures: r.suite.fixtures, rooms: CONFIG.r43.suite.rooms.length,
             bluePlates: r.suite.bluePlates, corridor: r.suite.corridor,
             ok: r.suite.plates >= 5 && r.suite.fixtures >= 7 && CONFIG.r43.suite.rooms.length === 4 && r.suite.bluePlates === 3 && r.suite.corridor === 1 };
  },
  ppeRun: function(){
    var w = D.workers[0], Z = CONFIG.r43.ppeZones;
    var sx = w.g.position.x, sz = w.g.position.z;
    function at(x, z){ w.g.position.x = x; w.g.position.z = z; w.zone = null; window.__ppeTick43();
      return { zone: w.zone, vest: w.mats.vest.color.getHex(), net: w.netGrp ? w.netGrp.visible : null, hat: w.hatGrp ? w.hatGrp.visible : null, mask: w.maskMesh ? w.maskMesh.visible : null }; }
    var clean = at(5, 0), quasi = at(-40, 0), general = at(92, 0);
    w.g.position.x = sx; w.g.position.z = sz; w.zone = null; window.__ppeTick43();
    var p = window.__r43().ppe;
    var fixedOk = !!(p.qc && p.qc.hairnet && p.qc.mask && p.cipCrew && p.cipCrew.hairnet && !p.cipCrew.mask && p.maint === null);
    var swapOk = clean.zone === "clean" && clean.vest === Z.clean.vest && clean.net === true && clean.mask === true &&
                 quasi.zone === "quasi" && quasi.vest === Z.quasi.vest && quasi.net === true && quasi.mask === false &&
                 general.zone === "general" && general.vest === Z.general.vest && general.hat === true && general.net === false;
    return { clean: clean, quasi: quasi, general: general, fixed: p, ok: swapOk && fixedOk };
  },
  cipRun: function(){
    var c = window.__r43().cip;
    return { valves: c.valves, conc: c.conc, plates: c.plates,
             ok: c.valves === CONFIG.r43.cip.valves && c.conc === 2 && c.plates >= 6 };
  },
  cipPulseRun: function(){
    var st = stations[2], saved = st.cipLeft || 0, total = CONFIG.cipDurationMinutes;
    st.cipLeft = total * 0.7; var phA = cipPhase43(); window.__cipTick43(1.2);
    var colA = CIP43.pulseMat ? CIP43.pulseMat.color.getHex() : null;
    st.cipLeft = total * 0.05; var phB = cipPhase43(); window.__cipTick43(1.2);
    var colB = CIP43.pulseMat ? CIP43.pulseMat.color.getHex() : null;
    st.cipLeft = saved; window.__cipTick43(0);
    var idle = CIP43.pulseMat ? CIP43.pulseMat.color.getHex() : null;
    return { alkali: phA, hot: phB, colAlkali: colA, colHot: colB, colIdle: idle,
             ok: !!phA && phA.id === "alkali" && !!phB && phB.id === "hot" && colA !== colB && idle === 0x8a6d1f };
  },
  utilRun: function(){
    var u = window.__UTIL43 || {};
    return { util: u, ok: u.steamValves === 3 && u.dryerTowers === 2 && u.coolTowers === 3 && u.roShells === 6 && u.plates >= 4 };
  },
  tagsRun: function(){
    var tk = ASEPTIC_TANKS36[2];
    var saved = { qty: tk.qty, pid: tk.pid, lastPid: tk.lastPid, cleaned: TAGS43.cleaned[2] };
    var st = stations[2], savedCip = st.cipLeft || 0;
    tk.qty = 800; tk.pid = "tea"; tk.lastPid = "tea"; window.__tagsTick43();
    var run = TAGS43.aseptic[2].state;
    tk.qty = 0; tk.pid = null; TAGS43.cleaned[2] = false; window.__tagsTick43();   /* 排空且留 lastPid、未经 CIP 完成事件 → 待清洗 */
    var dirty = TAGS43.aseptic[2].state;
    st.cipLeft = 5; window.__tagsTick43(); st.cipLeft = 0; window.__tagsTick43();
    var clean = TAGS43.aseptic[2].state;
    tk.qty = saved.qty; tk.pid = saved.pid; tk.lastPid = saved.lastPid; TAGS43.cleaned[2] = saved.cleaned; st.cipLeft = savedCip;
    window.__tagsTick43(); if(typeof asepticSync36 === "function") asepticSync36();
    return { run: run, dirty: dirty, clean: clean, blend: TAGS43.blend.state,
             ok: run === "run" && dirty === "dirty" && clean === "clean" };
  }
};
window.__r43Check = function(){
  var c42 = window.__r42Check();
  var out = {}; Object.keys(c42).forEach(function(k){ out[k] = c42[k]; });
  out.r43 = window.__r43();
  var sr = window.__r43Probe.suiteRun(), pr = window.__r43Probe.ppeRun(), cr = window.__r43Probe.cipRun(), ur = window.__r43Probe.utilRun();
  out.r43assert = {
    configOk: !!(CONFIG.r43 && CONFIG.r43.suite.rooms.length === 4 && CONFIG.r43.cip.tankPlates.length === 4),
    suiteOk: sr.ok, ppeOk: pr.ok, cipOk: cr.ok, utilOk: ur.ok,
    tagsOk: TAGS43.aseptic.length === 5 && !!TAGS43.blend,
    legendEl: !!document.getElementById("ppeLegend43"),
    whOk: window.__whCheck().ok
  };
  out.r43assert.ok = out.r43assert.configOk && out.r43assert.suiteOk && out.r43assert.ppeOk && out.r43assert.cipOk && out.r43assert.utilOk && out.r43assert.tagsOk && out.r43assert.legendEl && out.r43assert.whOk;
  return out;
};
