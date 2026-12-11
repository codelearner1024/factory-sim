"use strict";
/* ================= [M1] R23 · 第 4 条灌装线扩容（EXP4） =================
 * 只许建一次。开工（startLine4Build，经确认弹窗）：扣款进当前产品台账 → 先重排
 * 让位（line4Respace：LINE_Z 由 [-40,0,40] 改为 spacingAfter=27 的四线位
 * [-40.5,-13.5,13.5,40.5]，既有三线整组 z 偏移、无菌下引管同步、人员障碍
 * 逐线条目重建）→ 南侧新线位围挡 + 施工人员（buildLine4Site）。工期 stepLine4
 * 走仿真时钟（总表第 23 项），期间无第 4 条 line 对象——结构上不可用。
 * 完工（completeLine4）：CONFIG.lineCount=4 → lines.push 同构新线 → buildLine(3)
 * 原位建 3D（36 头实例化与既有线同路）→ HEALTH 补条目 → 无菌下引管补一根 →
 * 开线控件/标题文案重建 → 新线默认开启。名义产能/交期/OEE/公用工程/包装下线
 * 全部遍历 lines 或 CONFIG.lineCount 派生，自动含新线；码垛峰值运力比
 * palUtilization23() 超 1 时告警中心如实报码垛成新瓶颈。
 * 重置（line4Reset）：整组移除新线与全部扩容痕迹，恢复三线新工厂。 */
