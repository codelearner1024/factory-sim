"use strict";
/* ================= [M1] R73 · 罐组运营分析（TK73 罐级运营台账） =================
 * 数据全取既有事件点同点落账、不新建第二套账（口径见 CONFIG.r73 注释）：
 * 无菌罐注/排/注满事件在罐级唯一突变点 asepticAdd36 内由 tk73TankEvt73
 * 按罐落账（注料开始 on = qty 由 0 升起、排空 off = qty 降至 0、注满
 * full = qty 升至罐容）；罐级 CIP 在 asepticAdd36 认领分支由
 * tk73TankCip73 落账（排空罐被异产品认领的净罐事件，与认领日志同点）；
 * 灭菌链 CIP / 换产清洗在 ESG.cipN / ESG.coN 既有落账点由
 * tk73StationEvt73 同点记 stationEv；调配罐组代表罐（主调配罐）的开批/
 * 出料在 advanceBlendBatch 出料完成点由 tk73BlendCycle73 配对落账（与
 * traceOnDischarge 同点），换产重置在 resetBlendBatch 同点收口（中断批
 * 次不算周转）。产品驻留不新采：tk73Dwell73 直读批次谱系 TRACE 既有时
 * 间戳（入罐 dischargeMin → 出罐完成 fillEnd）。利用率由状态事件流积分
 * （建账种子态 + on/off 事件），读数时绝不瞬时采样（沿 R66 铁律）。
 * 窗口 = 近 windowDays 日（simMin 日界，与 R55/R63/R68 同界），窗口左端
 * 不早于建账时刻 sinceMin。汇算 tk73Agg 纯只读；存档 tk73 字段往返；
 * 重置随 tanksReset36 同点重建（tk73Reset73）。计时走仿真分钟（总表第
 * 71 项）。 */
