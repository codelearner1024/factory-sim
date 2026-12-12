"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/sup35-auditpack.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderSup35(){
  var box = $("supStats35"), lotsBox = $("supLots35");
  if(!box) return;
  var sig = JSON.stringify(SUP35.stats) + "|" + SUP35.sel + "|" + RAWLOTS34.lots.length + "|" + MARKET.buysLog.length;
  if(sig === __supSig35) return;
  __supSig35 = sig;
  function line(id){
    var s = supCfg35(id), d = supDerived35(id);
    return "<b>" + s.name + "</b>（价 ×" + s.priceMult.toFixed(2) + " · 名义提前期 " + s.leadMin + " 分" + (s.leadJitterMin ? " + 抖动 " + s.leadJitterMin : "") + " · 风险提前期 " + supLeadEff35(id) + " 分）<br>"
      + "下单 " + d.orders + " 车 · 交付 " + d.delivered + " 车 · 准时 " + d.onTime + " / 迟到 " + d.late
      + "（准时率 " + (d.onTimeRate === null ? "样本不足（&lt;" + CONFIG.r35.statsMinSample + " 单）" : d.onTimeRate + "%") + "）· 少送 " + d.shortEvents + " 车"
      + " · 缺斤率 " + (d.shortRate === null ? "—" : d.shortRate + "%") + "（应到 " + fmt(d.orderedQty) + " / 实到 " + fmt(d.gotQty) + " 瓶当量）"
      + " · 累计采购额 " + fmtMoney(d.spent) + (d.avgLeadMin !== null ? " · 平均实际提前期 " + d.avgLeadMin + " 分" : "");
  }
  box.innerHTML = line("a") + "<br>" + line("b")
    + "<br><span class=\"sub\">当前选择：供应商「" + supCfg35(SUP35.sel).short + "」——断货预警与自动下单按其风险提前期 " + supLeadEff35(SUP35.sel) + " 分核定；两家分列额与采购台账 procure 合计同源（探针 supRun 验做差 0）。</span>";
  if(lotsBox){
    function lotLine(sup, label){
      var ls = rawLotsBySupplier35(sup);
      return label + "：" + (ls.length ? ls.map(function(L){ return "原料批 #" + L.lot + "（余 " + fmt(L.qty) + " 瓶当量" + (L.quar ? " · 隔离中" : "") + "）"; }).join("、") : "暂无批次");
    }
    lotsBox.innerHTML = lotLine("a", "供应商甲") + "<br>" + lotLine("b", "供应商乙") + "<br>" + lotLine(null, "未分供应商（期初罐存）");
  }
}
