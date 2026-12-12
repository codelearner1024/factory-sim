"use strict";
/* ================= R62 · 场景分级构建（读数 / 探针 / 回归包） =================
 * 核心级在 buildScene 同步建成（PERF59.sceneMs 即核心级构建耗时）；装饰级
 * 8 项（CONFIG.r62.decorGroups）首帧后 idle 分批补建，每组补建后走同口径
 * 后处理（stage62PostRoot），末项 atlas45 完成后 settle（farCull 开机册保留 + 装饰级候选增补，stage62FarCullAugment）。
 * 数据先行口径：联动注册表条目由定义函数现场生成（28 条，核心级即全量可
 * 读）；R47/R46/R43 装饰计数在核心级按 CONFIG 定值预置（__r62().preData）。 */
function farCullCandidates62(){   /* R62 诊断：与 collectFarCull 同过滤条件复刻候选集（坐标串），供分级/同步两态 diff 定位剔除差 */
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
  var box = new THREE.Box3(), v = new THREE.Vector3(), out = [];
  scene.updateMatrixWorld(true);
  scene.traverse(function(o){
    if(!o.isMesh || o.isInstancedMesh) return;
    if(o.material && o.material.transparent) return;
    if(underDyn(o)) return;
    box.setFromObject(o);
    var s = box.getSize(v);
    if(Math.max(s.x, s.y, s.z) < CONFIG.r18.farCull.maxEdge){
      var c = box.getCenter(new THREE.Vector3());
      out.push(Math.round(c.x) + "," + Math.round(c.y) + "," + Math.round(c.z));
    }
  });
  return out.sort();
}
window.__r62 = function(){
  return { cfg: CONFIG.r62, cullCand: farCullCandidates62(),
           items: STAGE62.items.map(function(i){ return { id: i.id, label: i.label, zone: i.zone || null, built: i.built, ms: i.ms, post: i.post }; }),
           settled: STAGE62.settled, settleMs: STAGE62.settleMs,
           mergedRoots: STAGE62.mergedRoots,
           perf: { evalMs: PERF59.tEvalEnd, sceneCoreMs: PERF59.sceneMs, firstFrameMs: PERF59.tFirstFrame,
                   interactiveMs: PERF59.tInteractive, baselineInteractiveMs: CONFIG.r62.baselinePerfInteractiveMs },
           preData: { links: linkRegistry44().length,
                      pv: { panels: R47.pv.panels, combiner: R47.pv.combiner },
                      fire: { hydrants: R47.fire.hydrants, ext: R47.fire.ext, sand: R47.fire.sand },
                      cars: R47.gate.cars, hedges: R47.gate.hedges, trees: R47.gate.trees,
                      co2Bottles: R46.co2.bottles, co2Lamp: !!R46.co2.lampMat,
                      labRetention: R46.lab.retention, coolTowers: (window.__UTIL43 || {}).coolTowers },
           farCull: (typeof window.__farCull === "function") ? window.__farCull() : null,
           atlas: { done: PLATEATLAS45.done, faces: PLATEATLAS45.faces, merged: PLATEATLAS45.merged } };
};
window.__r62Probe = {
  /* stageRun62：① 未 settle 时抽 3 个装饰级联动目标（光伏/气瓶/留样）经
   * focusEquip44 点击路径实测补建+飞抵（组 built + LINK44.key 命中 + 选中
   * 落位）；② stage62EnsureAll 后 settle 断言；③ settle 后强制渲染读
   * DrawCall 待机值与 R61 基线（CONFIG.r62.baselineDrawIdle）同值断言；
   * ④ PERF59 同口径打点齐备（核心 sceneMs / 可交互 vs R61 基线对照值同
   * 返）；⑤ 数据先行：注册表 28 条与装饰计数预置在补建前即成立（preData
   * 在 stageRun 开始时先采样）。已 settle 的页面上 ① 退化为「已建+飞抵」
   * 复核（preBuilt 标注），补建路径由新页首跑覆盖。 */
  stageRun62: function(){
    var pre = window.__r62();
    var targets = ["zone-pv47", "zone-co2-46", "zone-retention46"];
    var clicks = targets.map(function(k){
      var grp = STAGE62_KEYMAP[k][0];
      var wasBuilt = STAGE62.byId[grp] ? STAGE62.byId[grp].built : null;
      var okFly = focusEquip44(k);
      return { key: k, group: grp, wasBuilt: wasBuilt, builtNow: STAGE62.byId[grp] ? STAGE62.byId[grp].built : null,
               flyOk: okFly, linkKey: LINK44.key, selKind: S.selected ? S.selected.kind : null };
    });
    stage62EnsureAll();
    var post = window.__r62();
    var drawIdle = null;
    if(renderer && scene && camera){
      if(LINK44.box) LINK44.box.visible = false;   /* 脉冲框为点击呈现件、非场景本体，读数前熄灭（否则 +1 绘制污染对照） */
      var ov = PRESETS.overview;   /* 与基线同口径：全厂俯瞰机位直置（flyTo 为阻尼动画、读数须在位后取） */
      camera.position.set(ov[0], ov[1], ov[2]); camera.lookAt(ov[3], ov[4], ov[5]);
      if(typeof farCullStep === "function") farCullStep();
      renderer.render(scene, camera); drawIdle = window.__perfSnapshot().drawCalls;
    }
    var clicksOk = clicks.every(function(c){ return c.builtNow && c.flyOk && c.linkKey === c.key; });
    return { preSettled: pre.settled, preLinks: pre.preData.links, preData: pre.preData,
             clicks: clicks, clicksOk: clicksOk,
             settled: post.settled, settleMs: post.settleMs,
             itemsBuilt: post.items.filter(function(i){ return i.built; }).length, itemsTotal: post.items.length,
             drawIdle: drawIdle, drawBaseline: CONFIG.r62.baselineDrawIdle, drawEq: drawIdle === CONFIG.r62.baselineDrawIdle,
             perf: post.perf, atlasFaces: post.atlas.faces, farCull: post.farCull,
             ok: clicksOk && post.settled && post.items.every(function(i){ return i.built; }) &&
                 pre.preData.links === 28 && post.atlas.merged === 1 && drawIdle === CONFIG.r62.baselineDrawIdle };
  }
};
window.__r62Check = function(){
  stage62EnsureAll();   /* 回归包口径：先补齐装饰级再跑全链（__r45Check 的图集断言等以 settle 态为准） */
  var c61 = window.__r61Check();
  var out = {}; Object.keys(c61).forEach(function(k){ out[k] = c61[k]; });
  out.r62 = window.__r62();
  var groups = STAGE62.items.filter(function(i){ return !i.post; });
  out.r62assert = {
    configOk: !!(CONFIG.r62 && CONFIG.r62.enabled && CONFIG.r62.decorGroups.length === 8 && CONFIG.r62.groupsPerBatch >= 1),
    itemsOk: STAGE62.items.length === 8 && groups.length === 7 && groups.every(function(i){ return i.built; }),
    settledOk: STAGE62.settled && STAGE62.atlasBuilt && PLATEATLAS45.done && PLATEATLAS45.merged === 1,
    preDataOk: out.r62.preData.links === 28 && out.r62.preData.pv.panels === CONFIG.r47.pv.panels &&
               out.r62.preData.co2Bottles === CONFIG.r46.co2.bottles && out.r62.preData.coolTowers === CONFIG.r43.util.coolX.length,
    mergedOk: STAGE62.mergedRoots.length >= 3,
    whOk: window.__whCheck().ok
  };
  out.r62assert.ok = out.r62assert.configOk && out.r62assert.itemsOk && out.r62assert.settledOk && out.r62assert.preDataOk && out.r62assert.mergedOk && out.r62assert.whOk;
  return out;
};

