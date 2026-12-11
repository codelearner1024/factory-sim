"use strict";
/* ================= [M1] R49 · 班次交接记录（HAND49） + 审计包清单刷新 =================
 * 【交接记录】HAND49.records：step 的班次跨界判定点（与 SHIFT.changes 同点）在交接
 * 当时调 handoverMake49(fromKey, toInfo) 生成一条结构化记录——内容全部由
 * handoverSnapshot49() 在当刻对真实状态只读采集：未结故障与维修/保养中设备
 * （stations + lines 的 faultLeft/maintLeft，含等备件标记）、在制批次与所处阶段
 * （BP + activeStages 八阶段状态机口径）、双线当前产品与状态（lineStatus 同源）、
 * 无菌罐逐罐水位（ASEPTIC_TANKS36 罐级真相）、临期/已迟订单（当前单 S.orderDueMin
 * + ORDERQ，临期阈值 = CONFIG.r12.dueWarnMinutes 与订单卡同口径）、待执行 CIP
 * （双链 cipLeft/sinceCip 与 cipIntervalMinutes）、原料低水位告警（rawAlertState
 * + RAW.level/etaMin）。生成只读：除 HAND49 自身与一条生产日志外不写任何状态
 * （探针 handoverRun 以生成前后生产状态指纹差 0 自证）。
 * 【接班确认】handoverAck49 只给最新记录记 ackedMin（= 确认时刻 S.simMin）并写日志，
 * 不阻塞任何生产判定；未确认时交接节顶部出确认钮、顶栏时钟旁出提示点。
 * 【存档】HAND49 纯数据随 payload 的 hand49 字段往返；重置 handReset49 清空。
 * 【审计包刷新】见 buildAuditPack35 的 R49 段：新增 lines.json（双线产量归属基底：
 * 每线产品 + 无菌分区账 + 罐级对账）、suppliers.json（双供应商分账独立成文）、
 * handover.json（交接记录）；esg.json 总量补光伏三行（发电/自用/净外购，与 R47
 * 三行对账同源）；manifest.round 升 R49 并在 manifest.excluded 明示：R48 情景推演
 * 是纯读数推演、无任何落账数据，不进审计包。auditPackVerify35 同步加利润对账
 * （包内 ledgers 合计 vs totalProfit）与 ESG 三行恒等（自用 + 净外购 = 总用电）。 */
