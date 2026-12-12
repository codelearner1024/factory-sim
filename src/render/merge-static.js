"use strict";
/* ================= [M2] R5 · 静态几何合并（清 R4 遗留 ①） =================
 * 为什么只合这几组：R4 登记时 three r128 核心不含 BufferGeometryUtils，且全厂多数设备组是
 * 「静态机架 + 动态件」混合（转盘/液位/灯/车辆/人员每帧被 updateScene 驱动），整场无差别合并会把
 * 动态件的世界位姿在建场瞬间冻死。故合并范围 = D.staticGroups 登记的纯静态根组（远景剪影 /
 * 标识牌面 / 安全标识 / 质检实验室 / 地面导向）——这些组内没有任何每帧位姿/可见性更新，组根恒为
 * 恒等变换，外观与位置可证不变；混合组与已实例化的高频件（瓶/箱/货架孔位/试剂瓶）保持原状。
 * 策略 = 按材质签名分桶（贴图按 uuid、其余按 类型+颜色+自发光+粗糙/金属+不透明 分组，同签名
 * 材质视觉等价、用首个实例渲染）→ 每桶几何转非索引、烘焙 matrixWorld 后拼接 position/normal/uv
 * → 一桶一 Mesh 回挂组根。跳过：hitbox（clickables / colorWrite=false）、InstancedMesh、带骨骼/
 * 程序动画的网格——本批组内本就没有，后两类为防未来误登记的守卫。组内若某桶几何属性集不一致
 * （缺 uv 等）整桶放弃合并、保留原网格，宁可少合不可合错。
 * 实测（网格数/draw call 前后）写入 D.mergeStats 并 console.info，交接文档 R5 节引用此口径。 */
