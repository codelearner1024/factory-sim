"use strict";
/* ================= [M1] 仿真内核 · 派生指标（只读，供 UI 与渲染） =================
 * 瓶颈评分 = 利用率主导 + 队列积压加权 + 故障一票置顶；改权重只改 bottleneck() 一处。 */
function stageList(){
  var arr = stations.map(function(st){ return { name:st.name, rate: st.id==="sterilize" ? st.rateFn()*sterProcOf(product).flowFactor : st.rateFn(), queue:st.queue, fault:st.faultLeft>0, util: st.lastCap>0 ? (st.lastMove||0)/(st.lastCap*(st.lastDt||1)) : 0 }; });
  activeLines().forEach(function(l){
    arr.push({ name:l.name+" 灌装", rate:l.fillRate(), queue:l.queue, fault:l.faultLeft>0, util: l.lastCap>0 ? (l.lastMove||0)/(l.lastCap*(l.lastDt||1)) : 0 });
  });
  return arr;
}
function bottleneck(){
  var best=null, bestScore=-1;
  stageList().forEach(function(s){
    var score = s.util*CONFIG.bottleneckWeights.util + s.queue*CONFIG.bottleneckWeights.queue + (s.fault?CONFIG.bottleneckWeights.fault:0);
    if(score>bestScore){ bestScore=score; best=s; }
  });
  return best;
}
function lineRatePerHour(){ return history.length ? history[history.length-1] : 0; }
function oee(){
  var faults = stations.reduce(function(a,s){ return a+s.faults; },0) + lines.reduce(function(a,l){ return a+l.faults; },0);
  var avail = Math.max(CONFIG.oeeAvailFloor, 1 - faults*CONFIG.oeeFaultPenalty); // 开动率：每次故障扣 CONFIG.oeeFaultPenalty，下限 oeeAvailFloor
  var stages = stageList();
  var ideal = stages.length ? Math.min.apply(null, stages.map(function(s){ return s.rate; })) : 0;
  var perf = ideal>0 ? Math.min(1, (lineRatePerHour()/60)/ideal || 0) : 0;
  if(!S.running && S.finished===0) return null;
  return avail * Math.max(perf, S.finished>0?CONFIG.oeePerfFloor:0) * effQuality(); // 性能率下限 oeePerfFloor（爬坡期）；R10：良品因子读有效良品率（抽检整改期同步压低 OEE）
}
/* 工位/产线状态机：优先级 换型 > 故障/CIP > 停线 > 待机 > 饥饿 > 运行。
 * 返回 { key: STATUS 枚举, txt: 中文说明 }，渲染层用 key 查 STATUS_COLORS 驱动灯色。 */
