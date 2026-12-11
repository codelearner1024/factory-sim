"use strict";
/* ================= [M1] R20 · 仓库扩容投资（EXP）+ 库龄/滞销预警（AGE） =================
 * EXP：货架容量从固定 99 位变可投资变量。状态机只有三态：未扩 / 施工中
 * （EXP.building = { rack, leftMin }，工期在 step 内按仿真分钟倒计时——时间
 * 基准总表第 18 项）/ 已完工（EXP.done 计数）。扣款只发生在确认弹窗的确认
 * 按钮里（startExpansionBuild），调度台按钮只负责弹确认，杜绝误触扣款；
 * 费用进当前产品台账 fixedCost + 会话固定成本（与保养/备件同源），EXP.spent
 * 累计供日报当日做差。施工期新货位「不存在」：SLOTS 与渲染位表都不追加，
 * freeSlotForPut 结构上够不到新排（探针断言点）；完工事件 completeExpansion
 * 一次性做四件事——货架 3D 显形（buildExpansionRack）、围挡施工队撤场、
 * 渲染位表 +33、SLOTS +33（idx 连续、within 0..32），此后逐货位入/出库、
 * FIFO（seq 全局序）、谱系（batchKey 承接）零改动自动覆盖新排。
 * AGE：库龄只读派生，不持第二套状态（唯一例外 AGE.turnHighSince 周转持续
 * 计时，由 renderKpis 节奏 tick）。库龄 = (S.simMin − slot.inAtMin)/1440 天，
 * inAtMin 由 AGV 落位事件写入（与谱系入位同一事件），出库叉起即清零。 */