function mergeMaterialKey(mat){
  if(!mat) return "none";
  var k = mat.type + "|" + (mat.map ? "map:" + mat.map.uuid : "c:" + (mat.color ? mat.color.getHexString() : "-"));
  k += "|" + (mat.emissive ? mat.emissive.getHexString() : "-") + "|" + (mat.emissiveIntensity || 0);
  k += "|" + (mat.roughness !== undefined ? mat.roughness : "-") + "|" + (mat.metalness !== undefined ? mat.metalness : "-");
  k += "|" + (mat.opacity !== undefined ? mat.opacity : 1) + "|" + (mat.transparent ? 1 : 0) + "|" + (mat.side || 0);
  return k;
}
function mergeStaticGroup(root){
  root.updateMatrixWorld(true);
  var meshes = [];
  root.traverse(function(o){ if(o.isMesh && !o.isInstancedMesh) meshes.push(o); });
  var buckets = {}, order = [], skipped = 0;
  meshes.forEach(function(m){
    if(clickables.indexOf(m) >= 0){ skipped++; return; }                       /* 点选 hitbox 不合 */
    if(!m.material || m.material.colorWrite === false){ skipped++; return; }    /* 隐形盒兜底 */
    if(!m.geometry || !m.geometry.attributes || !m.geometry.attributes.position || !m.geometry.attributes.normal){ skipped++; return; }
    var zone97 = D.zone97.mergeZone(m);   /* R97：合并桶不得跨房间，否则远区无法整桶剔除 */
    var key = zone97 + "|" + mergeMaterialKey(m.material);
    if(!buckets[key]){ buckets[key] = { mat: m.material, list: [], zone: zone97 }; order.push(key); }
    buckets[key].list.push(m);
  });
  var before = meshes.length, mergedMeshes = 0, removed = 0;
  order.forEach(function(key){
    var b = buckets[key];
    if(b.list.length < 2) return;                                               /* 单件不合，保留原样 */
    var parts = [], hasUv = true, ok = true, total = 0;
    for(var i=0; i<b.list.length; i++){
      var src = b.list[i].geometry, g2 = null;
      try { g2 = src.index ? src.toNonIndexed() : src.clone(); } catch(e){ ok = false; break; }
      g2.applyMatrix4(b.list[i].matrixWorld);                                   /* 组根恒等变换：烘焙世界矩阵 = 原位姿 */
      if(!g2.attributes.uv) hasUv = false;
      parts.push(g2); total += g2.attributes.position.count;
    }
    if(!ok || total === 0) return;
    var pos = new Float32Array(total*3), nor = new Float32Array(total*3), uv = hasUv ? new Float32Array(total*2) : null;
    var off = 0;
    parts.forEach(function(g2){
      pos.set(g2.attributes.position.array, off*3);
      nor.set(g2.attributes.normal.array, off*3);
      if(uv) uv.set(g2.attributes.uv.array, off*2);
      off += g2.attributes.position.count;
      g2.dispose();
    });
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    if(uv) geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    var merged = new THREE.Mesh(geo, b.mat);
    merged.castShadow = b.list.some(function(m){ return m.castShadow; });
    merged.receiveShadow = b.list.some(function(m){ return m.receiveShadow; });
    merged.userData.r5Merged = key; D.zone97.tagMerged(merged, b.zone, b.list);
    b.list.forEach(function(m){ if(m.parent) m.parent.remove(m); removed++; });
    root.add(merged); mergedMeshes++;
  });
  return { before: before, after: before - removed + mergedMeshes, removed: removed, mergedMeshes: mergedMeshes, skipped: skipped };
}
function mergeAllStaticGroups(){
  var tot = { before:0, after:0, groups:[] };
  D.staticGroups.forEach(function(sg){
    if(typeof STAGE62 !== "undefined" && STAGE62.pendingRoots.indexOf(sg.root) >= 0 && !STAGE62.settled){
      tot.groups.push({ label: sg.label, before: 0, after: 0, deferred62: true });   /* R62：含装饰级待补建内容的组整组延后合并（补建时由 stage62PostRoot 按同口径合并，避免分批合并改变分桶结果） */
      return;
    }
    try {
      var r = mergeStaticGroup(sg.root);
      tot.before += r.before; tot.after += r.after;
      tot.groups.push({ label: sg.label, before: r.before, after: r.after });
    } catch(err){ if(window.console) console.warn("[factory] R5 静态合并跳过「" + sg.label + "」：", err); }
  });
  if(window.console && console.info) console.info("[factory] R5 静态合并：登记组网格 " + tot.before + " → " + tot.after + "（减少 " + (tot.before - tot.after) + " 个网格/draw call）", tot.groups);
  /* R7：设备静态子件深合并（见下方 R7 一节）。统计并入同一 __mergeStats：顶层 before/after
   * 自此为 R5 登记组 + R7 设备组两阶段合计，R5 分项仍在 groups[]、R7 分项在 equipment。 */
  try {
    var eq = mergeEquipmentStatic();
    tot.equipment = eq;
    tot.before += eq.before; tot.after += eq.after;
    if(window.console && console.info) console.info("[factory] R7 设备深合并：设备组网格 " + eq.before + " → " + eq.after + "（减少 " + (eq.before - eq.after) + "，合并桶 " + eq.buckets + "）", eq.excluded);
  } catch(err){ if(window.console) console.warn("[factory] R7 设备深合并跳过：", err); }
  D.mergeStats = tot;
  window.__mergeStats = tot;
  return tot;
}

