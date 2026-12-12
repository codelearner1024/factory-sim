"use strict";
/* ================= R59 · 冷启动性能治理（状态与打点，先于 CONFIG 定义） =================
 * PERF59 = 冷启动分段打点（performance.now()，导航相对毫秒）：tScript 脚本开始执行 /
 * tEvalEnd 脚本求值结束（scheduleBoot 前置位）/ tBootStart bootFactory 进入 / sceneMs
 * buildScene 自报耗时（与既有 console 口径同源）/ tFirstFrame 首个 loop 帧 /
 * tInteractive bootFactory 完成（renderAll 已跑、加载态撤下）。__r59() 读全量。
 * LAZY59 = 抽屉分析节懒构建登记：active 前 renderKpis 的抽屉节刷新整组跳过、各节
 * 求值期急切首渲改为登记 builder；激活 = 首次 openDrawer 或首帧后 idle 冲刷
 * （lazy59Activate，幂等）。数据侧 ensure（shift53/cover54/uc55）仍在求值期急切
 * 执行——它们是台账基线不是 DOM，延后会改读数口径，铁律不碰。 */
var PERF59 = { tScript: (window.performance && performance.now) ? performance.now() : 0,
               tEvalEnd: null, tBootStart: null, sceneMs: null, tFirstFrame: null, tInteractive: null };
var LAZY59 = { active: false, activatedBy: null, activatedAt: null, flushMs: null, buildMs: {}, builders: [] };
function lazy59Register(id, fn){ LAZY59.builders.push({ id: id, fn: fn }); }
function lazy59Activate(reason){
  if(LAZY59.active) return false;
  LAZY59.active = true; LAZY59.activatedBy = reason || "manual";
  LAZY59.activatedAt = (window.performance && performance.now) ? performance.now() : null;
  var t0 = (window.performance && performance.now) ? performance.now() : 0;
  LAZY59.builders.forEach(function(b){
    var s = (window.performance && performance.now) ? performance.now() : 0;
    try { b.fn(); } catch(e){ if(window.console && console.warn) console.warn("[r59] lazy build " + b.id + " failed", e); }
    LAZY59.buildMs[b.id] = Math.round((((window.performance && performance.now) ? performance.now() : 0) - s) * 10) / 10;
  });
  try { renderKpis(); } catch(e){}   /* 激活即以当前状态全量刷新一遍门内各节（与急切版同路同值） */
  LAZY59.flushMs = Math.round((((window.performance && performance.now) ? performance.now() : 0) - t0) * 10) / 10;
  return true;
}
/* ================= R62 · 场景分级构建（STAGE62，先于 CONFIG 定义） =================
 * 核心级（生产线/罐组/仓库/车辆人员/全部功能件与障碍登记）首帧前同步构建；
 * 装饰级（纯视觉静态组：冷却塔/实验室小件/气瓶间/光伏/停车车辆/绿化/消防
 * 点/铭牌图集）经 stage62Defer 登记、首帧后 idle 分批补建。铁律：① 凡被联
 * 动注册表/碰撞系统引用的对象，其登记数据（linkRegistry44 的条目函数、
 * R47/R46/R43 计数口径）都在核心级以数据形式就位——联动条目本就由定义函
 * 数现场生成、不依赖网格存在；② 每组补建后立即走与 buildScene 尾部同口
 * 径的后处理（env 强度 → caster 审计 → R5 静态合并），全组补完再走铭牌
 * 图集 + 透明合并 + farCull 开机册保留并增补装饰级候选，settle 态与全同步构建对等；③ 构建
 * 未完成期点到装饰级联动目标，focusEquip44 先 stage62EnsureForKey62 补建
 * 该组再飞抵，不许点空。批次粒度/清单/基线在 CONFIG.r62。 */
var STAGE62 = { items: [], byId: {}, pendingRoots: [], mergedRoots: [], atlasBuilt: false,
                settled: false, settleMs: null, scheduled: false, startedAt: null, looseMeshes: [] };