var HAND49 = { records: [] };
function handR1(v){ return Math.round(v * 10) / 10; }
function handoverSnapshot49(){
  var faults = [];
  stations.forEach(function(st){
    if(st.faultLeft > 0) faults.push({ name: st.name, kind: "故障维修中", leftMin: handR1(st.faultLeft), waitSpare: !!(st.faultMeta && st.faultMeta.waitLeft > 0) });
    else if((st.maintLeft || 0) > 0) faults.push({ name: st.name, kind: "保养中", leftMin: handR1(st.maintLeft), waitSpare: false });
  });
  lines.forEach(function(l, i){
    var nm = l.name || ("灌装线 " + (i + 1));
    if(l.faultLeft > 0) faults.push({ name: nm, kind: "故障维修中", leftMin: handR1(l.faultLeft), waitSpare: !!(l.faultMeta && l.faultMeta.waitLeft > 0) });
    else if((l.maintLeft || 0) > 0) faults.push({ name: nm, kind: "保养中", leftMin: handR1(l.maintLeft), waitSpare: false });
  });
  var L = activeStages(product), stg = curBlendStage();
  var batch = { num: BP.batch, productId: product.id, product: product.name,
                stageIdx: Math.min(BP.idx, L.length - 1) + 1, stageCount: L.length,
                stageId: stg.id, stageName: stg.name, stageLeftMin: handR1(Math.max(0, BP.left)) };
  var lineRows = lines.map(function(l, i){
    var p = prodById(l.pid);
    return { idx: i + 1, name: l.name || ("灌装线 " + (i + 1)), pid: l.pid, product: p ? p.name : l.pid, on: !!l.on, status: lineStatus(l).txt };
  });
  var tanks = ASEPTIC_TANKS36.map(function(tk, i){
    var p = tk.pid ? prodById(tk.pid) : null;
    return { idx: i + 1, pid: tk.pid || null, product: tk.pid ? (p ? p.name : tk.pid) : "空罐", qty: Math.round(tk.qty), cap: Math.round(tankCap36()) };
  });
  var warn = CONFIG.r12.dueWarnMinutes, late = [], dueSoon = [];
  if(S.orderTarget > S.orderDone && S.orderDueMin){
    var rem = S.orderDueMin - S.simMin;
    var cur = { label: "当前单 · " + product.name, target: S.orderTarget, done: S.orderDone, dueMin: Math.round(S.orderDueMin), remainMin: handR1(rem) };
    if(rem < 0) late.push(cur); else if(rem <= warn) dueSoon.push(cur);
  }
  ORDERQ.forEach(function(q, i){
    var p2 = prodById(q.pid), rem2 = q.dueMin - S.simMin;
    var e = { label: "队列单 " + (i + 1) + " · " + (p2 ? p2.name : q.pid), target: q.target, dueMin: Math.round(q.dueMin), remainMin: handR1(rem2) };
    if(rem2 < 0) late.push(e); else if(rem2 <= warn) dueSoon.push(e);
  });
  var cip = [{ chain: 1, cipLeft: handR1(stations[2].cipLeft || 0), nextInMin: S.cipOn ? Math.max(0, handR1(CONFIG.cipIntervalMinutes - (stations[2].sinceCip || 0))) : null }];
  if(typeof STER2 !== "undefined" && STER2.built) cip.push({ chain: 2, cipLeft: handR1(STER2.cipLeft || 0), nextInMin: S.cipOn ? Math.max(0, handR1(CONFIG.cipIntervalMinutes - (STER2.sinceCip || 0))) : null });
  var raw = { level: Math.round(RAW.level * 1000) / 1000, alert: rawAlertState(), tanker: RAW.tanker,
              etaMin: isFinite(RAW.etaMin) ? handR1(RAW.etaMin) : null };
  return { faults: faults, batch: batch, lines: lineRows, tanks: tanks, asepticTotal: Math.round(ASEPTIC.stock),
           ordersLate: late, ordersDueSoon: dueSoon, cip: cip, raw: raw };
}
function handoverSummary49(s){
  var f = s.faults.length ? ("未结故障/维修 " + s.faults.length + " 项（" + s.faults.map(function(x){ return x.name; }).join("、") + "）") : "无未结故障";
  var b = "在制批次 #" + s.batch.num + "「" + s.batch.product + "」处于" + s.batch.stageName + "（第 " + s.batch.stageIdx + "/" + s.batch.stageCount + " 阶段）";
  var ln = "双线：" + s.lines.map(function(x){ return x.idx + " 号「" + x.product + "」"; }).join(" / ") + " · 无菌罐存 " + fmt(s.asepticTotal) + " 瓶";
  var od = (s.ordersLate.length || s.ordersDueSoon.length) ? ("订单：已迟 " + s.ordersLate.length + " 单 · 临期 " + s.ordersDueSoon.length + " 单") : "订单无临期/已迟";
  var cp = s.cip.some(function(c){ return c.cipLeft > 0; }) ? "CIP 进行中" : (s.cip[0].nextInMin !== null ? ("下次 CIP 约 " + Math.ceil(s.cip[0].nextInMin) + " 分后") : "CIP 未开启");
  var rw = s.raw.alert === "ok" ? ("原料水位 " + Math.round(s.raw.level * 100) + "%") : ("原料告警 " + s.raw.alert + "（水位 " + Math.round(s.raw.level * 100) + "%）");
  return f + "；" + b + "；" + ln + "；" + od + "；" + cp + "；" + rw + "。";
}
function handoverMake49(fromKey, toInfo){
  var snap = handoverSnapshot49();
  var rec = { atMin: handR1(S.simMin), day: Math.floor(S.simMin / 1440) + 1, clock: fmtSimClock(S.simMin),
              fromKey: fromKey, fromName: fromKey === "day" ? CONFIG.r13.shifts.dayName : CONFIG.r13.shifts.nightName,
              toKey: toInfo.key, toName: toInfo.name,
              faults: snap.faults, batch: snap.batch, lines: snap.lines, tanks: snap.tanks, asepticTotal: snap.asepticTotal,
              ordersLate: snap.ordersLate, ordersDueSoon: snap.ordersDueSoon, cip: snap.cip, raw: snap.raw,
              summary: "", ackedMin: null };
  rec.summary = handoverSummary49(rec);
  HAND49.records.push(rec);
  while(HAND49.records.length > CONFIG.r49.handover.keepMax) HAND49.records.shift();
  __handSig49 = ""; renderHandover49();
  log("📋 班次交接记录已生成（" + rec.fromName + " → " + rec.toName + " · 第 " + rec.day + " 天 " + rec.clock + "）：" + rec.summary, (rec.ordersLate.length || rec.raw.alert === "stockout" || rec.raw.alert === "critical") ? "bad" : "good");
  return rec;
}
function handPendingAck49(){
  var r = HAND49.records[HAND49.records.length - 1];
  return !!r && r.ackedMin === null;
}
function handoverAck49(){
  var rec = HAND49.records[HAND49.records.length - 1];
  if(!rec || rec.ackedMin !== null) return false;
  rec.ackedMin = handR1(S.simMin);
  __handSig49 = ""; renderHandover49();
  log("✍ 接班确认：「" + rec.toName + "」已确认接手（交接于第 " + rec.day + " 天 " + rec.clock + "，确认于 " + fmtSimClock(rec.ackedMin) + "）——确认只留痕，不影响生产。", "good");
  if(typeof taskMark30 === "function") taskMark30("handAck57");   /* R57：新手任务「确认一次接班」挂接班确认成功同点 */
  return true;
}
var __handSig49 = "";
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
function handReset49(){ HAND49.records = []; __handSig49 = ""; renderHandover49(); }
(function(){
  var b = $("handAckBtn49");
  if(b) b.addEventListener("click", function(){ handoverAck49(); });
})();
function handFp49(){
  return JSON.stringify({ min: Math.round(S.simMin * 100) / 100, fin: S.finished, rej: S.rejected,
    profit: Math.round(totalProfit() * 100) / 100, stock: Math.round(ASEPTIC.stock), raw: Math.round(RAW.level * 1e6) / 1e6,
    q: ORDERQ.length, done: S.orderDone, bp: BP.batch + "/" + BP.idx,
    tanks: ASEPTIC_TANKS36.map(function(t){ return Math.round(t.qty); }),
    faults: stations.map(function(s){ return Math.round((s.faultLeft || 0) * 10); }).join(",") });
}
window.__r49 = function(){
  var last = HAND49.records[HAND49.records.length - 1] || null;
  return { count: HAND49.records.length, pendingAck: handPendingAck49(),
           keepMax: CONFIG.r49.handover.keepMax,
           latest: last ? { atMin: last.atMin, clock: last.clock, fromName: last.fromName, toName: last.toName, summary: last.summary, ackedMin: last.ackedMin } : null,
           records: HAND49.records.map(function(r){ return { atMin: r.atMin, fromKey: r.fromKey, toKey: r.toKey, ackedMin: r.ackedMin, faults: r.faults.length, late: r.ordersLate.length, dueSoon: r.ordersDueSoon.length }; }) };
};
window.__r49Probe = {
  /* A 项探针：① 按时生成——把仿真钟跳到白班开始前 10 分（夜班段 470 分）后 step
   * 跨过 08:00 交界，记录数 +1 且 toKey=day、时刻落在交界后本步内；② 字段取自真实
   * 状态——生成前快照与记录逐项对账（批次阶段/故障/双线/罐数）；③ 零副作用——直接
   * 调 handoverMake49 前后生产状态指纹（handFp49，不含 HAND49 与日志）逐字相等；
   * ④ 确认入档——handoverAck49 后最新记录 ackedMin = 当刻、pendingAck 转假。 */
  handoverRun: function(){
    var keepMin = S.simMin;
    var timed = false, timedAt = null;
    if(window.__r13Probe && window.__r13Probe.setSimMin){
      window.__r13Probe.setSimMin(470);
      var n0 = HAND49.records.length;
      step(15);
      var lr = HAND49.records[HAND49.records.length - 1];
      timed = HAND49.records.length === n0 + 1 && !!lr && lr.toKey === "day" && lr.fromKey === "night" && lr.atMin >= 480 && lr.atMin <= 485;
      timedAt = lr ? lr.atMin : null;
      window.__r13Probe.setSimMin(keepMin);
    }
    var snap = handoverSnapshot49();
    var fp0 = handFp49();
    var rec = handoverMake49(currentShift().key, shiftInfoAt(S.simMin));
    var fp1 = handFp49();
    var fieldsOk = rec.batch.stageName === snap.batch.stageName && rec.batch.num === snap.batch.num
      && rec.batch.stageIdx === snap.batch.stageIdx && rec.lines.length === snap.lines.length && rec.lines.length === lines.length
      && rec.tanks.length === snap.tanks.length && rec.tanks.length === ASEPTIC_TANKS36.length
      && JSON.stringify(rec.faults) === JSON.stringify(snap.faults)
      && rec.ordersLate.length === snap.ordersLate.length && rec.ordersDueSoon.length === snap.ordersDueSoon.length
      && rec.cip.length === snap.cip.length && rec.raw.alert === snap.raw.alert;
    var pure = fp0 === fp1;
    var acked = handoverAck49() && HAND49.records[HAND49.records.length - 1].ackedMin !== null && !handPendingAck49();
    return { timed: timed, timedAt: timedAt, fieldsOk: fieldsOk, pure: pure, acked: acked,
             count: HAND49.records.length, stage: rec.batch.stageName, faults: rec.faults.length,
             ok: timed && fieldsOk && pure && acked };
  },
  /* B 项探针：审计包新清单——文件齐（lines/suppliers/handover 三份新增在册）、
   * manifest 带 excluded 推演排除注、verify 全项对账差 0（采购/利润/ESG 三行恒等）。 */
  auditRun49: function(){
    var pack = buildAuditPack35();
    var v = auditPackVerify35(pack);
    var names = pack.files.map(function(f){ return f.name; });
    var has = function(n){ return names.indexOf(n) >= 0; };
    return { files: names, fileCount: names.length, verify: v,
             hasLines: has("lines.json"), hasSuppliers: has("suppliers.json"), hasHandover: has("handover.json"),
             excludedNoted: !!(pack.manifest.excluded && pack.manifest.excluded.length),
             round: pack.manifest.round,
             ok: v.shaOk && v.procureDiff < 0.01 && v.profitDiff !== null && v.profitDiff < 0.01
                 && v.esgIdentDiff !== null && v.esgIdentDiff < 0.01 && v.genealogyRowsOk
                 && has("lines.json") && has("suppliers.json") && has("handover.json") && !!(pack.manifest.excluded && pack.manifest.excluded.length) };
  }
};
window.__r49Check = function(){
  var c48 = window.__r48Check();
  var out = {}; Object.keys(c48).forEach(function(k){ out[k] = c48[k]; });
  out.r49 = window.__r49();
  var snap = handoverSnapshot49();
  var av = auditPackVerify35(buildAuditPack35());
  out.r49assert = { configOk: !!(CONFIG.r49 && CONFIG.r49.handover.keepMax === 30),
                    panel: !!document.getElementById("handList49") && !!document.getElementById("handAckBtn49"),
                    snapshotOk: snap.lines.length === lines.length && snap.tanks.length === ASEPTIC_TANKS36.length && !!snap.batch.stageName,
                    auditFiles: av.fileCount, auditShaOk: av.shaOk, auditProcureDiff: av.procureDiff, auditProfitDiff: av.profitDiff, auditEsgIdentDiff: av.esgIdentDiff,
                    whOk: window.__whCheck().ok };
  out.r49assert.ok = out.r49assert.configOk && out.r49assert.panel && out.r49assert.snapshotOk && out.r49assert.auditShaOk
    && out.r49assert.auditProcureDiff < 0.01 && out.r49assert.auditProfitDiff < 0.01 && out.r49assert.auditEsgIdentDiff < 0.01 && out.r49assert.whOk;
  return out;
};

