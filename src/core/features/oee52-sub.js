"use strict";
/* ================= R52 · 双线 OEE 子账（按线分列，与 DOWN23 全厂归因分工） =================
 * DOWN23 答「全厂时间去向」，OEE52 答「每条线效率如何」。计数全部挂既有状态/
 * 事件点，不新造第二套判定：plan/fault/maint/co/outage/theo 由 oeeTick52 在
 * step 顶部与 downTick23 同点按本线状态互斥分桶（优先级 停电 > 故障 > 保养 >
 * 本线换型，与 downTick23 同序；仅 l.on 且 S.running 计入计划时间）；act/good
 * 在 settleLineProd36 结算同点累计（act = 本线总产出、good = 产出 × effQuality
 * (本线产品)——合格率即既有 QC 口径：产品标称良品率 − 抽检整改扣减，本厂无
 * 按线独立不合格计数，界面与交接文档明示）；theo 理论产量 = 在岗分钟 × 名义
 * 灌装速率（S.filler × 本线产品 fillFactor × 班次系数——nominalCapPerMin 灌装
 * 项的按线同式，同口径不含 ECO 折扣）。
 * 窗口：当日 = 累计 − dayBase（archiveDay 翻页点快照）；近 7 日 = 当日 + 归档
 * hist 最近 6 天（不足如实报覆盖天数）；三率由分子分母汇算后现算、不平均日率。
 * oee52Rates/oee52Agg 为只读派生；存档 oee52 字段往返、重置 oee52Reset52 清零。
 * 计时走仿真分钟（时间基准总表第 50 项）。 */
function oee52Blank(){ return { plan: 0, fault: 0, maint: 0, co: 0, outage: 0, theo: 0, act: 0, good: 0 }; }
var OEE52 = { cum: [], dayBase: [], hist: [] };
function oee52Cell(arr, i){ if(!arr[i]) arr[i] = oee52Blank(); return arr[i]; }
function oee52Reset52(){
  OEE52.cum = []; OEE52.dayBase = []; OEE52.hist = [];
  lines.forEach(function(l, i){ OEE52.cum[i] = oee52Blank(); OEE52.dayBase[i] = oee52Blank(); });
}
function oeeTick52(dtMin){
  if(!S.running || !(dtMin > 0)) return;
  var outage = (typeof STRESS !== "undefined" && STRESS.powerLeft > 0);
  lines.forEach(function(l, i){
    if(!l.on) return;
    var c = oee52Cell(OEE52.cum, i);
    c.plan += dtMin;
    if(outage){ c.outage += dtMin; return; }
    if(l.faultLeft > 0){ c.fault += dtMin; return; }
    if((l.maintLeft || 0) > 0){ c.maint += dtMin; return; }
    if((l.coLeft || 0) > 0){ c.co += dtMin; return; }
    var pp = lineProd36(l);
    c.theo += S.filler * pp.fillFactor * shiftCapacityFactor() * dtMin;
  });
}
function oee52Today(){
  return lines.map(function(l, i){
    var c = oee52Cell(OEE52.cum, i), b = oee52Cell(OEE52.dayBase, i), o = oee52Blank();
    Object.keys(o).forEach(function(k){ o[k] = Math.max(0, c[k] - b[k]); });
    return o;
  });
}
function oee52ArchiveDay(){
  OEE52.hist.unshift({ at: fmtSimClock(S.simMin), lines: oee52Today() });
  if(OEE52.hist.length > 30) OEE52.hist.length = 30;
  OEE52.dayBase = OEE52.cum.map(function(c){ var o = oee52Blank(); Object.keys(o).forEach(function(k){ o[k] = c[k]; }); return o; });
}
function oee52Agg(win){
  var sums = lines.map(function(){ return oee52Blank(); });
  function add(rows){ rows.forEach(function(r, i){ if(!sums[i] || !r) return; Object.keys(sums[i]).forEach(function(k){ sums[i][k] += r[k] || 0; }); }); }
  add(oee52Today());
  var days = 1;
  if(win === "week"){ for(var h = 0; h < OEE52.hist.length && days < CONFIG.r52.weekDays; h++){ add(OEE52.hist[h].lines); days++; } }
  return { sums: sums, days: days };
}
function oee52Rates(c){
  var avail = c.plan > 0 ? Math.max(0, (c.plan - c.fault - c.maint - c.co - c.outage) / c.plan) : null;
  var perf = c.theo > 0 ? Math.min(1, c.act / c.theo) : null;
  var qual = c.act > 0 ? Math.max(0, Math.min(1, c.good / c.act)) : null;
  return { avail: avail, perf: perf, qual: qual,
           oee: (avail === null || perf === null || qual === null) ? null : avail * perf * qual };
}
/* R96 节内分层：renderR23 已摘至 src/ui/features/oee52-sub-render.js（函数体逐字，调用点不动）。 */

