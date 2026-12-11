"use strict";
/* ================= [M1] R88 · 单位产品强度（汇算 / 渲染 / 读数口 / 探针 / 断言） =================
 * 本体口径见 CONFIG.r88 头注：int88Agg 读数时对 DAYREP.history 归档日表
 * 纯派生——主窗 = 最近 days 个已归档日、对照窗 = 紧邻其前的同长窗口，
 * 四项分子（netGridKwh / steamKg / carbonKg / waterM3）与分母（finished）
 * 全取 archiveDayData 既有落账字段，不新造计量、无新状态、无新存档
 * 字段。窗口成品为 0 时强度恒 null（渲染显「无产量样本」），任何路径
 * 不产生 NaN / Infinity。 */
var INT88 = { win: "d7" };
var INT88_METRICS = [
  { key: "power",  field: "netGridKwh", label: "电耗强度", unit: "kWh/千瓶",   dec: 2, cell: "int88Power" },
  { key: "steam",  field: "steamKg",    label: "蒸汽强度", unit: "kg/千瓶",    dec: 2, cell: "int88Steam" },
  { key: "carbon", field: "carbonKg",   label: "碳排强度", unit: "kg CO₂/千瓶", dec: 2, cell: "int88Carbon" },
  { key: "water",  field: "waterM3",    label: "水耗强度", unit: "m³/千瓶",    dec: 3, cell: "int88Water" }
];
function int88R3(x){ return Math.round((+x || 0) * 1000) / 1000; }
function int88R4(x){ return Math.round((+x || 0) * 10000) / 10000; }
function int88WinDef(key){ return CONFIG.r88.windows.filter(function(w){ return w.key === key; })[0] || CONFIG.r88.windows[0]; }
function int88SumRows(rows){
  var out = { days: rows.length, finished: 0, metrics: {} };
  out.finished = int88R3(rows.reduce(function(a, h){ return a + (((h.data || {}).finished) || 0); }, 0));
  INT88_METRICS.forEach(function(m){
    var num = 0, den = 0, cov = 0;
    rows.forEach(function(h){
      var d = h.data || {};
      if(d[m.field] != null){ num += d[m.field]; den += d.finished || 0; cov++; }
    });
    num = int88R3(num); den = int88R3(den);
    out.metrics[m.key] = { num: num, den: den, covDays: cov,
      intensity: den > 0 ? int88R4(num / den * CONFIG.r88.perBottles) : null };
  });
  return out;
}
function int88Agg(winKey){
  var wdef = int88WinDef(winKey || INT88.win);
  var es = DAYREP.history.filter(function(h){ return !!h.data; });
  var main = int88SumRows(es.slice(0, wdef.days));
  var prev = int88SumRows(es.slice(wdef.days, wdef.days * 2));
  var change = {};
  INT88_METRICS.forEach(function(m){
    var cur = main.metrics[m.key].intensity, old = prev.metrics[m.key].intensity;
    change[m.key] = (cur != null && old != null && old !== 0) ? int88R4((cur - old) / Math.abs(old) * 100) : null;
  });
  return { win: wdef.key, label: wdef.label, days: wdef.days, archDays: es.length, main: main, prev: prev, change: change };
}
function int88Fp(){
  var es = DAYREP.history.filter(function(h){ return !!h.data; });
  var finSum = es.reduce(function(a, h){ return a + ((h.data.finished) || 0); }, 0);
  return ho82Fp() + "|" + es.length + "|" + int88R3(finSum) + "|" + INT88.win;
}
var __int88Sig = "";
function renderInt88(){
  var meta = document.getElementById("int88Meta"); if(!meta) return;
  document.querySelectorAll("#int88Seg button").forEach(function(b){ b.classList.toggle("on", b.dataset.i88win === INT88.win); });
  var a = int88Agg();
  var sig = [a.win, a.archDays, a.main.finished, a.main.metrics.power.num, a.main.metrics.steam.num, a.main.metrics.carbon.num, a.main.metrics.water.num, a.prev.finished].join("|");
  if(sig === __int88Sig) return; __int88Sig = sig;
  function fmtN(x){ return Math.round(x).toLocaleString("en-US"); }
  meta.textContent = "窗口 " + a.label + "（已归档生产日 · 不含当日未归档段）· 已归档共 " + a.archDays + " 天：主窗 " + a.main.days + " / " + a.days + " 天 · 对照窗 " + a.prev.days + " / " + a.days + " 天（紧邻主窗之前、同长不重叠）\n"
    + "主窗成品 " + fmtN(a.main.finished) + " 瓶 · 分子：净购电 " + fmtN(a.main.metrics.power.num) + " kWh · 蒸汽 " + fmtN(a.main.metrics.steam.num) + " kg · 净碳排 " + fmtN(a.main.metrics.carbon.num) + " kg · 总用水 " + a.main.metrics.water.num.toFixed(1) + " m³\n"
    + "对照窗成品 " + fmtN(a.prev.finished) + " 瓶 · 分子：净购电 " + fmtN(a.prev.metrics.power.num) + " kWh · 蒸汽 " + fmtN(a.prev.metrics.steam.num) + " kg · 净碳排 " + fmtN(a.prev.metrics.carbon.num) + " kg · 总用水 " + a.prev.metrics.water.num.toFixed(1) + " m³\n"
    + "强度 = 分子 ÷ 同窗成品 × 1,000（每千瓶）· 只做全厂总体口径、不分产品分摊";
  INT88_METRICS.forEach(function(m){
    var el = document.getElementById(m.cell); if(!el) return;
    var cur = a.main.metrics[m.key], old = a.prev.metrics[m.key], chg = a.change[m.key];
    var cov = cur.covDays < a.main.days ? "（分子覆盖 " + cur.covDays + " / " + a.main.days + " 天 · 缺字段日分子分母同剔除）" : "";
    if(cur.intensity == null){
      el.textContent = "无产量样本（主窗成品 " + fmtN(cur.den) + " 瓶）" + cov;
      return;
    }
    var t = cur.intensity.toFixed(m.dec) + " " + m.unit;
    if(old.intensity == null) t += " · 对照无产量样本、不计增减幅";
    else if(chg == null) t += " · 对照 " + old.intensity.toFixed(m.dec) + " " + m.unit + "（对照强度为 0、不计增幅）";
    else t += " · 对照 " + old.intensity.toFixed(m.dec) + " " + m.unit + " · 增减幅 " + (chg >= 0 ? "+" : "−") + Math.abs(chg).toFixed(1) + "%";
    el.textContent = t + cov;
  });
}
document.querySelectorAll("#int88Seg button").forEach(function(b){
  b.addEventListener("click", function(){ INT88.win = b.dataset.i88win; __int88Sig = ""; renderInt88(); });
});
window.__r88 = function(){
  return { cfg: CONFIG.r88, win: INT88.win, d7: int88Agg("d7"), d30: int88Agg("d30") };
};
window.__r88Probe = {
  /* A 项探针：① 四项分子分母与源日表独立重算（探针自遍历 DAYREP.history
   * 原始归档 data、不走 int88Agg / int88SumRows）两档主窗 + 对照窗逐项差
   * = 0；② 强度算术复核（探针自算 分子 ÷ 分母 × 1000 与汇算强度恰合）；
   * ③ 窗口边界归属——构造 14 条合成归档（主窗末日与对照窗首日给可辨识
   * 量），主窗只收前者、对照窗只收后者、两窗天数同为 7 且合计 = 全部合
   * 成量（不重叠）；④ 零产量工况——合成主窗成品全 0（分子非 0）时四项
   * 强度全 null、四格全显「无产量样本」、节内文本无 NaN / Infinity；
   * ⑤ 汇算 + 渲染只读指纹 pure、合成归档验毕逐字还原。 */
  intRun88: function(){
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe88");
    var fp0 = int88Fp();
    function R3(x){ return Math.round((+x || 0) * 1000) / 1000; }
    function R4(x){ return Math.round((+x || 0) * 10000) / 10000; }
    var FIELDS = { power: "netGridKwh", steam: "steamKg", carbon: "carbonKg", water: "waterM3" };
    var KEYS = ["power", "steam", "carbon", "water"];
    var es = DAYREP.history.filter(function(h){ return !!h.data; });
    var diffs = {}, maxDiff = 0, arithMax = 0;
    ["d7", "d30"].forEach(function(wk){
      var days = wk === "d7" ? 7 : 30;
      var a = int88Agg(wk);
      [["main", es.slice(0, days)], ["prev", es.slice(days, days * 2)]].forEach(function(pair){
        var rows = pair[1], got = a[pair[0]];
        var fin = R3(rows.reduce(function(s, h){ return s + ((h.data.finished) || 0); }, 0));
        var dFin = Math.abs(fin - got.finished); diffs[wk + "." + pair[0] + ".finished"] = dFin; if(dFin > maxDiff) maxDiff = dFin;
        KEYS.forEach(function(k){
          var f = FIELDS[k], num = 0, den = 0;
          rows.forEach(function(h){ var d = h.data; if(d[f] != null){ num += d[f]; den += d.finished || 0; } });
          num = R3(num); den = R3(den);
          var gm = got.metrics[k];
          var dNum = Math.abs(num - gm.num), dDen = Math.abs(den - gm.den);
          diffs[wk + "." + pair[0] + "." + k + ".num"] = dNum; diffs[wk + "." + pair[0] + "." + k + ".den"] = dDen;
          if(dNum > maxDiff) maxDiff = dNum; if(dDen > maxDiff) maxDiff = dDen;
          var expI = den > 0 ? R4(num / den * 1000) : null;
          var dI = (expI == null && gm.intensity == null) ? 0 : (expI == null || gm.intensity == null ? 999 : Math.abs(expI - gm.intensity));
          diffs[wk + "." + pair[0] + "." + k + ".int"] = dI; if(dI > arithMax) arithMax = dI;
        });
      });
    });
    /* ---- ③④ 合成归档工况（验毕还原） ---- */
    var keepHist = DAYREP.history, keepWin = INT88.win;
    function mk(fin, o){
      return { at: "probe88", line: "", dayIdx: 0, data: { finished: fin,
        netGridKwh: (o && o.power != null) ? o.power : fin * 0.04, steamKg: fin * 0.05,
        carbonKg: fin * 0.025, waterM3: fin * 0.0006 } };
    }
    var crafted = [];
    for(var i = 0; i < 14; i++) crafted.push(mk(1000));
    crafted[6] = mk(7000); crafted[7] = mk(9000);
    DAYREP.history = crafted;
    var bAgg = int88Agg("d7");
    var craftTotal = R3(crafted.reduce(function(s, h){ return s + h.data.finished; }, 0));
    var boundaryOk = bAgg.main.days === 7 && bAgg.prev.days === 7
      && bAgg.main.finished === 13000 && bAgg.prev.finished === 15000
      && Math.abs(bAgg.main.metrics.power.num - R3(6 * 1000 * 0.04 + 7000 * 0.04)) < 1e-9
      && Math.abs(bAgg.prev.metrics.power.num - R3(9000 * 0.04 + 6 * 1000 * 0.04)) < 1e-9;
    var disjointOk = R3(bAgg.main.finished + bAgg.prev.finished) === craftTotal;
    var zeroHist = [];
    for(var j = 0; j < 7; j++) zeroHist.push({ at: "probe88", line: "", dayIdx: 0,
      data: { finished: 0, netGridKwh: 120, steamKg: 60, carbonKg: 30, waterM3: 2 } });
    DAYREP.history = zeroHist; INT88.win = "d7"; __int88Sig = ""; renderInt88();
    var zAgg = int88Agg("d7");
    var zeroAggOk = KEYS.every(function(k){ return zAgg.main.metrics[k].intensity === null && zAgg.main.metrics[k].den === 0 && zAgg.main.metrics[k].num > 0; });
    var cellIds = ["int88Power", "int88Steam", "int88Carbon", "int88Water"];
    var zeroDomOk = cellIds.every(function(id){ var el = document.getElementById(id); return !!el && el.textContent.indexOf("无产量样本") >= 0; });
    var secText = ["int88Meta"].concat(cellIds).map(function(id){ var el = document.getElementById(id); return el ? el.textContent : ""; }).join("\n");
    var noNan = secText.indexOf("NaN") < 0 && secText.indexOf("Infinity") < 0 && secText.indexOf("∞") < 0;
    DAYREP.history = keepHist; INT88.win = keepWin; __int88Sig = ""; renderInt88();
    var restoredOk = DAYREP.history === keepHist && INT88.win === keepWin;
    var pure = int88Fp() === fp0;
    var listed = CONFIG.r59.lazySections59.indexOf("int88") >= 0;
    return { maxDiff: maxDiff, arithMax: arithMax, diffs: diffs,
             boundaryOk: boundaryOk, disjointOk: disjointOk,
             zeroAggOk: zeroAggOk, zeroDomOk: zeroDomOk, noNan: noNan,
             restoredOk: restoredOk, pure: pure,
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: listed },
             live: { archDays: es.length, d7MainFin: int88Agg("d7").main.finished, d7PrevFin: int88Agg("d7").prev.finished },
             ok: maxDiff === 0 && arithMax === 0 && boundaryOk && disjointOk && zeroAggOk && zeroDomOk && noNan && restoredOk && pure && LAZY59.active && listed };
  }
};
window.__r88Check = function(){
  var c87 = window.__r87Check();
  var out = {}; Object.keys(c87).forEach(function(k){ out[k] = c87[k]; });
  out.r88 = window.__r88();
  var fpA = int88Fp(); int88Agg("d7"); int88Agg("d30"); var pureOk = int88Fp() === fpA;
  function winArith(a){
    return ["main", "prev"].every(function(w){
      return INT88_METRICS.every(function(m){
        var mm = a[w].metrics[m.key];
        if(mm.intensity == null) return mm.den === 0;
        return isFinite(mm.intensity) && Math.abs(mm.intensity - int88R4(mm.num / mm.den * CONFIG.r88.perBottles)) < 1e-9;
      });
    });
  }
  var finiteOk = ["d7", "d30"].every(function(wk){
    var a = int88Agg(wk);
    return INT88_METRICS.every(function(m){
      var c = a.change[m.key];
      return (a.main.metrics[m.key].intensity == null || isFinite(a.main.metrics[m.key].intensity))
          && (a.prev.metrics[m.key].intensity == null || isFinite(a.prev.metrics[m.key].intensity))
          && (c == null || isFinite(c));
    });
  });
  out.r88assert = {
    configOk: !!(CONFIG.r88 && CONFIG.r88.windows.length === 2 && CONFIG.r88.windows[0].days === 7 && CONFIG.r88.windows[1].days === 30 && CONFIG.r88.perBottles === 1000),
    panelOk: !!document.getElementById("int88Meta") && !!document.getElementById("int88Seg")
          && INT88_METRICS.every(function(m){ return !!document.getElementById(m.cell); }),
    lazyOk: CONFIG.r59.lazySections59.indexOf("int88") >= 0,
    srcOk: INT88_METRICS.map(function(m){ return m.field; }).join(",") === "netGridKwh,steamKg,carbonKg,waterM3",
    arithOk: winArith(int88Agg("d7")) && winArith(int88Agg("d30")),
    finiteOk: finiteOk,
    pureOk: pureOk,
    whOk: window.__whCheck().ok
  };
  out.r88assert.ok = out.r88assert.configOk && out.r88assert.panelOk && out.r88assert.lazyOk && out.r88assert.srcOk
                  && out.r88assert.arithOk && out.r88assert.finiteOk && out.r88assert.pureOk && out.r88assert.whOk;
  return out;
};


