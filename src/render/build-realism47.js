"use strict";
/* ================= R47 · 厂区外围与能源（屋面光伏 / 厂门综合体 / 消防点） =================
 * A 光伏：屋面深蓝板阵（实例化合并绘制）+ 支架腿 + 汇流箱；发电量走 pvTick47 估算
 * 子账（仿真分钟积分，口径见 CONFIG.r47），ESG 三行对账在 esgFromDelta。
 * B 厂门：南厂界围栏（原料门/成品门分设）+ 门卫室 + 地磅（罐车道上，称重牌由
 * __r47Tick 按罐车在磅状态刷新跳数）+ 双道闸（枢轴活件，挂 RAW.tanker 位置与
 * D.truck.rstate 既有车辆状态抬落，车辆路线零改动）+ 员工停车场 + 绿化带/行道树。
 * C 消防点：沿墙消火栓箱（红）/ 灭火器点（黄框定置 + 红瓶）/ 消防沙箱（动力站旁），
 * 登记联动注册表（gateLinkEntries47）与图例（renderLegend44 读 CONFIG.r47.fire）。
 * 静态件登记 D.staticGroups 走既有合并；道闸枢轴与称重牌为活件不进静态组。 */
var R47 = { pv: { panels: 0, combiner: 0 },
            gate: { guard: false, scale: false, barriers: 0, fencePosts: 0, parkBays: 0, cars: 0, hedges: 0, trees: 0,
                    angleA: 0, angleB: 0, scaleKg: 0, pivotA: null, pivotB: null, scaleCtx: null, scaleTex: null, tAcc: 0 },
            fire: { hydrants: 0, ext: 0, sand: 0, plates: 0 } };
