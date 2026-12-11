"use strict";
/* ================= R60 · KPI 趋势可视化 =================
 * 五条序列全部取既有日粒度台账、按已落账生产日成线（只画已归档日，不含
 * 未归档的当日）：日产量/日迟交罚金 = DAYREP.history 归档 data（与 R23
 * 经营趋势、R30 复盘同源）；日单瓶成本 = UC55.hist 当日条 cats.total ÷
 * good（R55 口径，与单瓶成本节同源）；日均 OEE = OEE52.hist 当日条双线
 * 计数先汇算分子分母、再 oee52Rates 现算（R52 口径，不平均日率）；日净
 * 碳排 = 归档 data.carbonKg（R47 起净外购口径：扣光伏自用抵减后计碳，
 * 与 ESG 三行对账同源）。三本 hist 在 archiveDay 同点同序落账，按
 * DAYREP.history 的归档序位（下标）对齐；某本日账在该序位缺失（旧档）
 * 时该点为 null、成线时略过并在图题标注缺数天数——不补零、不编造。
 * 窗口三档见 CONFIG.r60.windows（复盘既有窗口口径）。绘制为 DOM 层轻量
 * SVG（不引新库、不占 DrawCall）；悬停（<title>）/点按数据点出读数。
 * 本节纯只读零副作用；按 R59 懒渲染口径接入（renderKpis 懒构建门内同
 * 节奏刷新，CONFIG.r59.lazySections59 已登记 trend60）。
 * 计时：无独立计时（读数时对既有日账的纯派生，时间基准总表第 58 项）。 */
