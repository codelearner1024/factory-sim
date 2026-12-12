"use strict";
/* ================= R16 · DrawCall 分区 profiling + 攻坚读数口 =================
 * drawProfile16 与 R15 同口径：calls 取 renderer.info.render.calls（含阴影通道，
 * 须在 render 后读，即 __perfSnapshot 同一帧口径）。分区按网格世界坐标归入功能区，
 * 每区给 renderables（≈主通道绘制数）与 casters（阴影通道再画一次的数），
 * est = 两者之和即该区对 calls 的近似贡献——前五组别由此排序，不拍脑袋。
 * zones 的边界对应布局：月台 z≥30 / 仓库 x≥80 / 包装码垛 54≤x<80 /
 * 北带公用工程 z≤−44 / 罐区调配无菌 x≤−40 且 z≤−14 / 杀菌链水处理 x≤−40 其余 /
 * 灌装产线区为中段剩余 / 其余厂房与远景。 */
function drawZoneOf(x, z){
  if(z >= 30) return "月台/车辆/外场";
  if(x >= 80) return "立体仓库";
  if(x >= 54) return "包装/码垛/交接";
  if(z <= -44) return "公用工程北带";
  if(x <= -40 && z <= -14) return "罐区/调配/无菌";
  if(x <= -40) return "杀菌链/水处理";
  if(x > -40 && x < 54) return "灌装产线区";
  return "厂房/远景/其他";
}
function drawProfile16(){
  if(!renderer || !scene) return null;
  var zones = {}, totR = 0, totC = 0, v = new THREE.Vector3();
  scene.traverse(function(o){
    if(!(o.isMesh || o.isLine || o.isPoints) || !o.visible) return;
    var p = o; while(p){ if(!p.visible) return; p = p.parent; }
    o.getWorldPosition(v);
    var zn = drawZoneOf(v.x, v.z);
    if(!zones[zn]) zones[zn] = { zone: zn, renderables: 0, casters: 0 };
    zones[zn].renderables++; totR++;
    if(o.castShadow){ zones[zn].casters++; totC++; }
  });
  var rows = Object.keys(zones).map(function(k){ var r = zones[k]; r.est = r.renderables + r.casters; return r; });
  rows.sort(function(a, b){ return b.est - a.est; });
  return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
           shadowTier: window.__shadowTier || "?", shadowOn: !!(window.__sunLight && window.__sunLight.castShadow),
           totalRenderables: totR, totalCasters: totC, estSum: totR + totC,
           top5: rows.slice(0, 5), zones: rows,
           casterAudit: window.__casterAudit || null,
           targets: { idle: CONFIG.r16.idleTarget, stretch: CONFIG.r16.stretchTarget } };
}
window.__drawProfile = drawProfile16;
/* ================= R18 · DrawCall 远距剔除（farCull LOD） =================
 * collectFarCull 在建场完成时一次性收集候选：世界最大边 < CONFIG.r18.farCull.maxEdge
 * 的非透明、非实例 Mesh，且不在任何动态根之下（车辆/叉车/人员/班组/码垛动件/转移
 * 托盘/货位高亮/暂存与交接垛/原料罐车/送货卡车/行车——这些物体的显隐或位姿由逻辑
 * 驱动，剔除会打架）。候选记录收集时的自然可见性 vis。loop 每帧按相机距原点判定
 * 远/近并整表切换：远观（全厂俯瞰）时小件不进渲染，近景一律恢复 vis——小件在
 * 165+ 单位外本就只有几个像素，俯瞰构图无可感损失，换主通道绘制数实打实下降。
 * 口径注：剔除只认相机距离、不认画质档；__drawProfile 与 renderer.info 同步受益。 */
