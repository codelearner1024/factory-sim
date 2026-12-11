"use strict";
/* ================= [M1] R90 · 原料批次效期与 FEFO 清单（汇算 / 渲染 / 读数口 / 探针 / 断言） =================
 * 本体口径见 CONFIG.r90 头注：fefo90Agg 以 RAWLOTS34.lots 既有落账为人口
 * 纯只读汇算（不调 rawLotInit34 / rawLotResync34、不触发收敛改写）——逐批
 * 派生到期时刻（入库 + 分类保质期）、剩余天数与状态，按到期升序（FEFO）
 * 排列；无入库落账批次如实列「无落账」、不计入到期统计。零新状态、零新
 * 存档字段、不改变既有出库/消耗机制。 */
function fefo90R2(x){ return Math.round((+x || 0) * 100) / 100; }
function fefo90CatOf(L){ return CONFIG.r90.defaultCat; }   /* 单一罐区池派生口：新增物料类别时在此按批字段分流、保质期只改 CONFIG.r90.shelfDaysByCat */
function fefo90ShelfDays(cat){
  var v = CONFIG.r90.shelfDaysByCat[cat];
  return (v != null) ? v : CONFIG.r90.shelfDaysByCat[CONFIG.r90.defaultCat];
}
function fefo90Agg(){
  var now = S.simMin, near = CONFIG.r90.nearDays;
  var rows = RAWLOTS34.lots.map(function(L){
    var cat = fefo90CatOf(L), shelf = fefo90ShelfDays(cat);
    var dated = (L.arrivedMin != null && isFinite(L.arrivedMin));
    var expiry = dated ? fefo90R2(L.arrivedMin + shelf * 1440) : null;
    var remain = dated ? fefo90R2((expiry - now) / 1440) : null;
    var status = !dated ? "无落账" : (remain <= 0 ? "已过期" : (remain <= near ? "临期" : "正常"));
    return { lot: L.lot, label: lotLabel34(L.lot), cat: cat, catName: CONFIG.r90.catNames[cat] || cat,
             supplier: L.supplier || null, quar: !!L.quar,
             arrivedMin: dated ? L.arrivedMin : null, qty: fefo90R2(L.qty),
             shelfDays: shelf, expiryMin: expiry, remainDays: remain, status: status };
  });
  rows.sort(function(a, b){
    var ea = (a.expiryMin == null) ? Infinity : a.expiryMin;
    var eb = (b.expiryMin == null) ? Infinity : b.expiryMin;
    if(ea !== eb) return ea - eb;
    return a.lot - b.lot;
  });
  var counts = { total: rows.length, dated: 0, nodate: 0, normal: 0, near: 0, expired: 0 };
  rows.forEach(function(r){
    if(r.arrivedMin == null){ counts.nodate++; return; }
    counts.dated++;
    if(r.status === "正常") counts.normal++;
    else if(r.status === "临期") counts.near++;
    else if(r.status === "已过期") counts.expired++;
  });
  return { nowMin: fefo90R2(now), nearDays: near, rows: rows, counts: counts };
}
function fefo90Fp(){
  return ho82Fp() + "|" + RAWLOTS34.lots.map(function(L){
    return L.lot + ":" + fefo90R2(L.qty) + ":" + (L.arrivedMin == null ? "null" : fefo90R2(L.arrivedMin)) + ":" + (L.quar ? 1 : 0) + ":" + (L.supplier || "-");
  }).join(",");
}
var __fefo90Sig = "";
function renderFefo90(){
  var meta = document.getElementById("fefo90Meta"); if(!meta) return;
  var a = fefo90Agg();
  var sig = a.counts.total + "|" + a.counts.near + "|" + a.counts.expired + "|" + a.counts.nodate + "|"
          + a.rows.map(function(r){ return r.lot + ":" + r.qty + ":" + r.status; }).join(",");
  if(sig === __fefo90Sig) return; __fefo90Sig = sig;
  var c = a.counts;
  meta.textContent = "共 " + c.total + " 批 · 有入库落账 " + c.dated + " 批：正常 " + c.normal + " · 临期 " + c.near
    + "（剩余 ≤ " + a.nearDays + " 生产日）· 已过期 " + c.expired + "（剩余 ≤ 0）· 无落账 " + c.nodate + " 批（不计入到期统计）\n"
    + "保质期为模型参数、非实测（CONFIG.r90 按物料类别给值）："
    + Object.keys(CONFIG.r90.shelfDaysByCat).map(function(k){ return (CONFIG.r90.catNames[k] || k) + " " + CONFIG.r90.shelfDaysByCat[k] + " 生产日"; }).join(" · ")
    + " · 到期 = 入库 + 保质期 · 清单按到期升序（FEFO 先到期先出）";
  var list = document.getElementById("fefo90List"); if(!list) return;
  if(!a.rows.length){ list.textContent = "暂无原料批次落账（罐区来料后按车次自动建账）。"; return; }
  var cap = CONFIG.r90.listCap;
  var lines = a.rows.slice(0, cap).map(function(r){
    return "原料批 #" + r.lot + "（" + r.label + "）· " + r.catName
      + (r.supplier ? " · 供应商" + (r.supplier === "b" ? "乙" : "甲") : " · 未分供应商")
      + " · 入库 " + (r.arrivedMin == null ? "无落账" : fmtSimClock(r.arrivedMin))
      + " · 剩余 " + fmt(Math.round(r.qty)) + " 瓶当量"
      + " · 到期 " + (r.expiryMin == null ? "—" : fmtSimClock(r.expiryMin))
      + " · 剩余 " + (r.remainDays == null ? "—" : r.remainDays.toFixed(2) + " 天")
      + " · " + r.status + (r.quar ? " · 隔离中" : "");
  });
  if(a.rows.length > cap) lines.push("…仅列示前 " + cap + " 批（FEFO 序），共 " + a.rows.length + " 批（计数与读数口 __r90 走全集）。");
  list.textContent = lines.join("\n");
}
window.__r90 = function(){
  var a = fefo90Agg();
  return { cfg: CONFIG.r90, nowMin: a.nowMin, counts: a.counts, rows: a.rows };
};
window.__r90Probe = {
  /* A 项探针：① 清单批次集合与批次台账逐批对账（探针自遍历 RAWLOTS34.lots
   * 原始记录：集合差 = 0、逐批入库时刻与剩余量差 = 0）；② 到期时刻 = 入库
   * + 分类保质期的算术逐批复核差 = 0（剩余天数同式复核）；③ FEFO 排序单
   * 调性（有落账段到期非递减、无落账殿后）；④ 临期/过期计数与逐批状态独
   * 立重算差 = 0；⑤ 合成批次工况——恰临期边界（剩余恰 7.00 天 → 临期）、
   * 已过期（剩余 −1.00 天 → 已过期）、无入库落账（arrivedMin = null → 如
   * 实列「无落账」且 dated 不计入），验毕摘除且台账逐字还原；⑥ 汇算 + 渲
   * 染只读指纹 pure、DOM 同源与懒登记把关。 */
  fefoRun90: function(){
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe90");
    var fp0 = fefo90Fp();
    function R2(x){ return Math.round((+x || 0) * 100) / 100; }
    var shelf = CONFIG.r90.shelfDaysByCat[CONFIG.r90.defaultCat], near = CONFIG.r90.nearDays;
    var a = fefo90Agg();
    var pure = fefo90Fp() === fp0;
    /* ① 集合 + 逐批字段对账（探针侧直读台账原始记录） */
    var byLot = {}; a.rows.forEach(function(r){ byLot[r.lot] = r; });
    var setDiff = Math.abs(a.rows.length - RAWLOTS34.lots.length), fieldDiff = 0;
    RAWLOTS34.lots.forEach(function(L){
      var r = byLot[L.lot]; if(!r){ setDiff++; return; }
      var expArr = (L.arrivedMin != null && isFinite(L.arrivedMin)) ? L.arrivedMin : null;
      if(r.arrivedMin !== expArr) fieldDiff++;
      if(Math.abs(r.qty - R2(L.qty)) > 1e-9) fieldDiff++;
    });
    /* ② 到期/剩余算术逐批复核 */
    var arithDiff = 0;
    a.rows.forEach(function(r){
      if(r.arrivedMin == null){ if(r.expiryMin !== null || r.remainDays !== null) arithDiff++; return; }
      var expE = R2(r.arrivedMin + shelf * 1440);
      if(Math.abs(r.expiryMin - expE) > 1e-9) arithDiff++;
      var expR = R2((expE - S.simMin) / 1440);
      if(Math.abs(r.remainDays - expR) > 1e-9) arithDiff++;
      if(r.shelfDays !== shelf) arithDiff++;
    });
    /* ③ FEFO 单调性 */
    var fefoOk = true;
    for(var i = 1; i < a.rows.length; i++){
      var p = a.rows[i - 1], q = a.rows[i];
      var ep = (p.expiryMin == null) ? Infinity : p.expiryMin, eq = (q.expiryMin == null) ? Infinity : q.expiryMin;
      if(ep > eq) fefoOk = false;
      if(ep === eq && p.lot > q.lot) fefoOk = false;
    }
    /* ④ 计数独立重算（探针自按状态规则逐批重判） */
    var rc = { total: RAWLOTS34.lots.length, dated: 0, nodate: 0, normal: 0, near: 0, expired: 0 };
    RAWLOTS34.lots.forEach(function(L){
      if(L.arrivedMin == null || !isFinite(L.arrivedMin)){ rc.nodate++; return; }
      rc.dated++;
      var rem = R2((R2(L.arrivedMin + shelf * 1440) - S.simMin) / 1440);
      if(rem <= 0) rc.expired++; else if(rem <= near) rc.near++; else rc.normal++;
    });
    var countDiff = Math.max(Math.abs(rc.total - a.counts.total), Math.abs(rc.dated - a.counts.dated),
                             Math.abs(rc.nodate - a.counts.nodate), Math.abs(rc.normal - a.counts.normal),
                             Math.abs(rc.near - a.counts.near), Math.abs(rc.expired - a.counts.expired));
    /* ⑤ 合成批次：恰界临期 / 已过期 / 无落账（验毕摘除、台账逐字还原） */
    var keepJson = JSON.stringify(RAWLOTS34.lots);
    var now = S.simMin;
    RAWLOTS34.lots.push({ lot: 990001, qty: 1000, quar: false, arrivedMin: now - (shelf - near) * 1440, startMin: null, endMin: null, supplier: null });
    RAWLOTS34.lots.push({ lot: 990002, qty: 1000, quar: false, arrivedMin: now - (shelf + 1) * 1440, startMin: null, endMin: null, supplier: null });
    RAWLOTS34.lots.push({ lot: 990003, qty: 1000, quar: false, arrivedMin: null, startMin: null, endMin: null, supplier: null });
    var a2 = fefo90Agg();
    var m2 = {}; a2.rows.forEach(function(r){ m2[r.lot] = r; });
    var b1 = m2[990001], b2 = m2[990002], b3 = m2[990003];
    var boundaryOk = !!b1 && b1.status === "临期" && Math.abs(b1.remainDays - near) < 1e-9
                  && !!b2 && b2.status === "已过期" && Math.abs(b2.remainDays - (-1)) < 1e-9
                  && !!b3 && b3.status === "无落账" && b3.expiryMin === null && b3.remainDays === null
                  && a2.counts.dated === a.counts.dated + 2 && a2.counts.nodate === a.counts.nodate + 1
                  && a2.counts.near === a.counts.near + 1 && a2.counts.expired === a.counts.expired + 1;
    RAWLOTS34.lots = RAWLOTS34.lots.filter(function(L){ return L.lot < 990001 || L.lot > 990003; });
    var restoredOk = JSON.stringify(RAWLOTS34.lots) === keepJson;
    var pureAfter = fefo90Fp() === fp0;
    /* ⑥ DOM 同源 + 懒登记 */
    __fefo90Sig = ""; renderFefo90();
    var metaEl = document.getElementById("fefo90Meta"), listEl = document.getElementById("fefo90List");
    var panelOk = !!metaEl && !!listEl
      && metaEl.textContent.indexOf("临期 " + a.counts.near) >= 0
      && metaEl.textContent.indexOf("已过期 " + a.counts.expired) >= 0
      && metaEl.textContent.indexOf("模型参数、非实测") >= 0
      && (a.rows.length === 0 || listEl.textContent.indexOf("原料批 #") >= 0);
    var lazyOk = CONFIG.r59.lazySections59.indexOf("fefo90") >= 0;
    return { setDiff: setDiff, fieldDiff: fieldDiff, arithDiff: arithDiff, fefoOk: fefoOk,
             countDiff: countDiff, boundaryOk: boundaryOk, restoredOk: restoredOk,
             pure: pure && pureAfter, panelOk: panelOk, lazyOk: lazyOk,
             lazy: { wasActive: wasActive, active: LAZY59.active },
             live: { total: a.counts.total, dated: a.counts.dated, near: a.counts.near, expired: a.counts.expired, nodate: a.counts.nodate },
             ok: setDiff === 0 && fieldDiff === 0 && arithDiff === 0 && fefoOk && countDiff === 0
              && boundaryOk && restoredOk && pure && pureAfter && panelOk && lazyOk && LAZY59.active };
  }
};
window.__r90Check = function(){
  var c89 = window.__r89Check();
  var out = {}; Object.keys(c89).forEach(function(k){ out[k] = c89[k]; });
  out.r90 = window.__r90();
  var a = fefo90Agg();
  var fpA = fefo90Fp(); fefo90Agg(); var pureOk = fefo90Fp() === fpA;
  var shelf = CONFIG.r90.shelfDaysByCat[CONFIG.r90.defaultCat];
  var arithOk = a.rows.every(function(r){
    return r.arrivedMin == null ? (r.expiryMin === null && r.remainDays === null && r.status === "无落账")
                                : Math.abs(r.expiryMin - fefo90R2(r.arrivedMin + shelf * 1440)) < 1e-9;
  });
  var fefoOk = true;
  for(var i = 1; i < a.rows.length; i++){
    var ep = (a.rows[i - 1].expiryMin == null) ? Infinity : a.rows[i - 1].expiryMin;
    var eq = (a.rows[i].expiryMin == null) ? Infinity : a.rows[i].expiryMin;
    if(ep > eq) fefoOk = false;
  }
  var env = saveBuildEnvelope();
  out.r90assert = {
    configOk: !!(CONFIG.r90 && CONFIG.r90.nearDays === 7 && shelf > 0 && CONFIG.r90.listCap > 0 && !!CONFIG.r90.catNames[CONFIG.r90.defaultCat]),
    panelOk: !!document.getElementById("fefo90Meta") && !!document.getElementById("fefo90List"),
    lazyOk: CONFIG.r59.lazySections59.indexOf("fefo90") >= 0,
    setOk: a.rows.length === RAWLOTS34.lots.length,
    arithOk: arithOk,
    fefoOk: fefoOk,
    countOk: (a.counts.normal + a.counts.near + a.counts.expired === a.counts.dated) && (a.counts.dated + a.counts.nodate === a.counts.total),
    pureOk: pureOk,
    saveOk: !("fefo90" in env.payload),
    whOk: window.__whCheck().ok
  };
  out.r90assert.ok = out.r90assert.configOk && out.r90assert.panelOk && out.r90assert.lazyOk && out.r90assert.setOk
                  && out.r90assert.arithOk && out.r90assert.fefoOk && out.r90assert.countOk && out.r90assert.pureOk
                  && out.r90assert.saveOk && out.r90assert.whOk;
  return out;
};


