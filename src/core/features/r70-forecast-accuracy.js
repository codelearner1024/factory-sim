"use strict";
/* ================= R70 · 预测精度台账（留存 → 对账 → 滚动精度） =================
 * FCA70.snaps[dayIdx] = 该生产日开工时点的留存预测（冻结、永不改写）：
 * fca70Capture70 走 fc55ForecastDay(dayIdx, { sat: fc55SatAt(原点), corr:
 * fc55Corr(原点, sat) })——两支输入的窗口右端都恰为当日 00:00 原点（sat 取
 * 原点前最后一单记录、corr 实际窗 [原点−fcWindowMin, 原点)），构造上不含当
 * 日任何数据，故同一日任意时点重算同值、当日新到达不使留存漂移（探针
 * accRun70 以此自证留存时点）。捕获点 = step 内 fca70Tick70 的日界判定（每
 * 步查当前日、缺失即捕获）+ 求值期 ensure（页面打开即为当前日留存）。
 * FCA70.rows = 已落账精度行（逐产品 pred/act/ape + 当日汇总 pred/act/ape）：
 * 落账点只有两个既有日结点——fca70Tick70 跨日判定（昨日在此闭合）与
 * archiveDay 翻页（fca70ArchiveDay70 补落账全部已完整日，幂等同函数
 * fca70BookDay70）；无留存快照的日子不落账、不事后编造；无到达记录的日子
 * 实际按 0 落账（当日/逐产品误差为 null、滚动统计按口径跳过并计数披露）。
 * 实际只认 FC55.days（到达台账，与 SAT.arrivals 同点同源，探针逐单重放
 * 互查差 = 0）。汇算 fca70Agg 纯只读：滚动 rollDays 日 MAPE/bias（公式见
 * CONFIG.r70 注释）+ 最近 tableDays 日逐日表 + 样本计数 N 与 lowSample 标。
 * 存档 fca70 字段往返（snaps/rows/lastDay）；重置 fca70Reset70 全清。
 * 计时走仿真分钟/日界（时间基准总表第 68 项）。 */