function plate47(g, title, sub, x, y, z, ry){
  var p = nameplateMesh(title, sub, 2.4); p.position.set(x, y, z); if(ry) p.rotation.y = ry; g.add(p); return p;
}
function buildRealism47(){
  var C = CONFIG.r47, G = C.gate, g = new THREE.Group(); scene.add(g); D.staticGroups.push({ root: g, label: "R47厂区外围与能源" });
  var GY = -1.06;   /* 厂外地面高程（buildShell outside ground） */
  /* R62 分级构建：A 光伏 / B5 停车车辆 / B6 绿化 / C 消防点 = 装饰级——R47
   * 计数口径在核心级先按 CONFIG 定值就位（__r47 读数不晚到），网格 idle 补
   * 建进同组；B1 围栏 / B2 门卫 / B3 地磅 / B4 道闸（活件）仍核心级同步建。 */
  R47.pv.panels = C.pv.panels; R47.pv.combiner = C.pv.combiner;
  R47.gate.cars = 6; R47.gate.hedges = 3;
  R47.gate.trees = (function(){ var n = 0; for(var tx2 = -146; tx2 <= 104 && n < G.trees; tx2 += 19){ if(Math.abs(tx2 - G.tankerGateX) < 9 || Math.abs(tx2 - G.truckGateX) < 9) continue; n++; } return n; })();
  R47.fire.hydrants = C.fire.hydrantPos.length; R47.fire.ext = C.fire.extPos.length; R47.fire.sand = 1; R47.fire.plates = C.fire.hydrantPos.length + 1;
  function buildPv47(){
  /* ---------- A 屋面光伏阵列（深蓝板阵 + 支架 + 汇流箱） ---------- */
  var roofY = CONFIG.factory.roofY;
  var pvMat = new THREE.MeshStandardMaterial({ color: C.pv.panelColor, roughness: 0.32, metalness: 0.55 });
  if(D.roofMats) D.roofMats.push(pvMat);   /* 与顶棚同淡出（高机位看室内时板阵不悬空遮挡） */
  var pGeo = new THREE.BoxGeometry(9.6, 0.14, 6.4);
  var pInst = new THREE.InstancedMesh(pGeo, pvMat, C.pv.panels);
  var pd = new THREE.Object3D(), pi = 0;
  for(var row = 0; row < 6; row++) for(var col = 0; col < 10; col++){
    var px = -52.2 + col * 11.6, pz = -21 + row * 8.4;
    pd.position.set(px, roofY + 1.12, pz); pd.rotation.set(-0.30, 0, 0); pd.updateMatrix(); pInst.setMatrixAt(pi++, pd.matrix);
  }
  pInst.count = pi; pInst.castShadow = false;
  g.add(pInst);
  for(var row2 = 0; row2 < 6; row2++) B(g, 116, 0.2, 0.32, DARKSTEEL, 0, roofY + 0.42, -21 + row2 * 8.4).castShadow = false;   /* 支架横梁（逐排通长，并入 DARKSTEEL 合并桶） */
  R47.pv.panels = pi;
  for(var cb = 0; cb < C.pv.combiner; cb++){
    B(g, 1.7, 1.25, 0.7, M(0xd8dee2, 0.7, 0.05), 63, roofY + 0.25, -14 + cb * 28);   /* 材质签名与门卫室墙体对齐共享合并桶（R62：combiner 计数已核心级预置） */
  }
  plate47(g, "屋面光伏电站", "PV " + C.pv.capacityKw + " kWp · 估算发电 / 自发自用", 63, roofY + 2.6, 0);
  }
  if(!stage62Defer("pv47", "屋面光伏阵列", g, buildPv47, "exterior")) buildPv47();
  /* ---------- B1 厂界围栏（南门两处开口：原料门/成品门） ---------- */
  var postPos = [];
  function fenceRun(x0, z0, x1, z1){
    var len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(len / 8));
    for(var i = 0; i <= n; i++) postPos.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]);
    [0.75, 1.85].forEach(function(ry){
      var rail = B(g, Math.abs(x1 - x0) || 0.07, 0.07, Math.abs(z1 - z0) || 0.07, DARKSTEEL, (x0 + x1) / 2, GY + ry, (z0 + z1) / 2);
      rail.castShadow = false;
    });
  }
  var FZ = G.fenceZ, FX = G.fenceX, FN = G.fenceNorthZ;
  fenceRun(G.tankerGateX + G.gateHalfW, FZ, G.truckGateX - G.gateHalfW, FZ);   /* 南：原料门口东侧 → 成品门口西侧 */
  fenceRun(G.truckGateX + G.gateHalfW, FZ, FX, FZ);
  fenceRun(-FX, FN, FX, FN);
  fenceRun(-FX, FN, -FX, FZ);
  fenceRun(FX, FN, FX, FZ);
  var postGeo = new THREE.CylinderGeometry(0.07, 0.07, 2.3, 8); postGeo.translate(0, 1.15, 0);
  var postInst = new THREE.InstancedMesh(postGeo, new THREE.MeshStandardMaterial({ color: 0x77828a, roughness: 0.55, metalness: 0.5 }), postPos.length);
  var pod = new THREE.Object3D();
  postPos.forEach(function(pp, i2){ pod.position.set(pp[0], GY, pp[1]); pod.rotation.set(0, 0, 0); pod.updateMatrix(); postInst.setMatrixAt(i2, pod.matrix); });
  postInst.count = postPos.length; postInst.castShadow = false; g.add(postInst);
  R47.gate.fencePosts = postPos.length;
  /* ---------- B2 门卫室（原料门内侧） ---------- */
  var gx = G.guardX, gz = G.guardZ;
  B(g, 5.2, 3.1, 3.6, M(0xd8dee2, 0.7, 0.05), gx, GY, gz);
  B(g, 5.8, 0.25, 4.2, DARKSTEEL, gx, GY + 3.1, gz);
  if(!GLASSMAT) GLASSMAT = new THREE.MeshStandardMaterial({ color: 0xbfe6f2, roughness: CONFIG.mats.glass.rough, metalness: CONFIG.mats.glass.metal, transparent: true, opacity: 0.22 });
  B(g, 4.4, 1.1, 0.06, DARKSTEEL, gx, GY + 1.35, gz - 1.83).castShadow = false;   /* 门卫室窗洞深色衬板（与 DARKSTEEL 共享合并桶） */
  B(g, 0.9, 2.1, 0.08, DARKSTEEL, gx + 1.8, GY, gz + 1.82).castShadow = false;
  plate47(g, "门卫室", "GUARD · 访客登记 / 车辆放行", gx, GY + 3.8, gz - 2.2);
  R47.gate.guard = true;
  /* ---------- B3 地磅（罐车道：称台 + 显示牌活件） ---------- */
  B(g, 3.4, 1.12, G.scaleLen, M(0x39424a, 0.8, 0.3), G.scaleX, GY, G.scaleZ).castShadow = false;
  [-G.scaleLen / 2, G.scaleLen / 2].forEach(function(sz2){
    var se = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.3), new THREE.MeshBasicMaterial({ color: 0xf5c518 }));
    se.rotation.x = -Math.PI / 2; se.position.set(G.scaleX, GY + 1.13, G.scaleZ + sz2); g.add(se);   /* 黄边线（与灭火器黄框同签名共享桶） */
  });
  CY(g, 0.07, 0.07, 3.0, DARKSTEEL, G.scaleX + 5.2, GY, G.scaleZ - 3.5, 8).castShadow = false;
  var sc = document.createElement("canvas"); sc.width = 256; sc.height = 128;
  R47.gate.scaleCtx = sc.getContext("2d");
  R47.gate.scaleTex = new THREE.CanvasTexture(sc);
  var scFace = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), new THREE.MeshBasicMaterial({ map: R47.gate.scaleTex }));
  scFace.position.set(G.scaleX + 5.2, GY + 3.1, G.scaleZ - 3.44); g.add(scFace);
  plate47(g, "地磅", "WEIGHBRIDGE · 罐车过磅", G.scaleX + 5.2, GY + 4.1, G.scaleZ - 3.5);
  R47.gate.scale = true;
  /* ---------- B4 道闸 ×2（枢轴活件：挂车辆状态，见 __r47Tick） ---------- */
  function barrier47(px){
    var pv = new THREE.Group(); pv.position.set(px, GY, G.fenceZ); scene.add(pv);
    B(g, 0.55, 1.35, 0.55, M(CONFIG.r47.fire.color, 0.55, 0.15), px, GY, G.fenceZ);   /* 红色机箱（安全色）：静态件入组合并（与消火栓箱同签名桶），枢轴组只挂闸杆 */
    var arm = new THREE.Group(); arm.position.set(0, 1.02, 0); pv.add(arm);
    if(!buildRealism47.armTex){
      var ac = document.createElement("canvas"); ac.width = 256; ac.height = 16;
      var actx = ac.getContext("2d"); actx.fillStyle = "#f2f2f2"; actx.fillRect(0, 0, 256, 16);
      actx.fillStyle = "#d32f2f"; [30, 110, 190].forEach(function(bx3){ actx.fillRect(bx3, 0, 38, 16); });
      buildRealism47.armTex = new THREE.CanvasTexture(ac);
    }
    var armMesh = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.16, 0.16), new THREE.MeshStandardMaterial({ map: buildRealism47.armTex, roughness: 0.55, metalness: 0.1 }));
    armMesh.position.set(-5.2, 0.08, 0); armMesh.castShadow = false; arm.add(armMesh);   /* 红白相间闸杆（单网格条纹贴图，DrawCall 守线） */
    R47.gate.barriers++;
    return arm;
  }
  R47.gate.pivotA = barrier47(G.tankerGateX + G.gateHalfW - 0.4);
  R47.gate.pivotB = barrier47(G.truckGateX + G.gateHalfW - 0.4);
  plate47(g, "原料入口", "RAW GATE · 罐车专用", G.tankerGateX + 2, GY + 3.4, G.fenceZ - 1.2);
  plate47(g, "成品出口", "PRODUCT GATE · 发货卡车", G.truckGateX - 2, GY + 3.4, G.fenceZ - 1.2);
  /* ---------- B5 员工停车场（划线车位 + 静态车辆） ---------- */
  var pad = new THREE.Mesh(new THREE.PlaneGeometry(58, 24), M(0x39424a, 0.8, 0.3));   /* 与地磅称台同签名共享合并桶 */
  pad.rotation.x = -Math.PI / 2; pad.position.set(G.parkX, GY + 0.04, G.parkZ); pad.receiveShadow = true; g.add(pad);
  for(var pb2 = 0; pb2 <= G.parkBays; pb2++){
    var bl = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 5.2), new THREE.MeshBasicMaterial({ color: 0xf2f2f2 }));
    bl.rotation.x = -Math.PI / 2; bl.position.set(G.parkX - 26 + pb2 * 5.2, GY + 0.07, G.parkZ - 8); g.add(bl);
    R47.gate.parkBays = pb2;
  }
  function buildParkCars47(){
  var carPal = [0x9fb4c4, 0xc4c9cd, 0x5b7a99];   /* 3 色循环（合并分桶友好，DrawCall 守线） */
  [0, 1, 3, 5, 6, 8].forEach(function(bi2, ci2){
    var cxp = G.parkX - 26 + bi2 * 5.2 + 2.6, czp = G.parkZ - 8, cm = M(carPal[ci2 % carPal.length], 0.45, 0.4);
    B(g, 1.8, 0.55, 4.2, cm, cxp, GY + 0.35, czp);
    B(g, 1.6, 0.5, 2.2, cm, cxp, GY + 0.9, czp - 0.2);
    [[-0.85, -1.35], [0.85, -1.35], [-0.85, 1.35], [0.85, 1.35]].forEach(function(wp2){
      var wm2 = CY(g, 0.32, 0.32, 0.2, DARK, cxp + wp2[0], GY + 0.03, czp + wp2[1], 10); wm2.rotation.z = Math.PI / 2;
    });
    /* R62：cars 计数已核心级预置（= 6），此处不重复累加 */
  });
  }
  if(!stage62Defer("park47", "员工停车场静态车辆", g, buildParkCars47, "exterior")) buildParkCars47();
  plate47(g, "员工停车场", "STAFF PARKING", G.parkX - 20, GY + 3.2, G.parkZ - 11.5);
  function buildGreen47(){
  /* ---------- B6 绿化带 + 行道树 ---------- */
  [[-150, -30], [30, 108]].forEach(function(hs){
    B(g, hs[1] - hs[0], 0.9, 0.75, M(0x2e5d3a, 0.95, 0), (hs[0] + hs[1]) / 2, GY, G.fenceZ - 4.2).castShadow = false;
    /* R62：hedges 计数已核心级预置（= 3） */
  });
  B(g, 0.75, 0.9, 96, M(0x2e5d3a, 0.95, 0), G.fenceX - 4.2, GY, 0).castShadow = false;
  var trGeo = new THREE.CylinderGeometry(0.14, 0.2, 2.6, 8); trGeo.translate(0, 1.3, 0);
  var trInst = new THREE.InstancedMesh(trGeo, new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9 }), G.trees);
  var cnGeo = new THREE.IcosahedronGeometry(1.9, 1); cnGeo.translate(0, 3.9, 0);
  var cnInst = new THREE.InstancedMesh(cnGeo, new THREE.MeshStandardMaterial({ color: 0x3a7a44, roughness: 0.95 }), G.trees);
  var td = new THREE.Object3D(), ti = 0;
  for(var tx = -146; tx <= 104 && ti < G.trees; tx += 19){
    if(Math.abs(tx - G.tankerGateX) < 9 || Math.abs(tx - G.truckGateX) < 9) continue;
    td.position.set(tx, GY, G.fenceZ - 6.5); td.rotation.set(0, 0, 0); td.updateMatrix();
    trInst.setMatrixAt(ti, td.matrix); cnInst.setMatrixAt(ti, td.matrix); ti++;
  }
  trInst.count = ti; cnInst.count = ti; trInst.castShadow = false; cnInst.castShadow = false;
  g.add(trInst); g.add(cnInst);   /* 树干/树冠各 1 实例网格（简模行道树，DrawCall 守线下保留双件） */
  R47.gate.trees = ti;
  }
  if(!stage62Defer("green47", "绿化带 + 行道树", g, buildGreen47, "exterior")) buildGreen47();
  function buildFire47(){
  /* ---------- C 消防点（沿墙布设） ---------- */
  var fireM = M(C.fire.color, 0.55, 0.15);
  C.fire.hydrantPos.forEach(function(hp){
    var alongX = Math.abs(hp[1]) > 50;
    B(g, alongX ? 0.95 : 0.4, 1.5, alongX ? 0.4 : 0.95, fireM, hp[0], -0.5, hp[1]).castShadow = false;
    plate47(g, "消火栓", "FIRE HYDRANT", hp[0], 1.6, hp[1] + (hp[1] > 50 ? -0.5 : hp[1] < -50 ? 0.5 : 0), hp[0] > 100 ? -Math.PI / 2 : hp[0] < -100 ? Math.PI / 2 : (hp[1] > 50 ? Math.PI : 0));
    /* R62：hydrants/plates 计数已核心级预置 */
  });
  C.fire.extPos.forEach(function(ep){
    [[-0.85, 0, 1.8, 0.1], [0.85, 0, 1.8, 0.1], [0, -0.85, 0.1, 1.8], [0, 0.85, 0.1, 1.8]].forEach(function(fr){
      var fm = new THREE.Mesh(new THREE.PlaneGeometry(fr[2], fr[3]), new THREE.MeshBasicMaterial({ color: 0xf5c518 }));
      fm.rotation.x = -Math.PI / 2; fm.position.set(ep[0] + fr[0], -0.44, ep[1] + fr[1]); g.add(fm);
    });
    [-0.3, 0.3].forEach(function(dx2){
      CY(g, 0.09, 0.09, 0.52, fireM, ep[0] + dx2, -0.5, ep[1], 10).castShadow = false;
      CY(g, 0.03, 0.03, 0.14, DARK, ep[0] + dx2, 0.02, ep[1], 8).castShadow = false;
    });
    /* R62：ext 计数已核心级预置 */
  });
  var sp = C.fire.sandPos;
  B(g, 1.3, 0.85, 0.9, M(0x8a4b38, 0.8, 0.05), sp[0], -0.5, sp[1]);
  B(g, 1.15, 0.1, 0.75, M(0x8a4b38, 0.8, 0.05), sp[0], 0.35, sp[1]).castShadow = false;   /* 沙面（与箱体同签名共享合并桶，色差靠高程光影区分） */
  plate47(g, "消防沙箱", "FIRE SAND · 动力站旁", sp[0], 1.7, sp[1] + 0.6);
  R47.fire.sand = 1;   /* R62：plates 计数已核心级预置 */
  }
  if(!stage62Defer("fire47", "消防点（消火栓/灭火器/沙箱）", g, buildFire47, "exterior")) buildFire47();
}
function scaleDraw47(){
  var ctx = R47.gate.scaleCtx; if(!ctx) return;
  ctx.fillStyle = "#10160f"; ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = "#69f0ae"; ctx.font = "700 44px monospace"; ctx.textAlign = "center";
  ctx.fillText(R47.gate.scaleKg > 0 ? String(R47.gate.scaleKg) : "----", 128, 58);
  ctx.font = "700 25px monospace"; ctx.fillText("kg · 地磅", 128, 102);
  if(R47.gate.scaleTex) R47.gate.scaleTex.needsUpdate = true;
}
window.__r47Tick = function(dt){
  /* R47 呈现层（真实秒，总表第 45 项）：道闸按既有车辆状态抬落、称重牌按罐车在磅刷新。
   * 只读 RAW.tanker / D.rawTanker 位置 / D.truck.rstate，不改任何车辆路线与事件门控。 */
  dt = dt || 0.016; R47.gate.tAcc += dt;
  var G = CONFIG.r47.gate;
  var tz = (typeof D !== "undefined" && D.rawTanker) ? D.rawTanker.position.z : 150;
  var openA = tz > 42 && tz < 142;
  var openB = !!(typeof D !== "undefined" && D.truck && (D.truck.rstate === "departing" || D.truck.rstate === "arriving"));
  var stepA = CONFIG.r47.gate.barrierSpeed * dt;
  function ease(cur, open){ var tgt = open ? G.barrierOpen : 0; return cur + Math.max(-stepA, Math.min(stepA, tgt - cur)); }
  R47.gate.angleA = ease(R47.gate.angleA, openA);
  R47.gate.angleB = ease(R47.gate.angleB, openB);
  if(R47.gate.pivotA) R47.gate.pivotA.rotation.z = -R47.gate.angleA;
  if(R47.gate.pivotB) R47.gate.pivotB.rotation.z = -R47.gate.angleB;
  var onScale = Math.abs(tz - G.scaleZ) < G.scaleLen / 2 + 2;
  var kg = onScale ? Math.round(11800 + 16900 * (typeof RAW !== "undefined" ? RAW.level : 0) + Math.sin(R47.gate.tAcc * 13) * 16) : 0;
  if(Math.abs(kg - R47.gate.scaleKg) > 4 || (kg === 0) !== (R47.gate.scaleKg === 0)){ R47.gate.scaleKg = kg; scaleDraw47(); }
};
function gateLinkEntries47(){
  return [
    { key: "zone-pv47", label: "屋面光伏电站 · ESG 自发电", sel: { kind: "zone", id: "boiler" }, pos: [0, -2], size: [130, 30, 54] },
    { key: "zone-gate47", label: "厂门综合体 · 门卫 / 地磅 / 道闸", sel: { kind: "zone", id: "dock" }, pos: [-166, 102], size: [26, 8, 22] },
    { key: "zone-park47", label: "员工停车场 · 绿化带", sel: { kind: "zone", id: "dock" }, pos: [143, 94], size: [62, 6, 28] },
    { key: "zone-fire47", label: "消防点 · 消火栓 / 灭火器 / 沙箱", sel: { kind: "zone", id: "boiler" }, pos: [26, -50], size: [18, 6, 14] }
  ];
}
window.__r47 = function(){
  var d = dayrepDelta();
  return { cfg: CONFIG.r47,
           pv: { panels: R47.pv.panels, combiner: R47.pv.combiner, capacityKw: CONFIG.r47.pv.capacityKw,
                 genTotalKwh: Math.round((ESG.pvGenKwh || 0) * 100) / 100, day: esgFromDelta(d) },
           gate: { guard: R47.gate.guard, scale: R47.gate.scale, barriers: R47.gate.barriers, fencePosts: R47.gate.fencePosts,
                   parkBays: R47.gate.parkBays, cars: R47.gate.cars, hedges: R47.gate.hedges, trees: R47.gate.trees,
                   angleA: R47.gate.angleA, angleB: R47.gate.angleB, scaleKg: R47.gate.scaleKg },
           fire: { hydrants: R47.fire.hydrants, ext: R47.fire.ext, sand: R47.fire.sand, plates: R47.fire.plates },
           linkEntries: gateLinkEntries47().length };
};
window.__r47Probe = {
  pvRun: function(){
    var C = CONFIG.r47.pv;
    var dayGen = 0; for(var m = 0; m < 1440; m++) dayGen += C.capacityKw * pvDaylightFactor47(m) * C.derate / 60;
    var d = dayrepDelta(), e = esgFromDelta(d);
    var ident = Math.abs((e.pvSelfUseKwh + e.netGridKwh) - d.power);
    var carbonRe = e.netGridKwh * CONFIG.r26.esg.gridKgPerKwh + d.steam * CONFIG.r26.esg.steamKgPerKg;
    var carbonDiff = Math.abs(e.carbonKg - carbonRe);
    var keepMin = S.simMin, keepGen = ESG.pvGenKwh;
    S.simMin = 720; var g0 = ESG.pvGenKwh; pvTick47(60); var noonGen = ESG.pvGenKwh - g0;
    S.simMin = keepMin; ESG.pvGenKwh = keepGen;
    var noonExpect = C.capacityKw * C.derate;
    return { panels: R47.pv.panels, capacityKw: C.capacityKw, dayGenKwh: Math.round(dayGen), identDiff: ident, carbonDiff: carbonDiff,
             noonGen: Math.round(noonGen * 1000) / 1000, noonExpect: noonExpect,
             ok: R47.pv.panels === C.panels && C.capacityKw === C.panels * C.perPanelKw && dayGen > C.capacityKw * 3 && dayGen < C.capacityKw * 6.5 && ident < 1e-6 && carbonDiff < 1e-6 && Math.abs(noonGen - noonExpect) < 1e-6 };
  },
  gateRun: function(){
    var tk = (typeof D !== "undefined") ? D.rawTanker : null;
    if(!tk) return { ok: false, why: "no tanker" };
    var z0 = tk.position.z, i;
    tk.position.z = CONFIG.r47.gate.scaleZ;
    for(i = 0; i < 40; i++) window.__r47Tick(0.1);
    var opened = R47.gate.angleA > 1.0, kgOn = R47.gate.scaleKg > 10000;
    tk.position.z = 150;
    for(i = 0; i < 40; i++) window.__r47Tick(0.1);
    var closed = R47.gate.angleA < 0.25, kgOff = R47.gate.scaleKg === 0;
    tk.position.z = z0;
    return { guard: R47.gate.guard, scale: R47.gate.scale, barriers: R47.gate.barriers, fencePosts: R47.gate.fencePosts,
             cars: R47.gate.cars, trees: R47.gate.trees, opened: opened, closed: closed, kgOn: kgOn, kgOff: kgOff,
             ok: R47.gate.guard && R47.gate.scale && R47.gate.barriers === 2 && R47.gate.fencePosts > 40 && R47.gate.cars >= CONFIG.r47.gate.parkCars && opened && closed && kgOn && kgOff };
  },
  fireRun: function(){
    return { hydrants: R47.fire.hydrants, ext: R47.fire.ext, sand: R47.fire.sand, plates: R47.fire.plates,
             ok: R47.fire.hydrants >= CONFIG.r47.fire.hydrantPos.length && R47.fire.ext >= CONFIG.r47.fire.extPos.length && R47.fire.sand >= 1 };
  }
};
window.__r47Check = function(){
  var c46 = window.__r46Check();
  var out = {}; Object.keys(c46).forEach(function(k){ out[k] = c46[k]; });
  out.r47 = window.__r47();
  var pv = window.__r47Probe.pvRun(), gt = window.__r47Probe.gateRun(), fr = window.__r47Probe.fireRun();
  out.r47assert = { pvOk: pv.ok, gateOk: gt.ok, fireOk: fr.ok, linkEntries: gateLinkEntries47().length, whOk: window.__whCheck().ok };
  out.r47assert.ok = out.r47assert.pvOk && out.r47assert.gateOk && out.r47assert.fireOk && out.r47assert.linkEntries >= 4 && out.r47assert.whOk;
  return out;
};