var EXP4 = { built: false, building: null, spent: 0, savedObstacles: null };
var LINE_Z0 = null;   /* 原三线位快照：旧档迁移/重置路径（line4Reset）读用；写入点 line4Respace 旧体已于 R51 删除（SLIM51），现行双线构建下恒为 null 或由旧档回填 */
function palPeakCasesPerMin(){ return CONFIG.lineCount * CONFIG.packRate / CONFIG.r14.bottlesPerCase; }
function palUtilization23(){ return palPeakCasesPerMin() / CONFIG.r14.rateCasesPerMin; }
function line4Respace(){
  if(lines.length !== 3 || LINE_Z[2] == null) return false;   /* R46 守卫：双线下重排无对象（LINE_Z 只有 2 位），拒绝执行防越界 */
  /* R51 瘦身：守卫后旧体整段删除（不可达证据见 SLIM51 登记表） */
  return false;
}
function buildLine4Site(){
  removeLine4Site();
  if(LINE_Z[3] == null) return null;   /* R46 守卫：双线无第四线位，施工围挡不建 */
  /* R51 瘦身：守卫后旧体整段删除（LINE_Z[3] 恒 null、守卫恒先行返回；证据见 SLIM51） */
  return null;
}
function removeLine4Site(){
  if(!D.line4Site) return;
  scene.remove(D.line4Site.g);
  D.line4Site.crew.forEach(function(w){ scene.remove(w.g); });
  D.line4Site = null;
}
function openLine4Confirm(){
  if(lines.length !== 3){ log("🏭 双线定版：无第 4 条线投资（R36 定版 / R46 清剿确认）。", "warn"); return false; }   /* R46 守卫（钮已置灰，此为探针/直调路径的同口径拦截） */
  /* R51 瘦身：守卫后旧体整段删除（证据见 SLIM51） */
  return false;
}
function startLine4Build(){
  var m = $("line4Modal"); if(m) m.classList.remove("show");
  if(lines.length !== 3){ log("🏭 第 4 条线投资已随 R36 双线定版撤销（现行 " + lines.length + " 条线），开工请求按休眠口径拒绝——未扣款、未重排（R46 清剿）。", "warn"); return false; }   /* R46 守卫 */
  /* R51 瘦身：守卫后旧体整段删除（证据见 SLIM51；staleRun/lineRun 直调断言不变） */
  return false;
}
function stepLine4(dtMin){
  if(!EXP4.building) return;
  if(lines.length !== 3){ EXP4.building = null; return; }   /* R46 守卫：陈旧在建态（旧档直填等）直接清掉，绝不走到 completeLine4 旧体 */
  /* R51 瘦身：守卫后尾段删除（lines.length===3 前提在双线构建恒不成立；证据见 SLIM51） */
}
function completeLine4(){
  /* R46 P0 清剿：R36 双线定版后本函数为孤儿路径——旧体以三线为基数（line4Respace
   * 重排三线位、buildLine(3) 建第四线），在现行双线构建下触发必崩（R44 基线同签名
   * 复现）。处置 = 休眠守卫 no-op：双线口径下直接拦截、不改任何状态（lines/lineCount/
   * EXP4/账本全不动），只记一条日志说明；三线基数已不存在。触发场景自证 =
   * __r46Probe.staleRun / __r23Probe.lineRun。R51 瘦身：守卫后旧体已整段删除（SLIM51）。 */
  if(lines.length !== 3 || CONFIG.lineCount !== 3){
    EXP4.building = null;
    log("🏭 第 4 条线完工回调已拦截（R46 清剿）：R36 双线定版下该路径无业务意义，现行 " + lines.length + " 条线、未改动任何状态。", "warn");
    return false;
  }
  /* R51 瘦身：守卫后旧体整段删除（守卫恒真、R46 已明示永不执行；守卫本体未动；证据见 SLIM51） */
  return false;
}
function line4Reset(){
  removeLine4Site();
  if(EXP4.built){
    var dyn = D.lineDyn[3];
    if(dyn && dyn.group) scene.remove(dyn.group);
    /* R28：第 4 条线整组移除后，farCull 表里留有已删网格的陈条——整表重收对齐现状 */
    if(D.farCull){ restoreFarCullVis28(); collectFarCull(); farCullStep(); }
    D.lineDyn.length = 3;
    if(D.stripeMats.length > 3) D.stripeMats.length = 3;
    if(D.asepticLinePipes && D.asepticLinePipes[3]){ scene.remove(D.asepticLinePipes[3]); D.asepticLinePipes.length = 3; }
    for(var ci = clickables.length - 1; ci >= 0; ci--){ var sel = clickables[ci].userData && clickables[ci].userData.sel; if(sel && sel.kind === "line" && sel.idx === 3) clickables.splice(ci, 1); }
    for(var hi = HEALTH.length - 1; hi >= 0; hi--){ if(HEALTH[hi].obj === lines[3]) HEALTH.splice(hi, 1); }
    lines.length = 3;
    CONFIG.lineCount = 3;
  }
  if(EXP4.savedObstacles){
    var lineEntries = EXP4.built || EXP4.building ? 8 : 6;
    if(EXP4.building || EXP4.built) PERSON_OBSTACLES.splice.apply(PERSON_OBSTACLES, [0, 8].concat(EXP4.savedObstacles));
    EXP4.savedObstacles = null;
  }
  if(EXP4.building || EXP4.built){
    for(var j = 0; j < 3; j++){
      if(D.lineDyn[j] && D.lineDyn[j].group) D.lineDyn[j].group.position.z = 0;
      if(D.asepticLinePipes && D.asepticLinePipes[j]) D.asepticLinePipes[j].position.z = LINE_Z0[j];
    }
    LINE_Z.length = 0; LINE_Z0.forEach(function(z){ LINE_Z.push(z); });
    buildLineSeg();
    $("titleSub").textContent = "罐区 → 调配 → 杀菌 → " + CONFIG.lineCount + " 线灌装 → 立体仓库 → 月台出货";
    $("peakSub").textContent = CONFIG.lineCount + " 线全开 · 10 万瓶";
  }
  EXP4.built = false; EXP4.building = null; EXP4.spent = 0;
}
function renderLine4(){
  var o = $("line4Out"), a = $("line4Alert"), b = $("line4Btn");
  if(!o) return;
  /* R36 双线定版：第 4 条线投资项已撤——本函数只报双线现状（EXP4 后端保持休眠，旧档迁移在 saveRestore 收口） */
  o.textContent = lines.length + " 条 · 双线定版（无第 4 条线）";
  if(a){ a.className = "supply-alert ok"; a.textContent = "双线分工中：1 号线「" + lineProd36(lines[0]).name + "」· 2 号线「" + (lines[1] ? lineProd36(lines[1]).name : "—") + "」——各自选产品、各自换型（见调度台「双线分工」）。"; }
  if(b){ b.disabled = true; b.textContent = "🏭 双线定版 · 无扩线投资"; }
  /* R46 清剿：return 之后的旧三态渲染分支（三线/四线/施工中口径）为不可达死代码，整段删除——双线现状口径即上方三行，此后本函数无隐藏分支。 */
}

