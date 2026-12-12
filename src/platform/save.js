"use strict";
/* ================= [M1] R25 · 运行存档导出 / 导入（SAVE） =================
 * 静态页没有跨设备自动持久化（R10 结论），正道是文件存档：导出当前运行状态
 * 为 JSON（生产状态 S / 各产品台账 / 仓库逐货位 SLOTS / 暂存与交接 / 批次
 * 谱系 TRACE / 订单与队列 / 投资与施工进度 EXP·EXP4·PALUP / 日报归档 /
 * 满意度 / 市场与质检等），信封带格式标识、版本与 cyrb53 双种子校验和；
 * 导入先做前置校验（版本 / 校验和 / 结构 / 货位与产线数对齐），不过关拒绝
 * 并说明原因；过关后走与「↺ 重置」完全相同的复位路径，再按存档重建结构
 * （第 4 条线重排 + 完工或施工现场、仓库扩容排、码垛改造现场），经
 * applyProduct 回到存档产品，逐项回填，最后 syncWhStock + __whCheck 守恒
 * 自检并把结果写进存档区状态行。产品对象引用在序列化时换成 {__prod25:id}、
 * 恢复时由 saveRevive 换回 PRODUCTS 引用。车辆在途托盘导出时单列 carried：
 * 导入时入库在途回暂存位、出库 / 叉车在途回交接位（无空位则回货架空位），
 * 守恒恒等式不破。已知取舍：SMED 当班计时牌与 STRESS 连环故障的待发第二击
 * （持有设备对象引用）不入存档，恢复后从干净状态继续，不影响任何账目。 */
