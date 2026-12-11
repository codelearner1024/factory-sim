"use strict";
/* ================================================================
   主循环 + 初始化：每帧 dt →（运行中）内核 step → updateScene → updateCamera → render；
   KPI/信息卡按帧分频刷新（每 8/24 帧）以控开销。初始化顺序：脚本只做定义与 UI 绑定 →
   DOMContentLoaded 后异步 bootFactory（建场景 → 控件 → 巡游曲线 → 首帧），建场前先出
   「工厂搭建中…」加载态，避免 buildScene 的同步建场耗时堵住 DOMContentLoaded。
   ================================================================ */
var lastTs = null, uiTick = 0;
/* 帧率监测 + 自适应降级（CONFIG.perf）：每 fpsSampleSeconds 采样一次平均帧率；
 * 持续低于 lowFpsThreshold 就逐级降质——1 级降像素比到 1.25 + 阴影降 mid 档，2 级关阴影（R3 阴影分级，见 CONFIG.light.shadowTiers）。只降不升，避免来回抖动。
 * 帧率显示默认关：点顶栏「帧率」按钮开关（fpsOn），读数就写在该按钮上，不占场景空间。 */
var fpsOn = false, fpsFrames = 0, fpsTime = 0, qualityLevel = 0;
$("fpsBtn").addEventListener("click", function(){
  fpsOn = !fpsOn;
  this.classList.toggle("on", fpsOn);
  this.textContent = fpsOn ? "帧率：…" : "帧率：关";
});
function sampleFps(dt){
  fpsFrames++; fpsTime += dt;
  if(fpsTime < CONFIG.perf.fpsSampleSeconds) return;
  var fps = fpsFrames/fpsTime;
  fpsFrames = 0; fpsTime = 0;
  if(fpsOn) $("fpsBtn").textContent = Math.round(fps) + " FPS";
  if(fps < CONFIG.perf.lowFpsThreshold && qualityLevel < 2){
    qualityLevel++;
    if(window.__perfTier === "mobileLow"){
      /* R5 移动低端档降级链：起步已是 eco(512)+像素比 1.0，1 级关阴影（粒子随 low 档 0.3），2 级像素比再降到 0.85 */
      if(qualityLevel === 1){ if(window.__setShadowTier) window.__setShadowTier("low"); else if(window.__sunLight) window.__sunLight.castShadow = false; }
      if(qualityLevel === 2){ renderer.setPixelRatio(Math.min(devicePixelRatio||1, 0.85)); if(window.__setShadowTier) window.__setShadowTier("low"); }
    } else {
      if(qualityLevel === 1){ renderer.setPixelRatio(Math.min(devicePixelRatio||1, 1.25)); if(window.__setShadowTier) window.__setShadowTier("mid"); }   /* R3：1 级同时把阴影降到 mid 档（1024）+ 粒子减到 0.6（R4） */
      if(qualityLevel === 2){ if(window.__setShadowTier) window.__setShadowTier("low"); else if(window.__sunLight) window.__sunLight.castShadow = false; }   /* R3：2 级关阴影（low 档）+ 粒子减到 0.3（R4） */
    }
    /* R4：降级提示与帧率显示开关解耦——无论 fpsOn 与否都写日志并弹出 #qualityNotice（含手动恢复钮），不再静默降级 */
    log("帧率偏低（约 "+Math.round(fps)+" FPS），已自动降一档画质保流畅（第 "+qualityLevel+" 级：像素比/阴影/粒子已下调）。可在画面上方提示条点「恢复高画质」手动恢复。");
    var qn = $("qualityNotice");
    if(qn){ $("qualityMsg").textContent = "帧率偏低，已自动降画质至第 "+qualityLevel+" 级保流畅"; qn.classList.add("show"); }
  }
}
/* R4 手动恢复画质：qualityLevel 归零 + 像素比/阴影/粒子回设备档基准。
 * R5：基准改读建场时定版的 __basePixelCap/__baseShadowTier（桌面 1.75+high / 移动低端档 1.0+eco），
 * 不再在恢复函数里另写一套设备判断；恢复后若帧率再次持续低于阈值仍会重新逐级降级（sampleFps 逻辑不变）。
 * 调试入口 window.__restoreQuality / __qualityLevel。 */