/* ================= [M2] R7 · 设备静态子件深合并（深砍 Draw Call） =================
 * 背景：R5 只合了 5 个纯静态根组，真机实测（用户截图）draw call 仍达 3,168——大头在各设备组内
 * 成百上千的「静态子件」：机架 / 底座 / 外壳 / 固定管段 / 围栏 / 支架 / 爬梯 / 法兰 / 罐体附件，
 * 它们与动态件同住一组，R5 的「整组纯静态」口径不敢碰。本轮改为子件级判定：一个网格可合并 ⇔
 * 它不在动态注册表 D 的可达范围内、不使用任何被 D 注册的材质、不是 hitbox、材质不透明、
 * 几何属性可无损拼接。判定依据是注册表而非人肉清单——架构红线本就要求一切动态件登记进 D，
 * 未登记者按约定即静态；本 pass 因此能跨全部设备组（产线×3 / 上游罐区 / 杀菌无菌区 / 仓储月台 /
 * 公用工程 / CIP / 厂房壳体）按「合并根 × 材质签名」分桶合并（合并根 = 动态组本身或 scene
 * 跨组，见下方合并根判定），被驱动件逐个原样保留。另有配套一刀：点选 hitbox 移到相机不渲染
 * 的 1 号图层（hitbox()/pickAt() 配对改 layers），拾取不变、每帧省掉全部点选盒的空绘制。
 * 排除清单（逐类，对应下方 excluded 计数）：
 *  ① dynamic —— 本身就是 D 注册被驱动件的网格：液位柱（sightLiquids/blendLiquids/
 *     asepticLiquids，逐帧改 scale）、转盘/星轮本体、仪表表针（挂在表组 userData.needle 下、
 *     注册表收集时连 userData 句柄一并收）、瓶流/箱流实例、车辆载货与工人肢体（逐帧切
 *     visible/改位姿）、墙体/货架/原料罐体（D.wallMeshes/rackMeshes/tankMeshes，遮挡淡出
 *     的逐件目标）、以及「被驱动网格的子件」（父网格可能非均匀缩放）。注意与之相对的另一半：
 *     D 注册「组」的未注册子件（转盘上的 36 个灌装头、星轮齿、封盖塔头、叉车/卡车车体件、
 *     手轮辐条）相对组静止——按组内分桶合并，组的旋转/位移照常驱动整桶，动画与位姿不变，
 *     这是本轮降幅的主来源；顶棚组子件同理（整组 visible 切换不受影响，遮挡淡出走材质、
 *     顶棚材质在 ② 里排除，梁柱合并不改变淡出判定）；
 *  ② hotMaterial —— 使用 D 注册材质的网格：管道流光（sterFlow / blendFlow / feedPipeMat：
 *     逐帧改色 + 脉冲）、状态灯（各 lampMat：逐帧改 emissive）、液面与产品色材质
 *     （sightLiquidMat / blendLiquidMat / bottleMat / stripeMat：换产经 __setProductColor 改色）；
 *  ③ hitbox —— clickables 点选盒（colorWrite=false）：拾取的唯一目标，合并即丢 userData.sel；
 *  ④ transparent —— 玻璃护罩 / 报警塔灯段 / 视管玻璃：透明排序按网格粒度，合入会打乱排序，
 *     且护罩类与状态表达相邻，宁可保留（R5 纯静态组内的透明件维持 R5 口径，本 pass 不碰）；
 *  ⑤ exotic —— 多材质数组 / 带顶点色 / 缺 normal 的几何：拼接会丢属性，放弃；
 *  ⑥ single —— 桶内仅 1 件（如每线独立的传送带贴图面）：合并无收益，保留原样。
 * 烘焙口径：几何变换 = inv(组根.matrixWorld) × 网格.matrixWorld，合并网格回挂组根、局部恒等——
 * 组根建场后从不移动（会动的根都在 ① 里），位姿可证不变；castShadow / receiveShadow 取来源
 * 并集，与 R5 同口径。开关与阈值在 CONFIG.perf（mergeEquipmentStatic / mergeMinBucket）。
 * 基线与实测对比（同机位同状态 renderer.info.render.calls）记在交接文档 R7 节。 */