var FCA70 = { snaps: {}, rows: [], lastDay: null };
function fca70Capture70(dayIdx){
  if(FCA70.snaps[dayIdx]) return FCA70.snaps[dayIdx];
  var origin = dayIdx * 1440;
  var satV = fc55SatAt(origin);
  var corr = fc55Corr(origin, satV);
  var f = fc55ForecastDay(dayIdx, { sat: satV, corr: corr.corr });
  var snap = { day: dayIdx, atMin: Math.round(S.simMin), corr: corr.corr, corrOk: corr.ok, satV: satV,
               sat: f.sat, season: f.seasonDemand, orders: f.orders, bottles: f.bottles,
               per: f.perProduct.map(function(r){ return { pid: r.pid, orders: r.orders, bottles: r.bottles }; }) };
  FCA70.snaps[dayIdx] = snap;
  return snap;
}
function fca70BookDay70(dayIdx){
  for(var i = 0; i < FCA70.rows.length; i++) if(FCA70.rows[i].day === dayIdx) return false;
  var snap = FCA70.snaps[dayIdx];
  if(!snap) return false;
  var act = FC55.days[dayIdx] || { n: 0, bottles: 0, byPid: {} };   /* 无到达记录的日子实际 = 0 落账（误差按口径跳过并计数披露，不因无单跳过整行） */
  var per = snap.per.map(function(sp){
    var A = act.byPid[sp.pid] || { n: 0, bottles: 0 };
    return { pid: sp.pid, predOrders: sp.orders, predBottles: sp.bottles, actOrders: A.n, actBottles: A.bottles,
             ape: A.bottles > 0 ? Math.round(Math.abs(sp.bottles - A.bottles) / A.bottles * 1000) / 1000 : null };
  });
  FCA70.rows.push({ day: dayIdx, atMin: Math.round(S.simMin), predOrders: snap.orders, predBottles: snap.bottles,
                    actOrders: act.n, actBottles: act.bottles, per: per,
                    ape: act.bottles > 0 ? Math.round(Math.abs(snap.bottles - act.bottles) / act.bottles * 1000) / 1000 : null });
  FCA70.rows.sort(function(a, b){ return a.day - b.day; });
  if(FCA70.rows.length > CONFIG.r70.rowsCap) FCA70.rows.splice(0, FCA70.rows.length - CONFIG.r70.rowsCap);
  __fca70Sig = "";
  return true;
}
function fca70Tick70(){
  var curDay = Math.floor(S.simMin / 1440);
  if(FCA70.lastDay == null){ FCA70.lastDay = curDay; fca70Capture70(curDay); return; }
  if(curDay > FCA70.lastDay){
    for(var d = FCA70.lastDay; d < curDay; d++) fca70BookDay70(d);
    FCA70.lastDay = curDay;
  }
  fca70Capture70(curDay);
}
function fca70ArchiveDay70(){
  var curDay = Math.floor(S.simMin / 1440);
  Object.keys(FC55.days).map(Number).forEach(function(d){ if(d < curDay) fca70BookDay70(d); });
}
function fca70Stats70(rows){
  var valid = rows.filter(function(r){ return r.ape != null; });
  var sumP = valid.reduce(function(a, r){ return a + r.predBottles; }, 0);
  var sumA = valid.reduce(function(a, r){ return a + r.actBottles; }, 0);
  var mape = valid.length ? valid.reduce(function(a, r){ return a + r.ape; }, 0) / valid.length : null;
  var bias = sumA > 0 ? (sumP - sumA) / sumA : null;
  return { n: rows.length, valid: valid.length, skippedZero: rows.length - valid.length,
           mape: mape == null ? null : Math.round(mape * 1000) / 1000,
           bias: bias == null ? null : Math.round(bias * 1000) / 1000,
           biasDir: bias == null ? "—" : (bias > 0.02 ? "系统性高估" : (bias < -0.02 ? "系统性低估" : "无明显系统性偏差")) };
}
function fca70Agg(){
  var C = CONFIG.r70;
  return { n: FCA70.rows.length, roll: fca70Stats70(FCA70.rows.slice(-C.rollDays)),
           all: fca70Stats70(FCA70.rows), table: FCA70.rows.slice(-C.tableDays).slice().reverse(),
           lowSample: FCA70.rows.length < C.minSamples, snaps: Object.keys(FCA70.snaps).length };
}
function fca70Reset70(){ FCA70.snaps = {}; FCA70.rows = []; FCA70.lastDay = null; __fca70Sig = ""; }
function fp70(){ return fp55() + "|fcaRows" + FCA70.rows.length + "|fcaSnaps" + Object.keys(FCA70.snaps).length; }
var __fca70Sig = "";
function renderFca70(){
  var el = document.getElementById("fca70Out"); if(!el) return;
  if(typeof renderFcal71 === "function") renderFcal71();   /* R71：校准建议小节同节同节奏刷新（自带签名守卫） */
  var a = fca70Agg(), C = CONFIG.r70;
  var sig = [a.n, a.roll.mape, a.roll.bias, a.snaps].join("|") + "@" + Math.floor(S.simMin / 60);
  if(sig === __fca70Sig) return; __fca70Sig = sig;
  if(!a.n){
    el.textContent = "精度台账尚无已落账生产日（N=0）：每个生产日在开工时点留存当日预测（只用当日 00:00 原点之前的数据生成、冻结不改），日终（跨日 / 日报翻页）与到达台账实际对账落账一行——样本随游玩天数积累，不事后重算冒充当时预测。";
    return;
  }
  var r = a.roll, L = [];
  L.push("已落账样本 N=" + a.n + " 个生产日（已留存预测 " + a.snaps + " 日）" + (a.lowSample ? " —— 样本积累中（N < " + C.minSamples + "），精度读数仅供参考" : ""));
  L.push("滚动近 " + r.n + " 个已落账日：MAPE " + (r.mape == null ? "—" : (r.mape * 100).toFixed(1) + "%") + " · 平均偏差 " + (r.bias == null ? "—" : (r.bias >= 0 ? "+" : "") + (r.bias * 100).toFixed(1) + "%") + "（" + r.biasDir + "）" + (r.skippedZero ? " · 实际为 0 跳过 " + r.skippedZero + " 日（计数披露）" : ""));
  L.push("口径：MAPE = 逐日 |预测−实际| ÷ 实际 的均值；平均偏差 = Σ(预测−实际) ÷ Σ实际（正 = 系统性高估、负 = 系统性低估，与 R55 回测偏差同式）；实际为 0 的日子跳过并计数。预测 = 该日开工时点以原点之前数据留存的冻结值，非事后重算（参数 CONFIG.r70）。");
  L.push("逐日精度（最近 " + a.table.length + " 日 · 预测 / 实际 / 误差%）：");
  a.table.forEach(function(row){
    var perTxt = row.per.map(function(p){
      var nm = p.pid; for(var i = 0; i < PRODUCTS.length; i++) if(PRODUCTS[i].id === p.pid) nm = PRODUCTS[i].name;
      return nm + " " + (p.ape == null ? "—" : (p.ape * 100).toFixed(1) + "%");
    }).join(" · ");
    L.push("· 第 " + (row.day + 1) + " 个生产日：预测 " + fmt(row.predBottles) + " 瓶（" + row.predOrders + " 单）/ 实际 " + fmt(row.actBottles) + " 瓶（" + row.actOrders + " 单）· 误差 " + (row.ape == null ? "—（实际 0，按口径跳过）" : (row.ape * 100).toFixed(1) + "%") + "｜各产品误差 " + perTxt);
  });
  el.textContent = L.join("\n");
}
try { var __fca70Day0 = Math.floor(S.simMin / 1440); if(FCA70.lastDay == null) FCA70.lastDay = __fca70Day0; fca70Capture70(__fca70Day0); } catch(e70){}   /* R70：求值期 ensure——页面打开即为当前生产日留存预测（数据先行、与 R59 数据急切纪律同口径；渲染仍走懒构建门内的 renderFc55 节奏） */

