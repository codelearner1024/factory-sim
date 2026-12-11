"use strict";
/* ================= product switching & changeover ================= */
var pendingProduct = null;
function applyProduct(p){
  product = p;
  resetBlendBatch();   /* 换产品 = 换配方，调配批次从新配方第一阶段重开 */
  STER_FEED = { num: 1, productId: p.id, productName: p.name }; /* R1：杀菌在制批次同步换到新产品，旧批次已在换产清线时报废 */
  document.querySelectorAll(".prod").forEach(function(x){ x.classList.toggle("on", x.dataset.pid===p.id); });
  document.documentElement.style.setProperty("--product", p.color);
  $("orderName").textContent = p.full;
  $("ePrice").textContent = "¥" + p.price.toFixed(2);
  $("eCost").textContent = "¥" + p.cost.toFixed(2);
  if(window.__setProductColor) window.__setProductColor(p.color, p.labelColor);
}
function startChangeover(np, opts){
  opts = opts || {};
  /* R6：立即换型覆盖预约——从任何入口走立即换型，先清掉排空预约（预约转立即的唯一出口在此收口） */
  if(S.reservation && !opts.drained){
    log("排空换型预约（→「"+S.reservation.to.name+"」）已取消，改为立即换型。");
    S.reservation = null;
  }
  var drained = !!opts.drained;
  if(drained) CO_STATS.drained++; else CO_STATS.immediate++;   /* R10 细化：换型次数按立即/排空分开计（日报同源） */
  if(drained) taskMark30("drain");   /* R30：新手任务「排空换型」挂同一事件点 */
  var drainedInfo = opts.drainedInfo || null;   /* { produced:预约期间灌装完成的瓶数, startWip:预约时在制 } */
  var L = curL();
  var wip = stations.reduce(function(a, st){ return a + st.queue; }, 0);   /* R36：上游换型的清线报废只计供应/调配/杀菌在制——无菌罐分区与产线在制保留不报废（见下方清线注释） */
  if(typeof co64Record64 === "function") co64Record64({ line: "UP", from: product.id, to: np.id, mode: drained ? "drained" : "immediate", drainMin: drained ? (opts.drainMinutes || 0) : 0, loss: wip, water: CONFIG.utilities.changeoverEvent.waterM3 });   /* R64：换型事件流与 CO_STATS 计数同点落账（用水按 changeoverEvent 定额，入账在 completeChangeover 与 ESG.coN 同点同额） */
  var completed = S.orderDone >= S.orderTarget;
  S.lastSettle = "上一订单（"+product.name+"）已结单：完成 "+fmt(S.orderDone)+" / "+fmt(S.orderTarget)+" 瓶"+(completed ? "（已达标 ✓）" : "（未完成，剩余 "+fmt(S.orderTarget-S.orderDone)+" 瓶作废）")
    + (drained ? " · 排空换型：上游在制报废 "+fmt(wip)+" 瓶（排空后余量；预约期间已把在制灌装完成 "+fmt(drainedInfo?drainedInfo.produced:0)+" 瓶，未停线报废；无菌分区与产线在制保留）" : "");
  log("换产结单：「"+product.name+"」订单完成 "+fmt(S.orderDone)+" / "+fmt(S.orderTarget)+" 瓶"+(completed?"，已达标。":"，未完成部分作废。"), completed?"good":"");
  if(wip>0){
    L.rejected += wip;
    L.varCost += wip*product.cost;
    AUDIT17.coScrapBottles += wip; AUDIT17.coScrapYuan += wip * rawCostPerBottle(product); AUDIT17.coScrapFullYuan += wip * product.cost;   /* R17：换型报废按全成本入 varCost，其中原料部分留痕（市场核对的口径内差值构成）；R18：补全额留痕供核对模型 */
    S.rejected += wip;
    log(drained
      ? "排空收尾：排空后仅余 "+fmt(wip)+" 瓶残量无法成瓶，已按 ¥"+product.cost.toFixed(2)+"/瓶计入「"+product.name+"」成本（排空换型的报废只有这一项）。"
      : "清线：上游（供应/调配/杀菌）在制共 "+fmt(wip)+" 瓶报废，已按 ¥"+product.cost.toFixed(2)+"/瓶计入「"+product.name+"」成本（无菌罐分区与产线在制保留，两条线继续按各自产品生产）。", drained ? "" : "bad");
  } else if(drained){
    log("排空收尾：在制报废 0 瓶——无菌库存与产线在制已全部灌装成成品。","good");
  }
  stations.forEach(function(st){ st.queue=0; st.lastMove=0; });
  sterSegClear37();   /* R37：换型清线报废含灭菌队列池——批次段同点清零（Σ段 ≡ 池不变量不破） */
  /* R36：上游换型不清产线、不清无菌罐——已灭菌的料按产品封存在各自无菌分区里，
   * 两条线在上游换型期间继续抽各自的分区生产（见 step 的 changeover 分支）；旧产品
   * 也不会被别的线偷抽：每条线只认自己 pid 的分区。ASEPTIC 仅清流量读数。 */
  ASEPTIC.lastFeed = 0; ASEPTIC.lastSterMove = 0;
  S.changeover = { to:np, fromName:product.name, left:CO_MINUTES, total:CO_MINUTES, drained:drained };
  SMED.cur = { mode: drained ? "drained" : "immediate", drain: drained ? (opts.drainMinutes || 0) : 0, cleanT0: S.simMin, fromName: product.name, toName: np.name };   /* R11：SMED 清洗期起表（排空期由预约 t0 折算后经 opts 传入） */
  log((drained ? "排空完成，自动开始换型" : "开始换型")+"：全线停线清线 → CIP 冲洗 → 换模调机，预计 "+CO_MINUTES+" 分钟。换型费 ¥"+fmt(CO_FEE)+" 将计入新产品「"+np.name+"」的账本。");
  renderAll();
}
/* ================= R6 排空换型（预约换型） =================
 * 口径（与交接文档 R6 节一致，全站唯一）：
 *  - 预约 = reserveChangeover(np)：仅运行中且确有可排空对象时成立；停机 / 未开工 / 在制≈0 时
 *    不在此预约——调用方分别走既有「停机即时换型」/「未开工直换配方」，不会傻等。
 *  - 预约期间 step() 的行为：原料供应停注新料（supMove=0），调配批次时钟冻结（不开新批）；
 *    已进入系统的旧料——调配队列 → 杀菌队列 → 无菌罐库存 → 产线队列 → 封盖队列——全部顺流
 *    灌装成成品计入旧单。即「未出调配罐的料」不单独报废：它随队列顺流成瓶，排空口径统一。
 *  - 触发：step 每步末检查 totalWip() ≤ CONFIG.drainChangeover.epsilonBottles → 自动
 *    startChangeover(to, {drained:true})，随后走既有 15 分钟停线清洗 + 换型费（省料不省清洗）。
 *  - 故障/CIP/暂停：预约原样保留，流量停则排空暂停，恢复后继续（step 不推进时天然冻结）。
 *    无在线产线时同理暂停排空，开线后继续。
 *  - 取消：cancelReservation()（横幅按钮）；改立即：startChangeover 非 drained 入口自动清预约。 */
function reserveChangeover(np){
  S.reservation = { to:np, fromName:product.name, startWip:drainWip36(), startFinished:S.finished, t0:S.simMin };   /* R36：排空口径改 drainWip36（只排当前上游产品那一路） */   /* R11：t0 供 SMED 排空期计时 */
  log("已预约排空换型：「"+product.name+"」→「"+np.name+"」。生产不停：停止进新料，现有无菌库存 "+fmt(ASEPTIC.stock)+" 瓶、在制合计 "+fmt(S.reservation.startWip)+" 瓶全部灌装成成品后，自动停线换型（清洗 "+CO_MINUTES+" 分钟、换型费 ¥"+fmt(CO_FEE)+" 不变，省的是料）。横幅可随时取消预约。","good");
  renderAll();
}
function cancelReservation(src){
  if(!S.reservation) return;
  var toName = S.reservation.to.name;
  S.reservation = null;
  log("排空换型预约（→「"+toName+"」）已取消"+(src==="reset"?"（重置）":"")+"，继续生产「"+product.name+"」，原料供应恢复注入。");
  renderAll();
}
window.__getReservation = function(){ return S.reservation; };
window.__cancelReservation = function(){ cancelReservation(); };
