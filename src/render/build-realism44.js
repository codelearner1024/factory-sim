"use strict";
/* ================= R44 · 真实感对表（三）：光照材质分区 / 2D↔3D 联动 / 统一图例 / 面积自检 =================
 * A 灯面：buildRealism44 只加自发光面（MeshBasicMaterial），实时光源数与 R43 基线一致（__r44().light.baseLights 自证）；
 *   洁净区冷白平板灯阵 + 仓库/包装暖黄高棚灯 + 洁净区冷色氛围罩（极低透明、只调色温感）。
 * B 联动：linkRegistry44() 调用时从 stations/lines/区域定义现场生成（不手写清单）；focusEquip44 正向飞镜头+脉冲框，
 *   linkSyncFromSel44 反向定位目录行（renderInfo 头部调用）。告警/谱系行经 MutationObserver 按关键词补 data-link44（仅导航标注）。
 * C 图例：renderLegend44 从 CONFIG.r42/r43 拼装。D 面积：areaAudit44 按 CONFIG.r44.areas 量测、只报告。 */
var LIGHT44 = { cleanPanels: 0, warmPanels: 0, tint: null, baseLights: 0, mats: [] };   /* R48：mats 登记灯面/辉光材质（昼夜节律夜间相对醒目用，base 为日间原色） */
var LINK44 = { box: null, until: 0, key: null, base: [1, 1, 1] };
function buildRealism44(){
  var C = CONFIG.r44.light;
  var g = new THREE.Group(); scene.add(g); D.staticGroups.push({ root: g, label: "R44分区灯面" });
  C.cleanPanelPos.forEach(function(p){
    var m = B(g, 7.5, 0.18, 3.2, new THREE.MeshBasicMaterial({ color: C.cleanPanel }), p[0], C.panelY, p[1]); m.castShadow = false; LIGHT44.cleanPanels++;
    LIGHT44.mats.push({ mat: m.material, base: new THREE.Color(C.cleanPanel) });   /* R48 */
    var gl = B(g, 8.3, 0.06, 3.9, new THREE.MeshBasicMaterial({ color: C.cleanGlow, transparent: true, opacity: 0.35 }), p[0], C.panelY - 0.2, p[1]); gl.castShadow = false;
    LIGHT44.mats.push({ mat: gl.material, base: new THREE.Color(C.cleanGlow) });   /* R48 */
  });
  C.warmBayPos.forEach(function(p){
    var m = CY(g, 1.5, 1.5, 0.3, new THREE.MeshBasicMaterial({ color: C.warmPanel }), p[0], C.panelY + 0.6, p[1], 18); m.castShadow = false; LIGHT44.warmPanels++;
    LIGHT44.mats.push({ mat: m.material, base: new THREE.Color(C.warmPanel) });   /* R48 */
    var gl = CY(g, 1.9, 1.9, 0.08, new THREE.MeshBasicMaterial({ color: C.warmGlow, transparent: true, opacity: 0.3 }), p[0], C.panelY + 0.42, p[1], 18); gl.castShadow = false;
    LIGHT44.mats.push({ mat: gl.material, base: new THREE.Color(C.warmGlow) });   /* R48 */
  });
  var tint = new THREE.Mesh(new THREE.PlaneGeometry(38, 54), new THREE.MeshBasicMaterial({ color: C.cleanTint, transparent: true, opacity: 0.05, depthWrite: false }));
  tint.rotation.x = -Math.PI / 2; tint.position.set(5, 0.07, 0); tint.castShadow = false; tint.receiveShadow = false;
  scene.add(tint); LIGHT44.tint = tint;
  var lc = 0; scene.traverse(function(o){ if(o.isLight) lc++; });
  LIGHT44.baseLights = lc;
}
var __linkRegCache44 = null;   /* R59 ③：注册表构建一次共享——缓存键 = DOORS45.list 长度（门件建场前后各成一版，长度变化自动失效重建）；stations/lines 与 lab/gate 条目为静态定义，建场后内容恒定 */
function linkRegistry44(){
  var doorN = (typeof DOORS45 !== "undefined" && DOORS45.list) ? DOORS45.list.length : -1;
  if(CONFIG.r59.registryCache59 && __linkRegCache44 && __linkRegCache44.doorN === doorN) return __linkRegCache44.reg;
  var reg = [];
  function add(key, label, sel, pos, size){ reg.push({ key: key, label: label, sel: sel, pos: pos, size: size }); }
  var stPos = { supply: [-88, 0], blend: [-46, 0], sterilize: [-10, 4] };
  var stSize = { supply: [30, 13, 30], blend: [26, 12, 26], sterilize: [24, 12, 16] };
  stations.forEach(function(st){ add("st-" + st.id, st.name, { kind: "st", id: st.id }, stPos[st.id] || [0, 0], stSize[st.id] || [16, 10, 16]); });
  lines.forEach(function(l, i){ add("line-" + i, l.name, { kind: "line", idx: i }, [10, LINE_Z[i]], [44, 10, 13]); });
  add("aseptic", "无菌罐区 · 杀菌 UHT", { kind: "aseptic" }, [-20, -30], [62, 17, 12]);
  add("blendTank", "调配罐 · 批次卡", { kind: "blendTank", role: "main" }, [-34, 18], [8, 10, 8]);
  add("palletizer", "自动码垛机", { kind: "palletizer" }, [63, -16], [14, 8, 14]);
  [["warehouse", "成品立体仓库", [100, 0], [50, 12, 64]], ["dock", "装卸月台", [38, 37], [60, 8, 12]],
   ["cip", "CIP 清洗站", [-29, -54], [26, 10, 20]], ["water", "水处理区", [-91, -54], [38, 10, 22]],
   ["air", "空压站", [-58, -54], [24, 8, 20]], ["boiler", "锅炉 · 蒸汽站", [4, -54], [32, 14, 22]],
   ["coldstore", "冷库 · 低温周转", [82, -54], [44, 11, 26]], ["qc", "质检实验室", [36, -52], [26, 8, 20]]
  ].forEach(function(z){ add("zone-" + z[0], z[1], { kind: "zone", id: z[0] }, z[2], z[3]); });
  if(typeof doorLinkEntries45 === "function") doorLinkEntries45().forEach(function(e){ reg.push(e); });   /* R45：开合件同源登记（门扇/风淋/传递窗） */
  if(typeof labLinkEntries46 === "function") labLinkEntries46().forEach(function(e){ reg.push(e); });   /* R46：功能间同源登记（微生物室/留样格柜/气瓶间/充电区） */
  if(typeof gateLinkEntries47 === "function") gateLinkEntries47().forEach(function(e){ reg.push(e); });   /* R47：厂区外围同源登记（光伏/厂门/停车场/消防点） */
  if(CONFIG.r59.registryCache59) __linkRegCache44 = { doorN: doorN, reg: reg };
  return reg;
}
function linkPulse44(e){
  if(!LINK44.box){
    LINK44.box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: CONFIG.r44.link.pulseColor, wireframe: true, transparent: true, opacity: 0.9 }));
    LINK44.box.castShadow = false; LINK44.box.receiveShadow = false; scene.add(LINK44.box);
  }
  var s = e.size || [12, 9, 12];
  LINK44.base = [s[0], s[1], s[2]];
  LINK44.box.scale.set(s[0], s[1], s[2]);
  LINK44.box.position.set(e.pos[0], s[1] / 2 + 0.2, e.pos[1]);
  LINK44.box.visible = true;
  LINK44.until = performance.now() + CONFIG.r44.link.pulseSec * 1000;
  LINK44.key = e.key;
}
window.__linkTick44 = function(){
  if(!LINK44.box || !LINK44.box.visible) return;
  var left = LINK44.until - performance.now();
  if(left <= 0){ LINK44.box.visible = false; return; }
  var ph = 1 + Math.sin(performance.now() / 130) * 0.045;
  LINK44.box.scale.set(LINK44.base[0] * ph, LINK44.base[1], LINK44.base[2] * ph);
  LINK44.box.material.opacity = Math.max(0.25, Math.min(0.95, left / (CONFIG.r44.link.pulseSec * 1000)));
};
function focusEquip44(key){
  if(typeof stage62EnsureForKey62 === "function") stage62EnsureForKey62(key);   /* R62 铁律③：目标属装饰级且未补建时先补建该组再飞抵，不许点空 */
  var e = null;
  linkRegistry44().forEach(function(r){ if(r.key === key) e = r; });
  if(!e) return false;
  stopTour();
  S.selected = e.sel; renderInfo();
  flyTo(e.pos[0] + 18, 22, e.pos[1] + 33, e.pos[0], 3, e.pos[1], CONFIG.r44.link.camDur);
  linkPulse44(e);
  if(e.door && typeof triggerDoor45 === "function") triggerDoor45(e.door);   /* R45：目录点选开合件 = 飞镜头 + 脉冲 + 开合（高亮与开门共存） */
  return true;
}
function linkKeyForSel44(sel){
  if(!sel) return null;
  if(sel.kind === "st") return "st-" + sel.id;
  if(sel.kind === "line") return "line-" + sel.idx;
  if(sel.kind === "zone") return "zone-" + sel.id;
  if(sel.kind === "aseptic") return "aseptic";
  if(sel.kind === "blendTank") return "blendTank";
  if(sel.kind === "palletizer") return "palletizer";
  return null;
}
var __linkLastKey44 = "__none__";
function linkSyncFromSel44(){
  var key = linkKeyForSel44(S.selected);
  if(key === __linkLastKey44) return; __linkLastKey44 = key;
  document.querySelectorAll("#linkPanel44 [data-link44]").forEach(function(el){ el.classList.remove("cmdk-flash"); });
  if(!key) return;
  var el = document.querySelector('#linkPanel44 [data-link44="' + key + '"]');
  if(el){ try { el.scrollIntoView({ block: "nearest" }); } catch(err){} el.classList.add("cmdk-flash"); }
}
function hexCss44(n){ return "#" + ("000000" + n.toString(16)).slice(-6); }
function renderLegend44(){
  var el = document.getElementById("legendPanel44"); if(!el) return;
  var Z = CONFIG.r42.zones, P = CONFIG.r42.pipes, MK = CONFIG.r42.markings, PZ = CONFIG.r43.ppeZones;
  function sw(c){ return '<span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:' + (typeof c === "number" ? hexCss44(c) : c) + ';margin-right:5px;vertical-align:-1px"></span>'; }
  var h = "<b>区域三色（卫生分区 · GB 14881 分区原则，洁净度向内递升）</b><br>"
    + sw(Z.clean.color) + Z.clean.label + "（灌装间 ISO 7 背景 · 局部 ISO 5 · +10 Pa）<br>"
    + sw(Z.quasi.color) + Z.quasi.label + "（+5 Pa）<br>"
    + sw(Z.general.color) + Z.general.label + "<br>"
    + "<b>管道介质色（GB 7231 · 已并入 GB 2894-2025）</b><br>"
    + sw(P.water) + "水 艳绿 · " + sw(P.steam) + "蒸汽 大红 · " + sw(P.air) + "压缩空气 淡灰 · " + sw(P.gas) + "气体（CO₂）中黄 · " + sw(P.cip) + "酸/碱 紫<br>"
    + "产品管 = 不锈钢本色 + 150 mm 色环 + 流向箭头 + 介质名牌（整管着色只用于公用工程碳钢管；浓酸碱另加黄带黑环危险标识）<br>"
    + "<b>Andon 三色塔灯</b>：" + (window.__r42 ? window.__r42().legend : "绿=运行 · 黄=待料/健康预警 · 红=停机/故障/CIP · 全灭=待机/停线") + "<br>"
    + "<b>PPE 分区色（巡逻人员按所在区即时换装）</b><br>"
    + sw(PZ.clean.vest) + "清洁区 连体洁净服 + 发网 + 口罩 · " + sw(PZ.quasi.vest) + "准清洁区 白工装 + 发网 · " + sw(PZ.general.vest) + "一般区 蓝工装 + 安全盔<br>"
    + "<b>地面划线（中国工厂 5S 惯例 · OSHA 下限 线宽 ≥51 mm / 净宽 ≥1.22 m）</b><br>"
    + sw(MK.yellow) + "主车道黄边线 " + Math.round(MK.lineW * 1000) + " mm · " + sw(MK.walkGreen) + "人行绿道 净宽 " + MK.walkW + " m · " + sw(MK.white) + "白色定置框 · " + sw(MK.red) + "红色禁堆区（消防/配电柜前）· 黄黑斜纹 = 危险警戒区"
    + "<br><b>消防点（GB 2894 安全色 · 红 = 禁止/防火，R47）</b><br>"
    + sw(CONFIG.r47.fire.color) + "消火栓箱 / 灭火器点（红瓶 + 黄框定置）· 消防沙箱（动力站旁）——点位登记联动注册表（消防点条目可点飞）<br>"
    + "<b>厂门与能源（R47）</b><br>"
    + "原料门（罐车 · 西南）与成品门（卡车 · 南）分设（生料入口与成品出口分开）· 地磅过磅 · 门卫室 · 员工停车场 · 厂界围栏与绿化带<br>"
    + sw(CONFIG.r47.pv.panelColor) + "屋面光伏 " + CONFIG.r47.pv.capacityKw + " kWp（发电量为装机 × 保守日照模型估算、非实测；自发自用抵减外购电，碳排按净外购电量计，ESG 三行可对账）"
    + "<br><b>水平衡（R50 · ESG 资源子账）</b><br>"
    + "总进水（用水总表）= 产品配料/工艺水（余量）+ CIP 用水（事件实测）+ 锅炉补水（蒸汽量 × " + CONFIG.r50.water.boilerMakeupPerSteamKg + " m³/kg 分摊）+ 冷却塔补水（制冷运行 × " + CONFIG.r50.water.coolMakeupPerColdMin + " m³/分 分摊）+ 生活与清洗（时长 × " + CONFIG.r50.water.domesticPerHour + " m³/时 分摊）+ 损耗（总进水 × " + Math.round(CONFIG.r50.water.lossRate * 100) + "%）；废水 = CIP + 换产清洗水 × 0.95（R26 既有口径），与 CIP 分项交叉核对。分摊系数为建模口径、非实测分表。";
  el.innerHTML = h;
}
function renderLinkPanel44(){
  var el = document.getElementById("linkPanel44"); if(!el) return;
  el.innerHTML = linkRegistry44().map(function(e){
    return '<button class="trace-chip" data-link44="' + e.key + '" style="margin:0 5px 6px 0;min-height:36px">◎ ' + e.label + "</button>";
  }).join("");
}
function areaAudit44(){
  var A = CONFIG.r44.areas, keys = ["workshop", "finishedWh", "rawWh", "power"];
  var rows = keys.map(function(k){
    var r = A[k].rect;
    return { key: k, label: A[k].label, m2: Math.round(Math.abs((r[2] - r[0]) * (r[3] - r[1]))) };
  });
  var base = rows[0].m2 || 1;
  rows.forEach(function(r){ r.ratio = Math.round(r.m2 / base * 100) / 10; r.target = A.target[r.key]; r.dev = Math.round((r.ratio / r.target - 1) * 100); });
  return { rows: rows };
}
function renderArea44(){
  var el = document.getElementById("areaAudit44"); if(!el) return;
  var a = areaAudit44();
  var h = a.rows.map(function(r){
    return r.label + "：" + fmt(r.m2) + " m² · 归一 " + r.ratio.toFixed(1) + "（目标 " + r.target + "，" + (r.dev >= 0 ? "+" : "") + r.dev + "%）";
  }).join("<br>");
  h += "<br><b>归因与判断</b>：成品库偏大——量测含下线暂存与扩容预留排位，且饮料高体积低值、仓储占比高与报告「仓储永远很大」方向一致，建议保留不缩。动力站为北侧条带量测、与车间矩形共面交叠，比例仅作量级参考，不建议据此改布局。原辅料库以原料罐区计量，与报告的库房建筑面积口径不完全一致，偏差含口径差、不作布局调整依据。";
  el.innerHTML = h;
}
document.addEventListener("click", function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest("[data-link44]") : null;
  if(t) focusEquip44(t.getAttribute("data-link44"));
});
var LINKTAG44 = [["1 号线", "line-0"], ["2 号线", "line-1"], ["码垛", "palletizer"], ["CIP", "zone-cip"], ["杀菌", "st-sterilize"], ["无菌", "aseptic"], ["调配", "st-blend"], ["原料", "st-supply"], ["货架", "zone-warehouse"], ["仓库", "zone-warehouse"], ["月台", "zone-dock"], ["冷库", "zone-coldstore"], ["锅炉", "zone-boiler"], ["空压", "zone-air"], ["水处理", "zone-water"], ["质检", "zone-qc"], ["实验室", "zone-qc"], ["灌装", "line-0"]];
function linkTagRows44(root){
  if(!root) return;
  root.querySelectorAll("div,li,span").forEach(function(el){
    if(el.hasAttribute("data-link44") || el.children.length > 3) return;
    var tx = el.textContent || "";
    if(tx.length < 4 || tx.length > 300) return;
    for(var i = 0; i < LINKTAG44.length; i++){
      if(tx.indexOf(LINKTAG44[i][0]) >= 0){ el.setAttribute("data-link44", LINKTAG44[i][1]); el.style.cursor = "pointer"; break; }
    }
  });
}
["alertList23", "traceResult"].forEach(function(id){
  var n = document.getElementById(id);
  if(n && window.MutationObserver) new MutationObserver(function(){ linkTagRows44(n); }).observe(n, { childList: true, subtree: true });
});
lazy59Register("legend44", function(){ renderLegend44(); renderLinkPanel44(); renderArea44(); });   /* R59：求值期急切首渲改懒构建登记（首次打开抽屉 / idle 冲刷时构建，内容与急切版同路同值；图例/目录/面积三件同属静态拼装、共享一次激活） */
window.__r44 = function(){
  return { cfg: CONFIG.r44, light: { cleanPanels: LIGHT44.cleanPanels, warmPanels: LIGHT44.warmPanels, tint: !!LIGHT44.tint, baseLights: LIGHT44.baseLights }, links: linkRegistry44().length, areas: areaAudit44(),
           legend: "区域三色/管道介质色/Andon/PPE分区色/地面划线 五类同源拼装（renderLegend44 读 CONFIG.r42/r43）" };
};
window.__r44Probe = {
  lightRun: function(){
    var lc = 0; scene.traverse(function(o){ if(o.isLight) lc++; });
    return { cleanPanels: LIGHT44.cleanPanels, warmPanels: LIGHT44.warmPanels, tint: !!LIGHT44.tint,
             lightsNow: lc, lightsBase: LIGHT44.baseLights,
             stainlessRough: CONFIG.mats.stainless.rough, epoxyRough: CONFIG.mats.epoxy.rough,
             ok: LIGHT44.cleanPanels === CONFIG.r44.light.cleanPanelPos.length && LIGHT44.warmPanels === CONFIG.r44.light.warmBayPos.length && !!LIGHT44.tint && lc === LIGHT44.baseLights && LIGHT44.baseLights > 0 && CONFIG.mats.stainless.rough === CONFIG.r44.light.stainlessRough && CONFIG.mats.epoxy.rough === CONFIG.r44.light.epoxyRough };
  },
  linkRun: function(){
    var reg = linkRegistry44();
    var allResolvable = reg.every(function(e){ return !!(e.sel && e.pos && e.label); });
    var before = S.selected;
    var f1 = focusEquip44("line-0");
    var selOk = !!(S.selected && S.selected.kind === "line" && S.selected.idx === 0);
    var pulseOk = !!(LINK44.box && LINK44.box.visible);
    var f2 = focusEquip44("zone-cip");
    var sel2Ok = !!(S.selected && S.selected.kind === "zone" && S.selected.id === "cip");
    S.selected = { kind: "st", id: "blend" }; __linkLastKey44 = "__probe__"; linkSyncFromSel44();
    var row = document.querySelector('#linkPanel44 [data-link44="st-blend"]');
    var revOk = !!row && row.classList.contains("cmdk-flash");
    S.selected = before; __linkLastKey44 = "__probe2__"; renderInfo();
    return { entries: reg.length, allResolvable: allResolvable, focusLine: !!(f1 && selOk), pulse: pulseOk, focusCip: !!(f2 && sel2Ok), reverseFlash: revOk,
             ok: reg.length >= 13 && allResolvable && f1 && selOk && pulseOk && f2 && sel2Ok && revOk };
  },
  legendRun: function(){
    renderLegend44();
    var el = document.getElementById("legendPanel44");
    var t = el ? el.innerHTML : "";
    var Z = CONFIG.r42.zones;
    var ok = !!el && t.indexOf(Z.clean.label) >= 0 && t.indexOf(Z.quasi.label) >= 0 && t.indexOf("不锈钢本色") >= 0 && t.indexOf("Andon") >= 0 && t.indexOf("PPE") >= 0 && t.indexOf("人行绿道") >= 0;
    return { len: t.length, ok: ok };
  },
  areaRun: function(){
    renderArea44();
    var a = areaAudit44(), el = document.getElementById("areaAudit44");
    var ok = a.rows.length === 4 && a.rows.every(function(r){ return r.m2 > 0 && r.target > 0; }) && !!el && el.innerHTML.indexOf("归因") >= 0;
    return { rows: a.rows, ok: ok };
  },
  /* E 项三次定案：分两段构造拼接证据——段一单独取证「罐存未用完 + 在制含该批」，
   * 段二单独取证「该批已有成托成品」，两段成立后在段二现场对该批发起原料召回，
   * 三档计数与两段损失对账口径与 __r34Probe.rawRun 的内部断言一致（不复用其单段构造）。 */
  rawSpanRun: function(){
    /* E 三次定案 · 等价构造（卡点实证）：rawRun 两轮止于 span 的结构原因 = 卸料期间
     * rawAvailQty34 逐步 resync 把新到料量记到既有头批名下（实测：新批到场 234k 当量、
     * 落账后头批 244,313 / 新批仅 186），新批在头批 24 万当量耗尽前（约 15,000 仿真分钟）
     * 永远成不了领料批——「新批横跨三态」在现行批账归属下机制性不可构造。故改以
     * 罐区当前领料头批（rawCurrentLot34）为对象分两段取证：段一 = 该批罐存未用完 +
     * 在制归属（traceRawLotsLive34 含该批）；段二 = 该批已有成托成品（谱系 rawLotIds
     * 含该批且 pallets>0）。两段同批拼接成立后就地发起原料召回，三档计数与两段损失
     * 对账口径与 __r34Probe.rawRun 内部断言一致。 */
    var wasRunning = S.running, wasSpeed = S.speed;
    S.running = true; S.everRan = true; S.speed = 2;
    function pump(sec){ window.__pumpSim(sec); }
    function restore(){ S.speed = wasSpeed; if(!wasRunning) S.running = false; }
    if(RAWREC34.active){ restore(); return { ok: false, stage: "busy", note: "已有原料召回进行中，探针不叠加" }; }
    var head = rawCurrentLot34();
    if(!head){ restore(); return { ok: false, stage: "seg1-nolot", note: "段一卡点：罐区无可用头批（全部隔离或见底）" }; }
    var lot = head.lot;
    function seg1State(){
      var inproc = traceRawLotsLive34().indexOf(lot) >= 0;
      var tankQty = (rawLotById34(lot) || { qty: 0 }).qty;
      return { inproc: inproc, tankQty: Math.round(tankQty), ok: inproc && tankQty > 100 };
    }
    var chunks = 0, s1 = seg1State();
    while(chunks++ < 40 && !s1.ok){ pump(30); s1 = seg1State(); }
    var seg1Ev = { ok: s1.ok, inproc: s1.inproc, tankQty: s1.tankQty, pumpChunks: chunks, lot: lot };
    if(!s1.ok){ restore(); return { ok: false, stage: "seg1", lot: lot, seg1: seg1Ev, note: "段一构造未成：头批在制归属或罐存余量未同时成立（量测值见 seg1）" }; }
    function seg2State(){ return TRACE.records.some(function(r){ return (r.rawLotIds || []).indexOf(lot) >= 0 && r.pallets.length > 0; }); }
    chunks = 0; while(chunks++ < 90 && !seg2State()) pump(45);
    var seg2Ev = { ok: seg2State(), pumpChunks: chunks, tankQtyNow: Math.round((rawLotById34(lot) || { qty: 0 }).qty) };
    if(!seg2Ev.ok){ restore(); return { ok: false, stage: "seg2", lot: lot, seg1: seg1Ev, seg2: seg2Ev, note: "段二构造未成：头批未形成成托成品（段一证据已成立，拼接中断点在此）" }; }
    var aff0 = rawAffected34(lot);
    var expFinKeys = aff0.finished.map(function(r){ return r.key; });
    var expFrozen = {};
    aff0.inproc.forEach(function(r){ expFrozen[r.key] = true; });
    aff0.finished.forEach(function(r){ if(r.key === traceFeedKey() || r.key === traceCurrentKey()) expFrozen[r.key] = true; });
    var expMarked = aff0.finished.reduce(function(a, r){ return a + recallClassify(r.key).inStock.length; }, 0);
    var tankQty0 = (rawLotById34(lot) || { qty: 0 }).qty, avail0 = rawAvailQty34();
    var recallLoss0 = totalRecallLoss(), rawLoss0 = totalRawRecallLoss34();
    var feedKey0 = traceFeedKey(), feedRec0 = TRACE.byKey[feedKey0];
    var feedBottles0 = feedRec0 ? feedRec0.bottles : 0, feedPallets0 = feedRec0 ? feedRec0.pallets.length : 0, bpBatch0 = BP.batch;
    var r = rawRecallStart34(lot);
    if(!r.ok){ restore(); return { ok: false, stage: "start", lot: lot, seg1: seg1Ev, seg2: seg2Ev, err: r.err }; }
    var marked = SLOTS.filter(function(s){ return s.taken && s.quar && expFinKeys.indexOf(s.batchKey) >= 0; }).length;
    var tankQuar = rawLotById34(lot).quar === true;
    var availDrop = avail0 - rawAvailQty34();
    var tankExcluded = Math.abs(availDrop - tankQty0) < 1.5;
    var frozenSetOk = r.ev.frozenKeys.slice().sort().join(",") === Object.keys(expFrozen).sort().join(",");
    var finSetOk = r.ev.finishedKeys.slice().sort().join(",") === expFinKeys.slice().sort().join(",");
    pump(25);
    var feedRec1 = TRACE.byKey[feedKey0];
    var frozenHeld = RAWREC34.frozen[feedKey0] ? (feedRec1 && feedRec1.bottles === feedBottles0 && feedRec1.pallets.length === feedPallets0) : null;
    var bpHeld = expFrozen[traceCurrentKey()] ? (BP.batch === bpBatch0) : null;
    var finDiff = Math.abs((totalRecallLoss() - recallLoss0) - r.ev.lossFinished);
    var upDiff = Math.abs((totalRawRecallLoss34() - rawLoss0) - r.ev.lossUpstream);
    var rel = rawRecallRelease34();
    chunks = 0;
    while(chunks++ < 160){
      pump(30);
      if(RECALL.quar.filter(function(q){ return expFinKeys.indexOf(q.pallet.batchKey) >= 0; }).length === 0
        && !SLOTS.some(function(s){ return s.quar && expFinKeys.indexOf(s.batchKey) >= 0; })) break;
    }
    var backOk = RECALL.quar.filter(function(q){ return expFinKeys.indexOf(q.pallet.batchKey) >= 0; }).length === 0
      && Object.keys(RAWREC34.frozen).length === 0 && rawLotById34(lot).quar === false;
    var wh = window.__whCheck();
    restore();
    return { mode: "two-seg-splice-headlot", lot: lot, seg1: seg1Ev, seg2: seg2Ev,
             finishedBatches: expFinKeys.length, frozenBatches: r.ev.frozenKeys.length, tankQtyAtRecall: Math.round(tankQty0),
             finSetOk: finSetOk, frozenSetOk: frozenSetOk, marked: marked, expMarked: expMarked, markedOk: marked === expMarked,
             tankQuar: tankQuar, tankExcluded: tankExcluded, frozenHeld: frozenHeld, bpHeld: bpHeld,
             lossFinished: Math.round(r.ev.lossFinished * 100) / 100, lossUpstream: Math.round(r.ev.lossUpstream * 100) / 100,
             finDiff: Math.round(finDiff * 100) / 100, upDiff: Math.round(upDiff * 100) / 100,
             released: rel.ok, backOk: backOk, whOk: wh.ok,
             ok: finSetOk && frozenSetOk && marked === expMarked && tankQuar && tankExcluded
                 && frozenHeld !== false && bpHeld !== false && finDiff < 0.01 && upDiff < 0.01
                 && rel.ok && backOk && wh.ok };
  }
};
window.__r44Check = function(){
  var c43 = window.__r43Check();
  var out = {}; Object.keys(c43).forEach(function(k){ out[k] = c43[k]; });
  out.r44 = window.__r44();
  var lr = window.__r44Probe.lightRun(), kr = window.__r44Probe.linkRun(), gr = window.__r44Probe.legendRun(), ar = window.__r44Probe.areaRun();
  out.r44assert = {
    configOk: !!(CONFIG.r44 && CONFIG.r44.light.cleanPanelPos.length === 6 && CONFIG.r44.areas.target.workshop === 10),
    lightOk: lr.ok, linkOk: kr.ok, legendOk: gr.ok, areaOk: ar.ok,
    legendEl: !!document.getElementById("legendPanel44"), linkEl: !!document.getElementById("linkPanel44"), areaEl: !!document.getElementById("areaAudit44"),
    whOk: window.__whCheck().ok
  };
  out.r44assert.ok = out.r44assert.configOk && out.r44assert.lightOk && out.r44assert.linkOk && out.r44assert.legendOk && out.r44assert.areaOk && out.r44assert.legendEl && out.r44assert.whOk;
  return out;
};