var TREND60 = { win: "d7" };
var TREND60_DEFS = {
  finished: { label: "日产量", color: "#2fbf8f", axis: "纵轴：瓶 / 日", fmt: function(v){ return fmt(v) + " 瓶"; } },
  fine:     { label: "日迟交罚金", color: "#f87171", axis: "纵轴：¥ / 日", fmt: function(v){ return fmtMoney(v); } },
  unitCost: { label: "日单瓶成本", color: "#fbbf24", axis: "纵轴：¥ / 瓶（R55 口径）", fmt: function(v){ return "¥" + v.toFixed(4) + "/瓶"; } },
  oee:      { label: "日均 OEE", color: "#60a5fa", axis: "纵轴：%（R52 口径 · 双线计数汇算）", fmt: function(v){ return v.toFixed(1) + "%"; } },
  carbon:   { label: "日净碳排", color: "#fb923c", axis: "纵轴：kg CO₂ / 日（净外购口径 · 扣光伏自用）", fmt: function(v){ return fmt(Math.round(v)) + " kg CO₂"; } }
};
function trend60Days(){
  var out = [];
  for(var i = DAYREP.history.length - 1; i >= 0; i--){
    var h = DAYREP.history[i];
    if(!h || !h.data) continue;
    var oeeDay = null, ucDay = null;
    var oh = (typeof OEE52 !== "undefined" && OEE52.hist) ? OEE52.hist[i] : null;
    if(oh && oh.lines && oh.lines.length){
      var sum = oee52Blank();
      oh.lines.forEach(function(r){ if(r) Object.keys(sum).forEach(function(k){ sum[k] += r[k] || 0; }); });
      var rt = oee52Rates(sum);
      oeeDay = rt.oee == null ? null : Math.round(rt.oee * 1000) / 10;
    }
    var uh = (typeof UC55 !== "undefined" && UC55.hist) ? UC55.hist[i] : null;
    if(uh && uh.cats && uh.good > 0) ucDay = Math.round((uh.cats.total / uh.good) * 10000) / 10000;
    out.push({ seq: out.length + 1, at: h.at, finished: h.data.finished, fine: h.data.fine,
               carbon: h.data.carbonKg, oee: oeeDay, unitCost: ucDay });
  }
  return out;
}
function trend60WinDef(){
  var w = CONFIG.r60.windows.filter(function(x){ return x.key === TREND60.win; })[0];
  return w || CONFIG.r60.windows[0];
}
function trend60Series(key){
  var days = trend60Days(), wd = trend60WinDef().days;
  var sel = wd > 0 ? days.slice(-wd) : days;
  var pts = [], missing = 0;
  sel.forEach(function(d){
    var v = d[key];
    if(v == null || !isFinite(v)){ missing++; return; }
    pts.push({ seq: d.seq, at: d.at, value: v });
  });
  return { key: key, win: TREND60.win, days: sel.length, archivedDays: days.length, points: pts, missing: missing };
}
function trend60All(){
  var o = {};
  CONFIG.r60.series.forEach(function(k){ o[k] = trend60Series(k); });
  return o;
}
var __trend60Sig = "";
function renderTrend60(){
  var box = document.getElementById("trend60Charts"); if(!box) return;
  var all = trend60All();
  var sig = TREND60.win + "|" + CONFIG.r60.series.map(function(k){
    var s = all[k];
    return k + ":" + s.days + ":" + s.points.length + ":" + (s.points.length ? s.points[s.points.length - 1].value : "-");
  }).join("|");
  if(sig === __trend60Sig) return; __trend60Sig = sig;
  document.querySelectorAll("#trend60Seg button").forEach(function(b){ b.classList.toggle("on", b.dataset.t60win === TREND60.win); });
  var days = trend60Days();
  if(!days.length){
    box.innerHTML = '<p class="hint" style="margin:8px 2px 0">尚无已落账日——点「新的一天」归档日报后出图（样本天数 = 已落账日数，不补零、不编造）。</p>';
    return;
  }
  var W = CONFIG.r60.chartW, H = CONFIG.r60.chartH, padL = 8, padR = 8, padT = 15, padB = 5;
  box.innerHTML = CONFIG.r60.series.map(function(key){
    var def = TREND60_DEFS[key], s = all[key], pts = s.points;
    var head = '<div class="t60ttl"><span style="color:' + def.color + '">' + def.label + '</span><span>' + def.axis + ' · 窗口内已落账 ' + s.days + ' 天' + (s.missing ? '（其中 ' + s.missing + ' 天该项台账缺失、点已略过）' : '') + '</span></div>';
    if(!pts.length) return '<div class="t60chart">' + head + '<p class="hint" style="margin:2px">窗口内该序列暂无数据点。</p></div>';
    var vals = pts.map(function(p){ return p.value; });
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
    if(key !== "oee") min = Math.min(min, 0);
    if(max <= min) max = min + 1;
    var coords = pts.map(function(p, i){
      var x = pts.length === 1 ? W / 2 : padL + (W - padL - padR) * (i / (pts.length - 1));
      var y = padT + (H - padT - padB) * (1 - (p.value - min) / (max - min));
      return [x, y, p];
    });
    var dstr = coords.map(function(c, i){ return (i === 0 ? "M" : "L") + c[0].toFixed(1) + "," + c[1].toFixed(1); }).join(" ");
    var circles = coords.map(function(c){
      return '<circle cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="4" fill="' + def.color + '" data-t60="' + key + '" data-seq="' + c[2].seq + '" data-val="' + c[2].value + '"><title>第 ' + c[2].seq + ' 个落账日 · ' + def.label + ' ' + def.fmt(c[2].value) + '</title></circle>';
    }).join("");
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + def.label + '趋势图">'
      + '<text x="' + padL + '" y="10" font-size="10" fill="currentColor" opacity="0.55">峰值 ' + def.fmt(max) + '</text>'
      + '<text x="' + padL + '" y="' + (H - 1) + '" font-size="10" fill="currentColor" opacity="0.55">低值 ' + def.fmt(min) + '</text>'
      + '<path d="' + dstr + '" fill="none" stroke="' + def.color + '" stroke-width="2.2" stroke-linejoin="round"/>' + circles + '</svg>';
    return '<div class="t60chart">' + head + svg + '</div>';
  }).join("");
}
document.querySelectorAll("#trend60Seg button").forEach(function(b){
  b.addEventListener("click", function(){ TREND60.win = b.dataset.t60win; __trend60Sig = ""; renderTrend60(); });
});
document.addEventListener("click", function(ev){
  var t = ev.target;
  if(t && t.dataset && t.dataset.t60){
    var def = TREND60_DEFS[t.dataset.t60], ro = document.getElementById("trend60Readout");
    if(ro && def) ro.textContent = "第 " + t.dataset.seq + " 个落账日 · " + def.label + "：" + def.fmt(parseFloat(t.dataset.val)) + "（与源日台账同值 · 本节只读）";
  }
});
function trend60Fp(){
  return [Math.round(S.simMin), S.finished, Math.round(totalProfit() * 100) / 100,
          DAYREP.history.length, OEE52.hist.length, UC55.hist.length].join("|");
}
window.__r60 = function(){
  var days = trend60Days(), all = trend60All(), counts = {};
  CONFIG.r60.series.forEach(function(k){ counts[k] = { days: all[k].days, points: all[k].points.length, missing: all[k].missing }; });
  return { cfg: CONFIG.r60, win: TREND60.win, archivedDays: days.length, counts: counts, days: days, series: all };
};
window.__r60Probe = {
  /* A 项探针：① 两条序列（产量 + 净碳排，外加 OEE/单瓶成本）各抽 3 点与源
   * 日台账独立重算（探针内自遍历 DAYREP/OEE52/UC55 原始 hist、不走
   * trend60Series）差 = 0；② 窗口三档切换后点数与窗口内已落账日数一致；
   * ③ 懒渲染口径：激活后 DOM 点数与纯函数（急切版等价口径）逐项一致；
   * ④ PERF59 打点复测在册（冷启动口径不回退的页内证据）；⑤ 只读零副作用。
   * 样本不足时先真实泵送 + archiveDay 落账攒日（与 momRun 同法）。 */
  trendRun60: function(){
    function dataDays(){ return DAYREP.history.filter(function(h){ return !!h.data; }).length; }
    var archived0 = dataDays(), guard = 0;
    if(archived0 < 3 && typeof window.__pumpSim === "function"){
      if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
      var keepSpeed = S.speed; S.speed = 4;
      while(dataDays() < 3 && guard++ < 40){
        var m0 = S.simMin, g2 = 0;
        while(S.simMin - m0 < 420 && g2++ < 60) window.__pumpSim(120);
        archiveDay();
      }
      S.speed = keepSpeed;
    }
    var fpA = trend60Fp();
    /* 独立重算（正序，原始 hist 直读） */
    var ind = { finished: [], fine: [], carbon: [], oee: [], unitCost: [] };
    for(var i = DAYREP.history.length - 1; i >= 0; i--){
      var h = DAYREP.history[i]; if(!h || !h.data) continue;
      ind.finished.push(h.data.finished); ind.fine.push(h.data.fine); ind.carbon.push(h.data.carbonKg);
      var oh = OEE52.hist[i], ov = null;
      if(oh && oh.lines && oh.lines.length){
        var sm = { plan: 0, fault: 0, maint: 0, co: 0, outage: 0, theo: 0, act: 0, good: 0 };
        oh.lines.forEach(function(r){ if(r) Object.keys(sm).forEach(function(k){ sm[k] += r[k] || 0; }); });
        var rr = oee52Rates(sm); ov = rr.oee == null ? null : Math.round(rr.oee * 1000) / 10;
      }
      ind.oee.push(ov);
      var uh = UC55.hist[i];
      ind.unitCost.push(uh && uh.cats && uh.good > 0 ? Math.round((uh.cats.total / uh.good) * 10000) / 10000 : null);
    }
    var keepWin = TREND60.win; TREND60.win = "all";
    var sampled = {}, maxDiff = 0;
    ["finished", "carbon", "oee", "unitCost"].forEach(function(key){
      var s = trend60Series(key);
      var bySeq = {}; s.points.forEach(function(p){ bySeq[p.seq] = p.value; });
      var idxs = [0, Math.floor(ind[key].length / 2), ind[key].length - 1].filter(function(x, j, a){ return x >= 0 && a.indexOf(x) === j; });
      var diffs = idxs.map(function(ix){
        var iv = ind[key][ix], sv = bySeq[ix + 1];
        if(iv == null || sv == null) return (iv == null && sv == null) ? 0 : 999;
        var d = Math.abs(iv - sv); if(d > maxDiff) maxDiff = d; return Math.round(d * 10000) / 10000;
      });
      sampled[key] = { idxs: idxs, diffs: diffs };
    });
    /* 窗口点数 */
    var winCounts = {};
    CONFIG.r60.windows.forEach(function(w){
      TREND60.win = w.key;
      var sf = trend60Series("finished");
      winCounts[w.key] = { points: sf.points.length, days: sf.days, expect: w.days > 0 ? Math.min(w.days, sf.archivedDays) : sf.archivedDays };
    });
    TREND60.win = keepWin;
    /* 懒渲染一致性：纯函数点数 vs 激活后 DOM 点数 */
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe60");
    __trend60Sig = ""; renderTrend60();
    var expectPts = CONFIG.r60.series.reduce(function(a, k){ return a + trend60Series(k).points.length; }, 0);
    var domPts = document.querySelectorAll("#trend60Charts circle").length;
    var perf = window.__r59().boot;
    var pure = trend60Fp() === fpA;
    var winOk = Object.keys(winCounts).every(function(k){ return winCounts[k].points === winCounts[k].expect && winCounts[k].days === winCounts[k].expect; });
    return { archivedBefore: archived0, archivedDays: dataDays(), sampled: sampled, maxDiff: maxDiff,
             winCounts: winCounts, winOk: winOk,
             lazy: { wasActive: wasActive, active: LAZY59.active, domPoints: domPts, expectPoints: expectPts, match: domPts === expectPts },
             perf59: perf, perfOk: perf.tInteractive !== null && perf.sceneMs !== null && perf.tEvalEnd !== null,
             pure: pure,
             ok: dataDays() >= 3 && maxDiff === 0 && winOk && domPts === expectPts && expectPts > 0 && pure && perf.tInteractive !== null };
  }
};
window.__r60Check = function(){
  var c59 = window.__r59Check();
  var out = {}; Object.keys(c59).forEach(function(k){ out[k] = c59[k]; });
  var r60 = window.__r60();
  out.r60 = r60;
  out.r60assert = {
    configOk: !!(CONFIG.r60 && CONFIG.r60.windows.length === 3 && CONFIG.r60.series.length === 5 && CONFIG.r60.windows[2].days === 0),
    panelOk: !!document.getElementById("trend60Charts") && !!document.getElementById("trend60Seg") && !!document.getElementById("trend60Readout"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("trend60") >= 0,
    defsOk: CONFIG.r60.series.every(function(k){ return !!TREND60_DEFS[k]; }),
    daysOk: r60.archivedDays === DAYREP.history.filter(function(h){ return !!h.data; }).length,
    whOk: window.__whCheck().ok
  };
  out.r60assert.ok = out.r60assert.configOk && out.r60assert.panelOk && out.r60assert.lazyListedOk && out.r60assert.defsOk && out.r60assert.daysOk && out.r60assert.whOk;
  return out;
};

