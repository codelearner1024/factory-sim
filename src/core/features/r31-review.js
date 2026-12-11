"use strict";
/* ================= R31 · 复盘环比（REVIEW31）+ 唤回钮可达性 =================
 * __r31()：最近一次复盘的上一周期汇算（prev）+ 配置。
 * __r31Probe.momRun()：连归三天后生成当日 / 近 7 天复盘，逐项独立重算上一
 *   周期（当日 = 最近 1 个归档日；近 7 天 = 第 8–14 个归档日窗）验差 <¥0.011，
 *   且全文带「环比」行；归档不足两周期时 prev 须为 null 且文中如实标注。
 * __r31Check() = R30 全家桶 + r31 读数。唤回钮为纯 CSS 显隐、无读数口，
 *   由审计 unreachable_controls 与探针实点（隐藏面板 → 唤回钮可见可点 → 面板回来）验。 */
window.__r31 = function(){
  var ld = REVIEW30.lastData;
  return { prev: ld ? (ld.prev ? { days: ld.prev.days, finished: ld.prev.finished, profit: Math.round(ld.prev.profit * 100) / 100, cashFlow: Math.round(ld.prev.cashFlow * 100) / 100, fine: Math.round(ld.prev.fine * 100) / 100, carbonKg: Math.round(ld.prev.carbonKg * 100) / 100 } : null) : null,
           range: ld ? ld.range : null,
           tour: { stops: TOUR_STOPS.length, expected: CONFIG.r31.tourStops, us: (window.__tourStopUs || []).slice(), titles: TOUR_STOPS.map(function(s){ return s.title; }) },
           mobile: { perfTier: window.__perfTier || null, mobileLow: CONFIG.perf.mobileLow, touchMinPx: CONFIG.r31.touchMinPx },
           cfg: CONFIG.r31 };
};
window.__r31Probe = {
  momRun: function(){
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    for(var k = 0; k < 3; k++){ for(var j = 0; j < 4; j++) window.__pumpSim(120); archiveDay(); }
    var out = { archivedDays: DAYREP.history.filter(function(h){ return !!h.data; }).length };
    [["today", 1, 0], ["d7", CONFIG.r30.reviewDays7, CONFIG.r30.reviewDays7]].forEach(function(spec){
      var rk = spec[0], want = spec[1], skip = spec[2];
      REVIEW30.range = rk;
      var r = reviewGenerate();
      var es = DAYREP.history.filter(function(h){ return !!h.data; }).slice(skip, skip + want);
      var s = { finished: 0, profit: 0, cashFlow: 0, fine: 0, carbonKg: 0 };
      es.forEach(function(h){ s.finished += h.data.finished || 0; s.profit += h.data.profit || 0; s.cashFlow += h.data.cashFlow || 0; s.fine += h.data.fine || 0; s.carbonKg += h.data.carbonKg || 0; });
      var diffs = {};
      if(r.prev){ Object.keys(s).forEach(function(k2){ diffs[k2] = Math.abs(r.prev[k2] - s[k2]); }); }
      out[rk] = { prevDays: r.prev ? r.prev.days : 0, expectPrevDays: es.length, diffs: diffs,
                  momLine: r.text.indexOf("环比") >= 0,
                  prevNullOk: es.length === 0 ? (r.prev === null && r.text.indexOf("尚无上一周期归档可比") >= 0) : true };
    });
    out.ok = ["today", "d7"].every(function(rk){ var o = out[rk]; return o.momLine && o.prevNullOk && o.prevDays === o.expectPrevDays && Object.keys(o.diffs).every(function(k2){ return o.diffs[k2] < 0.011; }); });
    return out;
  },
  /* R31 A 项断言：扫全部样式表——≤900px 媒体块内关键可点选择器须声明
   * min-height ≥ CONFIG.r31.touchMinPx；贴底选择器（.control-bar/.show-stack/
   * .hint-chip/.info-card/.tour-cap）定位须引用 var(--bottom-lift)；
   * .panel-show 须为 display 硬切换（默认 none、激活 inline-flex）。
   * 与 R11/R17 的 CSS 安全区断言同族，口径 = 源码规则而非某一视口的渲染态。 */
  cssRun: function(){
    var minPx = CONFIG.r31.touchMinPx, mediaCss = "", allCss = "";
    function walk(rules, inMobile){
      for(var i = 0; i < rules.length; i++){
        var r = rules[i];
        if(r.type === 4){ if(/max-width:\s*900px/.test(r.conditionText || "")) walk(r.cssRules, true); }
        else if(r.styleSheet){ try { walk(r.styleSheet.cssRules, inMobile); } catch(e){} }
        else if(r.selectorText){ allCss += r.cssText + "\n"; if(inMobile) mediaCss += r.cssText + "\n"; }
      }
    }
    for(var s = 0; s < document.styleSheets.length; s++){ try { walk(document.styleSheets[s].cssRules, false); } catch(e){} }
    function mediaHas(sel, propRe){
      var esc = sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      var m = mediaCss.match(new RegExp(esc + "\\s*\\{[^}]*\\}", "g")) || [];
      return m.some(function(b){ return propRe.test(b); });
    }
    var mh = new RegExp("min-height:\\s*" + minPx + "px");
    var checks = {
      btnMinH: mediaHas(".btn", mh),
      hbtnMinH: mediaHas(".hbtn", mh),
      segMinH: mediaHas(".seg button", mh),
      prodMinH: mediaHas(".prod", mh),
      dispatchHideMinH: mediaHas(".dispatch-hide", mh),
      rangeH: mediaHas("input[type=range]", /height:\s*32px/),
      panelShowNone: /\.panel-show\{[^}]*display:\s*none/.test(allCss),
      panelShowFlex: /body\.dispatch-hidden \.panel-show\.dispatch-show\{[^}]*display:\s*inline-flex/.test(allCss) && /body\.control-hidden \.panel-show\.console-show\{[^}]*display:\s*inline-flex/.test(allCss),
      bottomLift: [".control-bar", ".show-stack", ".hint-chip", ".info-card", ".tour-cap"].every(function(sel){
        var esc = sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        var m = allCss.match(new RegExp(esc + "\\{[^}]*\\}", "g")) || [];
        return m.some(function(b){ return /var\(--bottom-lift\)/.test(b); });
      }),
      dispatchCap: mediaHas(".dispatch", new RegExp("max-height:\\s*" + CONFIG.r31.dispatchMaxVh + "vh")),
      controlCap: mediaHas(".control-bar", new RegExp("max-height:\\s*" + CONFIG.r31.controlMaxVh + "vh"))
    };
    checks.ok = Object.keys(checks).every(function(k){ return checks[k] === true; });
    return checks;
  },
  /* R31 B 项断言：站数 = CONFIG.r31.tourStops、wp 恰为 1..N 连续、弧长对齐后
   * u 严格递增（讲解与停留同步的几何前提）、每站标题/解说非空且 dwell ≥3、
   * 过时表述扫描（写死线数/货位数/车数）零命中。 */
  tourRun: function(){
    var stale = ["三线包装下线峰值", "3 排 3 层", "两台车", "高于三线", "四线满产", "第 4 条灌装线", "新建第 4 条"];   /* R36：双线定版后四线口径列入过时词 */
    var out = { stops: TOUR_STOPS.length, expected: CONFIG.r31.tourStops,
      wpSeq: TOUR_STOPS.map(function(s){ return s.wp; }),
      titles: TOUR_STOPS.map(function(s){ return s.title; }),
      us: (window.__tourStopUs || []).slice(),
      staleHits: [] };
    TOUR_STOPS.forEach(function(s){ stale.forEach(function(w){ if((s.text || "").indexOf(w) >= 0) out.staleHits.push(s.title + ":" + w); }); });
    out.wpOk = out.wpSeq.every(function(w, i){ return w === i + 1; });
    out.uMono = out.us.length === out.stops && out.us.every(function(u, i){ return i === 0 ? u > 0 : u > out.us[i - 1]; });
    out.textOk = TOUR_STOPS.every(function(s){ return s.title && s.text && s.text.length >= 40 && s.dwell >= 3; });
    out.newStops = ["码垛与物流枢纽", "扩容与投资", "经营驾驶舱"].every(function(t){ return out.titles.indexOf(t) >= 0; });
    out.ok = !!(out.stops === out.expected && out.wpOk && out.uMono && out.textOk && out.newStops && !out.staleHits.length);
    return out;
  }
};
window.__r31Check = function(){
  var c30 = window.__r30Check();
  var out = {}; Object.keys(c30).forEach(function(k){ out[k] = c30[k]; });
  out.r31 = window.__r31();
  return out;
};