function restoreQuality(){
  qualityLevel = 0;
  if(renderer) renderer.setPixelRatio(Math.min(devicePixelRatio||1, window.__basePixelCap || CONFIG.perf.pixelRatioCap));
  if(window.__setShadowTier) window.__setShadowTier(window.__baseShadowTier || "high");
  var qn = $("qualityNotice"); if(qn) qn.classList.remove("show");
  log("画质已手动恢复到初始档（像素比 / 阴影 / 粒子回升）。","good");
}
window.__restoreQuality = restoreQuality;
window.__qualityLevel = function(){ return qualityLevel; };
$("qualityRestoreBtn").addEventListener("click", restoreQuality);
/* R5 真机仪表数据源：近 60 帧帧时环（loop 每帧 perfPushFrame，只做数组操作不在渲染循环碰 DOM）；
 * 数据抽屉「真机性能」四格由 renderKpis 按既有 8 帧节奏读 perfAvgFps()/renderer.info 填写。
 * 验收/调试入口 window.__perfAvgFps / __perfSnapshot（档位/像素比/draw call 一次读全）。 */
var perfFrameTimes = [];
function perfPushFrame(dt){ if(dt > 0 && dt < 0.5){ perfFrameTimes.push(dt); if(perfFrameTimes.length > 60) perfFrameTimes.shift(); } }
function perfAvgFps(){
  if(!perfFrameTimes.length) return 0;
  var s = 0; for(var pi=0; pi<perfFrameTimes.length; pi++) s += perfFrameTimes[pi];
  return perfFrameTimes.length / s;
}
window.__perfAvgFps = perfAvgFps;
/* R13 Draw Call 分解（D 项欠账补证）：renderer.info.render.calls 是含阴影通道的总口径，
 * 这里按场景直接子树的可见可渲染对象数给出近似贡献分解（instanced 按 1 个对象计，
 * 与一次 draw call 对应），供 calls 超线时定位前三大贡献者；window.__drawCalls() 可单独读。 */
function drawCallBreakdown(){
  if(!renderer || !scene) return null;
  var rows = [], totR = 0, totS = 0;
  scene.children.forEach(function(ch, i){
    var n = 0, shadow = 0;
    ch.traverse(function(o){ if((o.isMesh || o.isLine || o.isPoints) && o.visible){ n++; if(o.castShadow) shadow++; } });
    totR += n; totS += shadow;
    if(n > 0) rows.push({ child: i, name: ch.name || ch.type, renderables: n, shadowCasters: shadow });
  });
  rows.sort(function(a, b){ return b.renderables - a.renderables; });
  return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
           programs: (renderer.info.programs || []).length, totalRenderables: totR, totalShadowCasters: totS, top: rows.slice(0, 5) };
}
window.__drawCalls = drawCallBreakdown;
/* R13 调试口：场景直接子节点清单（定位 Draw Call 大户用；只读遍历，不改状态） */
window.__sceneMap = function(){
  if(!scene) return null;
  var _v = new THREE.Vector3();
  return scene.children.map(function(ch, i){
    var n = 0, s = 0, sx = 0, sz = 0;
    ch.traverse(function(o){ if((o.isMesh || o.isLine || o.isPoints) && o.visible){ n++; if(o.castShadow) s++; o.getWorldPosition(_v); sx += _v.x; sz += _v.z; } });
    return { i: i, type: ch.type, name: ch.name || "", kids: ch.children ? ch.children.length : 0,
             x: Math.round(ch.position.x), z: Math.round(ch.position.z), renderables: n, casters: s,
             cx: n ? Math.round(sx / n) : 0, cz: n ? Math.round(sz / n) : 0 };
  }).filter(function(r){ return r.renderables > 0; });
};
window.__perfSnapshot = function(){
  return { fpsAvg60: Math.round(perfAvgFps()*10)/10, perfTier: window.__perfTier || "?", shadowTier: window.__shadowTier || "?",
           qualityLevel: qualityLevel, pixelRatio: renderer ? renderer.getPixelRatio() : null,
           drawCalls: (renderer && renderer.info && renderer.info.render) ? renderer.info.render.calls : null,
           merge: window.__mergeStats || null, tourStopUs: window.__tourStopUs || null };
};
