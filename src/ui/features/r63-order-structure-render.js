"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r63-order-structure.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderOrd63(){
  var elSize = document.getElementById("ord63Size"); if(!elSize) return;
  var a = ord63Agg(ORD63.win);
  var sig = [ORD63.win, a.arrivals, a.bottles, a.settled, a.lateTotal, Math.floor(S.simMin / 60)].join("|");
  if(sig === __ord63Sig) return; __ord63Sig = sig;
  document.querySelectorAll("#ord63Seg button").forEach(function(b){ b.classList.toggle("on", b.dataset.o63win === ORD63.win); });
  var elProd = document.getElementById("ord63Prod"), elLate = document.getElementById("ord63Late"), elAvg = document.getElementById("ord63Avg");
  var pc = function(x){ return x === null ? "—" : (x * 100).toFixed(1) + "%"; };
  var winLabel = ord63WinDef(ORD63.win).label;
  if(!a.arrivals){
    elSize.textContent = "数据积累中——窗口（" + winLabel + "）内尚无到达客户单，跑一段生产等客户单到达后出数。";
  } else {
    elSize.textContent = a.sizeDist.map(function(c, i){ return ord63BucketLabel(i) + " 瓶：" + c + " 单 · " + pc(a.arrivals ? c / a.arrivals : null); }).join("\n")
      + "\n合计 " + a.arrivals + " 单（分档合计 = 窗口到达总数）";
  }
  if(elProd){
    elProd.textContent = !a.arrivals ? "数据积累中——窗口内尚无到达客户单。"
      : a.byProd.map(function(r){ return r.name + "：订单 " + r.orders + " 单（" + pc(r.ordShare) + "）· 瓶数 " + fmt(r.bottles) + "（" + pc(r.botShare) + "）"; }).join("\n");
  }
  if(elLate){
    if(!a.settled) elLate.textContent = "数据积累中——窗口（" + winLabel + "）内尚无结算订单（结算台账自本轮起在结算事件点逐单落账）。";
    else if(!a.lateTotal) elLate.textContent = "窗口内结算 " + a.settled + " 单 · 迟交 0 单——本窗口无迟交集中格。";
    else {
      var rows = [];
      PRODUCTS.forEach(function(p){
        var cells = [];
        a.lateCross[p.id].forEach(function(c, j){ if(c > 0) cells.push(ord63BucketLabel(j) + " 瓶档 " + c + " 单"); });
        if(cells.length) rows.push(p.name + "：" + cells.join(" · "));
      });
      elLate.textContent = rows.join("\n") + "\n迟交最集中：" + a.hot.name + " × " + a.hot.bucketLabel + " 瓶档（" + a.hot.count + " 单，占窗口迟交 " + pc(a.lateTotal ? a.hot.count / a.lateTotal : null) + "；窗口结算 " + a.settled + " 单 · 迟交合计 " + a.lateTotal + " 单）";
    }
  }
  if(elAvg){
    elAvg.textContent = !a.arrivals ? "数据积累中——窗口内尚无到达客户单。"
      : "均单瓶数 " + fmt(Math.round(a.mean)) + " 瓶 · 中位单量 " + fmt(a.median) + " 瓶（窗口到达 " + a.arrivals + " 单 · 合计 " + fmt(a.bottles) + " 瓶）";
  }
}
