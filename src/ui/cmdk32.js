"use strict";
/* ================= R32 打包轮 · B 项：全局命令面板（CMDK32） =================
 * 索引在每次打开时现场生成（cmdkBuildIndex32），与现有注册同源、零手写清单：
 * 按钮动作 = DOM 全部带 id 的 button（标签读 textContent）；面板区 = 数据抽屉
 * h3 节标题 + 调度台 .sec-label；机位 = #viewSeg 的 data-view 钮；导览站 =
 * TOUR_STOPS；产品 = PRODUCTS；批次号 = TRACE.records（命中直开谱系卡）。
 * 直达语义：按钮 → 先唤回其所在面板/抽屉再 click；面板区 → 开抽屉/唤回面板后
 * 滚动 + 高亮；机位 → goPreset；导览站 → 飞到该站巡游曲线点并出字幕；产品 →
 * 唤回调度台滚动高亮其按钮（点选与否仍由用户决定，与 R26 建议采纳同口径）；
 * 批次 → openTrace。模糊匹配 = 子串优先、子序列兜底打分排序；无结果如实提示。 */
var CMDK32 = { items: [], shown: [], sel: 0, isOpen: false };
function cmdkFlash32(el){
  if(!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.classList.remove("cmdk-flash"); void el.offsetWidth; el.classList.add("cmdk-flash");
  setTimeout(function(){ el.classList.remove("cmdk-flash"); }, 1500);
}
function cmdkEnsureVisible32(el){
  if(!el) return;
  if(el.closest("#drawer") && !$("drawer").classList.contains("open")) openDrawer();
  if(el.closest("#dispatch") && document.body.classList.contains("dispatch-hidden")){ var sb = $("dispatchShowBtn"); if(sb) sb.click(); }
  if(el.closest("#controlBar") && document.body.classList.contains("control-hidden")){ var cb = $("consoleShowBtn"); if(cb) cb.click(); }
}
function cmdkBuildIndex32(){
  var items = [], seenBtn = {};
  document.querySelectorAll("button[id]").forEach(function(b){
    if(b.closest("#cmdk") || b.id === "cmdkBtn") return;
    var t = (b.textContent || "").replace(/\s+/g, " ").trim();
    if(!t || t.length > 42 || seenBtn[b.id]) return;
    seenBtn[b.id] = 1;
    items.push({ kind: "功能", label: t, meta: "按钮 · 点选直达", hay: (t + " " + b.id).toLowerCase(), run: function(){
      cmdkEnsureVisible32(b);
      setTimeout(function(){ b.click(); cmdkFlash32(b); }, 70);
    }});
  });
  document.querySelectorAll("#drawer .drawer-body > h3").forEach(function(h){
    var t = (h.textContent || "").replace(/\s+/g, " ").trim(); if(!t) return;
    items.push({ kind: "数据面", label: t, meta: "数据抽屉 · 滚动直达", hay: t.toLowerCase(), run: function(){ openDrawer(); setTimeout(function(){ cmdkFlash32(h); }, 90); } });
  });
  document.querySelectorAll("#dispatch .sec-label").forEach(function(h){
    var t = (h.textContent || "").replace(/\s+/g, " ").replace(/✕ 隐藏/g, "").trim(); if(!t) return;
    items.push({ kind: "面板区", label: t, meta: "调度台 · 滚动直达", hay: t.toLowerCase(), run: function(){ cmdkEnsureVisible32(h); setTimeout(function(){ cmdkFlash32(h); }, 90); } });
  });
  document.querySelectorAll("#viewSeg button[data-view]").forEach(function(b){
    var name = b.getAttribute("data-view"), t = (b.textContent || "").replace(/\s+/g, " ").trim();
    items.push({ kind: "机位", label: t || name, meta: "镜头直达", hay: ((t || "") + " " + name).toLowerCase(), run: function(){ goPreset(name); } });
  });
  TOUR_STOPS.forEach(function(s, i){
    items.push({ kind: "导览站", label: s.title, meta: "巡游第 " + (i + 1) + " 站", hay: (s.title + " " + s.text.slice(0, 40)).toLowerCase(), run: function(){
      if(tourCurvePos && tourCurveTgt){
        var p = tourCurvePos.getPointAt(s.u), tg = tourCurveTgt.getPointAt(s.u);
        stopTour(); flyTo(p.x, p.y, p.z, tg.x, tg.y, tg.z, 1.55); showTourCaption(s);
      }
    }});
  });
  PRODUCTS.forEach(function(p){
    items.push({ kind: "产品", label: p.name, meta: "调度台产品钮 · 滚动高亮", hay: (p.name + " " + p.id).toLowerCase(), run: function(){
      var host = $("products"); cmdkEnsureVisible32(host);
      setTimeout(function(){
        var btns = host ? host.querySelectorAll("button") : [], hit = null;
        btns.forEach(function(x){ if((x.textContent || "").indexOf(p.name) >= 0) hit = x; });
        cmdkFlash32(hit || host);
      }, 90);
    }});
  });
  TRACE.records.forEach(function(r){
    items.push({ kind: "批次", label: "批次 #" + r.num + " · " + r.productName, meta: "谱系卡直开", hay: ("批次 " + r.num + " " + r.productName + " batch" + r.num).toLowerCase(), run: function(){ openDrawer(); openTrace(r.key); } });
  });
  return items;
}
function cmdkScore32(hay, q){
  if(!q) return 1;
  var idx = hay.indexOf(q);
  if(idx >= 0) return 1000 - idx * 4 - hay.length * 0.1;
  var qi = 0, last = -1, gaps = 0;
  for(var i = 0; i < hay.length && qi < q.length; i++){ if(hay[i] === q[qi]){ if(last >= 0) gaps += i - last - 1; last = i; qi++; } }
  return qi === q.length ? 300 - gaps - hay.length * 0.1 : -1;
}
function cmdkRender32(){
  var list = $("cmdkList"); if(!list) return;
  if(!CMDK32.shown.length){ list.innerHTML = '<div class="cmdk-empty">没有匹配的功能或数据——换个关键词试试（可搜：码垛 / 贷款 / 谱系 / 机位名 / 产品名 / 批次号）。索引与页面功能同源生成，页面上没有的这里也不会有。</div>'; return; }
  list.innerHTML = CMDK32.shown.map(function(it, i){
    return '<button class="cmdk-item' + (i === CMDK32.sel ? " sel" : "") + '" data-cmdk="' + i + '"><span class="ck">' + it.kind + '</span><span>' + it.label + '</span><span class="cm">' + it.meta + '</span></button>';
  }).join("");
  list.querySelectorAll("[data-cmdk]").forEach(function(b){
    b.addEventListener("click", function(){ cmdkPick32(parseInt(b.getAttribute("data-cmdk"), 10)); });
  });
}
function cmdkQuery32(){
  var q = ($("cmdkInput").value || "").replace(/\s+/g, " ").trim().toLowerCase();
  var scored = [];
  CMDK32.items.forEach(function(it){ var s = cmdkScore32(it.hay, q); if(s >= 0) scored.push({ it: it, s: s }); });
  scored.sort(function(a, b){ return b.s - a.s; });
  CMDK32.shown = scored.slice(0, CONFIG.r32.cmdkMax).map(function(x){ return x.it; });
  CMDK32.sel = 0;
  cmdkRender32();
}
function cmdkOpen32(){
  CMDK32.items = cmdkBuildIndex32();
  CMDK32.isOpen = true;
  $("cmdk").classList.add("open");
  var inp = $("cmdkInput"); inp.value = "";
  cmdkQuery32();
  setTimeout(function(){ inp.focus(); }, 30);
}
function cmdkClose32(){ CMDK32.isOpen = false; $("cmdk").classList.remove("open"); }
function cmdkPick32(i){
  var it = CMDK32.shown[i]; if(!it) return;
  cmdkClose32();
  it.run();
}
(function bindCmdk32(){
  var b = $("cmdkBtn"); if(b) b.addEventListener("click", cmdkOpen32);
  var bg = $("cmdkBg"); if(bg) bg.addEventListener("click", cmdkClose32);
  var inp = $("cmdkInput");
  if(inp) inp.addEventListener("input", cmdkQuery32);
  document.addEventListener("keydown", function(e){
    if((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")){ e.preventDefault(); CMDK32.isOpen ? cmdkClose32() : cmdkOpen32(); return; }
    if(!CMDK32.isOpen) return;
    if(e.key === "Escape"){ cmdkClose32(); }
    else if(e.key === "ArrowDown"){ e.preventDefault(); CMDK32.sel = Math.min(CMDK32.shown.length - 1, CMDK32.sel + 1); cmdkRender32(); }
    else if(e.key === "ArrowUp"){ e.preventDefault(); CMDK32.sel = Math.max(0, CMDK32.sel - 1); cmdkRender32(); }
    else if(e.key === "Enter"){ e.preventDefault(); cmdkPick32(CMDK32.sel); }
  });
})();
window.__cmdk32 = function(){ return { indexed: CMDK32.items.length, isOpen: CMDK32.isOpen, byKind: CMDK32.items.reduce(function(a, it){ a[it.kind] = (a[it.kind] || 0) + 1; return a; }, {}) }; };
(function bindR30(){
  var seg = $("reviewSeg");
  if(seg) seg.querySelectorAll("[data-review]").forEach(function(b){ b.addEventListener("click", function(){ REVIEW30.range = b.getAttribute("data-review"); seg.querySelectorAll("[data-review]").forEach(function(x){ x.classList.toggle("on", x === b); }); }); });
  var g = $("reviewGenBtn"); if(g) g.addEventListener("click", reviewGenerate);
  var dl2 = $("reviewDlBtn"); if(dl2) dl2.addEventListener("click", reviewDownload);
  var hb = $("taskHideBtn"); if(hb) hb.addEventListener("click", function(){ TASKS30.hidden = true; __tasksSig30 = ""; renderTasks30(); log("新手任务链已隐藏（进度保留）。想再打开：数据抽屉设置区的「新手任务链」开关。"); });
  var tb = $("taskToggleBtn"); if(tb) tb.addEventListener("click", function(){ TASKS30.hidden = !TASKS30.hidden; __tasksSig30 = ""; renderTasks30(); });
})();

