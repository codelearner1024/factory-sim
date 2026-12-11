"use strict";
/* ================= [M1] 调配批次状态机 BP（视觉工艺时钟，与产量队列解耦） =================
 * BP 只推进「一批调配的阶段」：idx 指向 activeStages(product) 的当前阶段，left 为该阶段剩余仿真分钟。
 * 渲染层（管路流动/阀门/泵/液位/主罐液色）与调配批次卡全部只读 BP + curBlendStage()，禁止各自计时。
 * 推进点在 step()（运行且非换型时），暂停/换型时批次时钟随全厂一起停。 */
var BP = { idx:0, left:1, batch:1 };
var BLEND_VALVES = { water:"V1", syrup:"V2", conc:"V3", minor:"V4", out:"V5" };   /* 阀门编号：与场景里主调配罐各进料口的阀门一一对应，批次卡读此表 */
function curStageList(){ return activeStages(product); }
function curBlendStage(){ var L = curStageList(); return L[Math.min(BP.idx, L.length-1)]; }
function curStageDur(){ return stageDuration(curBlendStage(), product); }
function blendStageProgress(){ var d = curStageDur(); return d>0 ? Math.min(1, Math.max(0, 1 - BP.left/d)) : 1; }
function resetBlendBatch(){ BP.idx = 0; BP.batch = 1; BP.left = curStageDur(); TRACE.epoch++;   /* R15：换产品 = 谱系新纪元，批次号从 1 重数但 key 不与旧产品同号批撞车 */
  if(typeof tk73BlendReset73 === "function") tk73BlendReset73();   /* R73：换产收口——调配代表罐在制批次中断（不算周转）、新纪元首批开批同点落账 */ }
BP.left = curStageDur();
function advanceBlendBatch(dtMin){
  BP.left -= dtMin;
  var guard = 0;
  while(BP.left <= 0 && guard++ < 12){
    var L = curStageList();
    var doneStage = curBlendStage();
    BP.idx++;
    if(BP.idx >= L.length){
      BP.idx = 0; BP.batch++;
      sterSegClose37();   /* R37：上一批的灭菌队列段在此关闭（其后流入归属新出料批次的开放段） */
      STER_FEED = { num: BP.batch-1, productId: product.id, productName: product.name }; /* R1：该批出料完成，转由杀菌链处理（杀菌区信息卡据此显示） */
      traceOnDischarge(BP.batch-1, product);   /* R15：出料事件点记谱系灭菌实测快照 */
      if(typeof tk73BlendCycle73 === "function") tk73BlendCycle73(BP.batch - 1, BP.batch);   /* R73：调配代表罐在此同点收口上一批（排空）并开新批（注料），与 traceOnDischarge 同点 */
      log("调配批次 #"+(BP.batch-1)+" 完成出料 → 待杀菌缓冲罐，新批次 #"+BP.batch+" 开始（"+product.name+" · "+recipeOf(product).batchL+" L/批）。","good");
    } else if(doneStage.id === "mix"){
      log("调配批次 #"+BP.batch+" 搅拌完成，进入取样静置（糖度/酸度检测，呼应质检实验室）。");
    }
    BP.left += curStageDur();
  }
}
/* 用料状态（批次卡用）：按该料 stage 在阶段序列中的位置与当前阶段比较 → 待投/投加中/已投完 */
function ingredientStatus(ing){
  var L = curStageList();
  var myIdx = -1, curIdx = Math.min(BP.idx, L.length-1);
  L.forEach(function(st, i){ if(myIdx < 0 && st.source === ing.source) myIdx = i; });   /* 取该料的首次投加阶段（处理水在定容阶段还会再补一次，状态以首次投加为准） */
  if(myIdx < 0) return "已投完";
  if(curIdx > myIdx) return "已投完";
  if(curIdx === myIdx) return curBlendStage().source === ing.source && S.running ? "投加中" : "待投";
  return "待投";
}
/* R36：排空换型的排空口径——上游队列 + 当前上游产品的无菌分区 + 选了该产品的产线在制；
 * 其他产品的分区与产线不归本次排空管（它们继续生产、不等上游换型）。 */
function drainWip36(){
  /* R36 口径修正（演示日探针逼出）：上游排空只排「站队列在制」（供应/调配/杀菌里
   * 旧产品的未灭菌在制）——流经杀菌进旧产品自己的无菌罐群即排空完成。旧产品已
   * 灭菌的分区存量不排：密封存放在其认领的罐里，上游切换后仍可供分到该产品的
   * 线继续生产（双线分罐的本意）。若把分区也算进目标、而当下没有线分到该产品，
   * 分区永远排不空、上游换型死锁（R36 首测实证：演示日排空阶段超时跳过）。 */
  return stations.reduce(function(a, s){ return a + s.queue; }, 0);
}
function totalWip(){
  var w = stations.reduce(function(a,s){ return a+s.queue; }, 0);
  w += ASEPTIC.stock; /* R1：无菌罐库存也是在制品，换产清线报废与 KPI 在制品都要把它算进去 */
  lines.forEach(function(l){ w += l.queue + l.capQ; });
  return w;
}
function activeLines(){ return lines.filter(function(l){ return l.on; }); }

