"use strict";
/* R96 · state 清单化（Phase 2，只加注释不改代码）：本模块归属 core/state，
 * 状态变量：ASEPTIC / STER_FEED / ASEPTIC_TANKS36 / ASEPTIC_FEED36 / MIG36；
 * 同居函数（随状态节走、未拆）：tankCap36 / tanksReset36 / asepticSync36 / asepticOf36 / asepticRoom36 / asepticAdd36 / asepticSterIn36 / tankAudit36 / asepticFrac / asepticPerTankFrac / sterBatchInfo。
 * 初始化顺序与变量名逐字未动；存档捕获登记见 platform/save.js 的 SAVE_CAPTURE_REGISTRY96。 */
/* ================= [M1] R1 · 无菌库存 ASEPTIC + 杀菌在制批次 STER_FEED =================
 * ASEPTIC.stock（瓶当量）是杀菌→灌装之间唯一的物料库存：杀菌处理往里加、灌装拉料往外扣，
 * 渲染层液位与信息卡只读它，禁止在别处另存一份「无菌量」。换产时随清线一并报废（见 startChangeover），
 * 保证不会出现换产后旧产品还从无菌罐灌出的漏洞。
 * STER_FEED = 最近一支出料完成、正由杀菌链处理/已入无菌罐的调配批次（advanceBlendBatch 出料完成时更新），
 * 杀菌区信息卡与调配批次卡据此显示「正在处理第几批 · 什么产品」。 */
var ASEPTIC = { stock: CONFIG.asepticStockInit, byProd: {}, tanks36: null, lastFeed: 0, lastDt: 1, lastSterMove: 0 };
var STER_FEED = { num: 1, productId: "lemon", productName: "冰红茶" };   /* R1：最近一支出料完成、正由杀菌链处理/已入无菌罐的调配批次 */
/* R36：无菌罐按产品分配（罐级模型 ASEPTIC_TANKS36 = 唯一真相）——每台罐任一时刻只含
 * 一种产品（pid=null 为空罐）；灭菌产出只能进「同产品罐」或「空罐」（进空罐即认领该
 * 产品，若该罐上次装的是别的产品、认领时按 CIP 净罐后投用并记日志）；两条灌装线各
 * 自只从本产品罐群抽料，分区/罐群没料就如实等料、绝不跨产品抽料。
 * byProd（产品分区量）与 stock（总量）都由 asepticSync36 从罐群派生，旧读 stock 的
 * 液位/KPI/守恒口径不变。开局认领：1 号罐冰红茶 3000、2 号罐橙汁 1500（合计 = 预存
 * 总量 4500），其余为空罐——两条线开局即可双产品并行。
 * ASEPTIC_FEED36[pid] = 最近一批进入该产品罐群的灭菌批次（谱系按线归属的批次指针）。 */
