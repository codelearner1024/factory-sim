"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r73-tank.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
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
