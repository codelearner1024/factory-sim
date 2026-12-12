"use strict";
/* ================= R46 · 功能间补完（QA 实验室 / CO₂ 气瓶间 / 月台辅助件） =================
 * B 实验室：既有 buildQcLab 已有实验台/显微镜/留样柜/冷藏柜本体——本轮按真实饮料厂
 * QA 实验室标配补完其缺项：微生物室独立隔间（玻璃隔断 annex，挨实验室东侧落位）、
 * 留样格柜（格子柜 + 留样瓶阵列，进既有实验室南墙内侧）、理化台水槽细化、铭牌与
 * 蓝色指令牌（GB 2894 指令色）；质检员岗位 (38,-50) 正在实验台与留样柜之间，站位
 * 与实验室同区对齐（labRun 断言）。C 气瓶间：碳酸化机旁空地落笼——黄肩钢瓶成排
 * （GB 7231 气体色中黄只上瓶肩，瓶体深灰为钢瓶本体惯例色）+ 防倒链/栏 + 汇流排
 * 黄管北接碳酸化机；阀位指示灯弱联动 = 任一线在产碳酸产品（cola/soda）时亮
 * （__r46Tick 呈现层读数，总表第 44 项），其余静态。D 月台：三樘月台门内侧加黑色
 * 框型门封 + 挡鼠板（0.6 m 金属板，CONFIG.r46.dock.ratBoardH）；叉车充电区（东墙外
 * 充电机柜排 + 充电线 + 黄框定置）；湿区地沟盖板线（CIP 南缘 + 杀菌链南缘细长格栅带）。
 * 全部静态件登记 D.staticGroups 走既有合并、牌面进 R45 图集；不登记障碍、不改路线。 */
var R46 = { lab: { annex: false, retention: 0, incubators: 0, plates: 0 },
            co2: { bottles: 0, lampMat: null, lit: false },
            dock: { seals: 0, ratBoards: 0, chargers: 0 },
            drains: { strips: 0, slats: 0 } };
