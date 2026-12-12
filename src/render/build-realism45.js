"use strict";
/* ================= R45 · 细节互动与探针治理：可开合件 / navGate 确定性 / 牌面图集合并 =================
 * A 可开合件：洁净间气锁门由 R42 静态滑开门扇升级为铰链对开门扇（默认开启位，巡检通行
 *   口径与 R42 一致）；风淋双门（R43 门扇改挂可动组）由互锁演示驱动——相位严格串行，
 *   任一时刻两扇开度之和 ≤1（互锁不变式由构造保证、airlockRun 采样自证）；传递窗新建于
 *   2 号线洁净间南墙（参观走廊侧）。开合为真实秒呈现层动画（doorsStep45 推进、只写位姿），
 *   不改任何人员/车辆路线与事件门控（总表第 43 项）。全部开合件经 doorLinkEntries45()
 *   登记进 R44 联动注册表（与 stations/lines 同源生成）：目录点选 → focusEquip44 飞镜头 +
 *   脉冲 + triggerDoor45 开合，与联动高亮共存；3D 点选门面经 pickAt 的 doorPick45 优先拾取。
 * B navGate 确定性：种子 RNG 只包裹 __r28Probe.navGate 的同步执行窗（见该函数内注）。
 * C 牌面图集合并：建场末（mergeAllStaticGroups 之后）把静态组内全部 canvas 纹理牌面
 *   （区域牌/铭牌/指令牌/安全标识的正反面）烘焙进一张图集纹理、几何合并为 1 个网格，
 *   内容与位姿逐面等价、不删任何牌面；运行时换纹理的挂牌（TAGS43 不在静态组）不参与。 */
var DOORS45 = { root: null, list: [], byId: {}, pickMeshes: [],
                airlock: { active: false, phase: -1, phaseName: "", t: 0, phases: null, south: null, north: null, lampS: null, lampN: null, maxSum: 0 } };
var PLATEATLAS45 = { faces: 0, merged: 0, skippedShared: 0, skippedBad: 0, atlasW: 0, atlasH: 0, done: false };
var TAGS45MERGED45 = { planes: 0, hangers: 0 };
function tagUvSet45(tag, st){   /* 挂牌图集化后的状态切换：改写该牌在合并几何中的 UV 单元（__tagsTick43 的 setTag 调用） */
  var cell = { run: 0, clean: 1, dirty: 2 }[st];
  if(cell === undefined || !tag.uvCell45 || !tag.mesh) return;
  var uv = tag.mesh.geometry.attributes.uv, C = tag.uvCell45;
  for(var i = 0; i < C.count; i++) uv.setXY(C.start + i, (cell + C.base[i * 2]) / 3, C.base[i * 2 + 1]);
  uv.needsUpdate = true;
}
function easeInOut45(x){ return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }
function mergeLocalGeos45(parts){   /* 局部几何合并：parts = [{geo, x, y, z}]，烘焙平移后拼接（与 mergeStaticGroup 同法） */
  var total = 0, geos = [];
  parts.forEach(function(p){
    var g2 = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    g2.applyMatrix4(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
    geos.push(g2); total += g2.attributes.position.count;
  });
  var pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2), off = 0;
  geos.forEach(function(g2){
    pos.set(g2.attributes.position.array, off * 3); nor.set(g2.attributes.normal.array, off * 3);
    if(g2.attributes.uv) uv.set(g2.attributes.uv.array, off * 2);
    off += g2.attributes.position.count; g2.dispose();
  });
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}
function buildDoorLeaf45(w, h, side){   /* 铰链门扇：玻璃面 + 合并框（横梃/竖梃/把手），枢轴在原点、扇面向 side 向展开 */
  var glass = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), GLASSMAT);
  glass.position.set(side * w / 2, h / 2, 0); glass.castShadow = false;
  var bw = 0.1;
  var frameGeo = mergeLocalGeos45([
    { geo: new THREE.BoxGeometry(w, bw, 0.09), x: side * w / 2, y: h - bw / 2, z: 0 },
    { geo: new THREE.BoxGeometry(w, bw, 0.09), x: side * w / 2, y: bw / 2, z: 0 },
    { geo: new THREE.BoxGeometry(bw, h, 0.09), x: side * bw / 2, y: h / 2, z: 0 },
    { geo: new THREE.BoxGeometry(bw, h, 0.09), x: side * (w - bw / 2), y: h / 2, z: 0 },
    { geo: new THREE.BoxGeometry(0.06, 0.55, 0.12), x: side * (w - 0.24), y: 1.05, z: 0.03 }
  ]);
  var frame = new THREE.Mesh(frameGeo, DARKSTEEL); frame.castShadow = false;
  return { glass: glass, frame: frame };
}
function doorApply45(d){
  var ang = (d.id === "passbox" ? CONFIG.r45.doors.passboxAngle : CONFIG.r45.doors.openAngle) * d.frac;
  d.pivots.forEach(function(p){ p.g.rotation.y = p.dir * ang; });
}
function setDoor45(d, open){
  var to = open ? 1 : 0;
  if(d.to === to && !d.anim) return;
  d.from = d.frac; d.to = to; d.t = 0;
  d.dur = Math.max(0.25, CONFIG.r45.doors.swingSec * Math.abs(to - d.from));
  d.anim = true;
}
function toggleDoor45(id){ var d = DOORS45.byId[id]; if(d) setDoor45(d, d.to !== 1); }
function triggerDoor45(id){
  if(id === "airlock") return startAirlock45();
  toggleDoor45(id); return true;
}
/* —— 风淋互锁演示：相位串行（北门关 → 南门开 → 停留 → 南门关 → 吹淋双锁 → 北门开 → 停留），
 * 任一相位只驱动一扇门、另一扇恒全关——互锁不变式 sum(frac) ≤ 1 由构造保证。 —— */
