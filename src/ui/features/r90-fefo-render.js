"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r90-fefo.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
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
