"use strict";
/* ================= R42 · 真实感对表（一）buildRealism42 =================
 * 落地调研报告四项：A 卫生三区（地面着色在 buildShell 贴图、本函数补吊牌/压差牌/洁净间/参观走廊）/
 * B 地面划线系统（薄片合并几何、独立开关）/ C 管道介质标识（整管着色在 buildUtilities、本函数补
 * 色环/危险带/流向箭头/介质名牌 + CO₂ 支线）/ D Andon 三色塔灯（批量合并几何、顶点色驱动、零点光源）。
 * 静态件进 D.staticGroups 走既有静态合并；划线与塔灯各 1 个合并网格（+1/+1 draw call 量级）。
 * 洁净间为纯视觉隔断：不登记进 NAV_OBSTACLES / PERSON_OBSTACLES / COLLIDERS，南墙留人员气锁门洞
 * 对齐既有巡检路线穿越点——不切断任何车辆/人员既有路线（navGate 口径不变，建成后复跑验证）。 */
var CRDOORS42 = [];   /* R45：洁净间气锁门洞登记（buildRealism42 逐线写入，buildRealism45 据此建铰链门扇） */
var MARK42 = { mesh: null, quads: 0 };
var RING42 = { mesh: null, count: 0 };
var ANDON42 = { mesh: null, segs: {}, cur: {} };
/* 顶点色批量几何：划线用 flat quad、塔灯用 box，同一材料（MeshBasicMaterial vertexColors，无光源成本） */
function batch42(){
  return { pos: [], col: [], n: 0,
    quad: function(x1, z1, x2, z2, x3, z3, x4, z4, y, color){
      var c = new THREE.Color(color), P = this.pos, C = this.col;
      var vs = [[x1,y,z1],[x2,y,z2],[x3,y,z3],[x1,y,z1],[x3,y,z3],[x4,y,z4]];
      for(var i = 0; i < 6; i++){ P.push(vs[i][0], vs[i][1], vs[i][2]); C.push(c.r, c.g, c.b); }
      this.n += 6;
    },
    strip: function(x0, z0, x1, z1, w, y, color){   /* 两点间宽 w 的带（中心线 → 四角） */
      var dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1, px = -dz / len * w / 2, pz = dx / len * w / 2;
      this.quad(x0 + px, z0 + pz, x1 + px, z1 + pz, x1 - px, z1 - pz, x0 - px, z0 - pz, y, color);
    },
    frame: function(x0, z0, x1, z1, w, y, color){
      this.strip(x0, z0, x1, z0, w, y, color); this.strip(x1, z0, x1, z1, w, y, color);
      this.strip(x1, z1, x0, z1, w, y, color); this.strip(x0, z1, x0, z0, w, y, color);
    },
    corners: function(x0, z0, x1, z1, cl, w, y, color){   /* L 形角标（定置框常用画法） */
      this.strip(x0, z0, x0 + cl, z0, w, y, color); this.strip(x0, z0, x0, z0 + cl, w, y, color);
      this.strip(x1, z0, x1 - cl, z0, w, y, color); this.strip(x1, z0, x1, z0 + cl, w, y, color);
      this.strip(x1, z1, x1 - cl, z1, w, y, color); this.strip(x1, z1, x1, z1 - cl, w, y, color);
      this.strip(x0, z1, x0 + cl, z1, w, y, color); this.strip(x0, z1, x0, z1 - cl, w, y, color);
    },
    hazard: function(x0, z0, x1, z1, w, y, cA, cB){   /* 黄黑警戒纹：沿带交替分段（45° 斜纹的俯视等效画法，与 R8 交接段边线同语言） */
      var dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), seg = 0.9, n = Math.max(1, Math.round(len / seg));
      for(var i = 0; i < n; i++) this.strip(x0 + dx * i / n, z0 + dz * i / n, x0 + dx * (i + 1) / n, z0 + dz * (i + 1) / n, w, y, i % 2 ? cB : cA);
    },
    box: function(cx, cy, cz, w, h, d, color){   /* 返回起始顶点序（塔灯段位登记用） */
      var start = this.n, c = new THREE.Color(color), P = this.pos, C = this.col;
      var x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2;
      var faces = [ [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]], [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]],
                    [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]], [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]],
                    [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]], [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]] ];
      for(var f = 0; f < 6; f++){ var q = faces[f], tri = [q[0], q[1], q[2], q[0], q[2], q[3]];
        for(var i = 0; i < 6; i++){ P.push(tri[i][0], tri[i][1], tri[i][2]); C.push(c.r, c.g, c.b); } this.n += 6; }
      return start;
    },
    build: function(){
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
      var mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
      mesh.castShadow = false; mesh.receiveShadow = false;
      return mesh;
    } };
}
function buildRealism42(){
  var C = CONFIG.r42, P = C.pipes, CR = C.cleanroom;
  /* ---------- A1 洁净间玻璃罩 + 参观走廊 + CO₂ 支线（静态组，走既有合并） ---------- */
  var gs = new THREE.Group(); scene.add(gs); D.staticGroups.push({ root: gs, label: "R42洁净间与走廊" });
  if(!GLASSMAT) GLASSMAT = new THREE.MeshStandardMaterial({ color: 0xbfe6f2, roughness: CONFIG.mats.glass.rough, metalness: CONFIG.mats.glass.metal, transparent: true, opacity: 0.22 });
  LINE_Z.forEach(function(lz){
    var zN = lz - CR.halfD, zS = lz + CR.halfD, len = CR.x1 - CR.x0, cx = (CR.x0 + CR.x1) / 2;
    var gn = new THREE.Mesh(new THREE.BoxGeometry(len, CR.h, 0.06), GLASSMAT); gn.position.set(cx, CR.h / 2, zN); gs.add(gn);   /* 北墙整面 */
    var s1w = CR.doorX0 - CR.x0, s2w = CR.x1 - CR.doorX1;                                                                     /* 南墙两段 + 气锁门洞 */
    var gw1 = new THREE.Mesh(new THREE.BoxGeometry(s1w, CR.h, 0.06), GLASSMAT); gw1.position.set(CR.x0 + s1w / 2, CR.h / 2, zS); gs.add(gw1);
    var gw2 = new THREE.Mesh(new THREE.BoxGeometry(s2w, CR.h, 0.06), GLASSMAT); gw2.position.set(CR.doorX1 + s2w / 2, CR.h / 2, zS); gs.add(gw2);
    CRDOORS42.push({ lz: lz, zS: zS, x0: CR.doorX0, x1: CR.doorX1, h: CR.h });   /* R45：原静态滑开门扇改由 buildRealism45 建铰链对开门扇（默认开启位，通行口径不变） */
    B(gs, len, 0.16, 0.16, DARKSTEEL, cx, CR.h, zN).castShadow = false;
    B(gs, len, 0.16, 0.16, DARKSTEEL, cx, CR.h, zS).castShadow = false;
    [CR.x0, CR.x1].forEach(function(px){ CY(gs, 0.07, 0.07, CR.h, DARKSTEEL, px, 0, zN, 8).castShadow = false; CY(gs, 0.07, 0.07, CR.h, DARKSTEEL, px, 0, zS, 8).castShadow = false; });
    [CR.doorX0, CR.doorX1].forEach(function(px){ CY(gs, 0.06, 0.06, CR.h, DARKSTEEL, px, 0, zS, 8).castShadow = false; });
  });
  railingRun(gs, C.corridor.x0, C.corridor.z1, C.corridor.x1, C.corridor.z1, 0, 1.05);   /* 参观走廊外侧栏杆（走廊面在划线层） */
  /* CO₂ 储罐 + 中黄母管 + 碳酸化机（苏打水碳酸化支线，GB 7231 气体 = 中黄） */
  var co2t = CY(gs, 0.95, 0.95, 3.6, STEEL, 24, 0.3, -52, 16); co2t.rotation.z = Math.PI / 2; co2t.position.set(24, 1.25, -52);
  B(gs, 1.2, 0.9, 1.6, DARKSTEEL, 22.2, 0, -52).castShadow = false; B(gs, 1.2, 0.9, 1.6, DARKSTEEL, 25.8, 0, -52).castShadow = false;
  var co2m = CY(gs, 0.13, 0.13, 18, M(P.gas, 0.5, 0.3), 15, 3.1, -50.5, 10); co2m.rotation.z = Math.PI / 2; co2m.position.set(15, 3.23, -50.5);
  CY(gs, 0.11, 0.11, 2.0, M(P.gas, 0.5, 0.3), 24, 1.9, -51.2, 8).rotation.x = Math.PI / 2;
  CY(gs, 0.11, 0.11, 1.3, M(P.gas, 0.5, 0.3), 20, 3.1, -49.9, 8).rotation.x = Math.PI / 2;
  B(gs, 1.7, 1.9, 1.3, MACH, 20, 0, -47.6);                                              /* 碳酸化机 */
  CY(gs, 0.11, 0.11, 1.5, M(P.gas, 0.5, 0.3), 20, 1.9, -48.6, 8);
  /* 流向箭头（黑色锥体贴花，挂在主管旁） */
  function arrow42(x, y, z, dir){
    var c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.45, 10), M(0x23272b, 0.8, 0));
    c.position.set(x, y, z); if(dir === "s") c.rotation.x = Math.PI / 2; if(dir === "w") c.rotation.z = Math.PI / 2;
    c.castShadow = false; gs.add(c);
  }
  arrow42(-25, 7.84, -20, "s"); arrow42(-52.5, 3.14, -46, "s"); arrow42(-84, 2.78, -46, "s");
  arrow42(-29, 1.8, -39.5, "s"); arrow42(15, 3.23, -50.5, "w"); arrow42(4.5, 6.7, -6, "s");
  /* ---------- A2 区域吊牌 + 压差牌 + 管道介质名牌（标识组，走既有合并） ---------- */
  var gp = new THREE.Group(); scene.add(gp); D.staticGroups.push({ root: gp, label: "R42区域与管道标识" });
  function hang42(text, sub, w, color, x, y, z){ var s = signMesh(text, sub, w, color); s.position.set(x, y, z); gp.add(s); return s; }
  hang42("清洁作业区", "CLEAN · 灌装封盖 ISO 7 · 正压 +10 Pa", 11, "#2fbf8f", 5, 9.2, 27.6);
  hang42("准清洁区", "SEMI-CLEAN · 调配 / UHT / 无菌罐 · +5 Pa", 11, "#7fb069", -14, 9.6, 34.6);
  hang42("一般作业区", "GENERAL · 包装 / 仓储 / 发货月台", 11, "#8b9a92", 96, 10.5, 30);
  function plate42(title, sub, x, y, z){ var p = nameplateMesh(title, sub, 2.4); p.position.set(x, y, z); gp.add(p); return p; }
  LINE_Z.forEach(function(lz){ plate42("灌装间 +10 Pa", "正压 · ISO 7 洁净区", -1.7, 3.1, lz + CR.halfD + 0.25); });
  plate42("准清洁区 +5 Pa", "调配 / 杀菌 · 缓冲更衣后进入", -46, 3.6, 33.8);
  plate42("参观走廊", "VISITOR CORRIDOR · 隔窗参观", 10, 2.9, C.corridor.z1 + 0.3);
  plate42("蒸汽 STEAM", "GB 7231 · 大红", -13, 8.7, -52.6);
  plate42("压缩空气 AIR", "GB 7231 · 淡灰", -57.5, 4.7, -52.6);
  plate42("生产用水 WATER", "GB 7231 · 艳绿", -88.5, 4.6, -52.6);
  plate42("CIP 酸 · 碱", "GB 7231 · 紫环标识", -29, 3.3, -46.2);
  plate42("CO₂ 碳酸气", "GB 7231 · 中黄", 19, 3.6, -49.9);
  plate42("碳酸化机", "CARBONATOR · CO₂ 注入", 20, 2.6, -46.8);
  /* ---------- B 地面划线系统（合并薄片几何，y=0.06 高于地面 2 张贴图、低于各地坪垫） ---------- */
  var mb = batch42(), MY = 0.06, YEL = C.markings.yellow, WHT = C.markings.white, GRN = C.markings.walkGreen, RED = C.markings.red, BLK = C.markings.black, LW = C.markings.lineW;
  /* 主车道黄边线（实线）：AGV 环线双道 + 交接横道 + B/C 巷 + 北横道 */
  [[72.55, -26, 72.55, 31.4], [74.45, -26, 74.45, 31.4], [78.55, -26, 78.55, 31.4], [80.45, -26, 80.45, 31.4],
   [73.5, -26.95, 79.5, -26.95], [73.5, -25.05, 79.5, -25.05],
   [64, 30.45, 111, 30.45], [64, 32.35, 111, 32.35],
   [94.55, -24, 94.55, 24], [96.45, -24, 96.45, 24], [110.55, -24, 110.55, 24], [112.45, -24, 112.45, 24],
   [79.5, -31.95, 111.5, -31.95], [79.5, -30.05, 111.5, -30.05]
  ].forEach(function(s){ mb.strip(s[0], s[1], s[2], s[3], LW, MY, YEL); });
  /* 人行绿道（南侧，净宽 walkW + 白边线）+ 交接横道斑马线（x=61，垛位间隙） */
  mb.strip(-20, 44, 60, 44, C.markings.walkW, MY, GRN);
  mb.strip(-20, 44 - C.markings.walkW / 2 - 0.05, 60, 44 - C.markings.walkW / 2 - 0.05, 0.08, MY, WHT);
  mb.strip(-20, 44 + C.markings.walkW / 2 + 0.05, 60, 44 + C.markings.walkW / 2 + 0.05, 0.08, MY, WHT);
  for(var zb = 29.9; zb <= 32.9; zb += 0.85) mb.strip(61, zb - 0.25, 61, zb + 0.25, 2.0, MY, WHT);
  /* 白色定置框：下线暂存区整框 + 逐位 L 角 + 码垛单元框 */
  mb.frame(68.4, -29.2, 72.0, -3.8, LW, MY, WHT);
  (CONFIG.r9 && CONFIG.r9.stagePos || [[70.2, -19], [70.2, -23.5], [70.2, -14.5], [70.2, -27.5], [70.2, -10], [70.2, -5.5]]).forEach(function(sp){ mb.corners(sp[0] - 0.85, sp[1] - 0.85, sp[0] + 0.85, sp[1] + 0.85, 0.5, LW, MY, WHT); });
  mb.corners(63.2, -22.8, 70.0, -9.8, 0.7, LW, MY, WHT);
  /* 红色禁堆区：消防点前 ×2 / 锅炉配电柜前 / 北安全出口前 */
  mb.frame(56.6, -37.2, 59.4, -35.6, LW, MY, RED); mb.frame(-71.4, -37.2, -68.6, -35.6, LW, MY, RED);
  mb.frame(-8.9, -48.4, -6.3, -47.0, LW, MY, RED); mb.frame(-31.6, -57.4, -28.4, -55.4, LW, MY, RED);
  /* 黄黑警戒纹：无菌罐区围堰南缘 / 原料罐区东缘 / CIP 化学品区南界 */
  mb.hazard(-68, -17.3, 28, -17.3, 0.5, MY, YEL, BLK);
  mb.hazard(-58.6, -30, -58.6, 30, 0.5, MY, YEL, BLK);
  mb.hazard(-40, -47.5, -12, -47.5, 0.5, MY, YEL, BLK);
  /* 参观走廊地面带（浅色面 + 北缘白线） */
  mb.strip(C.corridor.x0, (C.corridor.z0 + C.corridor.z1) / 2, C.corridor.x1, (C.corridor.z0 + C.corridor.z1) / 2, C.corridor.z1 - C.corridor.z0, 0.05, C.markings.corridor);
  mb.strip(C.corridor.x0, C.corridor.z0 - 0.06, C.corridor.x1, C.corridor.z0 - 0.06, 0.08, 0.055, WHT);
  MARK42.mesh = mb.build(); MARK42.quads = mb.n / 6; MARK42.mesh.visible = !!C.markings.defaultOn;
  scene.add(MARK42.mesh);
  /* ---------- C 管道色环 + 危险带（单个 InstancedMesh，实例色） ---------- */
  var rings = [];
  function ring42(x, y, z, axis, r, color, len){ rings.push({ x: x, y: y, z: z, axis: axis, r: r, color: color, len: len || P.ringLen }); }
  ring42(7.3, 2.85, -51, "x", 0.66, P.steam); ring42(9.7, 2.85, -51, "x", 0.66, P.steam);            /* 分汽缸（保温本体）两端红环 */
  ring42(-12.5, 7.2, 10.4, "y", 0.27, P.steam); ring42(-12.5, 9.7, 10.4, "y", 0.27, P.steam);        /* 机组进汽管红环 */
  ring42(-29, 1.8, -45.6, "z", 0.18, P.cip); ring42(-29, 1.8, -41.4, "z", 0.18, P.cip);              /* CIP 供液紫环 */
  ring42(-35, 1.65, -47.6, "x", 0.18, P.cip); ring42(-23, 1.65, -47.6, "x", 0.18, P.cip);           /* CIP 汇管紫环 */
  ring42(-18, 3.23, -44, "x", 0.16, P.cip);                                                          /* CIP 去 UHT 紫环 */
  [-37, -29].forEach(function(tx){                                                                  /* 浓酸/碱危险带：黄带 + 两侧黑环 */
    ring42(tx, 0.9, -52.5, "z", 0.14, P.gas, P.hazardLen);
    ring42(tx, 0.9, -52.5 - P.hazardLen / 2 - 0.04, "z", 0.145, 0x23272b, 0.08);
    ring42(tx, 0.9, -52.5 + P.hazardLen / 2 + 0.04, "z", 0.145, 0x23272b, 0.08);
  });
  ring42(4.5, 6.7, -20, "z", 0.28, 0xd97706); ring42(4.5, 6.7, -9, "z", 0.28, 0xd97706);             /* 无菌物料主管：产品色环（开局上游 = 冰红茶） */
  ring42(4, 7.6, LINE_Z[0], "y", 0.2, 0xd97706); ring42(4, 7.6, LINE_Z[1], "y", 0.2, 0xf97316);      /* 双线供料支管：本线产品色环（开局分工 冰红茶/橙汁） */
  ring42(-3.5, 7.6, 10.4, "y", 0.24, 0xd97706);                                                      /* 机组产品管环 */
  var ringGeo = new THREE.CylinderGeometry(1, 1, 1, 14); ringGeo.translate(0, 0, 0);
  var ringInst = new THREE.InstancedMesh(ringGeo, new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.25 }), rings.length);
  var rd = new THREE.Object3D();
  rings.forEach(function(r, ri){
    rd.position.set(r.x, r.y, r.z);
    rd.rotation.set(r.axis === "z" ? Math.PI / 2 : 0, 0, r.axis === "x" ? Math.PI / 2 : 0);
    rd.scale.set(r.r, r.len, r.r); rd.updateMatrix();
    ringInst.setMatrixAt(ri, rd.matrix); ringInst.setColorAt(ri, new THREE.Color(r.color));
  });
  ringInst.castShadow = false; ringInst.instanceMatrix.needsUpdate = true;
  if(ringInst.instanceColor) ringInst.instanceColor.needsUpdate = true;
  scene.add(ringInst); RING42.mesh = ringInst; RING42.count = rings.length;
  /* ---------- D Andon 三色塔灯（批量合并几何：灯杆 + 三段，顶点色驱动） ---------- */
  var ab = batch42(), A = C.andon;
  function tower42(key, x, z){
    ab.box(x, 0.05, z, 0.56, 0.1, 0.56, A.pole);
    ab.box(x, A.poleH / 2 + 0.1, z, 0.09, A.poleH, 0.09, A.pole);
    var segs = {}, order = ["g", "y", "r"];   /* 自下而上 绿/黄/红（Andon 惯例） */
    order.forEach(function(k, si){ segs[k] = ab.box(x, A.poleH + 0.1 + A.segH / 2 + si * A.segH, z, A.segW, A.segH, A.segW, A.off[k]); });
    ANDON42.segs[key] = segs;
  }
  LINE_Z.forEach(function(lz, li){
    tower42("line" + li + "f", CR.x0 + 0.4, lz - CR.halfD);   /* 灌装位（洁净间西北角） */
    tower42("line" + li + "c", CR.x1 - 0.4, lz + CR.halfD);   /* 封盖位（洁净间东南角） */
  });
  tower42("ster", -16.5, 12.8);                                /* UHT / 灭菌链 */
  tower42("pal", 62.9, -9.5);                                  /* 码垛机（单元西北角） */
  ANDON42.mesh = ab.build(); scene.add(ANDON42.mesh);
  window.__setMarkings42(!!C.markings.defaultOn);
}
/* Andon 状态映射：绿 = 运行、黄 = 待料/阻塞/健康预警、红 = 故障/停机/换型/CIP、全灭 = 待机/停线。
 * 状态源全为既有派生（lineStatus / stationStatus / palletizerState + HEALTH），不新造判定。 */
