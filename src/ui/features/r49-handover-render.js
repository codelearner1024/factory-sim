"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r49-handover.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderHandover49(){
  var list = $("handList49"), txt = $("handAckTxt49"), btn = $("handAckBtn49");
  if(!list) return;
  var last = HAND49.records[HAND49.records.length - 1];
  var sig = HAND49.records.length + "|" + (last ? (last.atMin + "/" + last.ackedMin) : "-");
  if(sig === __handSig49) return;
  __handSig49 = sig;
  var pending = handPendingAck49();
  if(btn) btn.style.display = pending ? "" : "none";
  if(txt) txt.textContent = !last ? "尚无交接记录。" : pending
    ? ("最新交接（" + last.fromName + " → " + last.toName + " · 第 " + last.day + " 天 " + last.clock + "）尚未接班确认——确认不阻塞生产，未确认期间顶栏时钟旁有提示点。")
    : ("最新交接（" + last.fromName + " → " + last.toName + "）已于 " + fmtSimClock(last.ackedMin) + " 接班确认。");
  if(!HAND49.records.length){ list.textContent = "尚无交接记录——首次换班时刻（08:00 / 20:00）自动生成。"; return; }
  var out = [];
  for(var i = HAND49.records.length - 1; i >= 0; i--){
    var r = HAND49.records[i];
    out.push("【" + r.fromName + " → " + r.toName + "】第 " + r.day + " 天 " + r.clock + (r.ackedMin !== null ? " · 已确认 " + fmtSimClock(r.ackedMin) : " · 待接班确认"));
    out.push("摘要：" + r.summary);
    if(r.faults.length) out.push("故障明细：" + r.faults.map(function(x){ return x.name + " " + x.kind + " · 剩约 " + Math.ceil(x.leftMin) + " 分" + (x.waitSpare ? "（等备件）" : ""); }).join("；"));
    out.push("无菌罐：" + r.tanks.map(function(t){ return t.idx + " 号 " + t.product + " " + fmt(t.qty) + "/" + fmt(t.cap) + " 瓶"; }).join(" · "));
    r.ordersLate.forEach(function(o){ out.push("已迟订单：" + o.label + "（交期 " + fmtSimClock(o.dueMin) + " · 已迟 " + Math.ceil(-o.remainMin) + " 分）"); });
    r.ordersDueSoon.forEach(function(o){ out.push("临期订单：" + o.label + "（交期 " + fmtSimClock(o.dueMin) + " · 剩 " + Math.ceil(o.remainMin) + " 分）"); });
    out.push("CIP：" + r.cip.map(function(c){ return "链 " + c.chain + (c.cipLeft > 0 ? " 清洗中 · 剩 " + Math.ceil(c.cipLeft) + " 分" : (c.nextInMin !== null ? " 下次约 " + Math.ceil(c.nextInMin) + " 分后" : " 未开启")); }).join("；")
      + " · 原料：水位 " + Math.round(r.raw.level * 100) + "% · 告警 " + r.raw.alert + " · 罐车 " + r.raw.tanker + (r.raw.etaMin !== null ? " · 预计耗尽 " + Math.ceil(r.raw.etaMin) + " 分" : ""));
    out.push("");
  }
  list.textContent = out.join("\n").replace(/\n+$/, "");
}