function airlockPhases45(){
  var C = CONFIG.r45.doors;
  return [
    { name: "northClose", dur: C.airlockSlideSec, drv: "n", a: 1, b: 0 },
    { name: "southOpen",  dur: C.airlockSlideSec, drv: "s", a: 0, b: 1 },
    { name: "holdIn",     dur: C.airlockHoldSec },
    { name: "southClose", dur: C.airlockSlideSec, drv: "s", a: 1, b: 0 },
    { name: "blow",       dur: C.airlockBlowSec },
    { name: "northOpen",  dur: C.airlockSlideSec, drv: "n", a: 0, b: 1 },
    { name: "holdOut",    dur: C.airlockHoldSec } ];
}
function airlockApply45(){
  var AL = DOORS45.airlock; if(!AL.south || !AL.north) return;
  AL.south.mesh.position.x = AL.south.closedX + (AL.south.openX - AL.south.closedX) * AL.south.frac;
  AL.north.mesh.position.x = AL.north.closedX + (AL.north.openX - AL.north.closedX) * AL.north.frac;
  if(AL.lampS) AL.lampS.material.color.set(AL.south.frac <= 0.02 ? 0x00c853 : 0xff2213);
  if(AL.lampN) AL.lampN.material.color.set(AL.north.frac <= 0.02 ? 0x00c853 : 0xff2213);
  var sum = AL.south.frac + AL.north.frac; if(sum > AL.maxSum) AL.maxSum = sum;
}
function startAirlock45(){
  var AL = DOORS45.airlock;
  if(!AL.south || AL.active) return false;
  AL.active = true; AL.phase = 0; AL.t = 0; AL.maxSum = AL.south.frac + AL.north.frac;
  AL.phases = airlockPhases45(); AL.phaseName = AL.phases[0].name;
  return true;
}
function airlockStep45(dt){
  var AL = DOORS45.airlock;
  if(!AL.active || !AL.phases) return;
  var ph = AL.phases[AL.phase]; if(!ph){ AL.active = false; AL.phaseName = ""; return; }
  AL.t += dt;
  var k = ph.dur > 0 ? Math.min(1, AL.t / ph.dur) : 1;
  if(ph.drv){
    var tgt = ph.drv === "s" ? AL.south : AL.north;
    tgt.frac = ph.a + (ph.b - ph.a) * easeInOut45(k);
  }
  airlockApply45();
  if(k >= 1){
    if(ph.drv){ var t2 = ph.drv === "s" ? AL.south : AL.north; t2.frac = ph.b; airlockApply45(); }
    AL.phase++; AL.t = 0;
    if(AL.phase >= AL.phases.length){ AL.active = false; AL.phase = -1; AL.phaseName = ""; }
    else AL.phaseName = AL.phases[AL.phase].name;
  }
}
function doorsStep45(dt){
  DOORS45.list.forEach(function(d){
    if(!d.anim) return;
    d.t += dt;
    var k = d.dur > 0 ? Math.min(1, d.t / d.dur) : 1;
    d.frac = d.from + (d.to - d.from) * easeInOut45(k);
    doorApply45(d);
    if(k >= 1){ d.frac = d.to; d.anim = false; doorApply45(d); }
  });
  airlockStep45(dt);
}
var __doorsLastMs45 = 0;
window.__doorsTick45 = function(){   /* updateScene 帧奏：真实秒呈现层（总表第 43 项），只写门扇位姿 */
  var now = performance.now();
  var any = DOORS45.airlock.active || DOORS45.list.some(function(d){ return d.anim; });
  if(!any){ __doorsLastMs45 = now; return; }
  var dt = Math.min(0.06, Math.max(0.001, (now - __doorsLastMs45) / 1000 || 0.016));
  __doorsLastMs45 = now;
  doorsStep45(dt);
};
var doorRay45 = null;
function doorPick45(mouse){   /* pickAt 优先拾取：门面实体网格（0 层）命中即开合，不占用点选盒通道 */
  if(!DOORS45.pickMeshes.length) return false;
  if(!doorRay45) doorRay45 = new THREE.Raycaster();
  doorRay45.setFromCamera(mouse, camera);
  var hits = doorRay45.intersectObjects(DOORS45.pickMeshes, false);
  if(!hits.length) return false;
  var id = hits[0].object.userData.doorId;
  if(!id) return false;
  triggerDoor45(id);
  return true;
}
function doorLinkEntries45(){   /* R44 联动注册表同源生成：开合件条目（目录点选即开合，与脉冲高亮共存） */
  if(typeof DOORS45 === "undefined" || !DOORS45.list) return [];   /* R44 块在脚本加载期先行渲染目录时 DOORS45 尚未赋值——建场后由 buildRealism45 补渲染 */
  var out = [];
  DOORS45.list.forEach(function(d){
    out.push({ key: "door-" + d.id, label: d.label, sel: { kind: "door45", id: d.id }, pos: d.linkPos, size: d.linkSize, door: d.id });
  });
  if(DOORS45.airlock.south) out.push({ key: "door-airlock", label: "风淋室 · 双门互锁演示", sel: { kind: "door45", id: "airlock" }, pos: [-9.5, 29], size: [9, 3.4, 8], door: "airlock" });
  return out;
}
function buildRealism45(){
  var C = CONFIG.r45.doors;
  var g = new THREE.Group(); scene.add(g); DOORS45.root = g;
  if(!D.r45Dyn) D.r45Dyn = [];   /* R7 合并排除：门扇枢轴/风淋门扇登记进 D 动态注册表（collectDynamicRegistry 同口径），否则会被按材质并入全场静态桶冻死位姿 */
  /* A1 洁净间铰链对开门扇（逐线，默认开启位——巡检路线经门洞穿越，与 R42 滑开位口径一致） */
  CRDOORS42.forEach(function(dw, li){
    var id = "line" + li;
    var door = { id: id, label: (li + 1) + " 号线灌装 Bloc 玻璃罩门 · 铰链对开", kind: "swing", frac: 1, from: 1, to: 1, t: 0, dur: 0, anim: false, pivots: [],
                 linkPos: [(dw.x0 + dw.x1) / 2, dw.zS], linkSize: [5, 6.4, 3.4] };
    var leafW = (dw.x1 - dw.x0) / 2;
    [[dw.x0, 1], [dw.x1, -1]].forEach(function(j){
      var piv = new THREE.Group(); piv.position.set(j[0], 0, dw.zS); g.add(piv);
      var leaf = buildDoorLeaf45(leafW, dw.h, j[1]);
      piv.add(leaf.glass); piv.add(leaf.frame);
      leaf.glass.userData.doorId = id; leaf.frame.userData.doorId = id;
      DOORS45.pickMeshes.push(leaf.glass, leaf.frame);
      D.r45Dyn.push(piv);
      door.pivots.push({ g: piv, dir: j[1] });
    });
    doorApply45(door);
    DOORS45.list.push(door); DOORS45.byId[id] = door;
  });
  /* A2 风淋双门接管（门扇实体在 ASDOOR43 可动组，建场位 = 南闭北开的 rest 位）+ 状态灯 */
  if(ASDOOR43.south && ASDOOR43.north){
    var AL = DOORS45.airlock;
    AL.south = { mesh: ASDOOR43.south, closedX: ASDOOR43.south.position.x, openX: ASDOOR43.south.position.x - 1.13, frac: 0 };
    AL.north = { mesh: ASDOOR43.north, closedX: -6.7, openX: ASDOOR43.north.position.x, frac: 1 };
    ASDOOR43.south.userData.doorId = "airlock"; ASDOOR43.north.userData.doorId = "airlock";
    DOORS45.pickMeshes.push(ASDOOR43.south, ASDOOR43.north);
    D.r45Dyn.push(ASDOOR43.south, ASDOOR43.north);
    AL.lampS = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0x00c853 }));
    AL.lampS.position.set(-7.35, 2.32, 30.26); g.add(AL.lampS);
    AL.lampN = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2213 }));
    AL.lampN.position.set(-5.5, 2.32, 30.26); g.add(AL.lampN);
    airlockApply45();
  }
  /* A3 传递窗（2 号线洁净间南墙 · 参观走廊侧）：不锈钢箱体 + 紫外灯 + 铰链门（默认闭）+ 铭牌 */
  var PB = C.passbox, wz = LINE_Z[LINE_Z.length - 1] + CONFIG.r42.cleanroom.halfD;
  var bx = new THREE.Group(); bx.position.set(PB.x, PB.sillY, wz); g.add(bx);
  var frameGeo = mergeLocalGeos45([
    { geo: new THREE.BoxGeometry(0.05, PB.h, PB.depth), x: -(PB.w / 2 - 0.025), y: 0, z: 0 },
    { geo: new THREE.BoxGeometry(0.05, PB.h, PB.depth), x: (PB.w / 2 - 0.025), y: 0, z: 0 },
    { geo: new THREE.BoxGeometry(PB.w, 0.05, PB.depth), x: 0, y: PB.h / 2 - 0.025, z: 0 },
    { geo: new THREE.BoxGeometry(PB.w, 0.05, PB.depth), x: 0, y: -(PB.h / 2 - 0.025), z: 0 },
    { geo: new THREE.BoxGeometry(PB.w, PB.h, 0.03), x: 0, y: 0, z: -PB.depth / 2 + 0.015 } ]);
  var frameM = new THREE.Mesh(frameGeo, STEEL); frameM.castShadow = false; bx.add(frameM);
  var uvBar = new THREE.Mesh(new THREE.BoxGeometry(PB.w * 0.6, 0.04, 0.06), new THREE.MeshBasicMaterial({ color: 0x9d8cff }));
  uvBar.position.set(0, PB.h / 2 - 0.1, 0); uvBar.castShadow = false; bx.add(uvBar);
  var piv = new THREE.Group(); piv.position.set(-PB.w / 2, -PB.h / 2, PB.depth / 2); bx.add(piv);
  var leaf = buildDoorLeaf45(PB.w, PB.h, 1);
  piv.add(leaf.glass); piv.add(leaf.frame);
  var pdoor = { id: "passbox", label: "传递窗 · 双门互锁（包材传递）", kind: "swing", frac: 0, from: 0, to: 0, t: 0, dur: 0, anim: false,
                pivots: [{ g: piv, dir: -1 }], linkPos: [PB.x, wz + 0.4], linkSize: [2.8, 2.8, 2.2] };
  leaf.glass.userData.doorId = "passbox"; leaf.frame.userData.doorId = "passbox";
  DOORS45.pickMeshes.push(leaf.glass, leaf.frame);
  D.r45Dyn.push(piv);
  doorApply45(pdoor);
  DOORS45.list.push(pdoor); DOORS45.byId.passbox = pdoor;
  var pbTex = canvasTex(512, 128, function(c2){
    c2.fillStyle = "#1c2320"; c2.fillRect(0, 0, 512, 128);
    c2.strokeStyle = "#f2b01e"; c2.lineWidth = 5; c2.strokeRect(6, 6, 500, 116);
    c2.fillStyle = "#f5f2e8"; c2.font = '900 52px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif'; c2.textAlign = "center";
    c2.fillText("传递窗 PASS BOX", 256, 62);
    c2.fillStyle = "#a8b5ad"; c2.font = '500 27px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
    c2.fillText("双门互锁 · 紫外消毒 · 纸箱不入灌装间", 256, 104);
  });
  var pbPlate = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.475), new THREE.MeshBasicMaterial({ map: pbTex }));
  pbPlate.position.set(PB.x, PB.sillY + PB.h / 2 + 0.42, wz + 0.1); pbPlate.rotation.y = Math.PI; pbPlate.castShadow = false; pbPlate.userData.atlasStatic45 = true; g.add(pbPlate);
  /* C2 状态挂牌图集化（R43 E 项的 6 块挂牌：调配罐 + 无菌罐 ×5）：三态纹理拼一张图集、
   * 牌面几何合并为 1 网格、吊杆合并为 1 网格；状态切换经 setTag → tagUvSet45 改写 UV 单元
   * （tagsRun 只读 TAGS43.state，口径不变）；牌面内容/位姿逐件等价，不删任何挂牌。 */
  (function(){
    var tags = [];
    if(typeof TAGS43 === "undefined" || !TAGS43.blend) return;
    var gtParent = TAGS43.blend.mesh ? TAGS43.blend.mesh.parent : null;
    tags.push(TAGS43.blend);
    TAGS43.aseptic.forEach(function(t){ tags.push(t); });
    var states = ["run", "clean", "dirty"], cellW = 256, cellH = 80;
    var ac = document.createElement("canvas"); ac.width = cellW * 3; ac.height = cellH;
    var actx = ac.getContext("2d");
    states.forEach(function(st, i){ var img = window.__TAGTEX43[st] && window.__TAGTEX43[st].image; if(img) actx.drawImage(img, i * cellW, 0); });
    var tex = new THREE.CanvasTexture(ac); tex.anisotropy = 4;
    var total = 0, parts = [];
    tags.forEach(function(tag){
      tag.mesh.updateMatrixWorld(true);
      var g2 = tag.mesh.geometry.index ? tag.mesh.geometry.toNonIndexed() : tag.mesh.geometry.clone();
      g2.applyMatrix4(tag.mesh.matrixWorld);
      parts.push({ tag: tag, geo: g2 }); total += g2.attributes.position.count;
    });
    var pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uvA = new Float32Array(total * 2), off = 0;
    parts.forEach(function(p){
      pos.set(p.geo.attributes.position.array, off * 3); nor.set(p.geo.attributes.normal.array, off * 3);
      var uv = p.geo.attributes.uv;
      p.tag.uvCell45 = { start: off, count: uv.count, base: new Float32Array(uv.array) };
      uvA.set(uv.array, off * 2);
      off += uv.count; p.geo.dispose();
    });
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uvA, 2));
    var merged = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    merged.castShadow = false; merged.receiveShadow = false;
    scene.add(merged);
    tags.forEach(function(tag){
      if(tag.mesh.parent) tag.mesh.parent.remove(tag.mesh);
      tag.mesh = merged;
      tagUvSet45(tag, tag.state || "clean");
    });
    TAGS45MERGED45.planes = tags.length;
    if(gtParent){
      var hangers = [];
      gtParent.children.slice().forEach(function(ch){ if(ch.isMesh && ch.geometry && ch.geometry.type === "BoxGeometry") hangers.push(ch); });
      if(hangers.length > 1){
        var hgeo = mergeLocalGeos45(hangers.map(function(hm){ return { geo: hm.geometry, x: hm.position.x, y: hm.position.y, z: hm.position.z }; }));
        var hmesh = new THREE.Mesh(hgeo, DARKSTEEL); hmesh.castShadow = false;
        hangers.forEach(function(hm){ gtParent.remove(hm); });
        gtParent.add(hmesh);
        TAGS45MERGED45.hangers = hangers.length;
      }
    }
  })();
  if(LAZY59.active && document.getElementById("linkPanel44")) renderLinkPanel44();   /* 联动目录补渲染（含开合件条目）；R59：未激活时不抢建——激活时 legend44 builder 以门件就绪后的注册表统一构建（含开合件条目） */
}
/* —— C 牌面图集合并（建场末执行）：静态组内 canvas 纹理牌面 → 一张图集 + 一个网格 —— */
function atlasMerge45(){
  if(PLATEATLAS45.done) return PLATEATLAS45;
  PLATEATLAS45.done = true;
  scene.updateMatrixWorld(true);
  var staticRootSet = {};
  D.staticGroups.forEach(function(sg){ staticRootSet[sg.root.uuid] = true; });
  function underStatic(o){ while(o){ if(staticRootSet[o.uuid]) return true; o = o.parent; } return false; }
  var outsideTex = {};
  scene.traverse(function(o){
    if(o.isMesh && o.material && o.material.map && !underStatic(o) && !(o.userData && o.userData.atlasStatic45)) outsideTex[o.material.map.uuid] = true;
  });
  var dynPlateRoots = [];
  if(D.sterPlates) ["uht", "homog", "preheat"].forEach(function(k){ if(D.sterPlates[k] && D.sterPlates[k].group) dynPlateRoots.push(D.sterPlates[k].group); });
  function underDynPlate45(o){ var a = o; while(a){ if(dynPlateRoots.indexOf(a) >= 0) return true; a = a.parent; } return false; }
  var faces = [];
  function tryFace45(o){
    if(!o.isMesh || o.isInstancedMesh) return;
    if(underDynPlate45(o)) { PLATEATLAS45.skippedDyn = (PLATEATLAS45.skippedDyn || 0) + 1; return; }   /* 动态参数牌（D.sterPlates 低频重绘）绝不图集化，否则读数冻结 */
    var m = o.material;
    if(!m || !m.map || !m.map.image || m.map.image.tagName !== "CANVAS") return;
    if(m.transparent || clickables.indexOf(o) >= 0) return;
    if(!o.geometry || !o.geometry.attributes || !o.geometry.attributes.uv || !o.geometry.attributes.normal) return;
    if((m.map.repeat && (m.map.repeat.x !== 1 || m.map.repeat.y !== 1)) || (m.map.offset && (m.map.offset.x !== 0 || m.map.offset.y !== 0))) { PLATEATLAS45.skippedBad++; return; }
    if(m.map.wrapS === THREE.RepeatWrapping || m.map.wrapT === THREE.RepeatWrapping) { PLATEATLAS45.skippedBad++; return; }
    if(outsideTex[m.map.uuid]) { PLATEATLAS45.skippedShared++; return; }
    faces.push(o);
  }
  D.staticGroups.forEach(function(sg){ sg.root.traverse(tryFace45); });
  scene.traverse(function(o){ if(o.userData && o.userData.atlasStatic45) tryFace45(o); });   /* R45 自建静态牌面（如传递窗铭牌）同口径并入 */
  if(faces.length < 2) { PLATEATLAS45.faces = faces.length; return PLATEATLAS45; }
  /* shelf 打包（行宽 4096、高按 2 的幂收口） */
  var items = faces.map(function(f){ var img = f.material.map.image; return { mesh: f, w: img.width, h: img.height, x: 0, y: 0 }; });
  items.sort(function(a, b){ return b.h - a.h; });
  var AW = 4096, x = 0, y = 0, rowH = 0;
  items.forEach(function(it){
    if(x + it.w > AW){ x = 0; y += rowH; rowH = 0; }
    it.x = x; it.y = y; x += it.w; rowH = Math.max(rowH, it.h);
  });
  var needH = y + rowH, AH = 512;
  while(AH < needH) AH *= 2;
  if(AH > 8192) { PLATEATLAS45.skippedBad += items.length; return PLATEATLAS45; }
  var ac = document.createElement("canvas"); ac.width = AW; ac.height = AH;
  var actx = ac.getContext("2d");
  items.forEach(function(it){ actx.drawImage(it.mesh.material.map.image, it.x, it.y); });
  var atlasTex = new THREE.CanvasTexture(ac); atlasTex.anisotropy = 4;
  var total = 0, parts = [];
  items.forEach(function(it){
    var src = it.mesh.geometry;
    var g2 = src.index ? src.toNonIndexed() : src.clone();
    g2.applyMatrix4(it.mesh.matrixWorld);
    var uv = g2.attributes.uv, img = it.mesh.material.map.image;
    for(var i = 0; i < uv.count; i++){
      var u = uv.getX(i), v = uv.getY(i);
      uv.setXY(i, (it.x + u * img.width) / AW, 1 - (it.y + (1 - v) * img.height) / AH);
    }
    parts.push(g2); total += g2.attributes.position.count;
  });
  var pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uvA = new Float32Array(total * 2), off = 0;
  parts.forEach(function(g2){
    pos.set(g2.attributes.position.array, off * 3); nor.set(g2.attributes.normal.array, off * 3); uvA.set(g2.attributes.uv.array, off * 2);
    off += g2.attributes.position.count; g2.dispose();
  });
  var geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvA, 2));
  var merged = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: atlasTex }));
  merged.castShadow = false; merged.receiveShadow = false; merged.userData.plateAtlas45 = true;
  scene.add(merged);
  var disposedMat = {};
  faces.forEach(function(f){
    if(f.parent) f.parent.remove(f);
    var mm = f.material;
    if(mm && !disposedMat[mm.uuid]){ disposedMat[mm.uuid] = true; if(mm.map) mm.map.dispose(); mm.dispose(); }
  });
  PLATEATLAS45.faces = faces.length; PLATEATLAS45.merged = 1; PLATEATLAS45.atlasW = AW; PLATEATLAS45.atlasH = AH;
  if(window.console && console.info) console.info("[factory] R45 牌面图集合并：" + faces.length + " 面 → 1 网格（图集 " + AW + "×" + AH + "）");
  return PLATEATLAS45;
}
/* C3 透明静态件同实例合并（R7 因透明排序整体排除的一类）：AGV 地面虚线段（共享 agvLineMat）、
 * 安全围栏面（FENCEMAT）等同材质实例的静态透明件，按「最近注册祖先 = 静态组根或 scene」分桶
 * 烘焙合并。同实例合并 ⇒ 运行时改色/改透明度仍作用于合并网格，语义不变；车辆/工人/转盘/
 * 门枢轴等动态根下的件一律跳过。逐实例改材质的件（斑马线/库位框为逐件新建实例）天然不入桶。 */