var SAVE25 = { lastMsg: "", lastEnv: null };   /* R59：lastEnv = 本会话最近一次导出/导入成功的 FSIM_SAVE 信封（仅内存留存，供欢迎层续档检测；不落存储，沿 R10 口径） */
function saveHash53(str, seed){
  var h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for(var i = 0, ch; i < str.length; i++){
    ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}
function saveChecksum(str){ return saveHash53(str, 1) + "-" + saveHash53(str, 7); }
function saveStringify(payload){
  return JSON.stringify(payload, function(k, v){
    if(v && typeof v === "object" && PRODUCTS.indexOf(v) >= 0) return { __prod25: v.id };
    return v;
  });
}
function saveRevive(o){
  if(!o || typeof o !== "object") return o;
  if(o.__prod25) return prodById(o.__prod25) || PRODUCTS[0];
  Object.keys(o).forEach(function(k){ o[k] = saveRevive(o[k]); });
  return o;
}
function clone25(o){ return o == null ? o : JSON.parse(JSON.stringify(o)); }
function pick25(obj, keys){
  var r = {};
  keys.forEach(function(k){ if(obj && obj[k] !== undefined) r[k] = clone25(obj[k]); });
  return r;
}
function assignInto25(target, src){
  if(!src) return target;
  Object.keys(src).forEach(function(k){ target[k] = src[k]; });
  return target;
}
/* R96 · 架构重构 Phase 2：saveCapture 注册表化——原 saveCapture 返回对象字面量的每个字段
 * 在此逐项登记（字段名 / 状态归属模块 / 捕获函数），捕获表达式逐字搬自原字面量（仅 sCopy/carried
 * 两个局部量改经 ctx 传入）；saveCapture 按登记顺序逐项求值拼 payload，字段序、求值序、
 * FSIM_SAVE v1 信封与改前逐字段等价（SaveCheck 十二项 + saveRoundTrip 把关）。
 * 新增状态段入档时在此登记一行，不要再往 saveCapture 本体里加字段。 */
var SAVE_CAPTURE_REGISTRY96 = [];
function saveRegister96(key, owner, capture){ SAVE_CAPTURE_REGISTRY96.push([key, owner, capture]); }
saveRegister96("productId", "core/state/products", function(ctx){ return product.id; });
saveRegister96("S", "core/state/global-s", function(ctx){ return ctx.sCopy; });
saveRegister96("ledger", "core/state/ledger", function(ctx){ return ledger; });
saveRegister96("orderq", "core/kernel/qc-orderq", function(ctx){ return ORDERQ; });
saveRegister96("ordersDone", "core/kernel/qc-orderq", function(ctx){ return ORDERS_DONE; });
saveRegister96("waves", "core/kernel/qc-orderq", function(ctx){ return WAVES; });
saveRegister96("coStats", "core/kernel/changeover", function(ctx){ return CO_STATS; });
saveRegister96("qc", "core/kernel/qc-orderq", function(ctx){ return QC; });
saveRegister96("eco", "core/kernel/penalty-eco-spares", function(ctx){ return ECO; });
saveRegister96("spares", "core/kernel/penalty-eco-spares", function(ctx){ return SPARES; });
saveRegister96("faultlog", "core/kernel/penalty-eco-spares", function(ctx){ return FAULTLOG; });
saveRegister96("market", "core/kernel/market", function(ctx){ return MARKET; });
saveRegister96("sat", "core/kernel/qc-orderq", function(ctx){ return SAT; });
saveRegister96("audit17", "core/features/market-audit17", function(ctx){ return AUDIT17; });
saveRegister96("veh", "core/kernel/veh-sat", function(ctx){ return VEH; });
saveRegister96("ship", "core/state/util-raw-wh", function(ctx){ return SHIP; });
saveRegister96("aseptic", "core/state/aseptic", function(ctx){ return (function(){ ASEPTIC.feed36 = ASEPTIC_FEED36; return ASEPTIC; })(); });
saveRegister96("raw", "core/state/util-raw-wh", function(ctx){ return RAW; });
saveRegister96("sterFeed", "core/state/aseptic", function(ctx){ return STER_FEED; });
saveRegister96("sterDyn", "core/kernel/ster37-ster2", function(ctx){ return STER_DYN; });
saveRegister96("bp", "core/kernel/blend-batch-bp", function(ctx){ return BP; });
saveRegister96("pal", "core/kernel/palletizer-pal", function(ctx){ return PAL; });
saveRegister96("wh", "core/state/util-raw-wh", function(ctx){ return pick25(WH, ["inCases", "outCases", "stockCases", "producedCases", "head", "sinceProduce"]); });
saveRegister96("stations", "core/kernel/station-line", function(ctx){ return stations.map(function(st){ return pick25(st, ["queue", "done", "faults", "faultLeft", "maintLeft", "lastMove", "lastCap", "lastDt", "cipLeft", "sinceCip"]); }); });
saveRegister96("lines", "core/kernel/station-line", function(ctx){ return lines.map(function(l){ return pick25(l, ["on", "queue", "capQ", "done", "faults", "faultLeft", "maintLeft", "lastMove", "pid", "coLeft", "coTo", "drainTo"]); }); });
saveRegister96("health", "core/kernel/pm", function(ctx){ return HEALTH.map(function(e){ return { name: e.name, health: e.health, warned: e.warned, runMin: e.runMin || 0, lastMaintMin: (e.lastMaintMin === undefined ? null : e.lastMaintMin), lastRepairMin: (e.lastRepairMin === undefined ? null : e.lastRepairMin), plannedMin: (e.plannedMin === undefined ? null : e.plannedMin), bornMin: (e.bornMin === undefined ? null : e.bornMin) }; }); });
saveRegister96("pm", "core/kernel/pm", function(ctx){ return PM; });
saveRegister96("trace", "core/state/trace", function(ctx){ return { epoch: TRACE.epoch, records: TRACE.records, yieldByKey: TRACE.yieldByKey, lastQcSamples: TRACE.lastQcSamples, qcTimes: TRACE.qcTimes }; });
saveRegister96("slots", "core/state/logi-slots", function(ctx){ return SLOTS.map(function(s){ return pick25(s, ["taken", "reserved", "seq", "productId", "batchKey", "inAtMin", "quar"]); }); });
saveRegister96("logi", "core/state/logi-slots", function(ctx){ return { nextSeq: LOGI.nextSeq, stage: LOGI.stage, handover: LOGI.handover }; });
saveRegister96("carried", "render/logistics-controller", function(ctx){ return ctx.carried; });
saveRegister96("dayrep", "core/features/dayrep", function(ctx){ return { base: DAYREP.base, history: DAYREP.history }; });
saveRegister96("alertc", "core/features/alertc24", function(ctx){ return { items: ALERTC.items, day: ALERTC.day, history: ALERTC.history }; });
saveRegister96("down23", "core/features/alert23", function(ctx){ return DOWN23; });
saveRegister96("tgt23", "core/features/alert23", function(ctx){ return TGT23; });
saveRegister96("age", "core/features/exp20-age", function(ctx){ return AGE; });
saveRegister96("exp", "core/features/exp20-age", function(ctx){ return pick25(EXP, ["done", "building", "spent", "builds"]); });
saveRegister96("exp4", "core/kernel/exp4", function(ctx){ return pick25(EXP4, ["built", "building", "spent"]); });
saveRegister96("palup", "core/kernel/palup", function(ctx){ return clone25(PALUP); });
saveRegister96("ster2", "core/kernel/ster37-ster2", function(ctx){ return clone25(STER2); });
saveRegister96("sterq37", "core/kernel/ster37-ster2", function(ctx){ return { segs: clone25(STER37.segs), doneSegs: clone25(STER37.doneSegs), jumps: clone25(STER37.jumps) }; });
saveRegister96("sched38", "core/features/sched38", function(ctx){ return { preset: SCHED38.preset.slice() }; });
saveRegister96("promo", "core/features/promo21", function(ctx){ return PROMO; });
saveRegister96("stress", "core/features/stress22", function(ctx){ return pick25(STRESS, ["records", "rawCutUntil", "surgeUntil", "powerLeft"]); });
saveRegister96("staff", "core/kernel/shift-staff", function(ctx){ return STAFF; });
saveRegister96("shiftTotals", "core/kernel/shift-staff", function(ctx){ return SHIFT.totals; });
saveRegister96("palRate", "core/config/r14", function(ctx){ return CONFIG.r14.rateCasesPerMin; });
saveRegister96("esg", "core/kernel/penalty-eco-spares", function(ctx){ return ESG; });
saveRegister96("mix", "core/features/mix26", function(ctx){ return { defaultPid: MIX.defaultPid }; });
saveRegister96("mixstat", "core/features/mix26", function(ctx){ return MIXSTAT; });
saveRegister96("cash29", "core/features(r29)", function(ctx){ return clone25(CASH); });
saveRegister96("tasks30", "core/features(r30)", function(ctx){ return clone25(TASKS30); });
saveRegister96("chal32", "core/features(r32)", function(ctx){ return clone25(CHAL32); });
saveRegister96("recall33", "core/features(r33)", function(ctx){ return clone25(RECALL); });
saveRegister96("raw34", "core/features(r34)", function(ctx){ return { lots: clone25(RAWLOTS34), rec: clone25(RAWREC34), audit: { atMin: TRACEAUDIT34.atMin, ok: TRACEAUDIT34.ok } }; });
saveRegister96("sup35", "core/features(r35)", function(ctx){ return clone25(SUP35); });
saveRegister96("mig36", "core/features(r36)", function(ctx){ return clone25(MIG36); });
saveRegister96("hand49", "core/features(r49)", function(ctx){ return clone25(HAND49); });
saveRegister96("ord50", "core/features(r50)", function(ctx){ return clone25(ORD50); });
saveRegister96("oee52", "core/features(r52)", function(ctx){ return clone25(OEE52); });
saveRegister96("shift53", "core/features(r53)", function(ctx){ return (typeof SHIFT53 !== "undefined") ? clone25(SHIFT53) : null; });
saveRegister96("slot53", "core/features(r53)", function(ctx){ return (typeof SLOT53 !== "undefined") ? clone25(SLOT53) : null; });
saveRegister96("cover54", "core/features(r54)", function(ctx){ return (typeof COVER54 !== "undefined") ? clone25(COVER54) : null; });
saveRegister96("fc55", "core/features(r55)", function(ctx){ return (typeof FC55 !== "undefined") ? clone25(FC55) : null; });
saveRegister96("uc55", "core/features(r55)", function(ctx){ return (typeof UC55 !== "undefined") ? clone25(UC55) : null; });
saveRegister96("alm56", "core/features(r56)", function(ctx){ return (typeof ALM56 !== "undefined") ? clone25(ALM56) : null; });
saveRegister96("ev56", "core/features(r56)", function(ctx){ return (typeof EV56 !== "undefined") ? clone25(EV56) : null; });
saveRegister96("ord63", "core/features(r63)", function(ctx){ return (typeof ORD63 !== "undefined") ? clone25({ settled: ORD63.settled }) : null; });
saveRegister96("co64", "core/features(r64)", function(ctx){ return (typeof CO64 !== "undefined") ? clone25({ events: CO64.events }) : null; });
saveRegister96("chal64", "core/features(r64)", function(ctx){ return (typeof CHAL64 !== "undefined") ? clone25(CHAL64) : null; });
saveRegister96("chal75", "core/features(r75)", function(ctx){ return (typeof CHAL75 !== "undefined") ? clone25(CHAL75) : null; });
saveRegister96("chal85", "core/features(r85)", function(ctx){ return (typeof CHAL85 !== "undefined") ? clone25(CHAL85) : null; });
saveRegister96("bn66", "core/features(r66)", function(ctx){ return (typeof BN66 !== "undefined" && BN66.cum) ? clone25({ cum: BN66.cum, dayBase: BN66.dayBase, dayElapsed: BN66.dayElapsed, lowCum: BN66.lowCum, lowBase: BN66.lowBase }) : null; });
saveRegister96("lu67", "core/features(r67)", function(ctx){ return (typeof LU67 !== "undefined") ? clone25({ veh: LU67.veh, dayBase: LU67.dayBase, dayElapsed: LU67.dayElapsed, palBusy: LU67.palBusy, palBase: LU67.palBase, palTasks: LU67.palTasks, palTasksBase: LU67.palTasksBase, events: LU67.events, seq: LU67.seq }) : null; });
saveRegister96("fn68", "core/features(r68)", function(ctx){ return (typeof FN68 !== "undefined") ? clone25({ recs: FN68.recs, seq: FN68.seq, curSeq: FN68.curSeq }) : null; });
saveRegister96("tk73", "core/features(r73)", function(ctx){ return (typeof TK73 !== "undefined" && TK73) ? clone25({ sinceMin: TK73.sinceMin, tankEv: TK73.tankEv, tankSeed: TK73.tankSeed, tankOcc: TK73.tankOcc, stationEv: TK73.stationEv, blendEvts: TK73.blendEvts, blendOpen: TK73.blendOpen }) : null; });
saveRegister96("fca70", "core/features(r70)", function(ctx){ return (typeof FCA70 !== "undefined") ? clone25({ snaps: FCA70.snaps, rows: FCA70.rows, lastDay: FCA70.lastDay }) : null; });
saveRegister96("scen78", "core/features(r78)", function(ctx){ return (typeof SCEN78 !== "undefined") ? clone25(SCEN78) : null   /* R78：剧本元状态（剧本名/封选标/开局时刻，纯数据；物理增量随 S/ORDERQ/RAW/MARKET/HEALTH/SPARES 各自既有字段往返，旧存档无此字段按标准局） */; });
function saveCapture(){
  var carried = [];
  if(typeof D !== "undefined" && D.agvs) D.agvs.forEach(function(a){
    if(a.carry && a.task) carried.push({ kind: a.task.type === "out" ? "out" : "in", pallet: pick25(a.carry, ["seq", "productId", "batchKey"]) });
  });
  if(typeof D !== "undefined" && D.forklifts) D.forklifts.forEach(function(f){
    if(f.role === "dock" && f.carryPallet) carried.push({ kind: "fork", pallet: pick25(f.carryPallet, ["seq", "productId", "batchKey"]) });
  });
  var sCopy = Object.assign({}, S, { selected: null });
  var payload = {};
  var ctx = { carried: carried, sCopy: sCopy };
  SAVE_CAPTURE_REGISTRY96.forEach(function(e){ payload[e[0]] = e[2](ctx); });
  return payload;
}
function saveBuildEnvelope(){
  var payload = JSON.parse(saveStringify(saveCapture()));   /* 先落成纯数据（产品引用已换 id 标记），校验和与导出文件同口径 */
  return { magic: CONFIG.r25.save.magic, version: CONFIG.r25.save.version, app: "R25",
           savedAt: new Date().toISOString(), simMin: Math.round(S.simMin),
           checksum: saveChecksum(saveStringify(payload)), payload: payload };
}
function saveValidate(env){
  var C = CONFIG.r25.save;
  if(!env || typeof env !== "object") return "文件内容不是 JSON 存档对象";
  if(env.magic !== C.magic) return "格式标识不符（不是本模拟的存档文件）";
  if(env.version !== C.version) return "存档版本 " + env.version + " 与当前支持版本 " + C.version + " 不符";
  if(!env.payload || typeof env.payload !== "object") return "存档缺少 payload（状态数据）";
  if(saveChecksum(saveStringify(env.payload)) !== env.checksum) return "校验和不符（文件被修改或已损坏）";
  var req = ["S", "ledger", "slots", "logi", "trace", "dayrep", "productId"];
  for(var i = 0; i < req.length; i++) if(env.payload[req[i]] === undefined) return "存档结构缺失：" + req[i];
  var baseSlots = (typeof D !== "undefined" && D.baseSlotCount) || CONFIG.r20.slotsPerRack * 3;
  var wantSlots = baseSlots + CONFIG.r20.slotsPerRack * ((env.payload.exp && env.payload.exp.done) || 0);
  if(!env.payload.slots || env.payload.slots.length !== wantSlots) return "货位数不符：存档 " + (env.payload.slots ? env.payload.slots.length : 0) + " 位 vs 按其扩容进度应为 " + wantSlots + " 位";
  /* R36 双线迁移：旧存档 3/4 条线均可导入——只取前两条线、第 4 条线投资作废；新档为 2 条 */
  if(!env.payload.lines || env.payload.lines.length < 2 || env.payload.lines.length > 4) return "产线数不符：存档 " + (env.payload.lines ? env.payload.lines.length : 0) + " 条（R36 双线版接受 2~4 条并迁移为 2 条）";
  return null;
}
function saveRestore(p){
  if(DEMO.on) endDemo(false);
  $("resetBtn").click();   /* 与手动重置完全相同的复位路径 */
  /* 结构重建：先把存档里的工厂「形状」建回来，再回填状态 */
  /* R46 清剿：此处原 if(false && …) 死代码块（内含 line4Respace / completeLine4 / buildLine4Site
   * 陈旧调用）整段删除——旧档第 4 条线的迁移退款由下方 mig36 块 live 处理（退 fixedCost +
   * MIG36 留痕），线体不重建口径不变；死块留着只会让全仓扫描反复误报陈旧引用。 */
  var expDone = (p.exp && p.exp.done) || 0;
  for(var i = 0; i < expDone; i++){ EXP.building = { rack: 3 + i, leftMin: 0 }; completeExpansion(); }
  if(p.exp && p.exp.building){ EXP.building = clone25(p.exp.building); buildExpansionSite(p.exp.building.rack); }
  if(p.palup && p.palup.building) buildPalUpSite();
  applyProduct(prodById(p.productId) || PRODUCTS[0]);
  /* 逐项回填（saveRevive 把 {__prod25} 换回产品对象引用） */
  var R = function(o){ return saveRevive(clone25(o)); };
  assignInto25(S, R(p.S));
  PRODUCTS.forEach(function(pr){ if(p.ledger && p.ledger[pr.id]) assignInto25(ledger[pr.id], clone25(p.ledger[pr.id])); });
  ORDERQ.length = 0; (p.orderq || []).forEach(function(q){ ORDERQ.push(clone25(q)); });
  ORDERS_DONE = p.ordersDone || 0; WAVES = p.waves || 0;
  assignInto25(CO_STATS, clone25(p.coStats)); assignInto25(QC, clone25(p.qc)); assignInto25(ECO, clone25(p.eco));
  assignInto25(SPARES, clone25(p.spares)); assignInto25(FAULTLOG, clone25(p.faultlog));
  assignInto25(MARKET, clone25(p.market)); assignInto25(SAT, clone25(p.sat));
  assignInto25(AUDIT17, clone25(p.audit17)); assignInto25(VEH, clone25(p.veh));
  assignInto25(SHIP, clone25(p.ship)); assignInto25(ASEPTIC, clone25(p.aseptic));
  assignInto25(RAW, clone25(p.raw)); assignInto25(STER_FEED, R(p.sterFeed)); assignInto25(STER_DYN, clone25(p.sterDyn));
  assignInto25(BP, clone25(p.bp)); assignInto25(PAL, clone25(p.pal));
  assignInto25(WH, clone25(p.wh));
  (p.stations || []).forEach(function(ss, i){ if(stations[i]) assignInto25(stations[i], clone25(ss)); });
  (p.lines || []).forEach(function(ls, i){ if(lines[i]) assignInto25(lines[i], clone25(ls)); });
  /* R36 存档迁移：罐群认领优先读存档 tanks36；旧档只有 byProd/总量时按产品量逐罐认领
   * 分配（同产品罐/空罐口径，同额同量、守恒不变）；本线产品缺失/非法时回开局分工。 */
  if(p.aseptic && p.aseptic.tanks36 && p.aseptic.tanks36.length === CONFIG.asepticCount){
    ASEPTIC_TANKS36 = p.aseptic.tanks36.map(function(tk){ return { pid: (tk.pid && prodById(tk.pid)) ? tk.pid : null, lastPid: (tk.lastPid && prodById(tk.lastPid)) ? tk.lastPid : (tk.pid || null), qty: Math.max(0, Math.min(tankCap36(), tk.qty || 0)) }; });
    if(p.aseptic.feed36) ASEPTIC_FEED36 = clone25(p.aseptic.feed36) || {};
    asepticSync36();
  } else {
    var savedBp36 = (p.aseptic && p.aseptic.byProd) ? clone25(p.aseptic.byProd) : null;
    var savedStock36 = ASEPTIC.stock || 0;
    tanksReset36();
    ASEPTIC_TANKS36.forEach(function(tk){ tk.pid = null; tk.lastPid = null; tk.qty = 0; });
    asepticSync36();
    if(savedBp36) PRODUCTS.forEach(function(pr){ if((savedBp36[pr.id] || 0) > 0) asepticAdd36(pr.id, savedBp36[pr.id]); });
    else if(savedStock36 > 0) asepticAdd36(product.id, savedStock36);
  }
  lines.forEach(function(l, li){ if(!l.pid || !prodById(l.pid)) l.pid = (li === 1 ? "orange" : "lemon"); l.coLeft = l.coLeft || 0; if(l.coTo && !prodById(l.coTo)) l.coTo = null; });
  refreshLineColors36(); __lineProdSig36 = "";
  (p.health || []).forEach(function(h){
    for(var i = 0; i < HEALTH.length; i++) if(HEALTH[i].name === h.name){ HEALTH[i].health = h.health; HEALTH[i].warned = h.warned; if(h.runMin !== undefined) HEALTH[i].runMin = h.runMin; if(h.lastMaintMin !== undefined) HEALTH[i].lastMaintMin = h.lastMaintMin; if(h.lastRepairMin !== undefined) HEALTH[i].lastRepairMin = h.lastRepairMin; if(h.plannedMin !== undefined) HEALTH[i].plannedMin = h.plannedMin; if(h.bornMin !== undefined && h.bornMin !== null) HEALTH[i].bornMin = h.bornMin; break; }
  });   /* R54：运行时长/上次保养维修/计划标记/建账时刻回填（旧存档无此字段保持当前态） */
  assignInto25(PM, clone25(p.pm));
  TRACE.epoch = p.trace.epoch || 0; TRACE.records = clone25(p.trace.records) || [];
  TRACE.yieldByKey = clone25(p.trace.yieldByKey) || {}; TRACE.lastQcSamples = p.trace.lastQcSamples || 0; TRACE.qcTimes = clone25(p.trace.qcTimes) || [];   /* R34 */
  TRACE.byKey = {}; TRACE.records.forEach(function(r){ TRACE.byKey[r.key] = r; });
  p.slots.forEach(function(ss, i){
    var s = SLOTS[i]; if(!s) return;
    s.taken = !!ss.taken; s.reserved = !!ss.reserved; s.seq = ss.seq || 0;
    s.productId = ss.productId || null; s.batchKey = ss.batchKey || null; s.inAtMin = (ss.inAtMin === undefined ? null : ss.inAtMin);
    s.quar = ss.quar || null;   /* R33：隔离标记随货位恢复（旧存档无此字段 = 未隔离） */
  });
  if(p.recall33){ RECALL.active = clone25(p.recall33.active) || null; RECALL.events = clone25(p.recall33.events) || []; RECALL.quar = clone25(p.recall33.quar) || []; RECALL.nextId = p.recall33.nextId || 1; RECALL.selKey = p.recall33.selKey || null; syncQuarVisual33(); __recallSig33 = ""; }   /* R33：召回状态回填（封存垛显隐随之同源对齐） */
  if(p.raw34){ RAWLOTS34.lots = clone25(p.raw34.lots.lots) || []; RAWLOTS34.pending = clone25(p.raw34.lots.pending) || []; RAWREC34.active = clone25(p.raw34.rec.active) || null; RAWREC34.events = clone25(p.raw34.rec.events) || []; RAWREC34.frozen = clone25(p.raw34.rec.frozen) || {}; RAWREC34.nextId = p.raw34.rec.nextId || 1; RAWREC34.selLot = (p.raw34.rec.selLot === undefined ? null : p.raw34.rec.selLot); if(p.raw34.audit){ TRACEAUDIT34.atMin = p.raw34.audit.atMin; TRACEAUDIT34.ok = p.raw34.audit.ok; if(TRACEAUDIT34.atMin !== null && typeof traceAudit34 === "function") traceAudit34(); } __rawRecallSig34 = ""; __auditSig34 = ""; rawLotResync34(); }   /* R34：原料批账/召回/冻结回填（批账与液位由 resync 收敛对账） */
  if(p.sup35){ var sp = clone25(p.sup35); if(sp && sp.stats){ SUP35.sel = (sp.sel === "b" ? "b" : "a"); SUP35.stats = { a: Object.assign(supStatsNew35(), sp.stats.a || {}), b: Object.assign(supStatsNew35(), sp.stats.b || {}) }; } __supSig35 = ""; syncSupSeg35(); }   /* R35：供应商选择/台账回填（旧存档无此字段保持当前态） */
  if(p.hand49){ HAND49.records = clone25(p.hand49.records) || []; __handSig49 = ""; renderHandover49(); }   /* R49：交接记录与确认状态回填（旧存档无此字段保持当前态） */
  if(p.ord50){ ORD50.settled = p.ord50.settled || 0; ORD50.late = p.ord50.late || 0; }   /* R50：迟交计数回填（旧存档无此字段保持当前态） */
  if(p.oee52){ OEE52.cum = clone25(p.oee52.cum) || []; OEE52.dayBase = clone25(p.oee52.dayBase) || []; OEE52.hist = clone25(p.oee52.hist) || []; lines.forEach(function(l, i){ oee52Cell(OEE52.cum, i); oee52Cell(OEE52.dayBase, i); }); if(typeof renderOee52 === "function") renderOee52(); }   /* R52：OEE 子账回填（旧存档无此字段保持当前态；格数按当前线数补齐） */
  if(typeof SHIFT53 !== "undefined"){ if(p.shift53 && p.shift53.snaps && p.shift53.snaps.length){ SHIFT53.snaps = clone25(p.shift53.snaps) || []; SHIFT53.hist = clone25(p.shift53.hist) || []; SHIFT53.rebased = !!p.shift53.rebased; } else { SHIFT53.snaps = []; SHIFT53.hist = []; SHIFT53.rebased = true; shift53Ensure(); } __shift53Sig = ""; if(typeof renderShift53 === "function") renderShift53(); }   /* R53：班次绩效回填——有快照链则原样恢复；旧档无字段则以恢复后累计量为基线重新起算（rebased 标注，不回溯伪造历史班次） */
  if(typeof SLOT53 !== "undefined" && p.slot53){ SLOT53.per = clone25(p.slot53.per) || {}; SLOT53.events = clone25(p.slot53.events) || []; SLOT53.seedMin = (p.slot53.seedMin === undefined ? SLOT53.seedMin : p.slot53.seedMin); __slot53Sig = ""; if(typeof renderSlot53 === "function") renderSlot53(); }   /* R53：库位周转回填（旧存档无此字段保持当前态） */
  if(typeof COVER54 !== "undefined" && p.cover54){ COVER54.cum = p.cover54.cum || 0; COVER54.samples = clone25(p.cover54.samples) || []; COVER54.lastSampleMin = (p.cover54.lastSampleMin === undefined ? null : p.cover54.lastSampleMin); COVER54.bornMin = (p.cover54.bornMin === undefined ? null : p.cover54.bornMin); if(!COVER54.samples.length) cover54Ensure(); __cover54Sig = ""; __maint54Sig = ""; if(typeof renderCover54 === "function") renderCover54(); if(typeof renderMaint54 === "function") renderMaint54(); }   /* R54：覆盖滚动账回填 + 保养计划标记随 health 回填后重渲染（旧存档无此字段保持当前态） */
  if(typeof FC55 !== "undefined" && p.fc55){ FC55.days = clone25(p.fc55.days) || {}; FC55.firstDay = (p.fc55.firstDay === undefined ? null : p.fc55.firstDay); FC55.bornMin = (p.fc55.bornMin === undefined ? null : p.fc55.bornMin); __fc55Sig = ""; if(typeof renderFc55 === "function") renderFc55(); }   /* R55：到达台账回填（旧存档无此字段保持当前态重新积累） */
  if(typeof UC55 !== "undefined" && p.uc55){ UC55.dayBase = clone25(p.uc55.dayBase) || null; UC55.baseLedger = (p.uc55.baseLedger === undefined ? null : p.uc55.baseLedger); UC55.hist = clone25(p.uc55.hist) || []; __uc55Sig = ""; if(typeof renderUc55 === "function") renderUc55(); }   /* R55：单瓶成本分段基线与历史回填（旧存档无此字段保持当前态） */
  if(typeof ALM56 !== "undefined" && p.alm56){ ALM56.items = clone25(p.alm56.items) || {}; ALM56.active = clone25(p.alm56.active) || {}; ALM56.recovered = clone25(p.alm56.recovered) || []; ALM56.log77 = clone25(p.alm56.log77) || []; ALM56.supp81 = clone25(p.alm56.supp81) || null; ALM56.shelve86 = clone25(p.alm56.shelve86) || null; __alm56Sig = ""; if(typeof renderAlm56 === "function") renderAlm56(); }   /* R77：逐次触发日志随档回填（旧档无 log77 按空日志起算、不回溯伪造）。R81：抑制治理状态（开关/窗宽/计数/逐源/抑制日志）随档回填（旧档无 supp81 按 null → supp81State 按默认关重新起算） */   /* R56：报警状态回填（确认/搁置/恢复留痕随档保留；旧存档无此字段保持当前态） */
  if(typeof EV56 !== "undefined" && p.ev56){ EV56.stream = clone25(p.ev56.stream) || []; EV56.seq = p.ev56.seq || EV56.stream.length; __ev56Sig = ""; if(typeof renderEv56 === "function") renderEv56(); }   /* R56：事件流回填（时间轴随档保留；旧存档无此字段保持当前态） */
  if(typeof ORD63 !== "undefined" && p.ord63){ ORD63.settled = clone25(p.ord63.settled) || []; __ord63Sig = ""; if(typeof renderOrd63 === "function") renderOrd63(); }   /* R63：订单结算台账回填（旧存档无此字段保持当前态重新积累） */
  if(typeof CO64 !== "undefined" && p.co64){ CO64.events = clone25(p.co64.events) || []; __co64Sig = ""; if(typeof renderCo64 === "function") renderCo64(); }   /* R64：换型事件流回填（旧存档无此字段保持当前态重新积累） */
  if(typeof CHAL64 !== "undefined" && p.chal64){ CHAL64.done = clone25(p.chal64.done) || {}; CHAL64.celebrated = !!p.chal64.celebrated; CHAL64.oeeSnap = clone25(p.chal64.oeeSnap) || null; CHAL64.oeeSnapAt = (p.chal64.oeeSnapAt === undefined ? null : p.chal64.oeeSnapAt); CHAL64.lastShift = clone25(p.chal64.lastShift) || null; CHAL64.almStreak = p.chal64.almStreak || 0; CHAL64.almWinStart = (p.chal64.almWinStart === undefined ? null : p.chal64.almWinStart); CHAL64.almLast = clone25(p.chal64.almLast) || null; CHAL64.coverLast = clone25(p.chal64.coverLast) || null; __chal64Sig = ""; if(typeof renderChal64 === "function") renderChal64(); }   /* R64：挑战第三季进度回填（逐字段回填防旧档缺字段污染；旧存档无此字段保持当前态） */
  if(typeof CHAL75 !== "undefined" && p.chal75){ CHAL75.done = clone25(p.chal75.done) || {}; CHAL75.celebrated = !!p.chal75.celebrated; CHAL75.monthLast = clone25(p.chal75.monthLast) || null; CHAL75.supLast = clone25(p.chal75.supLast) || null; CHAL75.tankLast = clone25(p.chal75.tankLast) || null; CHAL75.fcBase = clone25(p.chal75.fcBase) || null; CHAL75.fcLast = clone25(p.chal75.fcLast) || null; __chal75Sig = ""; if(typeof renderChal75 === "function") renderChal75(); }   /* R75：挑战第四季进度回填（逐字段回填防旧档缺字段污染、基线值随档保留；旧存档无此字段保持当前态） */
  if(typeof CHAL85 !== "undefined" && p.chal85){ CHAL85.done = clone25(p.chal85.done) || {}; CHAL85.celebrated = !!p.chal85.celebrated; CHAL85.fillLast = clone25(p.chal85.fillLast) || null; CHAL85.chatLast = clone25(p.chal85.chatLast) || null; CHAL85.cashLast = clone25(p.chal85.cashLast) || null; CHAL85.archLast = clone25(p.chal85.archLast) || null; __chal85Sig = ""; if(typeof renderChal85 === "function") renderChal85(); }   /* R85：挑战第五季进度回填（逐字段回填防旧档缺字段污染；旧存档无此字段保持当前态） */
  if(typeof BN66 !== "undefined" && p.bn66 && p.bn66.cum){ BN66.cum = clone25(p.bn66.cum) || bn66Blank66(); BN66.dayBase = clone25(p.bn66.dayBase) || bn66Blank66(); BN66.dayElapsed = p.bn66.dayElapsed || 0; BN66.lowCum = p.bn66.lowCum || 0; BN66.lowBase = p.bn66.lowBase || 0; __bn66Sig = ""; if(typeof renderBn66 === "function") renderBn66(); }   /* R66：瓶颈雷达忙时账回填（旧存档无此字段保持当前态重新积累） */
  if(typeof LU67 !== "undefined" && p.lu67){ LU67.veh = clone25(p.lu67.veh) || {}; LU67.dayBase = clone25(p.lu67.dayBase) || {}; LU67.dayElapsed = p.lu67.dayElapsed || 0; LU67.palBusy = p.lu67.palBusy || 0; LU67.palBase = p.lu67.palBase || 0; LU67.palTasks = p.lu67.palTasks || 0; LU67.palTasksBase = p.lu67.palTasksBase || 0; LU67.events = clone25(p.lu67.events) || []; LU67.seq = p.lu67.seq || LU67.events.length; LU67._palSeen = (typeof PAL !== "undefined") ? PAL.completed : 0; __lu67Sig = ""; if(typeof renderLu67 === "function") renderLu67(); }   /* R67：物流忙时账回填（逐台账/事件流随档保留；旧存档无此字段保持当前态重新积累） */
  if(typeof FN68 !== "undefined" && p.fn68){ FN68.recs = clone25(p.fn68.recs) || []; FN68.seq = p.fn68.seq || FN68.recs.length; FN68.curSeq = (p.fn68.curSeq === undefined ? null : p.fn68.curSeq); __fn68Sig = ""; if(typeof renderFn68 === "function") renderFn68(); }   /* R68：履约漏斗台账回填（逐单四段时刻随档保留；旧存档无此字段保持当前态重新积累） */
  if(typeof TK73 !== "undefined" && TK73){
    if(p.tk73 && p.tk73.tankEv && p.tk73.tankEv.length === ASEPTIC_TANKS36.length){
      TK73.sinceMin = p.tk73.sinceMin || 0; TK73.tankEv = clone25(p.tk73.tankEv) || []; TK73.tankSeed = clone25(p.tk73.tankSeed) || [];
      if(p.tk73.tankOcc && p.tk73.tankOcc.length === ASEPTIC_TANKS36.length) TK73.tankOcc = clone25(p.tk73.tankOcc); else if(typeof tk73OccRebuild73 === "function") tk73OccRebuild73();   /* R73：占用迟滞态随档保留；缺字段时由种子+事件流重演 */
      TK73.stationEv = clone25(p.tk73.stationEv) || []; TK73.blendEvts = clone25(p.tk73.blendEvts) || []; TK73.blendOpen = clone25(p.tk73.blendOpen) || null;
      __tank73Sig = ""; if(typeof renderTank73 === "function") renderTank73();
    } else if(typeof tk73Reset73 === "function") tk73Reset73();   /* R73：罐组运营台账回填（事件流随档逐字保留；旧存档无此字段或罐数不符时以恢复后罐态重新建账积累） */
  }
  if(typeof FCA70 !== "undefined" && p.fca70){ FCA70.snaps = clone25(p.fca70.snaps) || {}; FCA70.rows = clone25(p.fca70.rows) || []; FCA70.lastDay = (p.fca70.lastDay === undefined ? null : p.fca70.lastDay); __fca70Sig = ""; if(typeof renderFca70 === "function") renderFca70(); }   /* R70：预测精度台账回填（留存快照与已落账行逐值保留；旧存档无此字段保持当前态重新积累） */
  if(typeof SCEN78 !== "undefined" && p.scen78){ SCEN78.id = p.scen78.id || "standard"; SCEN78.name = p.scen78.name || "标准局"; SCEN78.supplierBBlocked = !!p.scen78.supplierBBlocked; SCEN78.appliedAtMin = (p.scen78.appliedAtMin === undefined ? null : p.scen78.appliedAtMin); if(SCEN78.supplierBBlocked && SUP35.sel === "b"){ SUP35.sel = "a"; syncSupSeg35(); } if(typeof scen78RenderPicker === "function") scen78RenderPicker(); }   /* R78：剧本元状态回填（物理增量已随各自字段恢复，此处只回元状态；危机封选与已恢复的供应商选择冲突时按封选回落甲；旧存档无此字段保持标准局） */
  LOGI.nextSeq = p.logi.nextSeq || LOGI.nextSeq;
  LOGI.stage = clone25(p.logi.stage) || [];
  (p.logi.handover || []).forEach(function(h, i){ LOGI.handover[i] = h ? clone25(h) : null; LOGI.handoverRsv[i] = false; });
  /* 车辆在途托盘归位：入库在途回暂存、出库 / 叉车在途回交接（无空位回货架空位） */
  (p.carried || []).forEach(function(c){
    if(!c.pallet) return;
    if(c.kind === "in"){
      /* 入库在途托回暂存位：位号按当前空闲位重派（存档里的旧位号可能已被占），暂存满则转货位 */
      var used25 = {}; LOGI.stage.forEach(function(p){ used25[p.posIdx] = true; });
      var free25 = -1; for(var fi = 0; fi < CONFIG.r9.stagePos.length; fi++){ if(!used25[fi]){ free25 = fi; break; } }
      if(free25 >= 0){ var cp = clone25(c.pallet); cp.posIdx = free25; cp.rsv = false; cp.sliding = false; LOGI.stage.push(cp); }
      else { var fs = SLOTS.filter(function(s){ return !s.taken && !s.reserved; })[0];
        if(fs){ fs.taken = true; fs.seq = c.pallet.seq; fs.productId = c.pallet.productId; fs.batchKey = c.pallet.batchKey || null; fs.inAtMin = S.simMin; LOGI.rackDirty = true; WH.inCases++; } }
      return;
    }
    var placed = false;
    for(var i = 0; i < LOGI.handover.length; i++) if(!LOGI.handover[i]){ LOGI.handover[i] = clone25(c.pallet); placed = true; break; }
    if(!placed){
      for(var j = 0; j < SLOTS.length; j++) if(!SLOTS[j].taken){
        SLOTS[j].taken = true; SLOTS[j].seq = c.pallet.seq || 0; SLOTS[j].productId = c.pallet.productId || null;
        SLOTS[j].batchKey = c.pallet.batchKey || null; SLOTS[j].inAtMin = S.simMin; placed = true; break;
      }
    }
  });
  DAYREP.base = clone25(p.dayrep.base); DAYREP.history = clone25(p.dayrep.history) || [];
  if(p.alertc){ ALERTC.items = clone25(p.alertc.items) || {}; ALERTC.day = clone25(p.alertc.day) || ALERTC.day; ALERTC.history = clone25(p.alertc.history) || []; ALERTC.active = {}; }
  assignInto25(DOWN23, clone25(p.down23)); assignInto25(TGT23, clone25(p.tgt23)); assignInto25(AGE, clone25(p.age));
  assignInto25(EXP, clone25(p.exp)); assignInto25(EXP4, clone25(p.exp4)); assignInto25(PALUP, clone25(p.palup));
  /* R37：第二灭菌链与灭菌队列段恢复（STER2 含函数外纯数据；built 时重建链 2 实体、
   * building 时重建工地；段的 open 引用按 open 标记重建，链分配 chain 为索引可直读） */
  if(p.ster2){ assignInto25(STER2, clone25(p.ster2)); if(STER2.built) buildSter2Visual37(); else if(STER2.building) buildSter2Site37(); }
  if(p.sterq37){ STER37.doneSegs = clone25(p.sterq37.doneSegs) || []; STER37.jumps = clone25(p.sterq37.jumps) || []; STER37.segs = clone25(p.sterq37.segs) || []; STER37.open = STER37.segs.filter(function(s){ return s.open; })[0] || null; __ster37Sig = ""; }
  if(p.sched38 && p.sched38.preset){ SCHED38.preset = [p.sched38.preset[0] || null, p.sched38.preset[1] || null]; __sched38Sig = ""; __lineProdSig36 = ""; }   /* R38：预置选品回填（旧存档无此字段保持当前态） */
  if(p.mig36) assignInto25(MIG36, clone25(p.mig36));
  /* R36 存档迁移退款：旧档含第 3/4 条线建成/在建状态 → 已按双线迁移（线体不重建），
   * 该笔扩线投资额（建线时全额计入成本的 ¥120,000，以存档 EXP4.spent 为准）按现金账
   * 退回：冲减当前产品固定成本台账——现金余额 = 期初 + 累计利润 + 净借款 + 应付利息
   * 的派生口径下同额回升，与现金账 0 差自检同源；退款留痕 MIG36 + 日志，守恒照常。 */
  if(p.exp4 && (p.exp4.built || p.exp4.building)){
    var refund36 = (p.exp4.spent && p.exp4.spent > 0) ? p.exp4.spent : CONFIG.r23.line4.costYuan;
    curL().fixedCost -= refund36; S.fixedCost -= refund36;
    MIG36.line4Refund += refund36; MIG36.count++;
    EXP4.built = false; EXP4.building = null; EXP4.spent = 0;
    log("🧾 存档迁移（R36 双线定版）：旧档含第 4 条线" + (p.exp4.built ? "建成" : "在建") + "状态，已迁移为两条线；该笔扩线投资 " + fmtMoney(refund36) + " 已按现金账退回（冲减「" + product.name + "」固定成本台账，现金余额同额回升；退款留痕见资金区与 __r36().migration）。", "good");
  }
  if(PALUP.done) CONFIG.r14.rateCasesPerMin = CONFIG.r24.palletUpgrade.rateAfter;
  assignInto25(PROMO, clone25(p.promo));
  assignInto25(STRESS, clone25(p.stress)); STRESS.active = null; STRESS.pendingChain = null; STRESS.chainTargets = null;
  if(p.staff) assignInto25(STAFF, clone25(p.staff));
  if(p.shiftTotals) SHIFT.totals = clone25(p.shiftTotals);
  if(p.esg){ ESG.wasteM3 = p.esg.wasteM3 || 0; ESG.pvGenKwh = p.esg.pvGenKwh || 0; }   /* R26：旧存档无此字段时保持 0；R47：光伏估算子账同路往返（旧档无 pvGenKwh 按 0） */
  if(p.mix) MIX.defaultPid = p.mix.defaultPid || null;
  if(p.mixstat) PRODUCTS.forEach(function(pp26){ if(p.mixstat[pp26.id]) MIXSTAT[pp26.id] = clone25(p.mixstat[pp26.id]); });
  if(p.cash29) assignInto25(CASH, clone25(p.cash29));   /* R29：现金/贷款回填（余额派生口径下，恢复后余额与未偿与存档刻自动一致，往返探针验之） */
  if(p.tasks30){ assignInto25(TASKS30, clone25(p.tasks30)); __tasksSig30 = ""; renderTasks30(); }   /* R30：任务进度/隐藏偏好回填（导出/导入不丢） */
  if(p.chal32){ assignInto25(CHAL32, clone25(p.chal32)); CHAL32.lastEvalMin = null; __chalSig32 = ""; renderChal32(); }   /* R32：经营挑战进度回填（两组目标进度往返不丢；满产计时基准重置防跨档跳算） */
  /* 交接垛可见性是事件驱动的（AGV 落托亮 / 叉车取货灭 / 重置全灭），没有逐帧同步——
   * 必须在在途托归位全部完成之后再按 LOGI.handover 显式对齐：归位放进交接位的托盘
   * 若垛体不可见，叉车取货条件 hs.g.visible 永假、出库链会死锁（R25 探针实测抓到） */
  if(typeof D !== "undefined" && D.handoverStacks) D.handoverStacks.forEach(function(hs){
    var hi = CONFIG.r8.handoverSlots.indexOf(hs.slotX);
    hs.g.visible = hi >= 0 && !!LOGI.handover[hi];
  });
  syncWhStock(); LOGI.rackDirty = true;
  renderAll();
  return window.__whCheck();
}
function saveSetStatus(msg){ SAVE25.lastMsg = msg; var el = $("saveStatus"); if(el) el.textContent = msg; }
function renderSave25(){
  var el = $("saveStatus"); if(!el) return;
  if(SAVE25.lastMsg){ el.textContent = SAVE25.lastMsg; return; }
  var taken = 0; SLOTS.forEach(function(s){ if(s.taken) taken++; });
  el.textContent = "当前状态：第 " + (Math.floor(S.simMin / 1440) + 1) + " 天 " + fmtSimClock(S.simMin) + " · 累计产量 " + fmt(S.finished) + " 瓶 · 在库 " + taken + " / " + SLOTS.length + " 托 · 日报归档 " + DAYREP.history.length + " 天——点「导出存档 JSON」即可带走这份状态。";
}
function saveExport(){
  taskMark30("export");   /* R30：新手任务「导出一次存档」挂导出动作本身 */
  var env = saveBuildEnvelope();
  SAVE25.lastEnv = env; if(typeof refreshResume59 === "function") refreshResume59();   /* R59：信封留存会话内供欢迎层续档检测（不落任何存储，沿 R10 口径） */
  var blob = new Blob([JSON.stringify(env)], { type: "application/json" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "factory-save-day" + (Math.floor(S.simMin / 1440) + 1) + "-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".json";
  document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 400);
  saveSetStatus("已导出存档（" + a.download + "）：格式 v" + env.version + " · 校验和 " + env.checksum.slice(0, 10) + "… · 导出于第 " + (Math.floor(S.simMin / 1440) + 1) + " 天 " + fmtSimClock(S.simMin) + "。把文件带到另一台设备，用「导入存档 JSON」恢复。");
  log("⬇ 运行存档已导出为 JSON 文件（带版本与校验和），可跨设备手动迁移——本页不做跨设备自动保存，文件就是正道。", "good");
}
function saveImportFile(file){
  var rd = new FileReader();
  rd.onload = function(){
    var env;
    try { env = JSON.parse(rd.result); }
    catch(e){ saveSetStatus("导入拒绝：文件不是合法 JSON（" + e.message + "）"); log("⬆ 存档导入拒绝：文件不是合法 JSON。", "bad"); return; }
    var err = saveValidate(env);
    if(err){ saveSetStatus("导入拒绝：" + err); log("⬆ 存档导入拒绝：" + err, "bad"); return; }
    try {
      var wh = saveRestore(env.payload);
      SAVE25.lastEnv = env; if(typeof refreshResume59 === "function") refreshResume59();   /* R59：导入成功的信封同样留存供续档检测 */
      var okTxt = wh.ok ? "守恒自检通过（在库 " + wh.stock + " 托 = 期初 + 入库 " + wh.inCases + " − 出库 " + wh.outCases + "）" : "守恒自检未通过（在库 " + wh.stock + " vs 应有 " + wh.expected + "），状态已恢复但请留意";
      saveSetStatus("导入成功：已恢复到第 " + (Math.floor(S.simMin / 1440) + 1) + " 天 " + fmtSimClock(S.simMin) + " · 产品「" + product.name + "」· 累计产量 " + fmt(S.finished) + " 瓶 · " + okTxt + " · 日报归档 " + DAYREP.history.length + " 天。");
      log("⬆ 存档导入成功（格式 v" + env.version + "，校验和通过）：" + okTxt + "。", wh.ok ? "good" : "bad");
    } catch(ex){
      saveSetStatus("导入失败（恢复过程出错）：" + ex.message);
      log("⬆ 存档导入失败：" + ex.message, "bad");
    }
  };
  rd.onerror = function(){ saveSetStatus("导入失败：文件读取出错"); };
  rd.readAsText(file);
}
$("saveExportBtn").addEventListener("click", saveExport);
$("saveImportBtn").addEventListener("click", function(){ $("saveFile").click(); });
$("saveFile").addEventListener("change", function(){ if(this.files && this.files[0]) saveImportFile(this.files[0]); this.value = ""; });