function collectDynamicRegistry(){
  var objs = [], mats = [], seen = [];
  (function walk(v, depth){
    if(!v || typeof v !== "object" || depth > 8) return;
    if(seen.indexOf(v) >= 0) return; seen.push(v);
    if(v.isObject3D){ objs.push(v); if(v.userData) walk(v.userData, depth+1); return; }   /* userData 句柄也要收（如仪表 needle 挂在表组 userData.needle 下，它本身是被驱动件） */
    if(v.isMaterial){ mats.push(v); return; }
    if(v.isTexture || v.isColor || v.isVector2 || v.isVector3 || v.isMatrix4) return;
    if(Array.isArray(v)){ for(var i=0;i<v.length;i++) walk(v[i], depth+1); return; }
    for(var k in v){ if(Object.prototype.hasOwnProperty.call(v, k)) walk(v[k], depth+1); }
  })(D, 0);
  return { objs: objs, mats: mats };
}
function mergeEquipmentStatic(){
  var st = { before:0, after:0, mergedMeshes:0, buckets:0, excluded:{ dynamic:0, hotMaterial:0, hitbox:0, transparent:0, exotic:0, single:0 } };
  if(!scene || !CONFIG.perf.mergeEquipmentStatic){ st.after = st.before; return st; }
  var reg = collectDynamicRegistry();
  var regSet = new Set(reg.objs);
  var hotMats = new Set(reg.mats);
  [bottleMat, blendLiquidMat, sightLiquidMat].forEach(function(m){ if(m) hotMats.add(m); });   /* 全局产品色材质（不在 D 内但会被换产改色） */
  var clickSet = new Set(clickables);
  var staticRoots = new Set(D.staticGroups.map(function(sg){ return sg.root; }));
  scene.updateMatrixWorld(true);
  var allMeshes = [];
  scene.traverse(function(o){ if(o.isMesh && !o.isInstancedMesh) allMeshes.push(o); });
  var buckets = {}, order = [];
  allMeshes.forEach(function(m){
    var top = m; while(top.parent && top.parent !== scene) top = top.parent;
    if(staticRoots.has(top)) return;                                    /* R5 已处理组，不重复 */
    st.before++;
    if(regSet.has(m)){ st.excluded.dynamic++; return; }                 /* 本身就是被驱动件（液位/转盘本体/表针/车辆载货…）：位姿/缩放逐帧变，绝不合 */
    if(clickSet.has(m) || !m.material || m.material.colorWrite === false){ st.excluded.hitbox++; return; }
    if(Array.isArray(m.material) || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position || !m.geometry.attributes.normal || m.geometry.attributes.color){ st.excluded.exotic++; return; }
    if(hotMats.has(m.material)){ st.excluded.hotMaterial++; return; }
    if(m.material.transparent){ st.excluded.transparent++; return; }
    /* 合并根判定：向上找最近的 D 注册祖先——
     *  · 命中组（转盘/星轮/车辆/手轮组…）：子件相对该组静止，组内合并后组的旋转/位移照常驱动整桶，动画不变；
     *  · 命中网格（被驱动网格的子件）：父网格可能非均匀缩放（如液位），放弃；
     *  · 无命中：整厂静止件，统一以 scene 为根跨组同材质合并（顶层设备组建场后从不移动/隐藏，已逐项核对）。 */
    var root = scene, anc = m.parent, blocked = false;
    while(anc && anc !== scene){
      if(regSet.has(anc)){ if(anc.isMesh) blocked = true; else root = anc; break; }
      anc = anc.parent;
    }
    if(blocked){ st.excluded.dynamic++; return; }
    var zone97 = D.zone97.mergeZone(m);   /* R97：设备深合并同按房间分桶（旧版 scene 根同材质桶横跨全厂） */
    var key = root.uuid + "|" + zone97 + "|" + mergeMaterialKey(m.material);
    if(!buckets[key]){ buckets[key] = { root: root, mat: m.material, list: [], zone: zone97 }; order.push(key); }
    buckets[key].list.push(m);
  });
  var minBucket = CONFIG.perf.mergeMinBucket || 2, removedTotal = 0;
  order.forEach(function(key){
    var b = buckets[key];
    if(b.list.length < minBucket){ st.excluded.single += b.list.length; return; }
    var inv = new THREE.Matrix4().copy(b.root.matrixWorld).invert();
    var parts = [], hasUv = true, ok = true, total = 0;
    for(var i=0;i<b.list.length;i++){
      var src = b.list[i].geometry, g2 = null;
      try { g2 = src.index ? src.toNonIndexed() : src.clone(); } catch(e){ ok = false; break; }
      g2.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, b.list[i].matrixWorld));
      if(!g2.attributes.uv) hasUv = false;
      parts.push(g2); total += g2.attributes.position.count;
    }
    if(!ok || total === 0){ parts.forEach(function(p){ p.dispose(); }); st.excluded.exotic += b.list.length; return; }
    var pos = new Float32Array(total*3), nor = new Float32Array(total*3), uv = hasUv ? new Float32Array(total*2) : null;
    var off = 0;
    parts.forEach(function(g2){
      pos.set(g2.attributes.position.array, off*3);
      nor.set(g2.attributes.normal.array, off*3);
      if(uv) uv.set(g2.attributes.uv.array, off*2);
      off += g2.attributes.position.count;
      g2.dispose();
    });
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    if(uv) geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    var merged = new THREE.Mesh(geo, b.mat);
    merged.castShadow = b.list.some(function(m){ return m.castShadow; });
    merged.receiveShadow = b.list.some(function(m){ return m.receiveShadow; });
    merged.userData.r7Merged = key; D.zone97.tagMerged(merged, b.zone, b.list);
    b.list.forEach(function(m){ if(m.parent) m.parent.remove(m); });
    b.root.add(merged);
    st.mergedMeshes++; st.buckets++; removedTotal += b.list.length - 1;
  });
  st.after = st.before - removedTotal;
  return st;
}
