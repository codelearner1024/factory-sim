"use strict";
function loop(ts){
  if(PERF59.tFirstFrame === null) PERF59.tFirstFrame = (window.performance && performance.now) ? performance.now() : null;   /* R59 打点：首帧 */
  requestAnimationFrame(loop);
  if(lastTs===null) lastTs = ts;
  var dt = Math.min(0.1, (ts-lastTs)/1000); lastTs = ts;
  perfPushFrame(dt);   /* R5：真机仪表帧时环（近 60 帧），仅数组操作 */
  sampleFps(dt);
  if(S.running){
    var dtMin = dt * CONFIG.simMinutesPerRealSecond * S.speed; /* 真实秒 → 仿真分钟（倍速在此放大） */
    if(dtMin > 0) step(dtMin);
  }
  updateScene(dt, ts/1000);
  updateCamera(dt);
  D.zone97.step();   /* R97：相机距离/目标驱动分区三档（图层切换分帧排空；模拟与车辆控制器已在上方照常推进） */
  farCullStep();   /* R18：按相机距离整表切换小件远距剔除（状态未变时零开销） */
  renderer.render(scene, camera);
  uiTick++;
  if(uiTick % 8 === 0) renderKpis();
  if(uiTick % 24 === 0){
    if(chartDirty){ chartDirty = false; drawChart(); }   /* R4：曲线 DOM 重绘节流到此节奏，step 只置标志 */
    if(!infoHover) renderInfo();
  }
}
/* 异步建场（可验证性修复轮）：过去 buildScene() 在脚本尾部同步执行，而经典脚本会
 * 堵住 DOMContentLoaded——整场几千个对象的同步构建成了验收截图超时的第二个嫌疑。
 * 现在脚本尾部只做定义与 UI 事件绑定；建场推迟到 DOMContentLoaded 之后，经
 * rAF + setTimeout 让出主线程，先把页面 chrome 与「工厂搭建中…」加载态画出来再建场。
 * 建场耗时打到 console（[factory] buildScene 耗时 …ms），便于后续验收/接手量化评估。
 * 顺序不变：buildScene → initControls（依赖 renderer.domElement）→ buildTour → 首帧。 */
var __booted = false;
function bootFactory(){
  if(__booted) return;
  __booted = true;
  var t0 = (window.performance && performance.now) ? performance.now() : Date.now();
  PERF59.tBootStart = (window.performance && performance.now) ? performance.now() : null;   /* R59 打点 */
  try {
    buildScene();
    collectFarCull();   /* R18：建场后收集远距剔除候选（动态根排除清单见 collectFarCull） */
  } catch(err) {
    var bl0 = $("buildLoading"); if(bl0) bl0.classList.remove("show");
    $("fallback").classList.add("show");
    if(window.console) console.error(err);
    return;
  }
  var t1 = (window.performance && performance.now) ? performance.now() : Date.now();
  PERF59.sceneMs = Math.round(t1 - t0);   /* R59 打点：与下方 console 同源同值 */
  if(window.console && console.info) console.info("[factory] buildScene 耗时 " + Math.round(t1 - t0) + "ms（DOMContentLoaded 后异步构建，未阻塞首屏解析）");
  initControls();
  buildTour();
  applyProduct(product);
  log("欢迎来到饮料工厂。点右下角「开始生产」，"+CONFIG.lineCount+" 条灌装线就会动起来；点任意设备或产线可以查看它、停用它或抢修它。");
  drawChart(); renderAll();
  PERF59.tInteractive = (window.performance && performance.now) ? performance.now() : null;   /* R59 打点：首帧可交互点（建场+首轮全量渲染完成、加载态即将撤下） */
  var bl = $("buildLoading"); if(bl) bl.classList.remove("show");
  requestAnimationFrame(loop);
  /* R59 ②：非关键构建延后到首帧之后——抽屉分析节的懒构建由 idle 冲刷兜底激活
   * （用户先开抽屉则 openDrawer 已提前激活，此处幂等空转）；导览曲线 buildTour
   * 保留建场内构建（弧长 u 被 __tourStopUs/命令面板/任务链多处读数口依赖，收益
   * 小风险大，如实不延）；命令面板索引 R32 起即打开时现场生成、本轮核实沿用。 */
  if(window.requestIdleCallback) requestIdleCallback(function(){ lazy59Activate("idle"); }, { timeout: CONFIG.r59.idleFlushMs + 1800 });
  else setTimeout(function(){ lazy59Activate("timer"); }, CONFIG.r59.idleFlushMs);
  stage62Schedule();   /* R62：首帧后 idle 分批补建装饰级（核心级已在 buildScene 同步建成）；settle 时 farCull 保留开机册并增补装饰级候选（stage62FarCullAugment），此前先按核心级候选表剔除 */
}
(function scheduleBoot(){
  PERF59.tEvalEnd = (window.performance && performance.now) ? performance.now() : null;   /* R59 打点：脚本求值结束（本 IIFE 为脚本尾部最后执行段） */
  var bl = $("buildLoading"); if(bl) bl.classList.add("show");
  function kick(){ requestAnimationFrame(function(){ setTimeout(bootFactory, 0); }); }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", kick);
  else kick();
})();
