"use strict";
/* ================= R98 · 分区导航（ui 层）：总览区标签 + 状态浮标 + 返回总览 =================
 * 用户判 R97「还没有原先的好」：总览空壳之外，还没有「点哪进哪、怎么回来」的路。
 * 本模块只做 DOM 覆盖层（零 DrawCall）：总览时每区一枚标签（区名 + 真实状态色点，
 * 状态直读 stationStatus/lineStatus/WH/D.truck，经 D.zone97.zoneStatus98 汇算），
 * 点标签相机飞行进区（既有 flyTo/goPreset，LOD 交叉淡化在 render 层）；区内显示
 * 「返回总览」按钮（热区 ≥44px）+ Esc。标签每帧投影跟随相机；拖拽旋转时不抢事件
 * （标签本身是按钮，空白处 pointer-events:none）。状态挂 D.zone98Nav，不加闭包全局。 */
D.zone98Nav = (function(){
  /* 标签锚点 = 区中心上空（世界坐标）；外围取光伏/停车带可见点，不用分类中心（在画外） */
  var ANCHORS = {
    exterior:[-150,10,-38], utilities:[-16,26,-54], dock:[38,10,48], raw:[-88,21,0],
    blending:[-48,12,2], sterilize:[-14,21,-8], filling:[18,11,2],
    packaging:[58,19,0], warehouse:[106,13,0]
  };
  var st = { built:false, labels:{}, back:null, wrap:null, frame:0, lastMode:"", clicks:0, esc:0 };
  function build(){
    if(st.built || !document.body) return;
    st.built = true;
    var wrap = document.createElement("div");
    wrap.className = "zone-labels98"; wrap.id = "zoneLabels98";
    document.body.appendChild(wrap); st.wrap = wrap;
    D.zone97.zones.forEach(function(z){
      var b = document.createElement("button");
      b.type = "button"; b.className = "zone-label98"; b.dataset.zone98 = z.id;
      b.setAttribute("aria-label", "进入" + z.label);
      b.innerHTML = '<span class="zone-dot98"></span><span>' + z.label + "</span>";
      b.addEventListener("click", function(){ st.clicks++; D.zone97.goZone98(z.id); });
      wrap.appendChild(b);
      st.labels[z.id] = { el:b, dot:b.querySelector(".zone-dot98"), zone:z };
    });
    var back = document.createElement("button");
    back.type = "button"; back.id = "zoneBack98"; back.className = "zone-back98 glass";
    back.textContent = "⌂ 返回总览";
    back.setAttribute("aria-label", "返回全厂总览");
    back.addEventListener("click", function(){ st.clicks++; D.zone97.goOverview98(); });
    document.body.appendChild(back); st.back = back;
    document.addEventListener("keydown", function(e){
      if(e.key !== "Escape" && e.key !== "Esc") return;
      var tag = (e.target && e.target.tagName) || "";
      if(tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if(D.zone97.mode98().mode === "zone"){ st.esc++; D.zone97.goOverview98(); }
    });
  }
  var v = null;
  function tick(){
    requestAnimationFrame(tick);
    if(typeof scene === "undefined" || !scene || !camera || !renderer) return;
    if(!st.built) build();
    if(!v) v = new THREE.Vector3();
    st.frame++;
    var m = D.zone97.mode98();
    var modeKey = m.mode + "|" + (m.zone || "");
    if(modeKey !== st.lastMode){
      st.lastMode = modeKey;
      st.wrap.classList.toggle("show", m.mode === "overview");
      st.back.classList.toggle("show", m.mode === "zone");
      if(m.mode === "zone"){
        var z = D.zone97.zones.filter(function(q){ return q.id === m.zone; })[0];
        st.back.textContent = "⌂ 返回总览" + (z ? " · " + z.label : "");
      }
    }
    if(m.mode !== "overview") return;
    var w = window.innerWidth, h = window.innerHeight;
    Object.keys(st.labels).forEach(function(id){
      var L = st.labels[id], a = ANCHORS[id];
      v.set(a[0], a[1], a[2]).project(camera);
      var behind = v.z > 1 || v.z < -1;
      var x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      var off = behind || y < 40 || y > h + 40;
      x = Math.max(58, Math.min(w - 58, x));   /* 竖屏总览厂房横向出画：标签钳回屏内保可点，锚点竖线仍指大致方位 */
      L.el.style.display = off ? "none" : "";
      if(!off) L.el.style.transform = "translate(-50%,-100%) translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
      if(st.frame % 20 === 1){   /* 状态点节流刷新（直读模拟状态，非装饰色） */
        var key = D.zone97.zoneStatus98(id);
        var c = (typeof STATUS_COLORS !== "undefined" && STATUS_COLORS[key]) || "#8b9a92";
        if(L.key !== key){ L.key = key; L.dot.style.background = c; L.el.dataset.status98 = key; }
      }
    });
  }
  requestAnimationFrame(tick);
  window.__r98Nav = function(){
    return { built:st.built, clicks:st.clicks, esc:st.esc, mode:D.zone97.mode98(),
      labels:Object.keys(st.labels).map(function(id){
        var L = st.labels[id], r = L.el.getBoundingClientRect();
        return { zone:id, label:L.zone.label, status:L.key || null,
          shown:st.wrap.classList.contains("show") && L.el.style.display !== "none" && r.width > 0,
          x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height) };
      }),
      back:st.back ? (function(){ var r = st.back.getBoundingClientRect();
        return { shown:st.back.classList.contains("show"), w:Math.round(r.width), h:Math.round(r.height),
                 x:Math.round(r.x), y:Math.round(r.y), text:st.back.textContent }; })() : null };
  };
  return { state:st };
})();
