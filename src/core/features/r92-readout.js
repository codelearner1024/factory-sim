"use strict";
/* ================= [M1] R92 · 零产出哨兵（读数口 / 探针 / 断言） =================
 * 本体在 [M1] 派生指标段（gate92State / gate92Tick / gateBottleneck92）与
 * CONFIG.r92。本段只加读数口、专属探针与断言链，不新增任何状态：
 * GATE92/FLOW92 不进存档信封（r92assert.saveOk 把关）。 */
window.__r92 = function(){
  var gs = gate92State();
  return { cfg: CONFIG.r92,
    sentinel: { runMin: Math.round(GATE92.runMin * 100) / 100, zeroMin: Math.round(GATE92.zeroMin * 100) / 100,
                active: GATE92.active, alarmCount: GATE92.alarmCount, sig: GATE92.sig, lastText: GATE92.lastText },
    gates: gs.gates, allOff: gs.allOff, frozen: gs.frozen, backlog: Math.round(gs.backlog * 100) / 100,
    flowMoveAt: FLOW92.moveAt,
    bneckGate: gateBottleneck92() };
};
window.__r92Probe = {
  /* 专属探针 gateRun92(phase)：三态各在独立冷页跑（运行器每相位开新页）。
   * (a) 全线停用：泵 ≥30 仿真分钟 → 哨兵触发、横幅点名「停用」、瓶颈显示
   *     「灌装线停用」、finished 仍 0、上游积压 >0（闸门状态从状态对象直读
   *     复核、不只看文案）；同事件续泵 60 分钟告警条数恒 1（边沿）；随后开
   *     线恢复拉料 → 开始产出且横幅自动消失。调配状态实流化同点验（阻塞）。
   * (b) 在灌批冻结：预冻当前产品前 80 批的 feed 键（STER_FEED 轮换周期内
   *     任何成为在灌批的批次都落在冻结集内，与原料召回冻结同状态口径）→
   *     哨兵点名冻结、瓶颈显示「在灌批冻结待检」、finished 仍 0。
   * (c) 正常新鲜开局：前 30 仿真分钟逐片查哨兵（触发与否如实记录）、开始
   *     产出后哨兵必须不活跃。 */
  gateRun92: function(phase){
    phase = phase || "a";
    function pumpUntil(cond, maxMin){
      var t0 = S.simMin, guard = 0;
      while(!cond() && (S.simMin - t0) < maxMin && guard++ < 500) window.__pumpSim(20);
      return cond();
    }
    if(phase === "a"){
      var wasRunning = S.running, wasSpeed = S.speed;
      lines.forEach(function(l){ l.on = false; });
      S.running = true; S.everRan = true;
      var fired = pumpUntil(function(){ return GATE92.active; }, 150);
      var gsA = gate92State();
      var bannerEl = document.getElementById("gateBanner92");
      var bannerShownAtFire = bannerEl.classList.contains("show");
      var bannerTxt = document.getElementById("gateBanner92Text").textContent;
      renderKpis();
      var bneckTxt = document.getElementById("kpiBneck").textContent;
      var logHits = 0, ul = document.getElementById("log");
      if(ul) for(var i = 0; i < ul.children.length; i++) if(ul.children[i].textContent.indexOf("零产出哨兵") >= 0) logHits++;
      var alarmAtFire = GATE92.alarmCount;
      var t1 = S.simMin, g1 = 0; while(S.simMin - t1 < 60 && g1++ < 100) window.__pumpSim(20);
      var edgeOk = alarmAtFire === 1 && GATE92.alarmCount === 1;
      /* 实流化在顶死后验：续泵 60 分钟后上游已物理顶满，调配实流必停——状态应为阻塞点名停用 */
      var blendSt = stations.find(function(x){ return x.id === "blend"; });
      var blendStatusTxt = stationStatus(blendSt).txt;
      var backlogAfter = Math.round(gate92Backlog());
      var directOk = lines.every(function(l){ return !l.on; }) && S.finished === 0 && gsA.backlog > 0 && gsA.allOff;
      lines.forEach(function(l){ l.on = true; });
      var produced = pumpUntil(function(){ return S.finished > 0; }, 600);
      var clearedOk = produced && !GATE92.active && !bannerEl.classList.contains("show");
      S.running = wasRunning; S.speed = wasSpeed;
      return { phase: "a", fired: fired, zeroMin: Math.round(GATE92.zeroMin * 10) / 10, alarmCount: GATE92.alarmCount, logHits: logHits,
        bannerOk: bannerShownAtFire && bannerTxt.indexOf("停用") >= 0, bannerTxt: bannerTxt,
        bneckOk: bneckTxt === "灌装线停用", bneckTxt: bneckTxt,
        blendStatusTxt: blendStatusTxt, flowOk: blendStatusTxt.indexOf("阻塞") >= 0 && blendStatusTxt.indexOf("停用") >= 0,
        directOk: directOk, backlog: Math.round(gsA.backlog), backlogAfter: backlogAfter, edgeOk: edgeOk,
        produced: produced, finished: Math.round(S.finished), clearedOk: clearedOk,
        ok: fired && directOk && bneckTxt === "灌装线停用" && edgeOk && produced && clearedOk && blendStatusTxt.indexOf("阻塞") >= 0 };
    }
    if(phase === "b"){
      var wasRunningB = S.running, wasSpeedB = S.speed;
      for(var n92 = 1; n92 <= 80; n92++){ try { RAWREC34.frozen[traceKey(product.id, n92, TRACE.epoch)] = true; } catch(e){} }
      S.running = true; S.everRan = true;
      var firedB = pumpUntil(function(){ return GATE92.active; }, 180);
      var gsB = gate92State();
      renderKpis();
      var bneckB = document.getElementById("kpiBneck").textContent;
      var bannerTxtB = document.getElementById("gateBanner92Text").textContent;
      var directB = gsB.frozen && feedFrozen92() && S.finished === 0 && gsB.backlog > 0;
      S.running = wasRunningB; S.speed = wasSpeedB;
      return { phase: "b", fired: firedB, frozen: gsB.frozen, directOk: directB,
        bneckOk: bneckB === "在灌批冻结待检", bneckTxt: bneckB,
        bannerOk: bannerTxtB.indexOf("冻结") >= 0, bannerTxt: bannerTxtB,
        backlog: Math.round(gsB.backlog), alarmCount: GATE92.alarmCount,
        ok: firedB && directB && bneckB === "在灌批冻结待检" && bannerTxtB.indexOf("冻结") >= 0 };
    }
    /* phase c：正常新鲜开局 */
    var wasRunningC = S.running, wasSpeedC = S.speed;
    S.running = true; S.everRan = true;
    var firedEarly = false, fireAtMin = null, gatesAtFire = null;
    var t3 = S.simMin, guard3 = 0;
    while(S.simMin - t3 < 30 && guard3++ < 80){
      window.__pumpSim(10);
      if(GATE92.active){ firedEarly = true; fireAtMin = Math.round((S.simMin - t3) * 10) / 10; gatesAtFire = gate92State().gates.map(function(g){ return g.key; }); break; }
    }
    var producedC = pumpUntil(function(){ return S.finished > 0; }, 600);
    var inactiveAfter = producedC && !GATE92.active;
    S.running = wasRunningC; S.speed = wasSpeedC;
    return { phase: "c", firedEarly: firedEarly, fireAtMin: fireAtMin, gatesAtFire: gatesAtFire,
      produced: producedC, finished: Math.round(S.finished), alarmCount: GATE92.alarmCount, inactiveAfter: inactiveAfter,
      ok: producedC && inactiveAfter };
  }
};
window.__r92Check = function(){
  var c90 = window.__r90Check();
  var out = {}; Object.keys(c90).forEach(function(k){ out[k] = c90[k]; });
  out.r92 = window.__r92();
  /* 合成闸门工况（验毕逐项还原）：全线停用 → 瓶颈纠偏点名停用；冻结在灌批 → 点名冻结待检 */
  var keepOn = lines.map(function(l){ return l.on; });
  lines.forEach(function(l){ l.on = false; });
  var gbOff = gateBottleneck92();
  lines.forEach(function(l, i){ l.on = keepOn[i]; });
  var fk = null, gbFrozen = null;
  try { fk = traceFeedKey(); RAWREC34.frozen[fk] = true; gbFrozen = gateBottleneck92(); delete RAWREC34.frozen[fk]; } catch(e){}
  var gbNormal = gateBottleneck92();
  /* 改名消歧：调配工位卡实渲——累计出料（调配→灭菌）在册、旧名不在、批次行带工艺时钟注 */
  var keepSel = S.selected;
  S.selected = { kind: "st", id: "blend" }; renderInfo();
  var infoHtml = document.getElementById("infoRows").innerHTML;
  var renameOk = infoHtml.indexOf("累计出料（调配→灭菌）") >= 0 && infoHtml.indexOf("累计处理") < 0 && infoHtml.indexOf("工艺时钟 · 与产量解耦") >= 0;
  S.selected = keepSel; renderInfo();
  /* 读数纯度指纹：闸门读数/瓶颈纠偏/文案生成全程零状态改动 */
  function fp92(){ return JSON.stringify([S.finished, S.simMin, ASEPTIC.stock, stations.map(function(s){ return [s.done, s.queue]; }), lines.map(function(l){ return [l.done, l.on]; })]); }
  var fpA = fp92(); var gsP = gate92State(); gateBottleneck92(); gate92Text(gsP); var pureOk = fp92() === fpA;
  var env = saveBuildEnvelope();
  out.r92assert = {
    configOk: !!(CONFIG.r92 && CONFIG.r92.sentinelMin === 30 && CONFIG.r92.flowWindowMin > 0 && CONFIG.r92.backlogMin === 0),
    domOk: !!document.getElementById("gateBanner92") && !!document.getElementById("gateBanner92Text"),
    stateOk: !!gsP && Array.isArray(gsP.gates) && isFinite(gsP.backlog) && gsP.backlog >= 0 && gsP.allOff === lines.every(function(l){ return !l.on; }),
    bneckOffOk: !!gbOff && gbOff.name === "灌装线停用",
    bneckFrozenOk: !!gbFrozen && gbFrozen.name === "在灌批冻结待检",
    bneckNormalOk: gbNormal === null,
    renameOk: renameOk,
    flowOk: !!FLOW92 && typeof FLOW92.moveAt === "object" && typeof gate92Tick === "function",
    pureOk: pureOk,
    saveOk: !("gate92" in env.payload) && !("r92" in env.payload),
    whOk: window.__whCheck().ok
  };
  out.r92assert.ok = out.r92assert.configOk && out.r92assert.domOk && out.r92assert.stateOk && out.r92assert.bneckOffOk
                  && out.r92assert.bneckFrozenOk && out.r92assert.bneckNormalOk && out.r92assert.renameOk && out.r92assert.flowOk
                  && out.r92assert.pureOk && out.r92assert.saveOk && out.r92assert.whOk;
  return out;
};