var TRANSMERGE45 = { before: 0, after: 0, buckets: 0, done: false };
function mergeSharedTransparent45(){
  if(TRANSMERGE45.done) return TRANSMERGE45;
  TRANSMERGE45.done = true;
  var reg = collectDynamicRegistry();
  var regSet = new Set(reg.objs);
  var staticRoots = new Set(D.staticGroups.map(function(sg){ return sg.root; }));
  var clickSet = new Set(clickables);
  scene.updateMatrixWorld(true);
  var buckets = {}, order = [];
  scene.traverse(function(o){
    if(!o.isMesh || o.isInstancedMesh) return;
    var m = o.material;
    if(!m || Array.isArray(m) || !m.transparent || m.map) return;
    if(clickSet.has(o) || regSet.has(o)) return;
    if(!o.geometry || !o.geometry.attributes || !o.geometry.attributes.position || !o.geometry.attributes.normal || o.geometry.attributes.color) return;
    var root = scene, anc = o.parent, ok = true;
    while(anc && anc !== scene){
      if(staticRoots.has(anc)){ root = anc; break; }
      if(regSet.has(anc)){ ok = false; break; }
      anc = anc.parent;
    }
    if(!ok) return;
    var zone97 = D.zone97.mergeZone(o);   /* R97：透明合并桶同不跨区 */
    var key = root.uuid + "|" + zone97 + "|" + m.uuid;
    if(!buckets[key]){ buckets[key] = { root: root, mat: m, list: [], zone: zone97 }; order.push(key); }
    buckets[key].list.push(o);
  });
  order.forEach(function(key){
    var b = buckets[key];
    TRANSMERGE45.before += b.list.length;
    if(b.list.length < 2){ TRANSMERGE45.after += b.list.length; return; }
    var inv = new THREE.Matrix4().copy(b.root.matrixWorld).invert();
    var parts = [], total = 0, hasUv = true, ok = true;
    for(var i = 0; i < b.list.length; i++){
      var gg = null;
      try { gg = b.list[i].geometry.index ? b.list[i].geometry.toNonIndexed() : b.list[i].geometry.clone(); } catch(e){ ok = false; break; }
      gg.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, b.list[i].matrixWorld));
      if(!gg.attributes.uv) hasUv = false;
      parts.push(gg); total += gg.attributes.position.count;
    }
    if(!ok || !total){ parts.forEach(function(p){ p.dispose(); }); TRANSMERGE45.after += b.list.length; return; }
    var pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = hasUv ? new Float32Array(total * 2) : null, off = 0;
    parts.forEach(function(gg){
      pos.set(gg.attributes.position.array, off * 3); nor.set(gg.attributes.normal.array, off * 3);
      if(uv) uv.set(gg.attributes.uv.array, off * 2);
      off += gg.attributes.position.count; gg.dispose();
    });
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    if(uv) geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    var merged = new THREE.Mesh(geo, b.mat);
    merged.castShadow = b.list.some(function(mm){ return mm.castShadow; });
    merged.receiveShadow = b.list.some(function(mm){ return mm.receiveShadow; });
    D.zone97.tagMerged(merged, b.zone, b.list);
    b.list.forEach(function(mm){ if(mm.parent) mm.parent.remove(mm); });
    b.root.add(merged);
    TRANSMERGE45.after += 1; TRANSMERGE45.buckets++;
  });
  return TRANSMERGE45;
}

