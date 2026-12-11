"use strict";
/* ================= R59 · 冷启动性能治理（续档 + 读数口/探针/回归包） =================
 * 【B 项 · 欢迎层续档】检测口径 resumeEnv59：SAVE25.lastEnv（本会话导出/导入成功时
 * 留存的信封）须通过既有 saveValidate（FSIM_SAVE magic/版本/校验和/结构全口径）
 * 才算「已有存档」；恢复走 saveRestore 既有读档路径（与导入成功分支同路、同状态
 * 行与日志口径）。跨刷新不留存——本页无服务端存储，沿 R10 结论不冒充持久化。 */
function resumeEnv59(){
  if(!CONFIG.r59.resume59) return null;
  if(typeof SAVE25 === "undefined" || !SAVE25.lastEnv) return null;
  return saveValidate(SAVE25.lastEnv) === null ? SAVE25.lastEnv : null;
}
function refreshResume59(){
  var bar = document.getElementById("obResume59"); if(!bar) return false;
  var env = resumeEnv59();
  if(!env){ bar.style.display = "none"; return false; }
  var txt = document.getElementById("obResumeTxt59");
  if(txt) txt.textContent = "检测到本会话留存的存档：第 " + (Math.floor(env.payload.S.simMin / 1440) + 1) + " 天 " + fmtSimClock(env.payload.S.simMin) + " · 累计产量 " + fmt(env.payload.S.finished) + " 瓶（FSIM_SAVE v" + env.version + " · 校验和 " + String(env.checksum).slice(0, 10) + "…）——点右侧按钮即按导入存档的同一路径恢复。";
  bar.style.display = "flex";
  return true;
}
function resumeApply59(){
  var env = resumeEnv59();
  if(!env){ refreshResume59(); return false; }
  try {
    var wh = saveRestore(env.payload);
    var okTxt = wh.ok ? "守恒自检通过（在库 " + wh.stock + " 托 = 期初 + 入库 " + wh.inCases + " − 出库 " + wh.outCases + "）" : "守恒自检未通过（在库 " + wh.stock + " vs 应有 " + wh.expected + "），状态已恢复但请留意";
    saveSetStatus("续档成功（欢迎层）：已恢复到第 " + (Math.floor(S.simMin / 1440) + 1) + " 天 " + fmtSimClock(S.simMin) + " · 产品「" + product.name + "」· 累计产量 " + fmt(S.finished) + " 瓶 · " + okTxt + " · 日报归档 " + DAYREP.history.length + " 天。");
    log("↺ 已按存档续上进度（与导入存档同一恢复路径）：" + okTxt + "。", wh.ok ? "good" : "bad");
    return true;
  } catch(ex){
    saveSetStatus("续档失败（恢复过程出错）：" + ex.message);
    log("↺ 续档失败：" + ex.message, "bad");
    return false;
  }
}
window.__showOnboard59 = function(){ var ob = document.getElementById("onboard"); if(ob) ob.classList.add("show"); return refreshResume59(); };
window.__r59 = function(){
  var env = resumeEnv59();
  var b = PERF59;
  return {
    cfg: CONFIG.r59,
    boot: { tScript: Math.round(b.tScript),
            tEvalEnd: b.tEvalEnd === null ? null : Math.round(b.tEvalEnd),
            evalMs: b.tEvalEnd === null ? null : Math.round(b.tEvalEnd - b.tScript),
            tBootStart: b.tBootStart === null ? null : Math.round(b.tBootStart),
            sceneMs: b.sceneMs,
            tFirstFrame: b.tFirstFrame === null ? null : Math.round(b.tFirstFrame),
            tInteractive: b.tInteractive === null ? null : Math.round(b.tInteractive) },
    lazy: { active: LAZY59.active, by: LAZY59.activatedBy,
            activatedAt: LAZY59.activatedAt === null ? null : Math.round(LAZY59.activatedAt),
            flushMs: LAZY59.flushMs, buildMs: LAZY59.buildMs,
            builders: LAZY59.builders.map(function(x){ return x.id; }),
            sections: CONFIG.r59.lazySections59 },
    registry: { cached: !!(__linkRegCache44 && __linkRegCache44.reg), entries: linkRegistry44().length,
                sharedRef: linkRegistry44() === linkRegistry44() },
    resume: { has: !!env, day: env ? Math.floor(env.payload.S.simMin / 1440) + 1 : null,
              finished: env ? env.payload.S.finished : null }
  };
};
window.__r59Probe = {
  /* 冷启动打点自检：页内分段齐全（外部同口径 3 次中位对照见交接文档 R59 节） */
  coldRun59: function(){
    var b = window.__r59().boot;
    return { boot: b, baselineR58: { dclMs: 1011, interactiveMs: 11438, sceneMs: 2282 },
             ok: b.tEvalEnd !== null && b.evalMs !== null && b.sceneMs !== null && b.tInteractive !== null && b.tFirstFrame !== null };
  },
  /* 懒构建：激活后静态三件（图例/目录/面积）与门内各节 DOM 就位、驾驶舱十一项
   * 对账借 R57 dashRun 现成判据复核（与急切版逐项一致的现成证据口）、注册表共享引用 */
  lazyRun59: function(){
    var wasActive = LAZY59.active;
    var actNow = lazy59Activate("probe");
    var legend = document.getElementById("legendPanel44");
    var link = document.getElementById("linkPanel44");
    var oee = document.getElementById("oee52Grid");
    var dash = window.__r57Probe.dashRun();
    var reg1 = linkRegistry44(), reg2 = linkRegistry44();
    return { wasActive: wasActive, activatedNow: actNow, active: LAZY59.active, by: LAZY59.activatedBy, flushMs: LAZY59.flushMs,
             legendLen: legend ? legend.innerHTML.length : -1,
             linkRows: link ? link.querySelectorAll("[data-link44]").length : -1,
             oeeCells: oee ? oee.children.length : -1,
             dashOk: dash.ok, registryShared: reg1 === reg2, registryEntries: reg1.length,
             ok: LAZY59.active && !!legend && legend.innerHTML.length > 200 && !!link && link.querySelectorAll("[data-link44]").length >= 20
                 && !!oee && oee.children.length > 0 && dash.ok && reg1 === reg2 && reg1.length >= 24 };
  },
  /* 续档两态：无档隐藏 → 造档（saveBuildEnvelope 既有口径）留存后显示 → 推进
   * 状态使现场偏离 → 点欢迎层同一恢复路径（resumeApply59）→ 关键状态与存档逐项一致 */
  resumeRun59: function(){
    var prevEnv = (typeof SAVE25 !== "undefined") ? SAVE25.lastEnv : null;
    SAVE25.lastEnv = null;
    var noSaveShown = refreshResume59();
    var barHidden = document.getElementById("obResume59").style.display === "none";
    var env = saveBuildEnvelope();
    var key = { simMin: env.payload.S.simMin, finished: env.payload.S.finished, productId: env.payload.productId };
    SAVE25.lastEnv = env;
    var hasShown = refreshResume59();
    var barShown = document.getElementById("obResume59").style.display === "flex";
    if(!S.running) document.getElementById("playBtn").click();
    window.__pumpSim(240);
    var diverged = Math.round(S.simMin) !== Math.round(key.simMin) || S.finished !== key.finished;
    var applied = resumeApply59();
    var match = applied && Math.round(S.simMin) === Math.round(key.simMin) && S.finished === key.finished && product.id === key.productId;
    var wh = window.__whCheck();
    SAVE25.lastEnv = prevEnv; refreshResume59();
    return { noSaveHidden: barHidden && !noSaveShown, hasSaveShown: barShown && hasShown, diverged: diverged,
             applied: applied, stateMatch: match, whOk: wh.ok, envKey: key,
             restored: { simMin: Math.round(S.simMin), finished: S.finished, productId: product.id },
             ok: barHidden && !noSaveShown && barShown && hasShown && diverged && applied && match && wh.ok };
  }
};
window.__r59Check = function(){
  var c58 = window.__r58Check();
  var out = {}; Object.keys(c58).forEach(function(k){ out[k] = c58[k]; });
  lazy59Activate("check");
  var r59 = window.__r59();
  var legend = document.getElementById("legendPanel44");
  out.r59 = r59;
  out.r59assert = {
    configOk: !!(CONFIG.r59 && CONFIG.r59.idleFlushMs > 0 && CONFIG.r59.lazySections59.length >= 20 && CONFIG.r59.registryCache59 === true && CONFIG.r59.resume59 === true),
    bootMarksOk: r59.boot.tEvalEnd !== null && r59.boot.evalMs !== null && r59.boot.sceneMs !== null && r59.boot.tInteractive !== null,
    lazyOk: LAZY59.active && !!legend && legend.innerHTML.length > 200 && r59.registry.sharedRef && r59.registry.entries >= 24,
    resumeUiOk: !!document.getElementById("obResume59") && !!document.getElementById("obResumeBtn59") && !!document.getElementById("obResumeTxt59"),
    whOk: window.__whCheck().ok
  };
  out.r59assert.ok = out.r59assert.configOk && out.r59assert.bootMarksOk && out.r59assert.lazyOk && out.r59assert.resumeUiOk && out.r59assert.whOk;
  return out;
};

