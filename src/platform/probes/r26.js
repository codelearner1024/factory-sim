"use strict";
/* ================= R26 · 读数口与探针包 =================
 * __r26()：ESG 当日/累计派生 + 因子 / 组合建议全文与各产品分量 / 默认下单状态。
 * __r26Probe.carbonAudit()：碳账逐项重算（当日增量口径与全周期口径各验一次）。
 * __r26Probe.ecoCarbonRun(sec)：ECO 关/开两段泵送，单瓶碳排与单瓶电耗
 *   同向对比（ECO 的电/汽折扣都在 chargeUtilities 之前生效，碳账天然跟随）。
 *   R52-B 定案后方法：探针内固定 1×、判定用 R47 净外购单瓶碳排（扣窗口光伏
 *   自发量）、R26 毛口径留对照列；两段开测前先对齐上游产品并确认在产
 *   （窗口相位对齐——原探针两段可分别落在在产/等料相位，单瓶口径不可比），
 *   详见交接文档 R52 节。
 * __r26Probe.mixRun()：真实构造——换型到苏打（名义毛利最高）长跑归档一天、
 *   再换矿泉水短跑归档一天，建议应指向苏打；随后点采纳 → 入队验证默认被
 *   消费、当前产品与换型状态无副作用。
 * __r26Check() = R25 全家桶 + r26 读数。 */