var ASEPTIC_TANKS36 = [];
var ASEPTIC_FEED36 = {};
var MIG36 = { line4Refund: 0, count: 0 };   /* R36：旧存档第 4 条线投资迁移退款留痕（现金账可查） */
function tankCap36(){ return CONFIG.asepticStockCap / Math.max(1, CONFIG.asepticCount); }
function tanksReset36(){
  ASEPTIC_TANKS36 = [];
  for(var i = 0; i < CONFIG.asepticCount; i++) ASEPTIC_TANKS36.push({ pid: null, lastPid: null, qty: 0 });
  ASEPTIC_TANKS36[0].pid = "lemon"; ASEPTIC_TANKS36[0].lastPid = "lemon"; ASEPTIC_TANKS36[0].qty = 3000;
  if(ASEPTIC_TANKS36[1]){ ASEPTIC_TANKS36[1].pid = "orange"; ASEPTIC_TANKS36[1].lastPid = "orange"; ASEPTIC_TANKS36[1].qty = 1500; }
  ASEPTIC_FEED36 = {};
  asepticSync36();
  if(typeof tk73Reset73 === "function" && typeof TK73 !== "undefined" && TK73) tk73Reset73();   /* R73：罐组运营台账随罐群重置同点重建种子（重置/读档回开局罐态都经此点；TK73 未定义时由其模块初始化自建） */
}
function asepticSync36(){
  var bp = {};
  PRODUCTS.forEach(function(p){ bp[p.id] = 0; });
  var s = 0;
  ASEPTIC_TANKS36.forEach(function(tk){ if(tk.pid) bp[tk.pid] = (bp[tk.pid] || 0) + tk.qty; s += tk.qty; });
  ASEPTIC.byProd = bp;
  ASEPTIC.tanks36 = ASEPTIC_TANKS36;
  ASEPTIC.stock = s;
  return s;
}
function asepticOf36(pid){
  var s = 0;
  ASEPTIC_TANKS36.forEach(function(tk){ if(tk.pid === pid) s += tk.qty; });
  return Math.max(0, s);
}
function asepticRoom36(pid){
  var cap = tankCap36(), r = 0;
  ASEPTIC_TANKS36.forEach(function(tk){ if(tk.pid === pid) r += Math.max(0, cap - tk.qty); else if(!tk.pid) r += cap; });
  return r;
}
function asepticAdd36(pid, v){
  var cap = tankCap36();
  if(v > 0){
    var left = v;
    ASEPTIC_TANKS36.forEach(function(tk, ti){ if(left > 0 && tk.pid === pid && tk.qty < cap){ var b4a = tk.qty; var add = Math.min(left, cap - tk.qty); tk.qty += add; if(typeof tk73TankEvt73 === "function") tk73TankEvt73(ti, b4a, tk.qty); left -= add; } });   /* R73：罐级注料事件在唯一突变点同点落账（TK73） */
    ASEPTIC_TANKS36.forEach(function(tk, ti){
      if(left <= 0 || tk.pid) return;
      tk.pid = pid;
      if(tk.lastPid && tk.lastPid !== pid && typeof log === "function") log("🧼 无菌罐 " + (ti + 1) + " 号罐已排空并完成 CIP 清洗，现认领「" + ((prodById(pid) || {}).name || pid) + "」（空罐认领：该罐此前装「" + ((prodById(tk.lastPid) || {}).name || tk.lastPid) + "」，清洗后才投用，不混料）。");
      else if(!tk.lastPid && typeof log === "function") log("🛢 无菌罐 " + (ti + 1) + " 号空罐认领「" + ((prodById(pid) || {}).name || pid) + "」（灭菌产出只进同产品罐或空罐）。");
      if(tk.lastPid && tk.lastPid !== pid && typeof tk73TankCip73 === "function") tk73TankCip73(ti);   /* R73：异产品认领净罐 = 罐级 CIP 事件（与上方日志同点同源） */
      tk.lastPid = pid;
      var b4b = tk.qty; var add = Math.min(left, cap); tk.qty += add; if(typeof tk73TankEvt73 === "function") tk73TankEvt73(ti, b4b, tk.qty); left -= add;
    });
    /* left > 0 只可能在调用方未按 asepticRoom36 封顶时发生——灭菌步已封顶，此处不溢出串罐 */
  } else if(v < 0){
    var need = -v;
    ASEPTIC_TANKS36.forEach(function(tk, ti){
      if(need <= 0 || tk.pid !== pid) return;
      var b4c = tk.qty;
      var take = Math.min(need, tk.qty);
      tk.qty -= take; need -= take;
      if(tk.qty <= 0.0001){ tk.qty = 0; tk.pid = null; }   /* 排空即释放认领（lastPid 保留，下次异产品认领先 CIP） */
      if(typeof tk73TankEvt73 === "function") tk73TankEvt73(ti, b4c, tk.qty);   /* R73：罐级排料事件同点落账（TK73） */
    });
  }
  asepticSync36();
}
function asepticSterIn36(pid, v){
  if(!(v > 0)) return;
  asepticAdd36(pid, v);
  ASEPTIC_FEED36[pid] = { num: STER_FEED.num, epoch: (STER_FEED.epoch != null ? STER_FEED.epoch : TRACE.epoch) };
}
function tankAudit36(){
  var per = {}, ok = true;
  PRODUCTS.forEach(function(p){ per[p.id] = 0; });
  ASEPTIC_TANKS36.forEach(function(tk){
    if(tk.qty < -0.001 || tk.qty > tankCap36() + 0.001) ok = false;
    if(tk.qty > 0.001 && !tk.pid) ok = false;   /* 有料必有唯一认领产品（单产品断言） */
    if(tk.pid) per[tk.pid] = (per[tk.pid] || 0) + tk.qty;
  });
  PRODUCTS.forEach(function(p){ if(Math.abs((per[p.id] || 0) - asepticOf36(p.id)) > 0.01) ok = false; });
  if(Math.abs(ASEPTIC.stock - ASEPTIC_TANKS36.reduce(function(a, tk){ return a + tk.qty; }, 0)) > 0.01) ok = false;
  return { ok: ok, tanks: ASEPTIC_TANKS36.map(function(tk, i){ return { tank: i + 1, pid: tk.pid, product: tk.pid ? ((prodById(tk.pid) || {}).name || tk.pid) : "空罐", qty: Math.round(tk.qty) }; }) };
}
tanksReset36();
function asepticFrac(){ return CONFIG.asepticStockCap > 0 ? Math.min(1, Math.max(0, ASEPTIC.stock / CONFIG.asepticStockCap)) : 0; }
function asepticPerTankFrac(ti){
  var tk = ASEPTIC_TANKS36[ti];   /* R36：液位柱按罐读本罐实际量（每罐只装一种产品，见罐级分配模型） */
  if(tk) return Math.min(1, Math.max(0, tk.qty / tankCap36()));
  var per = CONFIG.asepticStockCap / Math.max(1, CONFIG.asepticCount);
  return Math.min(1, Math.max(0, (ASEPTIC.stock - ti * per) / per));
}
function sterBatchInfo(){
  var st = (typeof curBlendStage === "function") ? curBlendStage() : null;
  if(st && st.id === "discharge" && typeof BP !== "undefined") return { num: BP.batch, productId: product.id, productName: product.name, phase: "调配出料中 → 杀菌接收" };
  return { num: STER_FEED.num, productId: STER_FEED.productId, productName: STER_FEED.productName, phase: "杀菌处理 / 无菌暂存中" };
}