function andonFromStatus42(stKey, health){
  if(stKey === "run") return (health != null && health <= CONFIG.r15.warnThreshold) ? "y" : "g";
  if(stKey === "starved" || stKey === "blocked") return "y";
  if(stKey === "fault" || stKey === "changeover") return "r";
  return "off";
}
function andonCompute42(){
  var out = {};
  lines.forEach(function(l, i){
    var h = healthOf(l), s = andonFromStatus42(lineStatus(l).key, h ? h.health : null);
    out["line" + i + "f"] = s; out["line" + i + "c"] = s;
  });
  var sh = healthOf(stations[2]);
  var ster = andonFromStatus42(stationStatus(stations[2]).key, sh ? sh.health : null);
  if((stations[2].cipLeft || 0) > 0 || (typeof STER2 !== "undefined" && STER2.cipLeft > 0)) ster = "r";   /* 任一灭菌链 CIP 中 = 红 */
  out.ster = ster;
  var ps = palletizerState();
  out.pal = ps === "working" ? "g" : (ps === "full" || ps === "sliding") ? "y" : ps === "upgrading" ? "r" : "off";
  return out;
}
function setAndon42(key, state){
  var segs = ANDON42.segs[key]; if(!segs || !ANDON42.mesh) return;
  var A = CONFIG.r42.andon, attr = ANDON42.mesh.geometry.attributes.color;
  ["r", "y", "g"].forEach(function(k){
    var col = new THREE.Color(state === k ? A.on[k] : A.off[k]), start = segs[k];
    for(var i = 0; i < 36; i++) attr.setXYZ(start + i, col.r, col.g, col.b);
  });
  attr.needsUpdate = true;
}
window.__andonTick42 = function(){
  if(!ANDON42.mesh) return;
  var s = andonCompute42();
  Object.keys(s).forEach(function(k){ if(ANDON42.cur[k] !== s[k]){ ANDON42.cur[k] = s[k]; setAndon42(k, s[k]); } });
};
window.__setMarkings42 = function(v){
  if(MARK42.mesh) MARK42.mesh.visible = !!v;
  var b = document.getElementById("markingsToggle42");
  if(b) b.textContent = "划线：" + ((MARK42.mesh && MARK42.mesh.visible) ? "开" : "关");
  return MARK42.mesh ? MARK42.mesh.visible : null;
};
window.__r42 = function(){
  return { cfg: CONFIG.r42,
    zones: { clean: CONFIG.r42.zones.clean.rect, quasi: CONFIG.r42.zones.quasi.rect, quasiCip: CONFIG.r42.zones.quasiCip.rect },
    markingsOn: MARK42.mesh ? MARK42.mesh.visible : null, markingQuads: MARK42.quads,
    towers: ANDON42.cur, towerKeys: Object.keys(ANDON42.segs), rings: RING42.count,
    legend: "绿=运行 · 黄=待料/健康预警 · 红=停机/故障/CIP · 全灭=待机/停线" };
};
/* R42 探针：andonRun 定点构造四态验映射（快照→置态→读→还原）；markRun 验划线开关往返。 */
window.__r42Probe = {
  andonRun: function(){
    var l = lines[0], he = healthOf(l);
    var saved = { fault: l.faultLeft, on: l.on, run: S.running, q: l.queue, mv: l.lastMove, co: l.coLeft || 0, drain: l.drainTo, maint: l.maintLeft || 0, health: he ? he.health : null };
    S.running = true; l.on = true; l.faultLeft = 0; l.coLeft = 0; l.drainTo = null; l.maintLeft = 0;
    l.queue = 0; l.lastMove = 0;                                            /* 等料（starved） */
    var starved = andonCompute42()["line0f"];
    l.faultLeft = 30; var fault = andonCompute42()["line0f"];               /* 故障 */
    l.faultLeft = 0; l.queue = 50; l.lastMove = (l.lastCap || 100) * 2; if(he) he.health = 100;
    var run = andonCompute42()["line0f"];                                   /* 运行（健康满） */
    if(he) he.health = CONFIG.r15.warnThreshold - 5;
    var warnY = andonCompute42()["line0f"];                                  /* 运行但健康预警 */
    S.running = false; var idle = andonCompute42()["line0f"];               /* 待机 */
    l.faultLeft = saved.fault; l.on = saved.on; S.running = saved.run; l.queue = saved.q; l.lastMove = saved.mv;
    l.coLeft = saved.co; l.drainTo = saved.drain; l.maintLeft = saved.maint; if(he && saved.health != null) he.health = saved.health;
    return { starved: starved, fault: fault, run: run, warnY: warnY, idle: idle,
             ok: starved === "y" && fault === "r" && run === "g" && warnY === "y" && idle === "off",
             towersNow: andonCompute42() };
  },
  markRun: function(){
    var before = MARK42.mesh ? MARK42.mesh.visible : null;
    var off = window.__setMarkings42(false), on = window.__setMarkings42(true);
    return { before: before, off: off, on: on, quads: MARK42.quads, ok: before === true && off === false && on === true };
  }
};
window.__r42Check = function(){
  var c38 = window.__r38Check();
  var out = {}; Object.keys(c38).forEach(function(k){ out[k] = c38[k]; });
  out.r42 = window.__r42();
  out.r42assert = {
    configOk: !!(CONFIG.r42 && CONFIG.r42.pipes.steam === 0xE60012 && CONFIG.r42.pipes.air === 0xB5B5B5 && CONFIG.r42.pipes.water === 0x00A651 && CONFIG.r42.pipes.cip === 0x7D3C98 && CONFIG.r42.zones.clean.rect.length === 4),
    markingsBuilt: MARK42.quads > 40 && !!MARK42.mesh,
    towersOk: Object.keys(ANDON42.segs).length >= 6,
    ringsOk: RING42.count >= 15,
    legendEl: !!document.getElementById("andonLegend42"),
    whOk: window.__whCheck().ok
  };
  out.r42assert.ok = out.r42assert.configOk && out.r42assert.markingsBuilt && out.r42assert.towersOk && out.r42assert.ringsOk && out.r42assert.legendEl && out.r42assert.whOk;
  return out;
};
(function(){ var b = document.getElementById("markingsToggle42"); if(b) b.addEventListener("click", function(){ window.__setMarkings42(!(MARK42.mesh && MARK42.mesh.visible)); }); })();