window.__r26 = function(){
  var d = dayrepDelta();
  return {
    esg: { day: esgFromDelta(d), wasteTotalM3: ESG.wasteM3, factors: CONFIG.r26.esg,
           totals: { powerKwh: S.powerKwh, steamKg: S.steamKg, waterM3: S.waterM3, pvGenKwhTotal: ESG.pvGenKwh || 0,
                     carbonKgTotal: Math.max(S.powerKwh - (ESG.pvGenKwh || 0), 0) * CONFIG.r26.esg.gridKgPerKwh + S.steamKg * CONFIG.r26.esg.steamKgPerKg } },   /* R47：累计碳排改按净外购电量计（与 esgFromDelta 同口径） */
    mix: { suggest: mixSuggest(), defaultPid: MIX.defaultPid, stat: MIXSTAT },
    cfg: CONFIG.r26
  };
};
window.__r26Probe = {
  carbonAudit: function(){
    var C = CONFIG.r26.esg, d = dayrepDelta(), e = esgFromDelta(d);
    var reDay = Math.max(d.power - (d.pvGen || 0), 0) * C.gridKgPerKwh + d.steam * C.steamKgPerKg;   /* R47：碳排按净外购电量重算（与 esgFromDelta 三行口径一致） */
    var reTot = Math.max(S.powerKwh - (ESG.pvGenKwh || 0), 0) * C.gridKgPerKwh + S.steamKg * C.steamKgPerKg;
    var arch = DAYREP.history.length && DAYREP.history[0].data ? DAYREP.history[0].data : null;
    return { dayCarbonKg: e.carbonKg, reDay: reDay, dayDiff: Math.abs(e.carbonKg - reDay),
             totalCarbonKg: reTot, wasteM3: ESG.wasteM3, dayWaste: d.waste,
             archPerCarbonG: arch ? arch.perCarbonG : null, archPerProd: arch ? !!arch.perProd : false,
             ok: Math.abs(e.carbonKg - reDay) < 1e-9 && isFinite(reTot) };
  },
  ecoCarbonRun: function(sec){
    sec = sec || 900;
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var wasSpeed = S.speed; S.speed = 1;   /* R52-B 定案①：探针内固定 1× 并恢复——原探针吃环境倍速，4× 残留时车辆运力边界（R18 ⑤）与窗口相位叠加使单段产量塌到个位数、单瓶口径爆炸，与 ESG 本体无关 */
    /* R52-B 定案②（窗口相位对齐）：原探针两段等长泵送直接对比，但产线产量取决于
     * 上游产品与订单周期的相位——上游切走时双线等料、整段产量可塌到残量
     * （实测 on 段 13.09 瓶，上游在产苏打、双线等料，与 ECO 无关：ECO 关段同
     * 相位同样等料）。修法：每段开始前先把上游对齐 1 号线产品并等到该线真实
     * 在产，再开测；段内产量低于下限时延长窗口（步数入返回值），保证两段
     * 比的都是「在产窗口」的单瓶强度。ESG/ECO 模拟本体一字未动。 */
    function alignAndFlow(){
      var target = lines[0].pid, t = 0;
      while((product.id !== target || S.changeover) && t < 3000){
        if(product.id !== target && !S.changeover) startChangeover(prodById(target));
        window.__pumpSim(25); t += 25;
      }
      var d0 = lines[0].done; t = 0;
      while(t < 3000){ window.__pumpSim(50); t += 50; if(lines[0].done > d0 + 500) break; d0 = lines[0].done; }
    }
    function seg(ecoOn){
      ECO.on = ecoOn; renderEcoBtn();
      alignAndFlow();
      var p0 = S.powerKwh, s0 = S.steamKg, f0 = S.finished, v0 = ESG.pvGenKwh || 0;
      window.__pumpSim(sec);
      var steps = sec, extra = 0;
      while(S.finished - f0 < 5000 && extra < 3000){ window.__pumpSim(150); extra += 150; steps += 150; }
      var dp = S.powerKwh - p0, ds = S.steamKg - s0, df = S.finished - f0, dv = (ESG.pvGenKwh || 0) - v0;
      var ckGross = dp * CONFIG.r26.esg.gridKgPerKwh + ds * CONFIG.r26.esg.steamKgPerKg;   /* R26 旧口径（毛电量）——保留为对照列 */
      var ckNet = Math.max(dp - dv, 0) * CONFIG.r26.esg.gridKgPerKwh + ds * CONFIG.r26.esg.steamKgPerKg;   /* R47 现行口径：碳排按净外购电量计（扣窗口光伏自发量），与 esgFromDelta/carbonAudit 同式 */
      return { finished: Math.round(df * 10) / 10, steps: steps, powerKwh: Math.round(dp * 10) / 10, steamKg: Math.round(ds * 10) / 10, pvGenKwh: Math.round(dv * 10) / 10,
               perPower: df > 0 ? Math.round(dp / df * 1000 * 10) / 10 : null,
               perCarbonG: df > 0 ? Math.round(ckGross * 1000 / df * 10) / 10 : null,
               perCarbonNetG: df > 0 ? Math.round(ckNet * 1000 / df * 10) / 10 : null };
    }
    var off = seg(false), on = seg(true);
    ECO.on = false; renderEcoBtn(); S.speed = wasSpeed;
    return { off: off, on: on, caliber: "R52-B：判定 = R47 净外购口径（perCarbonNetG）+ 单瓶电耗；perCarbonG 为 R26 毛口径对照列；倍速探针内固定 1×；两段均先对齐上游产品并确认在产后开测（窗口相位对齐，段步数见 steps）",
             ok: off.finished >= 5000 && on.finished >= 5000 && off.perCarbonNetG !== null && on.perCarbonNetG !== null && on.perCarbonNetG < off.perCarbonNetG && on.perPower < off.perPower };
  },
  mixRun: function(){
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var keepSpeed = S.speed; S.speed = 4;
    function toProduct(pid){
      if(product.id === pid) return;
      if(!S.changeover) startChangeover(prodById(pid));
      var t = 0;
      while((product.id !== pid || S.changeover) && t < 3000){ window.__pumpSim(25); t += 25; }
    }
    toProduct("soda");                 /* 苏打：名义单瓶毛利 ¥1.35 五产品最高 */
    window.__pumpSim(1500);            /* 长跑一天量 → 归档（毛利被固定成本摊薄最少） */
    archiveDay();
    toProduct("water");                /* 矿泉水：名义毛利 ¥0.68 最低，短跑一天 */
    window.__pumpSim(500);
    archiveDay();
    S.speed = keepSpeed;
    var s = mixSuggest();
    var before = { pid: product.id, co: !!S.changeover, qLen: ORDERQ.length };
    $("mixAdoptBtn").click();
    var adopted = MIX.defaultPid;
    enqueueCurrentOrder();
    var last = ORDERQ[ORDERQ.length - 1];
    return { suggestPid: s.pid, suggestOk: s.ok, rows: s.rows, adopted: adopted,
             enqueuedPid: last ? last.pid : null, productAfter: product.id, changeoverAfter: !!S.changeover,
             defaultAfter: MIX.defaultPid, before: before,
             ok: s.ok && s.pid === "soda" && adopted === "soda" && last && last.pid === "soda" &&
                 product.id === before.pid && MIX.defaultPid === null };
  }
};
window.__r26Check = function(){
  var c25 = window.__r25Check();
  var out = {}; Object.keys(c25).forEach(function(k){ out[k] = c25[k]; });
  out.r26 = window.__r26();
  return out;
};

