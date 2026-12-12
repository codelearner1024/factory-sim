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
/* R96 节内分层：renderFca70 已摘至 src/ui/features/r70-forecast-accuracy-render.js（函数体逐字，调用点不动）。 */
try { var __fca70Day0 = Math.floor(S.simMin / 1440); if(FCA70.lastDay == null) FCA70.lastDay = __fca70Day0; fca70Capture70(__fca70Day0); } catch(e70){}   /* R70：求值期 ensure——页面打开即为当前生产日留存预测（数据先行、与 R59 数据急切纪律同口径；渲染仍走懒构建门内的 renderFc55 节奏） */