function collectFarCull(){
  var dynRoots = [];
  function pushRoot(o){ if(o && o.traverse) dynRoots.push(o); }
  if(D.agvs) D.agvs.forEach(function(a){ pushRoot(a.g); });
  if(D.forklifts) D.forklifts.forEach(function(f){ pushRoot(f.g); });
  if(D.workers) D.workers.forEach(function(w){ pushRoot(w.g); });
  if(D.crew){ if(D.crew.maint) pushRoot(D.crew.maint.g); if(D.crew.cip) D.crew.cip.forEach(function(c){ pushRoot(c.g); }); if(D.crew.qc) pushRoot(D.crew.qc.g); }
  if(D.palletizer){ pushRoot(D.palletizer.bridge); pushRoot(D.palletizer.column); pushRoot(D.palletizer.gripper); pushRoot(D.palletizer.palletG); }
  pushRoot(D.xferPallet); pushRoot(D.slotHi); pushRoot(D.rawTanker); pushRoot(D.truck);
  if(D.stageStacks) D.stageStacks.forEach(function(s){ pushRoot(s.g); });
  if(D.handoverStacks) D.handoverStacks.forEach(function(s){ pushRoot(s.g); });
  function underDyn(o){ var p = o; while(p){ if(dynRoots.indexOf(p) >= 0) return true; p = p.parent; } return false; }
  var box = new THREE.Box3(), v = new THREE.Vector3(), list = [];
  scene.updateMatrixWorld(true);
  scene.traverse(function(o){
    if(!o.isMesh || o.isInstancedMesh) return;
    if(o.material && o.material.transparent) return;
    if(underDyn(o)) return;
    box.setFromObject(o);
    var s = box.getSize(v);
    if(Math.max(s.x, s.y, s.z) < CONFIG.r18.farCull.maxEdge) list.push({ m: o, vis: o.visible });
  });
  D.farCull = list; D.farCullOn = false;
  window.__farCull = function(){ return { count: list.length, on: !!D.farCullOn }; };
}
function farCullStep(){
  if(!D.farCull || !camera) return;
  var far = camera.position.length() > CONFIG.r18.farCull.distance;
  if(far === D.farCullOn) return;
  D.farCullOn = far;
  for(var i = 0; i < D.farCull.length; i++){ var e = D.farCull[i]; e.m.visible = far ? false : e.vis; }
}
/* ================= R28 · 运行时几何的建场后处理补走 =================
 * 定案（R28 普查）：第 4 条线在完工事件点由 buildLine 运行时新建，整组从未走过
 * buildScene 尾部的后处理三件——阴影投射体审计（<5.2 小件不投阴影）、R7 静态
 * 子件深合并、R18 farCull 候选收集。实测其一组在俯瞰作业态贡献 ≈170 主通道 +
 * ≈57 阴影通道绘制，而建场三线同组经后处理后仅 ≈100 + ≈19——作业态 995–1020
 * 的大头正是这条「未经后处理的线」，不是瓶/箱/托动态池（它们早已实例化）。
 * 修法 = 完工事件点对新线补走同三件（口径逐项与建场一致，不动降级策略）：
 * ① casterAuditSubtree28：子树内非实例网格按 CONFIG.r16 同阈值审计；
 * ② mergeLineStatic28：线组内静态子件按材质分桶深合并——被驱动件（D 注册表
 *    命中：转盘/星轮/机械臂/瓶箱实例/状态显隐件如 dyn.stack）与点选盒、透明件、
 *    热材质件一律排除，合并根取最近的注册组祖先（与 mergeEquipmentStatic 同
 *    判定），逐头/逐瓶动画与状态显隐口径不变；
 * ③ farCull 重收：先把现表按自然可见性还原（防把剔除态记成自然态），再整表
 *    重收（新线小件自此与三线同等待遇），最后 farCullStep 按当前相机立即落位。 */