function stage62Now(){ return (window.performance && performance.now) ? performance.now() : 0; }
function stage62Defer(id, label, root, fn, zone){   /* R97：zone 为 Phase 3 分区调度字段（清单见 render/zone97.js） */
  if(typeof CONFIG === "undefined" || !CONFIG.r62 || !CONFIG.r62.enabled) return false;
  var it = { id: id, label: label, root: root || null, fn: fn, zone: zone || null, built: false, ms: null, post: false };
  STAGE62.items.push(it); STAGE62.byId[id] = it;
  if(root && STAGE62.pendingRoots.indexOf(root) < 0) STAGE62.pendingRoots.push(root);
  return true;
}
function stage62PostRoot(root){
  /* 与 buildScene 尾部同口径、仅限本组子树：env 反射强度 → 阴影投射体审计 → R5 静态合并 */
  root.traverse(function(o){ if(o.isMesh && o.material && o.material.isMeshStandardMaterial) o.material.envMapIntensity = CONFIG.light.envIntensity; });
  if(typeof casterAuditSubtree28 === "function") casterAuditSubtree28(root);
  var r = mergeStaticGroup(root);
  STAGE62.mergedRoots.push({ before: r.before, after: r.after });
  if(typeof D !== "undefined" && D.mergeStats){
    D.mergeStats.before += r.before; D.mergeStats.after += r.after;
    D.mergeStats.groups.push({ label: "R62装饰级补建组", before: r.before, after: r.after });
    window.__mergeStats = D.mergeStats;
  }
}
function stage62BuildItem(it){
  if(!it || it.built) return false;
  var t0 = stage62Now();
  try { it.fn(); } catch(e){ if(window.console && console.warn) console.warn("[r62] staged build " + it.id + " failed", e); }
  it.ms = Math.round((stage62Now() - t0) * 10) / 10;
  it.built = true;
  if(it.root){
    /* 同组只合并一次：等该 root 的最后一项补建完成再整组后处理——分批合并会
     * 把同一材质桶拆散在多次 pass 里（单件桶不合），settle 网格数将多于全
     * 同步构建，DrawCall 对等即失效（R62 实测 +10 的定案）。 */
    var rootDone = STAGE62.items.every(function(x){ return x.root !== it.root || x.built; });
    if(rootDone) stage62PostRoot(it.root);
  }
  stage62Progress();
  return true;
}
function stage62FarCullAugment(){
  /* settle 的 farCull 口径（R62 定案）：不开整表重收。基线的候选册在开机
   * collectFarCull 时点捕获，其中含液位柱类被驱动网格——它们开机时矮、入
   * 册，跑帧后随液位长高便不再合资格，整表重收会把这批条目漏掉（实测 9
   * 件，settle 远景多渲 +10 calls）。故保留开机册原样，只把装饰级新网格
   * （pendingRoots 子树 + looseMeshes，均静态、盒尺寸不随时间变）按同过滤
   * 条件增补入册并按当前剔除态立即落位，与基线册的语义逐项对齐。 */
  if(!D.farCull){ collectFarCull(); return; }
  var box = new THREE.Box3(), v = new THREE.Vector3();
  var have = {};
  D.farCull.forEach(function(e){ have[e.m.uuid] = true; });
  function consider(o){
    if(!o.isMesh || o.isInstancedMesh) return;
    if(o.material && o.material.transparent) return;
    if(have[o.uuid]) return;
    var s = box.setFromObject(o).getSize(v);
    if(Math.max(s.x, s.y, s.z) < CONFIG.r18.farCull.maxEdge){
      D.farCull.push({ m: o, vis: o.visible }); have[o.uuid] = true;
      if(D.farCullOn) o.visible = false;
    }
  }
  STAGE62.pendingRoots.forEach(function(r){ r.traverse(consider); });
  STAGE62.looseMeshes.forEach(consider);
}
function stage62Progress(){
  var groupsDone = STAGE62.items.every(function(i){ return i.post || i.built; });
  if(groupsDone && STAGE62.atlasBuilt && !STAGE62.settled){
    STAGE62.settled = true;
    STAGE62.settleMs = Math.round(stage62Now());
    stage62FarCullAugment();
    if(window.console && console.info) console.info("[factory] R62 分级构建 settle：装饰级 " + STAGE62.items.length + " 项补建完成（farCull 开机册保留 + 装饰级候选增补）");
  }
}
function stage62BuildAtlas(){
  STAGE62.items.forEach(function(i){ if(!i.post && !i.built) stage62BuildItem(i); });   /* 保险：图集前任何未建组先补建 */
  atlasMerge45();
  mergeSharedTransparent45();
  STAGE62.atlasBuilt = true;
}
function stage62Schedule(){
  if(STAGE62.scheduled || STAGE62.settled) return;
  STAGE62.scheduled = true; STAGE62.startedAt = stage62Now();
  var stepBatch = function(){
    var n = 0, per = (CONFIG.r62 && CONFIG.r62.groupsPerBatch) || 2;
    for(var i = 0; i < STAGE62.items.length && n < per; i++){
      if(!STAGE62.items[i].built){ stage62BuildItem(STAGE62.items[i]); n++; }
    }
    if(STAGE62.items.some(function(x){ return !x.built; })) stage62NextBatch();
  };
  function stage62NextBatch(){
    /* idle 与定时兜底赛跑、只许一方生效：连续 rAF 满载（软件渲染）下
     * requestIdleCallback 可能被长期饿死（无头实测 >10 s 未触发），分批补建
     * 不许只靠 idle——否则页面长期停在未 settle 态、DrawCall 口径不收敛。 */
    var fired = false;
    function kick(){ if(fired) return; fired = true; stepBatch(); }
    if(window.requestIdleCallback) requestIdleCallback(kick, { timeout: CONFIG.r62.batchIdleTimeoutMs });
    setTimeout(kick, CONFIG.r62.batchFallbackMs * 4);
  }
  stage62NextBatch();
}
function stage62Ensure(id){ var it = STAGE62.byId[id]; return it ? stage62BuildItem(it) : false; }
function stage62EnsureAll(){ STAGE62.items.forEach(function(i){ stage62BuildItem(i); }); return STAGE62.settled; }
var STAGE62_KEYMAP = { "zone-pv47": ["pv47"], "zone-park47": ["park47", "green47"], "zone-fire47": ["fire47"],
                       "zone-co2-46": ["co246"], "zone-micro46": ["lab46"], "zone-retention46": ["lab46"] };
function stage62EnsureForKey62(key){
  var ids = STAGE62_KEYMAP[key]; if(!ids) return [];
  var built = [];
  ids.forEach(function(id){ if(stage62Ensure(id)) built.push(id); });
  return built;
}
var $ = function(id){ return document.getElementById(id); };
var fmt = function(n){ return Math.round(n).toLocaleString("zh-CN"); };
var fmtMoney = function(n){ var r = Math.round(n); return "¥" + (r === 0 ? "0" : r.toLocaleString("zh-CN")); };   /* R18：归一负零——利润 −0.0x 时 Math.round 得 −0、toLocaleString 会渲染成「¥-0」（审计 P2 指出），统一显 ¥0 */