function stationStatus(st){
  if(S.changeover) return { key:STATUS.CHANGEOVER, txt:"换型中 · 剩余 "+Math.ceil(S.changeover.left)+" 分" };
  if(st.faultLeft>0) return { key:STATUS.FAULT, txt:"故障停机 · 约 "+Math.ceil(st.faultLeft)+" 分" };
  if((st.maintLeft||0)>0) return { key:STATUS.CHANGEOVER, txt:"预防性保养中 · 约 "+Math.ceil(st.maintLeft)+" 分（健康度恢复中）" };   /* R15 */
  if(st.id==="sterilize" && st.cipLeft>0) return { key:STATUS.FAULT, txt:"CIP 清洗 · 约 "+Math.ceil(st.cipLeft)+" 分" };
  if(!S.running) return { key:STATUS.IDLE, txt:"待机" };
  if(st.id==="sterilize" && feedFrozen92()) return { key:STATUS.BLOCKED, txt:"冻结待检 · 在灌批被原料召回冻结（无菌料不进灌装）" };   /* R92：闸门态优先于流量标签 */
  if(st.id==="blend" && curFrozen92()) return { key:STATUS.BLOCKED, txt:"冻结待检 · 本批被原料召回冻结（批次时钟挂起）" };   /* R92 */
  if(st.id==="sterilize" && ASEPTIC.stock >= CONFIG.asepticStockCap-1 && st.queue>1) return { key:STATUS.BLOCKED, txt:"无菌罐已满 · 等待灌装消耗" };
  if(st.id==="sterilize" && st.queue<=1 && ASEPTIC.stock<=1) return { key:STATUS.STARVED, txt:"待料 · 等待调配出料 / 无菌罐空" };
  if(st.queue<=1 && (st.lastMove||0)<(st.lastCap||1)*CONFIG.starvedRatio && st.id!=="supply") return { key:STATUS.STARVED, txt:"饥饿 · 等待上游" };
  /* R92 状态实流化：调配/灭菌的「运行中」须有近 flowWindowMin 分钟实流支撑；
   * 无流且闸门关死/下游顶死时如实点名，不再拿状态标签冒充在产（既有故障/CIP/
   * 保养/换型标签已在上方优先返回，不会误报成阻塞）。 */
  if((st.id==="blend" || st.id==="sterilize") && typeof FLOW92 !== "undefined"){
    var fa92 = FLOW92.moveAt[st.id];
    if(fa92 != null && (S.simMin - fa92) > CONFIG.r92.flowWindowMin && st.queue > 1){
      var gs92 = gate92State();
      if(gs92.allOff) return { key:STATUS.BLOCKED, txt:"阻塞（灌装线停用 · 下游不拉料 · 近 " + CONFIG.r92.flowWindowMin + " 分钟无实流）" };
      if(gs92.frozen) return { key:STATUS.BLOCKED, txt:"阻塞（在灌批冻结待检 · 下游不拉料）" };
      var ster92 = stations[2];
      if(st.id==="blend" && ster92 && (ster92.cipLeft>0 || ster92.faultLeft>0)) return { key:STATUS.STARVED, txt:"等待灭菌恢复（杀菌机 CIP / 故障中）" };
      if(ASEPTIC.stock >= CONFIG.asepticStockCap - 1 || (ster92 && ster92.queue >= CONFIG.queueCap * CONFIG.upstreamBufferFactor - 1)) return { key:STATUS.BLOCKED, txt:"阻塞（下游顶死 · 灭菌队列 / 无菌罐已满 · 下游不拉料）" };
      return { key:STATUS.BLOCKED, txt:"无实流（近 " + CONFIG.r92.flowWindowMin + " 分钟无出料 · 闸门未定位）" };
    }
  }
  return { key:STATUS.RUNNING, txt:"运行中" };
}
function lineStatus(l){
  if((l.coLeft||0) > 0) return { key:STATUS.CHANGEOVER, txt:"本线换型中 · 剩余 "+Math.ceil(l.coLeft)+" 分（→「"+(lineProd36({pid:l.coTo}).name || "")+"」· 另一条线照常生产）" };   /* R36：本线单独换型 */
  if(!l.on) return { key:STATUS.OFF, txt:"已停线" };
  if(l.faultLeft>0) return { key:STATUS.FAULT, txt:"灌装机故障 · 约 "+Math.ceil(l.faultLeft)+" 分" };
  if((l.maintLeft||0)>0) return { key:STATUS.CHANGEOVER, txt:"预防性保养中 · 约 "+Math.ceil(l.maintLeft)+" 分（健康度恢复中）" };   /* R15 */
  if(feedFrozen92()) return { key:STATUS.BLOCKED, txt:"冻结待检 · 在灌批被原料召回冻结（无菌料不进灌装）" };   /* R92：与 step 内 feedFrozen34 断流闸同口径点名，不再显示运行中/等料误导 */
  if(l.drainTo) return { key:STATUS.RUNNING, txt:"排空换型中 →「"+(lineProd36({pid:l.drainTo}).name || "")+"」· 本线在制剩 "+fmt(l.queue+l.capQ)+" 瓶（灌完自动换型 · 另一条线不受影响）" };   /* R36 */
  if(!S.running) return { key:STATUS.IDLE, txt:"待机" };
  if(l.queue<=1 && (l.lastMove||0)<(l.lastCap||1)*CONFIG.starvedRatio) return { key:STATUS.STARVED, txt: asepticOf36(l.pid)<=1 ? "等料 · 「"+lineProd36(l).name+"」无菌分区已空（把上游切到该产品补料，或把本线切到有库存的产品）" : "饥饿 · 等待本产品杀菌供料" };   /* R36：等料只看本线产品的分区 */
  return { key:STATUS.RUNNING, txt:"运行中" };
}