function casterAuditSubtree28(root){
  var kept = 0, cut = 0;
  if(!root) return { kept: 0, cut: 0 };
  var box = new THREE.Box3(), v = new THREE.Vector3();
  root.traverse(function(o){
    if(o.isMesh && !o.isInstancedMesh){
      var s = box.setFromObject(o).getSize(v);
      if(Math.max(s.x, s.y, s.z) < CONFIG.r16.casterAuditMaxEdge){ if(o.castShadow) cut++; o.castShadow = false; }
      else if(o.castShadow) kept++;
    }
  });
  return { kept: kept, cut: cut };
}
function mergeLineStatic28(root){
  var st = { before: 0, after: 0, mergedMeshes: 0, excluded: { dynamic: 0, hitbox: 0, transparent: 0, hotMaterial: 0, exotic: 0, single: 0 } };
  if(!root || !scene) return st;
  var reg = collectDynamicRegistry(), regSet = new Set(reg.objs), hotMats = new Set(reg.mats);
  [bottleMat, blendLiquidMat, sightLiquidMat].forEach(function(m){ if(m) hotMats.add(m); });
  var clickSet = new Set(clickables);
  scene.updateMatrixWorld(true);
  var meshes = [];
  root.traverse(function(o){ if(o.isMesh && !o.isInstancedMesh) meshes.push(o); });
  var buckets = {}, order = [];
  meshes.forEach(function(m){
    st.before++;
    if(regSet.has(m)){ st.excluded.dynamic++; return; }
    if(clickSet.has(m) || !m.material || m.material.colorWrite === false){ st.excluded.hitbox++; return; }
    if(Array.isArray(m.material) || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position || !m.geometry.attributes.normal || m.geometry.attributes.color){ st.excluded.exotic++; return; }
    if(hotMats.has(m.material)){ st.excluded.hotMaterial++; return; }
    if(m.material.transparent){ st.excluded.transparent++; return; }
    var broot = root, anc = m.parent, blocked = false;
    while(anc && anc !== root){
      if(regSet.has(anc)){ if(anc.isMesh) blocked = true; else broot = anc; break; }
      anc = anc.parent;
    }
    if(blocked){ st.excluded.dynamic++; return; }
    var zone97 = D.zone97.mergeZone(m);   /* R97：运行期新线合并同按区 */
    var key = broot.uuid + "|" + zone97 + "|" + mergeMaterialKey(m.material);
    if(!buckets[key]){ buckets[key] = { root: broot, mat: m.material, list: [], zone: zone97 }; order.push(key); }
    buckets[key].list.push(m);
  });
  var removed = 0;
  order.forEach(function(key){
    var b = buckets[key];
    if(b.list.length < 2){ st.excluded.single += b.list.length; return; }
    var inv = new THREE.Matrix4().copy(b.root.matrixWorld).invert();
    var parts = [], hasUv = true, ok = true, total = 0;
    for(var i = 0; i < b.list.length; i++){
      var src = b.list[i].geometry, g2 = null;
      try { g2 = src.index ? src.toNonIndexed() : src.clone(); } catch(e){ ok = false; break; }
      g2.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, b.list[i].matrixWorld));
      if(!g2.attributes.uv) hasUv = false;
      parts.push(g2); total += g2.attributes.position.count;
    }
    if(!ok || total === 0){ parts.forEach(function(p){ p.dispose(); }); return; }
    var pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = hasUv ? new Float32Array(total * 2) : null, off = 0;
    parts.forEach(function(g2){
      pos.set(g2.attributes.position.array, off * 3);
      nor.set(g2.attributes.normal.array, off * 3);
      if(uv) uv.set(g2.attributes.uv.array, off * 2);
      off += g2.attributes.position.count; g2.dispose();
    });
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    if(uv) geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    var merged = new THREE.Mesh(geo, b.mat);
    merged.castShadow = b.list.some(function(m){ return m.castShadow; });
    merged.receiveShadow = b.list.some(function(m){ return m.receiveShadow; });
    merged.userData.r28Merged = key; D.zone97.tagMerged(merged, b.zone, b.list);
    b.list.forEach(function(m){ if(m.parent) m.parent.remove(m); removed++; });
    b.root.add(merged); st.mergedMeshes++;
  });
  st.after = st.before - removed + st.mergedMeshes;
  return st;
}
function restoreFarCullVis28(){
  if(!D.farCull) return;
  for(var i = 0; i < D.farCull.length; i++) D.farCull[i].m.visible = D.farCull[i].vis;
  D.farCullOn = false;
}
function postProcessRuntime28(root){
  if(!CONFIG.r28.runtimePostProcess || !root) return null;
  var audit = casterAuditSubtree28(root);
  var mg = mergeLineStatic28(root);
  restoreFarCullVis28();
  collectFarCull();
  farCullStep();
  window.__r28Post = { audit: audit, merge: mg, farCull: window.__farCull() };
  return window.__r28Post;
}
/* R28 绘制普查（只读）：可见可渲染对象按「注册根标签 × 几何类型」计数，
 * main = 主通道件数、casters = 其中投阴影件数（阴影通道再画一次）——作业态
 * 攻坚的前后对比与前三贡献变化以此为准，不拍脑袋。 */