var STALE46 = [
  { site: "completeLine4 本体（R23 第 4 线完工）", disp: "守卫 no-op：双线下触发返回 false、不崩、不改状态；旧体留守卫后存档永不执行" },
  { site: "startLine4Build / openLine4Confirm", disp: "同守卫拒绝（未扣款未重排）；调度台钮 R36 起已置灰" },
  { site: "line4Respace / buildLine4Site / stepLine4", disp: "同守卫：无第四线位即拒绝/清陈旧在建态" },
  { site: "__r23Probe.lineRun（四线扩容全链）", disp: "改指现行双线口径：陈旧触发场景自证探针" },
  { site: "__r24Probe.palRun 建第 4 线前置", disp: "整段删除，码垛改走双线峰值口径" },
  { site: "saveRestore 内 if(false&&…) 死块", disp: "整段删除（迁移退款 live 块 mig36 在下方，未动）" },
  { site: "renderLine4 return 后三态分支", disp: "不可达死代码整段删除" },
  { site: "__r28Probe.workRun 经 lineRun 的旧路径", disp: "注释改指 + lineRun 已换口径，workRun 恢复可用" },
  { site: "saveValidate 接受 2~4 线存档", disp: "保留：旧档迁移入口，有业务意义（migTest 自证在用）" },
  { site: "MIG36 迁移退款 / migTest 四线旧档", disp: "保留：live 迁移路径与回归，非陈旧" },
  { site: "PERSON_OBSTACLES 三线带条目（带/一体机各 3 条）", disp: "登记保留：navGate 确定性基线坐标，改动须重跑 navGate5 定案，本轮不动" },
  { site: "R23–R35 历史文档节中的三线/四线记述", disp: "保留：历史轮次记录，非现行口径（现行口径以 R36/R46 节为准）" },
  { site: "line4Reset", disp: "保留：双线休眠态下实测安全（EXP4 无痕时整组回滚分支不触发，存档往返在用）" }
];
function plate46(g, title, sub, x, y, z, ry){
  var p = nameplateMesh(title, sub, 2.4); p.position.set(x, y, z); if(ry) p.rotation.y = ry; g.add(p); return p;
}
function buildRealism46(){
  var C = CONFIG.r46, g = new THREE.Group(); scene.add(g); D.staticGroups.push({ root: g, label: "R46功能间补完" });
  if(!GLASSMAT) GLASSMAT = new THREE.MeshStandardMaterial({ color: 0xbfe6f2, roughness: CONFIG.mats.glass.rough, metalness: CONFIG.mats.glass.metal, transparent: true, opacity: 0.22 });
  var wallM = M(0xd8dee2, 0.7, 0.05);
  /* R62 分级构建：实验室小件（B1–B3）与 CO₂ 气瓶间（C）= 装饰级——R46 计数
   * 口径与阀位灯材质在核心级先按 CONFIG 定值就位（labRun/co2Run 读数与
   * __r46Tick 驱动的 lampMat 不晚到），网格 idle 补建进同组；D 月台门封/挡鼠
   * 板/充电区/地沟仍核心级同步建（月台功能件）。 */
  R46.lab.annex = true; R46.lab.incubators = C.lab.incubators; R46.lab.retention = C.lab.retentionBottles; R46.lab.plates = 3;
  R46.co2.bottles = C.co2.bottles;
  R46.co2.lampMat = new THREE.MeshStandardMaterial({ color: 0x2c3430, emissive: 0x69f0ae, emissiveIntensity: 0.15, roughness: 0.4 });
  function buildLab46(){
  /* ---------- B1 微生物室 annex（实验室东侧，玻璃隔断小间） ---------- */
  var ax = C.lab.annexX, az = C.lab.annexZ, aw = C.lab.annexW, ad = C.lab.annexD;
  B(g, aw, 0.22, ad, M(0xcfd8d2, 0.9, 0), ax, 0, az).castShadow = false;
  B(g, aw, 4.0, 0.3, wallM, ax, 0, az - ad / 2);
  B(g, 0.3, 4.0, ad, wallM, ax + aw / 2, 0, az);
  B(g, aw, 0.3, ad, DARKSTEEL, ax, 4.0, az);
  B(g, aw, 0.8, 0.25, wallM, ax, 0, az + ad / 2);
  var sg = new THREE.Mesh(new THREE.BoxGeometry(aw - 0.4, 2.6, 0.06), GLASSMAT); sg.position.set(ax, 2.1, az + ad / 2); g.add(sg);
  var wg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.2, 5.6), GLASSMAT); wg.position.set(ax - aw / 2, 1.6, az + 1.8); g.add(wg);
  B(g, 1.5, 2.9, 0.1, M(0x3f6fb5, 0.5, 0.3), ax - aw / 2, 0, az - 3.6).castShadow = false;
  for(var ii = 0; ii < C.lab.incubators; ii++){
    var ix = ax - 2.6 + ii * 3.4;
    B(g, 1.5, 1.9, 0.95, MACH, ix, 0.1, az - ad / 2 + 0.85);
    var ido = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.5, 0.05), GLASSMAT); ido.position.set(ix, 1.05, az - ad / 2 + 1.35); g.add(ido);
    B(g, 1.1, 0.05, 0.6, DARKSTEEL, ix, 1.0, az - ad / 2 + 0.85).castShadow = false;
    B(g, 0.45, 0.26, 0.04, M(0x2fbf8f, 0.6, 0.1), ix, 2.12, az - ad / 2 + 1.34).castShadow = false;
  }
  B(g, 0.95, 0.1, 4.6, M(0x37424e, 0.6, 0.2), ax + aw / 2 - 0.85, 0.92, az).castShadow = false;
  B(g, 0.8, 0.92, 4.4, M(0xb9c2c7, 0.6, 0.2), ax + aw / 2 - 0.85, 0, az);
  for(var bt = 0; bt < 6; bt++) CY(g, 0.055, 0.065, 0.3, M([0xd9534f, 0x5b8dd9, 0x2fbf8f, 0xf5a623, 0xb07cc6, 0x38bdf8][bt], 0.4, 0), ax + aw / 2 - 0.85, 1.02, az - 1.8 + bt * 0.62, 8).castShadow = false;
  plate46(g, "微生物室", "MICRO LAB · 培养 / 菌落计数", ax, 3.3, az + ad / 2 + 0.35);
  var bsign = signMesh("必须穿洁净服", "指令 · GB 2894 蓝色指令牌", 2.3, "#2563eb"); bsign.position.set(ax - aw / 2 + 1.2, 2.6, az + ad / 2 + 0.3); g.add(bsign);
  R46.lab.annex = true; R46.lab.incubators = C.lab.incubators;   /* R62：plates 计数已在核心级预置（annex 1 + 理化 2 = 3），此处不重复累加 */
  /* ---------- B2 留样格柜（既有实验室南墙内侧：格子柜 + 留样瓶阵列） ---------- */
  var rx = 36.5, rz = -47.15;
  B(g, 5.6, 2.6, 0.55, STEEL, rx, 0, rz);
  [0.85, 1.7].forEach(function(sy){ B(g, 5.3, 0.06, 0.45, DARKSTEEL, rx, sy, rz).castShadow = false; });
  [-1.4, 0, 1.4].forEach(function(dx){ B(g, 0.06, 2.5, 0.45, DARKSTEEL, rx + dx, 0.05, rz).castShadow = false; });
  var rbGeo = new THREE.CylinderGeometry(0.085, 0.095, 0.32, 8); rbGeo.translate(0, 0.16, 0);
  var rbInst = new THREE.InstancedMesh(rbGeo, new THREE.MeshStandardMaterial({ roughness: 0.3 }), C.lab.retentionBottles);
  var rd = new THREE.Object3D(), ri = 0;
  var rbPal = [new THREE.Color(0xd97706), new THREE.Color(0xf97316), new THREE.Color(0x38bdf8), new THREE.Color(0x2fbf8f)];
  [0.12, 0.91, 1.76].forEach(function(sy2){ for(var bx2 = 0; bx2 < 8; bx2++){
    rd.position.set(rx - 2.35 + bx2 * 0.67, sy2, rz); rd.rotation.set(0, 0, 0); rd.updateMatrix();
    rbInst.setMatrixAt(ri, rd.matrix); rbInst.setColorAt(ri, rbPal[ri % rbPal.length]); ri++;
  } });
  rbInst.count = ri; g.add(rbInst);
  R46.lab.retention = ri;
  plate46(g, "留样格柜", "SAMPLE RETENTION · 按批留样", rx, 2.85, rz + 0.45);
  /* ---------- B3 理化实验台水槽（中台）：水槽 + 龙头 ---------- */
  B(g, 1.1, 0.16, 0.6, DARK, 34.2, 0.99, -57.35).castShadow = false;
  CY(g, 0.045, 0.045, 0.42, DARKSTEEL, 34.2, 1.05, -57.6, 8).castShadow = false;
  var fc = CY(g, 0.04, 0.04, 0.5, DARKSTEEL, 34.2, 1.44, -57.48, 8); fc.rotation.x = Math.PI / 2; fc.castShadow = false;
  plate46(g, "理化实验台", "PHYS-CHEM BENCH · 糖度 / 酸度 / 电导", 36, 3.3, -58.75);
  }
  if(!stage62Defer("lab46", "QA 实验室小件（微生物室/留样格柜/理化台）", g, buildLab46, "utilities")) buildLab46();
  function buildCo246(){
  /* ---------- C CO₂ 气瓶间（碳酸化机旁：黄肩钢瓶 + 防倒链/栏 + 汇流排） ---------- */
  var cx = C.co2.cageX, cz = C.co2.cageZ;
  B(g, 7.6, 0.14, 5.6, CONC, cx, 0, cz).castShadow = false;
  [[cx - 3.7, cz - 2.7], [cx + 3.7, cz - 2.7], [cx - 3.7, cz + 2.7], [cx + 3.7, cz + 2.7]].forEach(function(pp){
    CY(g, 0.06, 0.06, 2.0, DARKSTEEL, pp[0], 0, pp[1], 8).castShadow = false;
  });
  [0.55, 1.55].forEach(function(ry2){
    B(g, 7.4, 0.07, 0.07, DARKSTEEL, cx, ry2, cz - 2.7).castShadow = false;
    B(g, 0.07, 0.07, 5.4, DARKSTEEL, cx - 3.7, ry2, cz).castShadow = false;
    B(g, 0.07, 0.07, 5.4, DARKSTEEL, cx + 3.7, ry2, cz).castShadow = false;
  });
  B(g, 7.4, 0.05, 0.05, M(0xc9ced2, 0.35, 0.7), cx, 1.12, cz + 2.7).castShadow = false;
  var bGeo = new THREE.CylinderGeometry(0.26, 0.26, 1.5, 12); bGeo.translate(0, 0.75, 0);
  var bInst = new THREE.InstancedMesh(bGeo, new THREE.MeshStandardMaterial({ color: C.co2.body, roughness: 0.42, metalness: 0.55 }), C.co2.bottles);
  var sGeo = new THREE.CylinderGeometry(0.13, 0.26, 0.34, 12); sGeo.translate(0, 1.67, 0);
  var sInst = new THREE.InstancedMesh(sGeo, new THREE.MeshStandardMaterial({ color: C.co2.shoulder, roughness: 0.5, metalness: 0.2 }), C.co2.bottles);
  var bd = new THREE.Object3D(), bi = 0;
  for(var row = 0; row < 2; row++) for(var col = 0; col < 4; col++){
    bd.position.set(cx - 2.4 + col * 1.6, 0.14, cz - 1.1 + row * 2.0); bd.rotation.set(0, 0, 0); bd.updateMatrix();
    bInst.setMatrixAt(bi, bd.matrix); sInst.setMatrixAt(bi, bd.matrix); bi++;
  }
  bInst.count = bi; sInst.count = bi; g.add(bInst); g.add(sInst);
  R46.co2.bottles = bi;
  var man = CY(g, 0.09, 0.09, 6.8, M(CONFIG.r42.pipes.gas, 0.5, 0.3), cx, 1.95, cz - 2.2, 10); man.rotation.z = Math.PI / 2; man.position.set(cx, 1.95, cz - 2.2);
  for(var vv = 0; vv < 4; vv++) CY(g, 0.045, 0.045, 0.5, M(CONFIG.r42.pipes.gas, 0.5, 0.3), cx - 2.4 + vv * 1.6, 1.5, cz - 1.9, 8).castShadow = false;
  var feed = CY(g, 0.09, 0.09, 4.6, M(CONFIG.r42.pipes.gas, 0.5, 0.3), cx + 3.2, 1.95, cz - 4.4, 10); feed.rotation.x = Math.PI / 2; feed.position.set(cx + 3.2, 1.95, cz - 4.4);
  plate46(g, "CO₂ 气瓶间", "GAS BOTTLE STORE · 防倒链 / 汇流排", cx, 2.9, cz + 3.1);
  plate46(g, "CO₂ 碳酸气", "GB 7231 · 中黄", cx + 3.2, 2.9, cz - 6.4);
  var lamp46 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), R46.co2.lampMat);   /* R62：lampMat 已在核心级创建（__r46Tick 不晚到），此处只建灯球网格 */
  lamp46.position.set(cx + 3.2, 2.25, cz - 2.2); lamp46.castShadow = false; scene.add(lamp46);
  STAGE62.looseMeshes.push(lamp46);   /* R62：灯球直挂 scene（不在静态组根下），登记供 settle 时 farCull 增补收录 */
  }
  if(!stage62Defer("co246", "CO₂ 气瓶间", g, buildCo246, "filling")) buildCo246();
  /* ---------- D1 月台门封 + 挡鼠板（三樘月台门内侧） ---------- */
  var sealM = M(0x1d2126, 0.85, 0);
  CONFIG.layout.dockBays.forEach(function(bx){
    B(g, 0.42, 5.4, 0.28, sealM, bx - 3.4, 0, 57.9).castShadow = false;
    B(g, 0.42, 5.4, 0.28, sealM, bx + 3.4, 0, 57.9).castShadow = false;
    B(g, 7.2, 0.42, 0.28, sealM, bx, 5.0, 57.9).castShadow = false;
    R46.dock.seals++;
    B(g, 6.4, C.dock.ratBoardH, 0.07, M(0x9aa4ab, 0.45, 0.6), bx, 0, 57.78).castShadow = false;
    R46.dock.ratBoards++;
  });
  /* ---------- D2 叉车充电区（东墙外：充电机柜排 + 充电线 + 黄框定置） ---------- */
  var chX = C.dock.chargeX;
  [[chX - 3.4, -11.5, 7.4, 0.14], [chX - 3.4, 5.4, 7.4, 0.14], [chX - 3.4, -11.5, 0.14, 17.0], [chX + 3.9, -11.5, 0.14, 17.0]].forEach(function(fr){
    var fm = new THREE.Mesh(new THREE.PlaneGeometry(fr[2], fr[3]), new THREE.MeshBasicMaterial({ color: 0xf5c518, transparent: true, opacity: 0.85 }));
    fm.rotation.x = -Math.PI / 2; fm.position.set(fr[0] + fr[2] / 2, 0.05, fr[1] + fr[3] / 2); fm.castShadow = false; g.add(fm);
  });
  C.dock.chargeZ.forEach(function(cz2){
    B(g, 0.7, 1.9, 1.15, MACH, chX, 0, cz2);
    B(g, 0.5, 0.3, 0.04, M(0x2fbf8f, 0.6, 0.1), chX - 0.37, 1.45, cz2).castShadow = false;
    var cb = CY(g, 0.035, 0.035, 1.1, DARK, chX - 0.55, 0.75, cz2 + 0.3, 6); cb.rotation.z = 0.5; cb.castShadow = false;
    R46.dock.chargers++;
  });
  plate46(g, "叉车充电区", "CHARGING · 电瓶叉车", chX, 2.7, 5.9, Math.PI);
  /* ---------- D3 湿区地沟盖板线（细长格栅纹带） ---------- */
  var slatPos = [];
  C.drains.strips.forEach(function(st){
    var len = Math.abs(st[2] - st[0]), cxm = (st[0] + st[2]) / 2;
    B(g, len, 0.05, 0.55, M(0x39424a, 0.8, 0.3), cxm, 0.045, st[1]).castShadow = false;
    var n = Math.floor(len / 0.62);
    for(var si = 0; si < n; si++) slatPos.push([st[0] + 0.4 + si * 0.62, st[1]]);
    R46.drains.strips++;
  });
  var slGeo = new THREE.BoxGeometry(0.3, 0.065, 0.6);
  var slInst = new THREE.InstancedMesh(slGeo, new THREE.MeshStandardMaterial({ color: 0x6b7680, roughness: 0.6, metalness: 0.5 }), slatPos.length);
  var sd2 = new THREE.Object3D();
  slatPos.forEach(function(sp, spi){ sd2.position.set(sp[0], 0.05, sp[1]); sd2.rotation.set(0, 0, 0); sd2.updateMatrix(); slInst.setMatrixAt(spi, sd2.matrix); });
  slInst.count = slatPos.length; g.add(slInst);
  R46.drains.slats = slatPos.length;
}
function carbInProd46(){
  if(typeof lines === "undefined" || typeof lineProd36 !== "function") return false;
  for(var i = 0; i < lines.length; i++){
    if(!lines[i].on) continue;
    var pid = lineProd36(lines[i]).id;
    if(pid === "cola" || pid === "soda") return true;
  }
  return false;
}
window.__r46Tick = function(){
  var on = carbInProd46();
  if(on === R46.co2.lit) return;
  R46.co2.lit = on;
  if(R46.co2.lampMat) R46.co2.lampMat.emissiveIntensity = on ? 1.6 : 0.15;
};
function labLinkEntries46(){
  return [
    { key: "zone-micro46", label: "微生物室 · QA 实验室", sel: { kind: "zone", id: "qc" }, pos: [54.5, -52], size: [12, 7, 13] },
    { key: "zone-retention46", label: "留样格柜 · 质检实验室", sel: { kind: "zone", id: "qc" }, pos: [36, -50], size: [14, 6, 10] },
    { key: "zone-co2-46", label: "CO₂ 气瓶间", sel: { kind: "zone", id: "boiler" }, pos: [16, -40], size: [10, 5, 9] },
    { key: "zone-charge46", label: "叉车充电区 · 月台", sel: { kind: "zone", id: "dock" }, pos: [145, -3], size: [11, 5, 19] }
  ];
}
window.__r46 = function(){
  var qc = (typeof D !== "undefined" && D.crew && D.crew.qc) ? D.crew.qc : null;
  return { cfg: CONFIG.r46, stale: STALE46,
           lab: { annex: R46.lab.annex, retention: R46.lab.retention, incubators: R46.lab.incubators, plates: R46.lab.plates,
                  qcHome: qc ? { x: qc.homePos.x, z: qc.homePos.z } : null },
           co2: { bottles: R46.co2.bottles, lamp: !!R46.co2.lampMat, lit: R46.co2.lit, carbNow: carbInProd46() },
           dock: { seals: R46.dock.seals, ratBoards: R46.dock.ratBoards, chargers: R46.dock.chargers },
           drains: { strips: R46.drains.strips, slats: R46.drains.slats },
           linkEntries: labLinkEntries46().length };
};
window.__r46Probe = {
  staleRun: function(){
    var threw = null, r1 = null, r2 = null, n0 = lines.length, c0 = CONFIG.lineCount;
    try { r1 = completeLine4(); } catch(e){ threw = String(e && e.message || e); }
    try { r2 = startLine4Build(); } catch(e2){ threw = (threw ? threw + "; " : "") + String(e2 && e2.message || e2); }
    return { threw: threw, completeRet: r1, startRet: r2, linesAfter: lines.length, lineCountAfter: CONFIG.lineCount,
             building: !!EXP4.building, built: EXP4.built, unchanged: lines.length === n0 && CONFIG.lineCount === c0,
             ok: !threw && r1 === false && r2 === false && lines.length === 2 && !EXP4.building && !EXP4.built };
  },
  labRun: function(){
    var qc = (typeof D !== "undefined" && D.crew && D.crew.qc) ? D.crew.qc : null;
    var homeOk = !!qc && qc.homePos.x > 24 && qc.homePos.x < 48 && qc.homePos.z > -59 && qc.homePos.z < -46;
    return { annex: R46.lab.annex, retention: R46.lab.retention, incubators: R46.lab.incubators, plates: R46.lab.plates, qcHomeOk: homeOk,
             ok: R46.lab.annex && R46.lab.retention >= CONFIG.r46.lab.retentionBottles && R46.lab.incubators >= 2 && R46.lab.plates >= 3 && homeOk };
  },
  co2Run: function(){
    return { bottles: R46.co2.bottles, lamp: !!R46.co2.lampMat, lit: R46.co2.lit, carbNow: carbInProd46(),
             ok: R46.co2.bottles >= CONFIG.r46.co2.bottles && !!R46.co2.lampMat };
  },
  dockRun: function(){
    return { seals: R46.dock.seals, ratBoards: R46.dock.ratBoards, chargers: R46.dock.chargers, strips: R46.drains.strips, slats: R46.drains.slats,
             ok: R46.dock.seals >= 3 && R46.dock.ratBoards >= 3 && R46.dock.chargers >= CONFIG.r46.dock.chargeCabinets && R46.drains.strips >= 2 && R46.drains.slats >= 100 };
  }
};
window.__r46Check = function(){
  var c45 = window.__r45Check();
  var out = {}; Object.keys(c45).forEach(function(k){ out[k] = c45[k]; });
  out.r46 = window.__r46();
  var sr = window.__r46Probe.staleRun(), lr = window.__r46Probe.labRun(), cr = window.__r46Probe.co2Run(), dr = window.__r46Probe.dockRun();
  out.r46assert = { staleOk: sr.ok, labOk: lr.ok, co2Ok: cr.ok, dockOk: dr.ok,
                    linkEntries: labLinkEntries46().length, whOk: window.__whCheck().ok };
  out.r46assert.ok = out.r46assert.staleOk && out.r46assert.labOk && out.r46assert.co2Ok && out.r46assert.dockOk && out.r46assert.linkEntries >= 4 && out.r46assert.whOk;
  return out;
};