var EXP = { done: 0, building: null, spent: 0, builds: 0, groups: {} };
var AGE = { turnHighSince: null };
function rackXOf(rack){
  return rack < CONFIG.layout.rackX.length ? CONFIG.layout.rackX[rack]
    : CONFIG.r20.expand.rackX0 + (rack - 3) * CONFIG.r20.expand.rackSpacing;
}
function serviceLaneOf(rack){ return rackXOf(rack) - 4.5; }   /* 与基础三排 CONFIG.r9.serviceLaneX 逐值一致（84−4.5=79.5 …） */
function slotAgeDays(s){
  if(!s || !s.taken || s.inAtMin == null) return null;
  return Math.max(0, (S.simMin - s.inAtMin) / 1440);
}
function slotAgeFrac(s){
  var d = slotAgeDays(s); if(d === null) return 0;
  return d / (CONFIG.r20.age.shelfLifeDays[s.productId] || 180);
}
function ageSummary(){
  var C = CONFIG.r20.age, per = {}, taken = 0, warn = 0, stale = 0, oldest = null, warnSlots = [];
  PRODUCTS.forEach(function(p){ per[p.id] = { pid: p.id, name: p.name, pallets: 0, sumDays: 0, avgDays: 0, oldestDays: 0, oldestLabel: null, warn: 0, stale: 0, life: C.shelfLifeDays[p.id] || 180 }; });
  SLOTS.forEach(function(s){
    if(!s.taken) return;
    taken++;
    var d = slotAgeDays(s); if(d === null) d = 0;
    var f = d / (C.shelfLifeDays[s.productId] || 180), row = per[s.productId];
    if(row){ row.pallets++; row.sumDays += d; if(d > row.oldestDays){ row.oldestDays = d; row.oldestLabel = slotLabel(s); } }
    if(f >= C.warnFrac){ warn++; if(row) row.warn++; warnSlots.push({ slot: s, label: slotLabel(s), pid: s.productId, name: prodNameOf(s.productId), days: d, frac: f, stale: f >= C.staleFrac }); }
    if(f >= C.staleFrac){ stale++; if(row) row.stale++; }
    if(!oldest || d > oldest.days) oldest = { slot: s, label: slotLabel(s), pid: s.productId, name: prodNameOf(s.productId), days: d, frac: f, batchKey: s.batchKey, seq: s.seq };
  });
  var rows = PRODUCTS.map(function(p){ return per[p.id]; }).filter(function(r){ return r.pallets > 0; });
  rows.forEach(function(r){ r.avgDays = r.sumDays / r.pallets; });
  rows.sort(function(a, b){ return b.oldestDays - a.oldestDays; });
  warnSlots.sort(function(a, b){ return b.frac - a.frac; });
  /* 周转天数：会话累计口径——在库托 ÷ 日均出库托；开局 0.5 仿真天内样本不足不判定（turnoverDays = null） */
  var elapsedDays = (S.simMin - 480) / 1440, turnoverDays = null, outPerDay = 0;
  if(elapsedDays >= 0.5 && WH.outCases > 0){ outPerDay = WH.outCases / elapsedDays; turnoverDays = taken / outPerDay; }
  return { per: rows, oldest: oldest, taken: taken, warn: warn, stale: stale, warnSlots: warnSlots,
           turnoverDays: turnoverDays, outPerDay: outPerDay, elapsedDays: Math.round(elapsedDays * 10) / 10 };
}
function ageAdviceTick(sum){
  var C = CONFIG.r20.age;
  var high = sum.turnoverDays !== null && sum.turnoverDays > C.turnoverWarnDays && sum.taken >= 10;
  if(high){ if(AGE.turnHighSince === null) AGE.turnHighSince = S.simMin; }
  else AGE.turnHighSince = null;
  var sustained = AGE.turnHighSince === null ? 0 : (S.simMin - AGE.turnHighSince);
  return { high: high, sustainedMin: Math.round(sustained), advice: high && sustained >= C.turnoverSustainMin };
}
function ageOldestText(){
  var o = ageSummary().oldest;
  if(!o) return "暂无在库托盘";
  return o.name + " · " + o.label + " · 库龄 " + o.days.toFixed(1) + " 天（保质期 " + (CONFIG.r20.age.shelfLifeDays[o.pid] || 180) + " 天 · 已耗 " + Math.round(o.frac * 100) + "%）" + (o.batchKey ? " · 谱系键 " + o.batchKey : " · 期初库存");
}
function openExpansionConfirm(){
  var C = CONFIG.r20.expand;
  if(EXP.building){ log("🏗 扩容施工进行中（" + rackNameOf(EXP.building.rack) + " 排 · 剩 " + Math.ceil(EXP.building.leftMin) + " 仿真分钟），完工后才能发起下一次扩容。", "warn"); return false; }
  if(EXP.done >= C.maxExpansions){ log("仓库已扩至上限：" + (3 + EXP.done) + " 排共 " + SLOTS.length + " 个货位（CONFIG.r20 上限 " + C.maxExpansions + " 次）。", "warn"); return false; }
  var body = $("expBody");
  if(body) body.innerHTML = "新增一整排货架（" + rackNameOf(3 + EXP.done) + " 排 · +" + CONFIG.r20.slotsPerRack + " 个货位，货位总数 " + SLOTS.length + " → " + (SLOTS.length + CONFIG.r20.slotsPerRack) + " 位）。<br>费用 <b>¥" + fmt(C.costYuan) + "</b>：确认后立即计入当前产品（" + product.name + "）成本台账，并进当日生产日报。<br>工期 <b>" + C.buildMinutes + " 仿真分钟</b>（走仿真时钟）：施工期间新排区域有围挡与施工人员、新货位不可用，入库只落既有货位；完工后新货位自动参与逐货位入库与 FIFO 出库。";
  var m = $("expModal"); if(m) m.classList.add("show");
  return true;
}
function startExpansionBuild(){
  var C = CONFIG.r20.expand;
  var m = $("expModal"); if(m) m.classList.remove("show");
  if(EXP.building || EXP.done >= C.maxExpansions) return false;
  var rack = 3 + EXP.done;
  curL().fixedCost += C.costYuan; S.fixedCost += C.costYuan; EXP.spent += C.costYuan; EXP.builds++;
  EXP.building = { rack: rack, leftMin: C.buildMinutes };
  buildExpansionSite(rack);
  log("🏗 仓库扩容开工：新增 " + rackNameOf(rack) + " 排货架（+" + CONFIG.r20.slotsPerRack + " 位），费用 ¥" + fmt(C.costYuan) + " 已计入「" + product.name + "」成本台账；工期 " + C.buildMinutes + " 仿真分钟，施工区已围挡、新货位尚不可用。", "warn");
  renderKpis();
  return true;
}
function stepExpansion(dtMin){
  if(!EXP.building) return;
  EXP.building.leftMin -= dtMin;
  if(EXP.building.leftMin <= 0) completeExpansion();
}
function completeExpansion(){
  taskMark30("invest");   /* R30：新手任务「完成一次投资」挂扩容完工事件（四线/码垛改造完工同挂） */
  var C = CONFIG.r20.expand, rack = EXP.building.rack, rx = rackXOf(rack);
  buildExpansionRack(rack);        /* 货架 3D 显形（梁柱/层板/车道标线，与基础排同材质同构） */
  removeExpansionSite();           /* 围挡与施工人员撤场 */
  var base = SLOTS.length;
  for(var li = 0; li < C.levels.length; li++) for(var zi = 0; zi < C.zCount; zi++){
    D.whCasePos.push([rx, C.levels[li] + 0.48, C.zStart + zi * C.zStep]);
    D.whTapePos.push([rx, C.levels[li] + 0.98, C.zStart + zi * C.zStep]);
  }
  for(var j = 0; j < CONFIG.r20.slotsPerRack; j++){
    SLOTS.push({ idx: base + j, pos: D.whCasePos[base + j], rack: rack, within: j, taken: false, reserved: false, seq: 0, productId: null, batchKey: null, inAtMin: null });
  }
  NAV_OBSTACLES_AGV.push([rx - 1.3, -28, rx + 1.3, 28]);   /* 新排进 AGV 净距核算（排面矩形，与基础三排同式） */
  EXP.done++; EXP.building = null; LOGI.rackDirty = true;
  log("🏗 仓库扩容完工：" + rackNameOf(rack) + " 排货架上线，货位总数 " + SLOTS.length + " 位（渲染位 = 账本货位）。新货位即刻参与逐货位入库与全局 FIFO 出库。", "good");
}
function resetWarehouseExpansion(){
  Object.keys(EXP.groups).forEach(function(k){
    var grp = EXP.groups[k];
    if(grp){ grp.traverse(function(o){ var ix = D.rackMeshes.indexOf(o); if(ix >= 0) D.rackMeshes.splice(ix, 1); }); scene.remove(grp); }
  });
  EXP.groups = {};
  removeExpansionSite();
  if(D.baseSlotCount){ D.whCasePos.length = D.baseSlotCount; D.whTapePos.length = D.baseSlotCount; }
  for(var i = NAV_OBSTACLES_AGV.length - 1; i >= 0; i--){ if(NAV_OBSTACLES_AGV[i][0] > 120) NAV_OBSTACLES_AGV.splice(i, 1); }   /* 撤下扩容排的净距矩形（基础排最东 117.3） */
  EXP.done = 0; EXP.building = null; EXP.spent = 0; EXP.builds = 0; AGE.turnHighSince = null;
}