function drawCensus28(){
  if(!scene) return null;
  var reg = [];
  if(D.lineDyn) D.lineDyn.forEach(function(d, i){ if(d && d.group) reg.push([d.group, "产线" + (i + 1)]); });
  if(D.agvs) D.agvs.forEach(function(a, i){ reg.push([a.g, "AGV" + (i + 1)]); });
  if(D.forklifts) D.forklifts.forEach(function(f, i){ reg.push([f.g, "叉车" + (i + 1)]); });
  if(D.truck) reg.push([D.truck.g, "卡车"]);
  if(D.rawTanker) reg.push([D.rawTanker, "原料罐车"]);
  if(D.palletizer){ reg.push([D.palletizer.palletG, "码垛托盘组"]); }
  if(D.stageStacks) D.stageStacks.forEach(function(s2, i){ reg.push([s2.g, "暂存垛"]); });
  if(D.handoverStacks) D.handoverStacks.forEach(function(s2, i){ reg.push([s2.g, "交接垛"]); });
  if(D.workers) D.workers.forEach(function(w, i){ reg.push([w.g, "巡检工"]); });
  if(D.crew){ if(D.crew.maint) reg.push([D.crew.maint.g, "维修工"]); if(D.crew.qc) reg.push([D.crew.qc.g, "质检员"]); if(D.crew.cip) D.crew.cip.forEach(function(c){ reg.push([c.g, "CIP班组"]); }); }
  var regMap = new Map(); reg.forEach(function(r){ regMap.set(r[0], r[1]); });
  function rootLabel(o){
    var p = o;
    while(p && p !== scene){ if(regMap.has(p)) return regMap.get(p); p = p.parent; }
    var top = o; while(top.parent && top.parent !== scene) top = top.parent;
    var zi = drawZoneOf2(top);
    return zi;
  }
  function drawZoneOf2(top){
    var v = new THREE.Vector3(); top.getWorldPosition(v);
    return "静态·" + drawZoneOf(v.x, v.z);
  }
  var rows = {}, totM = 0, totC = 0;
  scene.traverse(function(o){
    if(!(o.isMesh || o.isLine || o.isPoints)) return;
    var q = o, vis = true;
    while(q){ if(!q.visible){ vis = false; break; } q = q.parent; }
    if(!vis) return;
    var key = rootLabel(o) + " · " + (o.isInstancedMesh ? "InstancedMesh" : o.geometry ? o.geometry.type : o.type);
    if(!rows[key]) rows[key] = { key: key, main: 0, casters: 0 };
    rows[key].main++; totM++;
    if(o.castShadow){ rows[key].casters++; totC++; }
  });
  var list = Object.keys(rows).map(function(k){ var r = rows[k]; r.est = r.main + r.casters; return r; });
  list.sort(function(a, b){ return b.est - a.est; });
  return { totalRenderables: totM, totalCasters: totC, estSum: totM + totC, top: list.slice(0, 12), rows: list };
}
/* R16 CSS 安全区断言（R11 手势条修复的防回退口）：全站常驻贴底 fixed 元素的
 * computed bottom 必须 ≥36px（手势带下限），任一回退到裸 px 贴底即在此报警。 */
function cssSafeAreaCheck(){
  var sels = [".control-bar", ".show-stack", ".hint-chip", ".info-card", ".tour-cap"];
  var rows = sels.map(function(sel){
    var el = document.querySelector(sel);
    if(!el) return { sel: sel, bottomPx: null, ok: false, note: "元素缺失" };
    var cs = getComputedStyle(el);
    var b = parseFloat(cs.bottom);
    return { sel: sel, position: cs.position, bottomPx: isFinite(b) ? Math.round(b * 10) / 10 : null,
             ok: cs.position === "fixed" && isFinite(b) && b >= 35.5 };
  });
  return { rows: rows, allOk: rows.every(function(r){ return r.ok; }) };
}
window.__cssSafeArea = cssSafeAreaCheck;