var TK73 = { sinceMin: 0, tankEv: [], tankSeed: [], tankOcc: [], stationEv: [], blendEvts: [], blendOpen: null };
var __tank73Sig = "";
function tk73Now73(){ return Math.round(S.simMin * 100) / 100; }
function tk73Seed73(){
  var occOn = tankCap36() * CONFIG.r73.occFrac;
  TK73.tankSeed = ASEPTIC_TANKS36.map(function(tk){ return { qty: Math.round(tk.qty * 100) / 100, pid: tk.pid, occ: tk.qty >= occOn }; });
  TK73.tankOcc = ASEPTIC_TANKS36.map(function(tk){ return tk.qty >= occOn; });
  if(!TK73.tankEv || TK73.tankEv.length !== ASEPTIC_TANKS36.length)
    TK73.tankEv = ASEPTIC_TANKS36.map(function(){ return []; });
}
function tk73OccRebuild73(){   /* R73：存档无 tankOcc 字段时由种子 + 事件流重演占用态 */
  var occOn = tankCap36() * CONFIG.r73.occFrac;
  TK73.tankOcc = ASEPTIC_TANKS36.map(function(tk, ti){
    var seed = TK73.tankSeed[ti];
    var occ = seed && seed.occ != null ? !!seed.occ : tk.qty >= occOn;
    (TK73.tankEv[ti] || []).forEach(function(e){ if(e.kind === "on") occ = true; else if(e.kind === "off") occ = false; });
    return occ;
  });
}
function tk73Reset73(){
  TK73.sinceMin = tk73Now73();
  TK73.tankEv = [];
  TK73.stationEv = [];
  TK73.blendEvts = [];
  TK73.blendOpen = { key: TRACE.epoch + "#" + BP.batch, min: TK73.sinceMin };
  tk73Seed73();
  __tank73Sig = "";
}
function tk73Push73(ti, kind){
  var evs = TK73.tankEv[ti]; if(!evs) return;
  evs.push({ min: tk73Now73(), kind: kind });
  var keepFrom = S.simMin - (CONFIG.r73.windowDays + 1) * 1440;
  while(evs.length > 2 && evs[1].min < keepFrom) evs.shift();   /* 滚动保留：窗口左界前最近一条留作占用积分边界 */
  if(evs.length > CONFIG.r73.evCap) evs.splice(1, evs.length - CONFIG.r73.evCap);
}
function tk73TankEvt73(ti, before, after){
  if(!TK73 || !TK73.tankEv[ti]) return;
  var cap = tankCap36(), eps = CONFIG.r73.fullEps, occOn = cap * CONFIG.r73.occFrac;
  if(!TK73.tankOcc) TK73.tankOcc = [];
  if(TK73.tankOcc[ti] == null) TK73.tankOcc[ti] = before >= occOn;
  if(!TK73.tankOcc[ti] && after >= occOn){ TK73.tankOcc[ti] = true; tk73Push73(ti, "on"); }   /* R73：占用迟滞——升至 1% 罐容才记占用（防零界抖动刷事件，CONFIG.r73.occFrac） */
  if(before < cap - eps && after >= cap - eps) tk73Push73(ti, "full");
  if(TK73.tankOcc[ti] && after <= eps){ TK73.tankOcc[ti] = false; tk73Push73(ti, "off"); }      /* 排空 = 占用态降至容差内（迟滞下沿） */
}
function tk73TankCip73(ti){
  if(!TK73 || !TK73.tankEv[ti]) return;
  tk73Push73(ti, "cip");
}
function tk73StationEvt73(kind){
  if(!TK73) return;
  TK73.stationEv.push({ min: tk73Now73(), kind: kind });
  var keepFrom = S.simMin - (CONFIG.r73.windowDays + 1) * 1440;
  while(TK73.stationEv.length > 2 && TK73.stationEv[1].min < keepFrom) TK73.stationEv.shift();
  if(TK73.stationEv.length > CONFIG.r73.evCap) TK73.stationEv.splice(1, TK73.stationEv.length - CONFIG.r73.evCap);
}
function tk73BlendCycle73(doneNum, newNum){
  if(!TK73) return;
  var now = tk73Now73();
  if(TK73.blendOpen) TK73.blendEvts.push({ key: TK73.blendOpen.key, inMin: TK73.blendOpen.min, outMin: now, done: true });
  TK73.blendOpen = { key: TRACE.epoch + "#" + newNum, min: now };
  if(TK73.blendEvts.length > CONFIG.r73.evCap) TK73.blendEvts.splice(0, TK73.blendEvts.length - CONFIG.r73.evCap);
  __tank73Sig = "";
}
function tk73BlendReset73(){
  if(!TK73) return;
  var now = tk73Now73();
  if(TK73.blendOpen) TK73.blendEvts.push({ key: TK73.blendOpen.key, inMin: TK73.blendOpen.min, outMin: now, done: false });   /* 换产中断：收口但不算完整周转 */
  TK73.blendOpen = { key: TRACE.epoch + "#" + BP.batch, min: now };
  __tank73Sig = "";
}
function tk73Win73(){
  var dayIdx = Math.floor(S.simMin / 1440);
  var fromMin = Math.max((dayIdx - (CONFIG.r73.windowDays - 1)) * 1440, TK73.sinceMin || 0);
  var toMin = tk73Now73();
  return { fromMin: Math.round(fromMin * 100) / 100, toMin: toMin, len: Math.max(0, Math.round((toMin - fromMin) * 100) / 100), dayIdx: dayIdx };
}
function tk73TankAgg73(ti, win){
  var cap = tankCap36(), eps = CONFIG.r73.fullEps;
  var seed = TK73.tankSeed[ti] || { qty: 0, pid: null };
  var occ = seed.occ != null ? !!seed.occ : seed.qty >= cap * CONFIG.r73.occFrac, full = seed.qty >= cap - eps;
  var segStart = occ ? TK73.sinceMin : null;
  var fills = 0, drains = 0, cycles = 0, cipN = 0, lastCipMin = null, busy = 0;
  function clipAdd(a, b){ var x = Math.max(a, win.fromMin), y = Math.min(b, win.toMin); if(y > x) busy += y - x; }
  var evs = (TK73.tankEv[ti] || []).slice().sort(function(a, b){ return a.min - b.min; });
  evs.forEach(function(e){
    if(e.kind === "on"){ if(segStart === null) segStart = e.min; occ = true; }
    else if(e.kind === "full"){ full = true; if(e.min >= win.fromMin) fills++; }
    else if(e.kind === "off"){
      if(segStart !== null){ clipAdd(segStart, e.min); segStart = null; }
      occ = false;
      if(e.min >= win.fromMin){ drains++; if(full) cycles++; }
      full = false;
    }
    else if(e.kind === "cip"){ if(e.min >= win.fromMin) cipN++; if(lastCipMin === null || e.min > lastCipMin) lastCipMin = e.min; }
  });
  if(segStart !== null) clipAdd(segStart, win.toMin);
  var tk = ASEPTIC_TANKS36[ti] || { pid: null, qty: 0 };
  return { tank: ti + 1, pid: tk.pid, product: tk.pid ? prodNameOf(tk.pid) : "空罐", qty: Math.round(tk.qty),
           fills: fills, drains: drains, cycles: cycles, cipN: cipN, lastCipMin: lastCipMin,
           busyMin: Math.round(busy * 10) / 10,
           util: win.len > 0 ? Math.round(Math.min(1, Math.max(0, busy / win.len)) * 1000) / 1000 : null };
}
function tk73BlendAgg73(win){
  var ivs = TK73.blendEvts.slice();
  if(TK73.blendOpen) ivs.push({ key: TK73.blendOpen.key, inMin: TK73.blendOpen.min, outMin: null, done: false, open: true });
  var fills = 0, drains = 0, cycles = 0, busy = 0;
  ivs.forEach(function(iv){
    var out = iv.outMin != null ? iv.outMin : win.toMin;
    if(iv.inMin >= win.fromMin) fills++;
    if(iv.done && iv.outMin != null && iv.outMin >= win.fromMin) drains++;
    if(iv.done && iv.inMin >= win.fromMin && iv.outMin != null && iv.outMin >= win.fromMin) cycles++;
    var x = Math.max(iv.inMin, win.fromMin), y = Math.min(out, win.toMin);
    if(y > x) busy += y - x;
  });
  var cipN = 0, lastCipMin = null;
  TK73.stationEv.forEach(function(e){ if(e.kind === "co"){ if(e.min >= win.fromMin) cipN++; if(lastCipMin === null || e.min > lastCipMin) lastCipMin = e.min; } });
  return { name: "调配罐组（主罐 · 代表罐）", fills: fills, drains: drains, cycles: cycles, cipN: cipN, lastCipMin: lastCipMin,
           busyMin: Math.round(busy * 10) / 10,
           util: win.len > 0 ? Math.round(Math.min(1, Math.max(0, busy / win.len)) * 1000) / 1000 : null };
}
function tk73Quant73(sorted, q){
  if(!sorted.length) return null;
  var idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[idx];
}
function tk73Dwell73(win){
  var byProd = {}, all = [], batchDoneWin = 0;
  TRACE.records.forEach(function(r){
    if(r.dischargeMin != null && r.dischargeMin >= win.fromMin) batchDoneWin++;
    if(r.dischargeMin == null || r.fillEnd == null) return;
    if(r.fillEnd < win.fromMin) return;
    var dwell = Math.round((r.fillEnd - r.dischargeMin) * 10) / 10;
    var e = byProd[r.productId] || (byProd[r.productId] = { pid: r.productId, n: 0, vals: [], max: 0, over: 0, rows: [] });
    e.n++; e.vals.push(dwell); if(dwell > e.max) e.max = dwell;
    if(dwell > CONFIG.r73.dwellWarnMin){ e.over++; e.rows.push({ num: r.num, dwell: dwell }); }
    all.push(dwell);
  });
  var out = {};
  Object.keys(byProd).forEach(function(pid){
    var e = byProd[pid], s = e.vals.slice().sort(function(a, b){ return a - b; });
    out[pid] = { pid: pid, product: prodNameOf(pid), n: e.n,
                 median: Math.round(tk73Quant73(s, 0.5) * 10) / 10, max: e.max, over: e.over,
                 rows: e.rows.sort(function(a, b){ return b.dwell - a.dwell; }).slice(0, 10) };
  });
  var sAll = all.slice().sort(function(a, b){ return a - b; });
  return { byProd: out, n: all.length,
           median: all.length ? Math.round(tk73Quant73(sAll, 0.5) * 10) / 10 : null,
           max: all.length ? sAll[sAll.length - 1] : null,
           over: all.filter(function(v){ return v > CONFIG.r73.dwellWarnMin; }).length,
           batchDoneWin: batchDoneWin };
}
function tk73Agg(){
  var win = tk73Win73();
  var tanks = ASEPTIC_TANKS36.map(function(tk, ti){ return tk73TankAgg73(ti, win); });
  var blend = tk73BlendAgg73(win);
  var dwell = tk73Dwell73(win);
  var stationCipWin = 0;
  TK73.stationEv.forEach(function(e){ if(e.kind === "cip" && e.min >= win.fromMin) stationCipWin++; });
  var totalCycles = tanks.reduce(function(a, t){ return a + t.cycles; }, 0) + blend.cycles;
  return { win: win, tanks: tanks, blend: blend, dwell: dwell,
           stationCipWin: stationCipWin, esgCipTotal: (ESG.cipN || 0) + (ESG.coN || 0),
           totalCycles: totalCycles, batchDoneWin: dwell.batchDoneWin,
           crossDiff: totalCycles - dwell.batchDoneWin,
           evCounts: TK73.tankEv.map(function(e){ return e.length; }) };
}
function tk73Fp(){
  return [S.finished, Math.round(S.simMin * 100) / 100, Math.round(ASEPTIC.stock * 100) / 100,
          TK73.tankEv.map(function(e){ return e.length; }).join(","), TK73.stationEv.length,
          TK73.blendEvts.length, TRACE.records.length].join("|");
}
function renderTank73(){
  var elT = document.getElementById("tank73Turn"); if(!elT) return;
  var a = tk73Agg();
  var sig = [Math.round(a.win.len), a.tanks.map(function(t){ return t.fills + "/" + t.drains + "/" + t.cycles + "/" + t.cipN + "/" + t.util; }).join(","),
             a.blend.fills + "/" + a.blend.drains + "/" + a.blend.cycles, a.dwell.n, a.dwell.over,
             a.stationCipWin, Math.floor(S.simMin / 60)].join("|");
  if(sig === __tank73Sig) return; __tank73Sig = sig;
  var elD = document.getElementById("tank73Dwell"), elC = document.getElementById("tank73Cip"), elU = document.getElementById("tank73Util");
  function pct(x){ return x === null ? "—" : (x * 100).toFixed(1) + "%"; }
  function ago(min){ return min === null ? null : Math.max(0, Math.round(S.simMin - min)); }
  var winNote = "窗口：近 " + CONFIG.r73.windowDays + " 日" + (a.win.len < CONFIG.r73.windowDays * 1440 - 1 ? "（台账自第 " + (Math.floor(TK73.sinceMin / 1440) + 1) + " 天建账、窗口尚未积累满 " + CONFIG.r73.windowDays + " 日，实际跨度 " + Math.round(a.win.len) + " 仿真分钟，利用率分母按实际跨度计）" : "（跨度 " + Math.round(a.win.len) + " 仿真分钟）");
  var lines = [winNote];
  a.tanks.forEach(function(t){
    lines.push("无菌罐 " + t.tank + " 号（" + t.product + " · 现存 " + fmt(t.qty) + " 瓶）：注满 " + t.fills + " 次 / 排空 " + t.drains + " 次 / 完整周转 " + t.cycles + " 次");
  });
  lines.push("调配罐组 · 主罐（代表罐）：开批 " + a.blend.fills + " 次 / 出料 " + a.blend.drains + " 次 / 完整周转 " + a.blend.cycles + " 次");
  lines.push("罐组周转合计 " + a.totalCycles + " 次 · 同窗全厂批次完成（调配出料）" + a.batchDoneWin + " 批 · 交叉差 " + a.crossDiff + "（口径不可直接比： 一批料按产品分注 1–2 罐、周转以整罐注满→排空为界与批次边界不对齐，差值无守恒含义、仅作量级对照）");
  elT.textContent = lines.join("\n");
  if(elD){
    var dl = [];
    if(a.dwell.n === 0) dl.push("数据积累中：窗口内尚无「已完成出罐」的批次谱系样本（批次需走完入罐→灌装完成才计驻留）——随生产推进自动积累，不回溯编造。");
    else {
      Object.keys(a.dwell.byProd).forEach(function(pid){
        var d = a.dwell.byProd[pid];
        dl.push(d.product + "：已完成 " + d.n + " 批 · 驻留中位数 " + d.median + " 分 · 最长 " + d.max + " 分 · 超参考线 " + d.over + " 批");
        d.rows.forEach(function(r){ dl.push("　超线批次 #" + r.num + "：驻留 " + r.dwell + " 分（参考线 " + CONFIG.r73.dwellWarnMin + " 分，运营参考线、非质量判定）"); });
      });
      dl.push("全产品合计 " + a.dwell.n + " 批 · 中位数 " + a.dwell.median + " 分 · 最长 " + a.dwell.max + " 分 · 超参考线 " + a.dwell.over + " 批（驻留 = 谱系 fillEnd − dischargeMin，仿真分钟）");
    }
    elD.textContent = dl.join("\n");
  }
  if(elC){
    var cl = [];
    a.tanks.forEach(function(t){
      var g = ago(t.lastCipMin);
      cl.push("无菌罐 " + t.tank + " 号：窗口内罐级 CIP " + t.cipN + " 次 · " + (g === null ? "自建账起未发生罐级清洗（已经过 " + Math.max(0, Math.round(S.simMin - TK73.sinceMin)) + " 分）" : "距上次清洗 " + g + " 分"));
    });
    var bg = ago(a.blend.lastCipMin);
    cl.push("调配罐组：窗口内换产清洗 " + a.blend.cipN + " 次（与 ESG.coN 同点同源）· " + (bg === null ? "窗口内无换产清洗记录" : "距上次换产清洗 " + bg + " 分"));
    cl.push("灭菌链 CIP：窗口内 " + a.stationCipWin + " 次（与 ESG.cipN 同点同源）· ESG 全程累计（CIP + 换产清洗）" + a.esgCipTotal + " 次并列对照");
    elC.textContent = cl.join("\n");
  }
  if(elU){
    var ul = [winNote.replace("窗口：", "利用率窗口：")];
    a.tanks.forEach(function(t){
      ul.push("无菌罐 " + t.tank + " 号（" + t.product + "）：非空利用率 " + pct(t.util) + "（非空 " + t.busyMin + " 分 ÷ 窗口 " + Math.round(a.win.len) + " 分，状态事件积分）");
    });
    ul.push("调配罐组 · 主罐：在制利用率 " + pct(a.blend.util) + "（批次驻留 " + a.blend.busyMin + " 分 ÷ 窗口 " + Math.round(a.win.len) + " 分，开批→出料事件配对积分）");
    elU.textContent = ul.join("\n");
  }
}
window.__r73 = function(){
  return { cfg: CONFIG.r73, agg: tk73Agg(), sinceMin: TK73.sinceMin,
           evCounts: TK73.tankEv.map(function(e){ return e.length; }), stationEv: TK73.stationEv.length };
};
window.__r73Probe = {
  /* A 项探针：① 自然泵送期事件完整性——探针侧包裹 asepticAdd36（罐级唯
   * 一突变点）在调用前后对每台罐做量差派生期望事件流（探针自带实现、不
   * 读 TK73 判定），与 TK73.tankEv 同窗事件逐罐逐类做差 = 0，证明钩子无
   * 漏记；② 构造工况定点验证——暂停后排空全罐组 → 定量注满 1 号罐 →
   * 排空 → 异产品认领，注满/排空/周转/CIP 增量与构造预期逐项一致，验毕
   * 罐态与 TK73 逐字还原；③ 驻留抽批——遍历 TRACE 原始谱系自带中位数实
   * 现逐产品重算与汇算做差 = 0；④ 调配代表罐出料数与谱系 dischargeMin
   * 落窗计数做差 = 0（同点落账互证）；⑤ 利用率全 ∈[0,1] 且由事件积分
   * 独立重演（探针自带积分器、只读 TK73 原始事件与种子）差 = 0；⑥ 汇算
   * 指纹 pure；⑦ 懒登记 + DOM 同源。 */
  tankRun73: function(){
    var wasRunning = S.running, wasSpeed = S.speed;
    var cap = tankCap36(), eps = CONFIG.r73.fullEps;
    /* ---------- ① 自然泵送：包裹突变点派生期望事件 ---------- */
    S.running = true; S.everRan = true; S.speed = 4;
    var expected = ASEPTIC_TANKS36.map(function(){ return { on: 0, full: 0, off: 0 }; });
    var occOn73 = cap * CONFIG.r73.occFrac;
    var occState73 = ASEPTIC_TANKS36.map(function(tk){ return tk.qty >= occOn73; });   /* 探针自带迟滞状态机（与台账同一公开口径、独立实现） */
    var origAdd = asepticAdd36;
    var wrapOn = true;
    asepticAdd36 = function(pid, v){
      if(!wrapOn) return origAdd(pid, v);
      var before = ASEPTIC_TANKS36.map(function(tk){ return tk.qty; });
      var r = origAdd(pid, v);
      ASEPTIC_TANKS36.forEach(function(tk, ti){
        var b = before[ti], af = tk.qty;
        if(!occState73[ti] && af >= occOn73){ occState73[ti] = true; expected[ti].on++; }
        if(b < cap - eps && af >= cap - eps) expected[ti].full++;
        if(occState73[ti] && af <= eps){ occState73[ti] = false; expected[ti].off++; }
      });
      return r;
    };
    var evBase = TK73.tankEv.map(function(evs){ return evs.length; });
    var startMin73 = S.simMin, steps = 0;
    while(steps < 9000 && (S.simMin - startMin73) < 600){ window.__pumpSim(0.025, 0.025); steps++; }
    wrapOn = false;
    asepticAdd36 = origAdd;
    var evDiff = 0, evDetail = [];
    ASEPTIC_TANKS36.forEach(function(tk, ti){
      var got = { on: 0, full: 0, off: 0 };
      TK73.tankEv[ti].slice(evBase[ti]).forEach(function(e){ if(got[e.kind] != null) got[e.kind]++; });
      var d = Math.abs(got.on - expected[ti].on) + Math.abs(got.full - expected[ti].full) + Math.abs(got.off - expected[ti].off);
      evDiff += d;
      evDetail.push({ tank: ti + 1, expected: expected[ti], got: got, diff: d });
    });
    /* ---------- ② 构造工况：注满→排空→异产品认领 ---------- */
    S.running = false;
    var savedTanks = JSON.parse(JSON.stringify(ASEPTIC_TANKS36));
    var savedTk = JSON.parse(JSON.stringify({ sinceMin: TK73.sinceMin, tankEv: TK73.tankEv, tankSeed: TK73.tankSeed, tankOcc: TK73.tankOcc, stationEv: TK73.stationEv, blendEvts: TK73.blendEvts, blendOpen: TK73.blendOpen }));
    var agg0 = tk73Agg();
    var t0pre = { qty: savedTanks[0].qty, lastPid: savedTanks[0].lastPid };
    PRODUCTS.forEach(function(p){ var av = asepticOf36(p.id); if(av > 0) asepticAdd36(p.id, -av); });
    asepticAdd36("lemon", cap);
    asepticAdd36("lemon", -cap);
    asepticAdd36("orange", 120);
    var agg1 = tk73Agg();
    var expFills = 1;
    var pairFull0 = !!(savedTk.tankSeed[0] && savedTk.tankSeed[0].qty >= cap - eps);   /* 探针重演 agg 配对旗：构造前 1 号罐是否已有未配对注满（其排空也成一个周转） */
    (savedTk.tankEv[0] || []).forEach(function(e){ if(e.kind === "full") pairFull0 = true; else if(e.kind === "off") pairFull0 = false; });
    var occPre0 = savedTk.tankOcc ? !!savedTk.tankOcc[0] : t0pre.qty >= cap * CONFIG.r73.occFrac;
    var expDrains = (occPre0 && t0pre.qty > eps ? 1 : 0) + 1;
    var expCycles = (pairFull0 && occPre0 && t0pre.qty > eps ? 1 : 0) + 1;
    var expCip = (t0pre.lastPid && t0pre.lastPid !== "lemon" ? 1 : 0) + 1;
    var conD = { fills: agg1.tanks[0].fills - agg0.tanks[0].fills,
                 drains: agg1.tanks[0].drains - agg0.tanks[0].drains,
                 cycles: agg1.tanks[0].cycles - agg0.tanks[0].cycles,
                 cip: agg1.tanks[0].cipN - agg0.tanks[0].cipN };
    var conOk = conD.fills === expFills && conD.drains === expDrains && conD.cycles === expCycles && conD.cip === expCip
                && agg1.tanks[0].lastCipMin !== null && Math.abs(agg1.tanks[0].lastCipMin - S.simMin) < 0.011;
    ASEPTIC_TANKS36 = savedTanks;
    TK73.sinceMin = savedTk.sinceMin; TK73.tankEv = savedTk.tankEv; TK73.tankSeed = savedTk.tankSeed; TK73.tankOcc = savedTk.tankOcc;
    TK73.stationEv = savedTk.stationEv; TK73.blendEvts = savedTk.blendEvts; TK73.blendOpen = savedTk.blendOpen;
    asepticSync36(); __tank73Sig = "";
    var restoredOk = JSON.stringify(ASEPTIC_TANKS36) === JSON.stringify(savedTanks)
                     && JSON.stringify(TK73.tankEv) === JSON.stringify(savedTk.tankEv);
    /* ---------- ③④⑤ 驻留 / 调配互证 / 利用率独立积分 ---------- */
    var agg = tk73Agg(), win = agg.win;
    function med(sorted){ if(!sorted.length) return null; return Math.round(sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(0.5 * sorted.length) - 1))] * 10) / 10; }
    var indDwell = {}, traceDis = 0;
    TRACE.records.forEach(function(r){
      if(r.dischargeMin != null && r.dischargeMin >= win.fromMin) traceDis++;
      if(r.dischargeMin == null || r.fillEnd == null || r.fillEnd < win.fromMin) return;
      var e = indDwell[r.productId] || (indDwell[r.productId] = { vals: [], max: 0, over: 0 });
      var d = Math.round((r.fillEnd - r.dischargeMin) * 10) / 10;
      e.vals.push(d); if(d > e.max) e.max = d; if(d > CONFIG.r73.dwellWarnMin) e.over++;
    });
    var dwellDiff = 0;
    Object.keys(indDwell).forEach(function(pid){
      var e = indDwell[pid], s = e.vals.slice().sort(function(x, y){ return x - y; }), g = agg.dwell.byProd[pid];
      if(!g){ dwellDiff = 999; return; }
      dwellDiff = Math.max(dwellDiff, Math.abs(g.n - e.vals.length), Math.abs(g.median - med(s)), Math.abs(g.max - e.max), Math.abs(g.over - e.over));
    });
    Object.keys(agg.dwell.byProd).forEach(function(pid){ if(!indDwell[pid]) dwellDiff = 999; });
    var blendDisDiff = Math.abs(agg.blend.drains - traceDis);
    var utilDiff = 0, utilRangeOk = true;
    agg.tanks.forEach(function(t, ti){
      if(t.util !== null && (t.util < 0 || t.util > 1)) utilRangeOk = false;
      var seed = TK73.tankSeed[ti] || { qty: 0 };
      var occ = seed.occ != null ? !!seed.occ : seed.qty >= cap * CONFIG.r73.occFrac, seg = occ ? TK73.sinceMin : null, busy = 0;
      (TK73.tankEv[ti] || []).forEach(function(e){
        if(e.kind === "on" && seg === null) seg = e.min;
        else if(e.kind === "off" && seg !== null){ var x = Math.max(seg, win.fromMin), y = Math.min(e.min, win.toMin); if(y > x) busy += y - x; seg = null; }
      });
      if(seg !== null){ var x2 = Math.max(seg, win.fromMin), y2 = win.toMin; if(y2 > x2) busy += y2 - x2; }
      var u = win.len > 0 ? Math.round(Math.min(1, Math.max(0, busy / win.len)) * 1000) / 1000 : null;
      utilDiff = Math.max(utilDiff, Math.abs((u || 0) - (t.util || 0)));
    });
    if(agg.blend.util !== null && (agg.blend.util < 0 || agg.blend.util > 1)) utilRangeOk = false;
    var fpA = tk73Fp(); tk73Agg(); var pure = tk73Fp() === fpA;
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe73");
    __tank73Sig = ""; renderTank73();
    var elT = document.getElementById("tank73Turn");
    var domOk = !!elT && elT.textContent.indexOf("注满") >= 0 && elT.textContent.indexOf("交叉差") >= 0;
    var perf = window.__r59().boot;
    S.speed = wasSpeed; S.running = wasRunning;
    var ok = evDiff === 0 && conOk && restoredOk && dwellDiff === 0 && blendDisDiff === 0
             && utilDiff <= 0.001 && utilRangeOk && pure && domOk
             && LAZY59.active && CONFIG.r59.lazySections59.indexOf("tank73") >= 0 && perf.tInteractive !== null;
    return { pumpedSteps: steps, simMin: Math.round(S.simMin * 10) / 10, evDetail: evDetail, evDiff: evDiff,
             constructed: { deltas: conD, expected: { fills: expFills, drains: expDrains, cycles: expCycles, cip: expCip }, conOk: conOk, restoredOk: restoredOk, note: "构造经 asepticAdd36 同一突变点定点注排（排空全罐组→注满 1 号罐→排空→异产品认领 120 瓶），验毕罐态与 TK73 逐字还原；认领日志按生产口径留痕" },
             dwell: { n: agg.dwell.n, diff: dwellDiff, byProd: agg.dwell.byProd },
             blendDisDiff: blendDisDiff, traceDis: traceDis,
             cross: { totalCycles: agg.totalCycles, batchDoneWin: agg.batchDoneWin, crossDiff: agg.crossDiff, note: "一批料分注 1–2 罐、周转以整罐满/空为界，与批次边界不对齐——差值无守恒含义，仅量级对照" },
             utilDiff: Math.round(utilDiff * 10000) / 10000, utilRangeOk: utilRangeOk, pure: pure, domOk: domOk,
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("tank73") >= 0 },
             perf59: perf, ok: ok };
  }
};
window.__r73SaveCheck = function(){
  var tkB = JSON.stringify({ sinceMin: TK73.sinceMin, tankEv: TK73.tankEv, tankSeed: TK73.tankSeed, tankOcc: TK73.tankOcc, stationEv: TK73.stationEv, blendEvts: TK73.blendEvts, blendOpen: TK73.blendOpen });
  var env = saveBuildEnvelope();
  var err = saveValidate(env);
  if(err) return { ok: false, stage: "validate", err: err };
  var inPayload = !!(env.payload.tk73 && env.payload.tk73.tankEv && env.payload.tk73.blendEvts);
  saveRestore(env.payload);
  var tkA = JSON.stringify({ sinceMin: TK73.sinceMin, tankEv: TK73.tankEv, tankSeed: TK73.tankSeed, tankOcc: TK73.tankOcc, stationEv: TK73.stationEv, blendEvts: TK73.blendEvts, blendOpen: TK73.blendOpen });
  return { ok: inPayload && tkA === tkB, inPayload: inPayload, tkKept: tkA === tkB,
           tanks: TK73.tankEv.length, stationEv: TK73.stationEv.length, blendEvts: TK73.blendEvts.length };
};
window.__r73Check = function(){
  var c72 = window.__r72Check();
  var out = {}; Object.keys(c72).forEach(function(k){ out[k] = c72[k]; });
  var a = tk73Agg();
  var fpA = tk73Fp(); tk73Agg();
  out.r73 = window.__r73();
  out.r73assert = {
    configOk: !!(CONFIG.r73 && CONFIG.r73.windowDays === 7 && CONFIG.r73.dwellWarnMin === 720 && CONFIG.r73.evCap >= 100),
    panelOk: !!document.getElementById("tank73Turn") && !!document.getElementById("tank73Dwell") && !!document.getElementById("tank73Cip") && !!document.getElementById("tank73Util"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("tank73") >= 0,
    hookOk: typeof tk73TankEvt73 === "function" && typeof tk73TankCip73 === "function" && typeof tk73StationEvt73 === "function" && TK73.tankEv.length === ASEPTIC_TANKS36.length,
    aggOk: a.tanks.length === ASEPTIC_TANKS36.length && !!a.blend && a.win.len >= 0,
    utilOk: a.tanks.every(function(t){ return t.util === null || (t.util >= 0 && t.util <= 1); }) && (a.blend.util === null || (a.blend.util >= 0 && a.blend.util <= 1)),
    pureOk: tk73Fp() === fpA,
    whOk: window.__whCheck().ok
  };
  out.r73assert.ok = out.r73assert.configOk && out.r73assert.panelOk && out.r73assert.lazyListedOk && out.r73assert.hookOk && out.r73assert.aggOk && out.r73assert.utilOk && out.r73assert.pureOk && out.r73assert.whOk;
  return out;
};
tk73Reset73();   /* R73：台账建账（脚本求值期以开局罐态为种子；此后随 tanksReset36 同点重建） */