window.__r45 = function(){
  var AL = DOORS45.airlock;
  return { cfg: CONFIG.r45,
    doors: DOORS45.list.map(function(d){ return { id: d.id, label: d.label, frac: Math.round(d.frac * 100) / 100, target: d.to, anim: d.anim }; }),
    airlock: { built: !!AL.south, active: AL.active, phase: AL.phaseName || null,
               southFrac: AL.south ? Math.round(AL.south.frac * 100) / 100 : null, northFrac: AL.north ? Math.round(AL.north.frac * 100) / 100 : null,
               maxSum: Math.round(AL.maxSum * 1000) / 1000 },
    atlas: PLATEATLAS45, tagsMerged: TAGS45MERGED45, transMerged: TRANSMERGE45,
    navDet: { seed: CONFIG.r45.navDet.seed, gateRuns: CONFIG.r45.navDet.gateRuns, last5: window.__r45NavGate5 || null },
    drawTargets: CONFIG.r45.draw };
};
window.__r45Probe = {
  singlesRun: function(){   /* C 合并审计诊断：按（顶层组 × 材质签名）列出现存网格簇，定位未合并单件 */
    var rows = {};
    scene.traverse(function(o){
      if(!o.isMesh || o.isInstancedMesh) return;
      var top = o; while(top.parent && top.parent !== scene) top = top.parent;
      var label = top.name || (top.userData && top.userData.label) || top.type;
      var m = o.material, sig = !m ? "none" : (Array.isArray(m) ? "multi" : m.type + "#" + (m.color ? m.color.getHexString() : "-") + (m.map ? "+map" : "") + (m.transparent ? "T" : ""));
      var key = label + " | " + o.geometry.type + " | " + sig;
      if(!rows[key]){ rows[key] = { n: 0, sample: null }; }
      rows[key].n++;
      if(!rows[key].sample){
        var wp = new THREE.Vector3(); o.getWorldPosition(wp);
        var chain = [], a = o.parent, guard = 0;
        while(a && a !== scene && guard++ < 5){ chain.push(a.name || a.type); a = a.parent; }
        rows[key].sample = { pos: [Math.round(wp.x), Math.round(wp.y), Math.round(wp.z)], chain: chain.join("<"), ud: Object.keys(o.userData || {}) };
      }
    });
    var arr = Object.keys(rows).map(function(k){ return { k: k, n: rows[k].n, sample: rows[k].sample }; }).sort(function(a, b){ return b.n - a.n; });
    return { total: arr.reduce(function(s, r){ return s + r.n; }, 0), top: arr.slice(0, 40) };
  },
  doorRun: function(){
    var rows = [], allOk = true;
    DOORS45.list.forEach(function(d){
      var init = d.to, mono = true, prev = -1, guard = 0;
      setDoor45(d, false);
      while(d.anim && guard++ < 300) doorsStep45(0.05);
      var closedFrac = d.frac;
      setDoor45(d, true); guard = 0; prev = -1;
      while(d.anim && guard++ < 300){ doorsStep45(0.05); if(d.frac < prev - 1e-9) mono = false; prev = d.frac; }
      var openFrac = d.frac;
      setDoor45(d, init === 1); guard = 0; while(d.anim && guard++ < 300) doorsStep45(0.05);
      var okD = closedFrac <= 0.02 && openFrac >= 0.98 && mono && Math.abs(d.frac - init) <= 0.02;
      rows.push({ id: d.id, closedFrac: Math.round(closedFrac * 1000) / 1000, openFrac: Math.round(openFrac * 1000) / 1000, monotonic: mono, restored: Math.round(d.frac * 100) / 100, ok: okD });
      if(!okD) allOk = false;
    });
    return { doors: rows, ok: allOk && rows.length >= 3 };
  },
  airlockRun: function(){
    var AL = DOORS45.airlock;
    if(!AL.south) return { ok: false, note: "风淋门未建" };
    var started = startAirlock45();
    var guard = 0, maxSum = 0, sawBlow = false, seq = [];
    while(AL.active && guard++ < 3000){
      if(AL.phaseName && seq[seq.length - 1] !== AL.phaseName) seq.push(AL.phaseName);
      doorsStep45(0.05);
      maxSum = Math.max(maxSum, AL.south.frac + AL.north.frac);
      if(AL.phaseName === "blow" && AL.south.frac <= 0.02 && AL.north.frac <= 0.02) sawBlow = true;
    }
    var restOk = Math.abs(AL.south.frac) <= 0.02 && Math.abs(AL.north.frac - 1) <= 0.02;
    return { started: started, steps: guard, maxSum: Math.round(maxSum * 1000) / 1000, sawBlowBothClosed: sawBlow, phaseSeq: seq, restOk: restOk,
             ok: started && maxSum <= 1.02 && sawBlow && restOk && !AL.active };
  },
  drawRun: function(){
    /* 作业态口径：双线满产泵送（上游拉满 + __pumpSim 10×120 + restoreQuality 后实渲一帧）。
     * 作业态口径走双线满产泵送（不经 __r28Probe.workRun 的 lineRun 路径）。R46 更新：
     * EXP4/completeLine4 陈旧崩溃已清剿——入口全部休眠守卫（双线下 no-op 不崩），
     * __r23Probe.lineRun 已改指双线自证口径；本探针维持泵送口径不变（与守卫互不干扰）。 */
    function snap(){ if(renderer && scene && camera) renderer.render(scene, camera); return window.__perfSnapshot(); }
    var idle = snap();
    var keep = { filler: S.filler, tanks: S.tanks, ster: S.sterilize, supply: S.supply, running: S.running };
    S.tanks = 14; S.sterilize = 6000; S.supply = 6000;
    if(!S.running) S.running = true;
    for(var k = 0; k < 10; k++) window.__pumpSim(120);
    if(window.__restoreQuality) window.__restoreQuality();
    var work = snap();
    S.filler = keep.filler; S.tanks = keep.tanks; S.sterilize = keep.ster; S.supply = keep.supply;
    if(!keep.running) S.running = false;
    return { idleCalls: idle.drawCalls, workCalls: work.drawCalls, atlas: PLATEATLAS45, method: "双线满产泵送（lineRun/EXP4 路径为 R36 既有缺陷，本轮未走）",
             idleOk: idle.drawCalls <= CONFIG.r45.draw.idleTarget, workOk: work.drawCalls <= CONFIG.r45.draw.workTarget,
             ok: idle.drawCalls <= CONFIG.r45.draw.idleTarget && work.drawCalls <= CONFIG.r45.draw.workTarget };
  },
  navGate5: function(){
    var runs = [], pass = 0;
    for(var i = 0; i < CONFIG.r45.navDet.gateRuns; i++){
      var g = window.__r28Probe.navGate();
      function mins(s){ return s ? { agv: Math.round(s.nav.agvMinEquip * 100) / 100, fork: Math.round(s.nav.forkMinEquip * 100) / 100, veh: Math.round(s.nav.minVehicle * 100) / 100, per: Math.round(s.nav.personMinEquip * 100) / 100, neg: s.nav.neg } : null; }
      runs.push({ pass: g.pass, seeded: !!(g.det && g.det.seeded), ship: mins(g.ship), comp: mins(g.comp) });
      if(g.pass) pass++;
    }
    var out = { seed: CONFIG.r45.navDet.seed, runs: runs, passCount: pass, allPass: pass === CONFIG.r45.navDet.gateRuns };
    window.__r45NavGate5 = out;
    return out;
  }
};

