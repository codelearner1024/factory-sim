"use strict";
/* ================================================================
   [M2] 渲染驱动 updateScene — 只读内核状态 → 动画参数（瓶流/转速/液面/灯色）
   约定：这里出现的速度系数都是「视觉系数」而非工艺参数，工艺参数在 CONFIG。
   ================================================================ */
var dummy3 = null;
var _prodC = null, _turbidC = null; /* 调配主罐液色渐变用（懒初始化，避免每帧分配） */
/* R1 杀菌链显示值 STER_DYN：UHT 温度/预热/冷却出口/均质一二级压力的「仪表显示值」，
 * 由 updateScene 每帧向 CONFIG.sterilizeProcess 的工艺目标趋近（温度慢、压力快），待机/停机回落——
 * 信息卡与动态参数牌都只读它，所以牌面数字会随运行状态真实变化，不是贴死静态字。 */
var STER_DYN = { tempC: 28, preheatC: 24, coolOutC: 26, homogP1: 0, homogP2: 0 };
/* R13 夜班插值用的预分配颜色（懒初始化，避免每帧分配）：日雾/夜雾、日光/月光、窗光日/夜色 */
var _dayFogC = null, _nightFogC = null, _daySunC = null, _nightSunC = null, _dayWinC = null, _nightWinC = null;
var sceneFrame = 0; /* updateScene 帧计数：LOD 降频与粒子隔帧更新共用 */
var _lodCenter = null;
function lineFlow(l){
  if(!S.running || !l.on || l.faultLeft>0 || (l.coLeft||0)>0) return 0;   /* R36：上游换型不冻产线视觉（线靠分区继续跑），本线换型才停 */
  var util = l.lastCap>0 ? (l.lastMove||0)/(l.lastCap*(l.lastDt||1)) : 0;
  if(util > 0.03) return Math.min(1, util*1.35);
  return l.queue > 2 ? 0.3 : 0.04;
}
function setLamp(mat, key, t){
  mat.emissive.set(STATUS_COLORS[key] || "#8b9a92");
  mat.emissiveIntensity = key==="fault" ? (Math.sin(t*7)>0 ? 2.2 : 0.15) : key==="run" ? 1.5 : key==="idle"||key==="off" ? 0.35 : 1.2;
}
function updateScene(dt, t){
  if(!dummy3) dummy3 = new THREE.Object3D();
  if(!_prodC){ _prodC = new THREE.Color(0xffffff); _turbidC = new THREE.Color(0x8a8f7a); }
  if(!_lodCenter) _lodCenter = new THREE.Vector3();
  sceneFrame++;
  /* --- R13 夜班照明 / R48 昼夜节律：applyDayNight48 按与 R47 光伏曲线同源的日光因子
   * 插值全厂光照与发光件（昼间常态 / 黄昏暖调 / 夜间压暗 + 灯面相对醒目 / 晨间回升）；
   * 只改既有 3 盏基础光源强度/色温、曝光、雾色与已注册材质参数，不新建光源、不改内核状态。
   * R13 的 nightMixAt（班次交接口径）保留为 __r13 读数，视觉节律自 R48 起以光伏曲线为准。 */
  if(D.shiftLights && renderer) applyDayNight48(S.simMin);
  /* --- filling lines --- */
  lines.forEach(function(l, i){
    var dyn = D.lineDyn[i]; if(!dyn) return;
    /* 动画 LOD（CONFIG.perf）：相机离这条线太远时，其瓶流/转盘等动画每 lodSkip 帧才更新一次，
     * 更新时步长等比放大（dt × lodSkip），视觉速度不变；状态灯每帧照常刷新，故障闪烁不受影响。 */
    var ldt = dt;
    if(camera){
      _lodCenter.set(29, 2, LINE_Z[i]);
      if(camera.position.distanceTo(_lodCenter) > (window.__baseLodDistance || CONFIG.perf.lodDistance)){   /* R5：LOD 距离按设备档（桌面 150 / 移动低端档 110） */
        if(sceneFrame % CONFIG.perf.lodSkip !== (i % CONFIG.perf.lodSkip)){ setLamp(dyn.lampMat, lineStatus(l).key, t); return; }
        ldt = dt * CONFIG.perf.lodSkip;
      }
    }
    var flow = lineFlow(l);
    dyn.phase = (dyn.phase + ldt*flow*0.05) % 1;
    dyn.casePhase = (dyn.casePhase + ldt*flow*0.045) % 1;
    var hide = !!S.changeover;
    for(var bi=0; bi<dyn.bottleData.length; bi++){
      var bd = dyn.bottleData[bi];
      var tt = (bd.off + dyn.phase*bd.sp + (bd.sp-1)*0.0) % 1;
      var bx = -11 + tt*69;
      dummy3.position.set(bx, 1.1, LINE_Z[i] + bd.jit);
      var sc = hide ? 0.0001 : 1;
      /* R1 空瓶端断流：bx<0.5 是空瓶暂存/冲瓶段——该线不在灌装（停线/故障/无料）时空瓶不再进入（缩放隐藏），
       * 已灌段的瓶子停线时留在带上不动（phase 冻结），首尾呼应；产量计数在内核 produced，与此处视觉瓶数无关（既有约定）。 */
      if(!hide && bx < 0.5 && flow <= 0.05) sc = 0.0001;
      dummy3.scale.set(sc, sc, sc);
      dummy3.rotation.set(0,0,0);
      dummy3.updateMatrix();
      dyn.bottles.setMatrixAt(bi, dummy3.matrix);
    }
    dyn.bottles.instanceMatrix.needsUpdate = true;
    for(var cj=0; cj<7; cj++){
      var ct = (cj/7 + dyn.casePhase) % 1;
      dummy3.position.set(59.5 + ct*10.5, 1.1, LINE_Z[i]);
      var csc = (hide || flow<=0.01 && l.done<=0) ? 0.0001 : 1;
      dummy3.scale.set(csc, csc, csc);
      dummy3.updateMatrix();
      dyn.cases.setMatrixAt(cj, dummy3.matrix);
    }
    dyn.cases.instanceMatrix.needsUpdate = true;
    /* R1 转速与灌装速度成比例：rpm = 本线实际灌装速率（lastMove/lastDt，瓶/分）÷ 800 基准——
     * 拉高灌装速度滑杆且上游供得上时转盘/星轮/封盖塔/贴标辊真转快；饥饿时随实际速率变慢；停线/故障/暂停 rpm=0 全部同步停转。 */
    var rpm = 0;
    if(S.running && !S.changeover && l.on && l.faultLeft<=0){
      var actRate = (l.lastDt||1) > 0 ? (l.lastMove||0)/(l.lastDt||1) : 0;
      rpm = Math.min(2.2, actRate/800);
      if(rpm < 0.02 && flow > 0.05) rpm = flow*0.35; /* 爬坡期兜底：有瓶流就有慢转，不出现有瓶不转 */
    }
    dyn.beltTex.offset.x -= ldt*rpm*2.4;
    dyn.carousel.rotation.y -= ldt*rpm*3.4;
    dyn.turret.rotation.y += ldt*rpm*2.6;
    dyn.drum.rotation.y -= ldt*rpm*3.0;
    if(dyn.starWheels) dyn.starWheels.forEach(function(sw2){ sw2.rotation.y -= ldt*rpm*2.2; }); /* 含冲瓶星轮：与灌装同启同停 */
    if(dyn.labelRolls) dyn.labelRolls.forEach(function(lr){ lr.rotation.y += ldt*rpm*2.6; });
    if(dyn.gripper) dyn.gripper.rotation.y = Math.sin(t*1.6 + i*1.3)*0.5*(0.25+flow);
    dyn.table.rotation.y += ldt*rpm*1.6; /* 空瓶暂存转盘随本线启停/转速（R1：停线即停转断流） */
    dyn.armYaw.rotation.y = Math.sin(t*0.85 + i*2.1)*0.65*(0.25+flow);
    dyn.armFore.rotation.z = 0.55 + Math.sin(t*1.6 + i*1.3)*0.28*(0.25+flow);
    setLamp(dyn.lampMat, lineStatus(l).key, t);
    /* R1 无菌供料联动：开阀条件 = 本线在灌（运行/在线/无故障）且无菌罐有库存；任一不满足即关阀（红灯）停泵、支管回灰。
     * 无菌罐空时即使产线想跑也开不了阀——与 lineStatus 的「无菌罐待料」互为表里。 */
    if(dyn.feedPipeMat){
      var lp36 = lineProd36(l);   /* R36：供料支管亮本线产品的料色、只认本线分区库存 */
      var feedOpen = S.running && l.on && l.faultLeft<=0 && (l.coLeft||0)<=0 && asepticOf36(l.pid) > 0.5 && flow > 0.03;
      if(feedOpen){
        dyn.feedPipeMat.color.set(lp36.color); dyn.feedPipeMat.emissive.set(lp36.color);
        dyn.feedPipeMat.emissiveIntensity = 1.1 + Math.sin(t*9 + i*1.7)*0.45; dyn.feedPipeMat.opacity = 0.95;
      } else {
        dyn.feedPipeMat.color.set(0x44484b); dyn.feedPipeMat.emissive.set(0x000000); dyn.feedPipeMat.opacity = 0.5;
      }
      dyn.feedLampMat.emissive.set(feedOpen ? 0x2fbf8f : 0xd92c2c);
      dyn.feedLampMat.color.set(feedOpen ? 0x1d3a2c : 0x3a2323);
      if(dyn.feedWheel) dyn.feedWheel.rotation.z += ((feedOpen ? 0.9 : 0) - dyn.feedWheel.rotation.z)*Math.min(1, ldt*5);
      dyn.feedPumpMat.emissive.set(feedOpen ? 0x2fbf8f : 0x8b9a92);
      dyn.feedPumpMat.emissiveIntensity = feedOpen ? 1.6 : 0.4;
    }
    var cyc = Math.floor(l.done/36) % 13;
    dyn.stack.forEach(function(cm, si){ cm.visible = si < cyc; });
  });
  /* --- upstream visuals --- */
  var blendQ = Math.min(1, stations[1].queue/QUEUE_CAP);
  /* 调配批次可视化（BP 驱动）：主罐液位随进料涨/出料落；来源罐在自己的送料阶段液位回落；
   * 主罐搅拌桨在搅拌阶段高速、液色从浑浊灰渐变到成品色；其余罐保留原队列液位逻辑。 */
  var bStage = curBlendStage(), bProg = blendStageProgress(), bList = curStageList();
  var roleByIdx = ["water", "conc", "syrup", "main"];
  D.blendLiquids.forEach(function(liq, bi){
    var active = bi < S.tanks;
    var frac;
    if(bi === 3){ /* 主调配罐 */
      if(bStage.id === "discharge") frac = 0.85 - 0.55*bProg;
      else if(bStage.id === "mix" || bStage.id === "sample") frac = 0.85;
      else frac = 0.3 + 0.55*((BP.idx + bProg)/Math.max(1, bList.length));
      liq.position.y = 1.1 + frac*6.2;
    } else {
      var isFeeding = S.running && !S.changeover && bStage.source === roleByIdx[bi];
      frac = isFeeding ? 0.78 - 0.3*bProg : (active ? (0.25 + blendQ*0.65) : (0.3 + 0.08*Math.sin(t*0.3+bi*1.7)));
      liq.position.y = 1.1 + frac*6.2;
    }
    var agSpeed = 0.15;
    if(S.running && !S.changeover) agSpeed = bi === 3 ? (bStage.id === "mix" ? 6.5 : bStage.source ? 2.6 : 1.2) : 2.4;
    D.agitators[bi].rotation.y += dt*agSpeed;
  });
  if(D.blendMainMat){ /* 主罐液色：进料期浑浊 → 搅拌期按进度渐变 → 取样/出料为成品色 */
    _prodC.set(product.color);
    if(bStage.id === "mix") D.blendMainMat.color.lerpColors(_turbidC, _prodC, bProg);
    else if(bStage.id === "sample" || bStage.id === "discharge") D.blendMainMat.color.copy(_prodC);
    else D.blendMainMat.color.lerpColors(_turbidC, _prodC, 0.25);
  }
  /* 分料管路网：当前阶段的管按物料色流动（脉冲发光），已送完的管残液暗灰，未启用中性灰；
   * 阀门带错峰：阶段切换时旧阀立即关、新阀在阶段进度 8% 后才开（先关后开），泵灯随送料亮绿。 */
  Object.keys(D.blendFlow).forEach(function(src){
    var F = D.blendFlow[src]; if(!F) return;
    var isActive = S.running && !S.changeover && bStage.source === src;
    var wasUsed = false;
    for(var si3=0; si3<BP.idx && si3<bList.length; si3++){ if(bList[si3].source === src) wasUsed = true; }
    if(isActive){
      var col = bStage.id === "discharge" ? product.color : (bStage.color || product.color);
      F.mat.color.set(col); F.mat.emissive.set(col);
      F.mat.emissiveIntensity = 1.1 + Math.sin(t*9)*0.45;
      F.mat.opacity = 0.95;
    } else if(wasUsed){
      F.mat.color.set(0x44484b); F.mat.emissive.set(0x000000); F.mat.opacity = 0.5;
    } else {
      F.mat.color.set(0x707880); F.mat.emissive.set(0x000000); F.mat.opacity = 0.55;
    }
    var valveOpen = isActive && bProg > 0.08;
    F.lampMat.emissive.set(valveOpen ? 0x2fbf8f : 0xd92c2c);
    F.lampMat.color.set(valveOpen ? 0x1d3a2c : 0x3a2323);
    if(F.wheel) F.wheel.rotation.z += ((valveOpen ? 0.9 : 0) - F.wheel.rotation.z)*Math.min(1, dt*5);
    F.pumpMat.emissive.set(isActive ? 0x2fbf8f : 0x8b9a92);
    F.pumpMat.emissiveIntensity = isActive ? 1.6 : 0.4;
  });
  /* --- R1 杀菌链分段驱动（预热→均质→UHT→冷却→无菌罐）+ STER_DYN 仪表值 + 无菌罐液位 ---
   * 段活条件：杀菌段在处理（sterMove>0 或队列有料且运行）时 preheat/homog/uht/cooling 依次显料色脉冲（相位错开，像料在往前走）；
   * aseptic 段在杀菌入罐或灌装拉料任一发生时亮。CIP/换型时 UHT/无菌段显清洗蓝，其余回灰；故障/待机全段回灰、段灯随工位状态。 */
  (function(){
    var sterSt = stations[2];
    var proc = sterProcOf(product);
    var sterMoving = S.running && !S.changeover && sterSt.faultLeft<=0 && sterSt.cipLeft<=0 && ((sterSt.lastMove||0) > 0.05 || sterSt.queue > 1);
    var feedMoving = S.running && !S.changeover && (ASEPTIC.lastFeed||0) > 0.05 && ASEPTIC.stock >= 0;
    var cipFlow = sterSt.cipLeft>0 || !!S.changeover;
    /* STER_DYN 目标值：运行杀菌升到工艺值；运行但无料时 UHT 保温在工艺值（热待机，真实 UHT 即如此）、均质压力归零（无料无压）；
     * CIP 时温度回落到清洗温、故障继续回落、暂停向常温回落、从未开工为常温。 */
    var tempT, preT, coolT, p1T = 0, p2T = 0;
    if(S.changeover){ tempT = 55; preT = 40; coolT = 30; }
    else if(sterSt.cipLeft>0){ tempT = 82; preT = 55; coolT = 32; }
    else if(sterSt.faultLeft>0){ tempT = 70; preT = 45; coolT = 28; }
    else if(S.running){ tempT = proc.uhtTempC; preT = proc.preheatC; coolT = proc.coolOutC; if(sterMoving){ p1T = proc.homogP1; p2T = proc.homogP2; } }
    else { tempT = S.everRan ? 48 : 28; preT = S.everRan ? 35 : 24; coolT = 26; }
    var kT = 1 - Math.exp(-dt*0.45), kP = 1 - Math.exp(-dt*2.2);
    STER_DYN.tempC += (tempT - STER_DYN.tempC)*kT;
    STER_DYN.preheatC += (preT - STER_DYN.preheatC)*kT;
    STER_DYN.coolOutC += (coolT - STER_DYN.coolOutC)*kT;
    STER_DYN.homogP1 += (p1T - STER_DYN.homogP1)*kP;
    STER_DYN.homogP2 += (p2T - STER_DYN.homogP2)*kP;
    var segActive = { preheat: sterMoving, homog: sterMoving, uht: sterMoving, cooling: sterMoving, aseptic: sterMoving || feedMoving };
    Object.keys(D.sterFlow).forEach(function(segId){
      var F = D.sterFlow[segId]; if(!F) return;
      if(segActive[segId]){
        F.mat.color.set(product.color); F.mat.emissive.set(product.color);
        F.mat.emissiveIntensity = 1.05 + Math.sin(t*8 + F.phase*1.9)*0.5; F.mat.opacity = 0.95;
        F.lampMat.emissive.set(product.color); F.lampMat.emissiveIntensity = 1.5;
      } else if(cipFlow && (segId === "uht" || segId === "aseptic")){
        F.mat.color.set(0x60a5fa); F.mat.emissive.set(0x60a5fa); F.mat.emissiveIntensity = 0.7 + Math.sin(t*6)*0.25; F.mat.opacity = 0.8;
        F.lampMat.emissive.set(0x60a5fa); F.lampMat.emissiveIntensity = 1.2;
      } else {
        F.mat.color.set(0x707880); F.mat.emissive.set(0x000000); F.mat.opacity = 0.55;
        setLamp(F.lampMat, sterSt.faultLeft>0 ? STATUS.FAULT : STATUS.IDLE, t);
      }
    });
    /* 动态参数牌（低频重绘：redraw 内部按文本去重，值不变不重绘） */
    var sbi = sterBatchInfo();
    var stateTxt = S.changeover ? "换型清线中" : sterSt.cipLeft>0 ? "CIP 清洗中" : sterSt.faultLeft>0 ? "故障停机" : sterMoving ? "运行 · 批次 #"+sbi.num+" "+sbi.productName : S.running ? "热待机 · 等待来料" : "待机";
    if(D.sterPlates.uht) D.sterPlates.uht.redraw("UHT 杀菌", Math.round(STER_DYN.tempC)+"℃ · 保持 "+proc.holdSec+"s", stateTxt, "#f87171");
    if(D.sterPlates.homog) D.sterPlates.homog.redraw("高压均质", Math.round(STER_DYN.homogP1)+"/"+Math.round(STER_DYN.homogP2)+" bar", sterMoving ? "均质中 · 批次 #"+sbi.num : "无料无压", "#f5a623");
    if(D.sterPlates.preheat) D.sterPlates.preheat.redraw("预热 → 冷却", Math.round(STER_DYN.preheatC)+"℃ → "+Math.round(STER_DYN.coolOutC)+"℃", stateTxt, "#60a5fa");
    /* 无菌罐液位：按 ASEPTIC.stock 顺序充填（1 号罐先满先用），液柱高度与库存严格对应 */
    D.asepticLiquids.forEach(function(al){
      var f = asepticPerTankFrac(al.tankIdx);
      al.mesh.scale.y = Math.max(0.02, f * (CONFIG.asepticHeight*0.82 - 1.4));
    });
  })();
  /* R2 原料罐区视管：6 罐同源 RAW.level（供应消耗缓降、罐车卸料回升），只留小幅罐间差，不再各自正弦乱跳 */
  D.sightLiquids.forEach(function(sl){
    var lvl = RAW.level + 0.025*Math.sin(t*0.4 + sl.phase);
    sl.mesh.scale.y = Math.max(0.4, Math.min(0.98, lvl)*10.2);
  });
  setLamp(D.stLamp.supply, stationStatus(stations[0]).key, t);
  setLamp(D.stLamp.blend, stationStatus(stations[1]).key, t);
  setLamp(D.stLamp.sterilize, stationStatus(stations[2]).key, t);
  /* steam over UHT */
  if(D.steam){
    var pos = D.steam.geometry.attributes.position;
    var active = S.running && !S.changeover && stations[2].faultLeft<=0 && stations[2].cipLeft<=0;
    D.steam.material.opacity += ((active ? 0.34 : 0.07) - D.steam.material.opacity)*Math.min(1, dt*2);
    var steamN = Math.max(1, Math.floor(D.steamPos.length * (window.__particleFactor || 1)));   /* R4：低档只更新/渲染前 steamN 个粒子 */
    for(var si=0; si<steamN; si++){
      var p = D.steamPos[si];
      var cyc2 = (t*0.14 + p.off) % 1;
      pos.setXYZ(si, -25 + p.x + Math.sin(t*0.8+si)*0.4*cyc2, 12 + cyc2*6.5, -14 + p.z + Math.cos(t*0.6+si)*0.4*cyc2);
    }
    pos.needsUpdate = true;
  }
  /* --- R9 逐货位渲染（取代 R2 FIFO 窗口）：货架上出现的每一托都对应 SLOTS 里真实被 AGV 放进的
   * 货位（taken 集），无一凭空出现/消失；颜色按批次龄渐变——seq 越小（越老）颜色越深，出库永远
   * 先取最深的那托。仅在物理事件置 LOGI.rackDirty 时重排实例（事件驱动，非每帧）。 --- */
  if(D.whCases && SLOTS.length && LOGI.rackDirty){
    LOGI.rackDirty = false;
    var taken9 = SLOTS.filter(function(s){ return s.taken; });
    var rank9 = {};
    taken9.slice().sort(function(a, b){ return a.seq - b.seq; }).forEach(function(s, i){ rank9[s.idx] = taken9.length > 1 ? i/(taken9.length - 1) : 0; });
    var cOld9 = new THREE.Color(0x7d4f22), cNew9 = new THREE.Color(0xdec493), cTmp9 = new THREE.Color();
    var cWarn20 = new THREE.Color(0xe08a1e), cStale20 = new THREE.Color(0xd43a2a), markN20 = 0;   /* R20：临期琥珀 / 滞销红，覆盖批次龄渐变 */
    taken9.forEach(function(s, wi){
      dummy3.position.set(s.pos[0], s.pos[1], s.pos[2]); dummy3.rotation.set(0,0,0); dummy3.scale.set(1,1,1); dummy3.updateMatrix();
      D.whCases.setMatrixAt(wi, dummy3.matrix);
      var f20 = slotAgeFrac(s);
      if(s.quar) cTmp9.set(0xe0218a);   /* R33：召回隔离托——品红红牌，压过库龄配色（隔离优先级最高） */
      else if(f20 >= CONFIG.r20.age.staleFrac) cTmp9.copy(cStale20);
      else if(f20 >= CONFIG.r20.age.warnFrac) cTmp9.copy(cWarn20);
      else cTmp9.copy(cOld9).lerp(cNew9, rank9[s.idx]);
      D.whCases.setColorAt(wi, cTmp9);
      if(f20 >= CONFIG.r20.age.warnFrac && D.ageMarks){   /* R20：预警托上方加红色倒锥标记 */
        dummy3.position.set(s.pos[0], s.pos[1] + 1.05, s.pos[2]); dummy3.rotation.set(0, 0, Math.PI); dummy3.updateMatrix();
        D.ageMarks.setMatrixAt(markN20++, dummy3.matrix);
        dummy3.rotation.set(0, 0, 0); dummy3.position.set(s.pos[0], s.pos[1], s.pos[2]); dummy3.updateMatrix();
      }
      var wt2 = D.whTapePos[s.idx];
      if(wt2){ dummy3.position.set(wt2[0], wt2[1], wt2[2]); dummy3.updateMatrix(); D.whTape.setMatrixAt(wi, dummy3.matrix); }
    });
    if(D.ageMarks){ D.ageMarks.count = markN20; D.ageMarks.instanceMatrix.needsUpdate = true; }
    D.whRenderSlots = taken9;   /* R15：实例序 → 货位映射（与 taken9 排布同序），点选托盘据此反查谱系 */
    D.whCases.count = taken9.length; D.whCases.instanceMatrix.needsUpdate = true;
    if(D.whCases.instanceColor) D.whCases.instanceColor.needsUpdate = true;
    if(D.whTape){ D.whTape.count = taken9.length; D.whTape.instanceMatrix.needsUpdate = true; }
    D.whTarget = taken9.length;
  }
  /* --- crane（R2 门控：仓库有出入库活动时才作业，无活动时停在原地待机） --- */
  if(D.crane && (WH.sinceProduce < 3 || SHIP.active)){
    D.crane.bridge.position.x = Math.sin(t*0.06)*64;
    var tz2 = Math.sin(t*0.11)*22;
    D.crane.trolley.position.z = tz2;
    var hookY = 11.4 + Math.sin(t*0.35)*1.6;
    D.crane.hook.position.y = hookY - 0.45;
    D.crane.hook.position.z = tz2;
    D.crane.cable.scale.y = Math.max(0.5, (CONFIG.factory.roofY-4.1) - hookY);
    D.crane.cable.position.z = tz2;
  }
  /* roof / wall / rack fading is handled by the camera occlusion system (updateCamera) */
  /* --- R8 车辆（门控保持 R2 口径）：托盘车队随出入库/波次活动运行，无活动回待命位；
   * 叉车只随发货波次在月台台面/外场装车，无波次室外待命。净距统计每帧累计（自检证据） --- */
  var vdt18 = dt * vehTimeFactor();   /* R18：车辆改挂仿真时钟 × 倍速补偿（见 vehTimeFactor 注） */
  var lu67Pre67 = (typeof lu67Capture67 === "function") ? lu67Capture67() : null;   /* R67：车辆步进前位置快照（忙时账在本步进点按实测位移增记） */
  updatePalletAgvs(vdt18, t, dt);   /* R9：任务制调度自带门控（无任务回待命位），不再需要 whActive 门控参数 */
  updatePalletizerVisual(dt, t);   /* R14：码垛机桥架/抓手/箱实例/满托滑出，姿态全是 PAL 状态的函数 */
  if(window.__andonTick42) window.__andonTick42();   /* R42：Andon 塔灯按真实状态刷新（状态不变零写入） */
  if(window.__ppeTick43) window.__ppeTick43();       /* R43：巡逻人员按所在区即时换装（跨区才写入） */
  if(window.__cipTick43) window.__cipTick43(t);      /* R43：CIP 阶段色脉冲（无 CIP 时暗色待机） */
  if(window.__tagsTick43) window.__tagsTick43();
  if(window.__linkTick44) window.__linkTick44();       /* R44：联动脉冲框呼吸/到期自灭（真实秒呈现层） */
  if(window.__doorsTick45) window.__doorsTick45();
  if(window.__r46Tick) window.__r46Tick();   /* R46：CO₂ 汇流排阀位指示灯弱联动（呈现层） */
  if(window.__r47Tick) window.__r47Tick(dt);   /* R47：道闸随车辆状态抬落 + 地磅称重牌刷新（呈现层） */     /* R45：门扇开合/风淋互锁演示帧奏（真实秒呈现层，只写位姿） */     /* R43：调配/无菌罐状态挂牌（状态变才换纹理） */
  updateDockForklifts(vdt18, SHIP.active);
  if(typeof lu67VehTick67 === "function") lu67VehTick67(vdt18, lu67Pre67);   /* R67：物流忙时账在车辆步进同点增记（位移实测 + 步后任务/载荷状态，总表第 65 项） */
  /* R18：车辆耗电结算——忙碌时长（已按补偿后步长累计）× 平均功率，经 chargeUtilities
   * 唯一入口计入当前产品电耗台账；补偿倍速越高、车辆干的活越多、电耗越高。 */
  if(VEH.kwhPending > 0.0005){ var vk18 = VEH.kwhPending; VEH.kwhPending = 0;
    var sf21 = vehSurchargeFactor(), sur21 = vk18 * (Math.pow(sf21, CONFIG.r21.powerSurchargeExp) - 1);   /* R21：放大段平方级附加（A=1 时为 0） */
    VEH.totalKwh += vk18 + sur21; VEH.surchargeKwh += sur21; chargeUtilities(curL(), 0, vk18 + sur21, 0); }
  updateNavStats();
  /* --- delivery truck --- */
  updateTruck(vdt18);   /* R18：卡车周转（离场/等待/进场）同属物流节拍，一并挂仿真时钟×补偿——否则倍速下月台长期等车、出库链被卡车周转饿死 */
  /* --- V5 CIP 站可视状态：完全派生自内核（杀菌 cipLeft / 换型 / CIP 开关），本站不存业务状态 --- */
  if(D.cip){
    var cipRun = stations[2].cipLeft>0 || !!S.changeover;
    setLamp(D.cip.lampMat, S.changeover ? STATUS.CHANGEOVER : cipRun ? STATUS.RUNNING : S.cipOn ? STATUS.STARVED : STATUS.IDLE, t);
    D.cip.pumps.forEach(function(r){ r.rotation.z -= dt*(cipRun ? 9 : 0.25); });
    D.cip.liquids.forEach(function(L2){
      var target = cipRun ? 2.6 + Math.sin(t*2.2 + L2.phase)*0.55 : 2.6; // 清洗时液柱随泵脉动起伏
      L2.mesh.scale.y += (target - L2.mesh.scale.y)*Math.min(1, dt*3);
    });
  }
  /* --- V5 巡检工人（R8：托盘车队已在上方车辆段更新，此处只推进工人） --- */
  D.workers.forEach(function(w){ updateWorker(w, dt * (S.running ? S.speed : 1)); });   /* R19：巡检工人同任务人员口径，移动乘倍速因子 */
  /* R20：扩容施工人员作业摆动（站位固定，只摆臂/轻晃，幅度小、无新状态） */
  if(D.expSite && D.expSite.crew) D.expSite.crew.forEach(function(w, wi){
    var sw = Math.sin(t * 2.2 + wi * 1.7);
    if(w.armR) w.armR.rotation.x = -0.9 + sw * 0.35;
    if(w.armL) w.armL.rotation.x = -0.4 - sw * 0.2;
    if(w.body) w.body.rotation.y = sw * 0.06;
  });
  updateCrew(dt * (S.running ? S.speed : 1), t);   /* R11 任务人员：故障/CIP/抽检事件监视派单 + 行走/作业推进。R19 时间基准审计：人员的事件门控与作业存续本就与仿真状态同源（故障 faultLeft/CIP cipLeft/抽检 samples），唯移动速度原为真实秒——倍速越高人相对世界越慢；现移动/取样停留乘 S.speed 倍速因子（延时摄影口径：1× 不变、2×/4× 人随世界一起快），姿态平滑仍用真实秒 t。巡检工人同理见 updateWorker 调用处 */
  /* --- R2 锅炉烟气：量与升速随 UTIL.steamLoad（满负荷浓烟快升、待机保温淡烟、停机近无烟） --- */
  if(D.boilerSmoke){
    var smokeT = 0.05 + UTIL.steamLoad*0.40;
    D.boilerSmoke.material.opacity += (smokeT - D.boilerSmoke.material.opacity)*Math.min(1, dt*2);
    var bpos = D.boilerSmoke.geometry.attributes.position;
    var smokeN = Math.max(1, Math.floor(D.boilerSmokePos.length * (window.__particleFactor || 1)));   /* R4：同蒸汽粒子，低档减量 */
    for(var bi2=0; bi2<smokeN; bi2++){
      var bp = D.boilerSmokePos[bi2];
      var bcyc = (t*(0.045 + UTIL.steamLoad*0.085) + bp.off) % 1;
      bpos.setXYZ(bi2, 13 + bp.x + bcyc*bcyc*7 + Math.sin(t*0.5+bi2)*0.5, 23.8 + bcyc*9, -58 + bp.z + Math.cos(t*0.4+bi2)*0.4*bcyc);
    }
    bpos.needsUpdate = true;
  }
  /* --- R2 公用工程视觉驱动（只读 UTIL/RAW/WH/SHIP）：锅炉火焰+双表针 / 空压灯+振动+储气表 / 水处理液位+RO 灯管 / 冷库机组+库门 / 罐车与卸料灯 --- */
  (function(){
    var U = D.utilDyn; if(!U) return;
    if(U.flameMat){
      U.flameMat.emissiveIntensity = 0.25 + UTIL.steamLoad*2.8 + Math.sin(t*11)*0.25*UTIL.steamLoad;
      if(U.flame){ var fs = 0.55 + UTIL.steamLoad*0.85 + Math.sin(t*13)*0.07; U.flame.scale.set(fs, fs, fs); }
    }
    var steamNeedle = -0.85 + Math.max(0, Math.min(1, (UTIL.steamPressure - 0.78)/0.34))*1.7;
    if(U.sepGauge && U.sepGauge.userData.needle) U.sepGauge.userData.needle.rotation.z = steamNeedle;
    if(U.boilerGauge && U.boilerGauge.userData.needle) U.boilerGauge.userData.needle.rotation.z = steamNeedle;
    if(U.airComps) U.airComps.forEach(function(ac, i){
      var run = i < UTIL.airRunning;
      ac.lampMat.emissive.set(run ? 0x2fbf8f : 0x8b9a92); ac.lampMat.emissiveIntensity = run ? 1.7 : 0.35;
      ac.box.position.y = ac.basePosY + (run ? Math.sin(t*43 + i*2.1)*0.028 : 0);   /* 运行振动（排气感来自灯闪+振动，不另加粒子） */
    });
    if(U.airGauge && U.airGauge.userData.needle) U.airGauge.userData.needle.rotation.z = -0.85 + Math.max(0, Math.min(1, (UTIL.airPressure - 0.60)/0.30))*1.7;
    if(U.rawWaterLiq) U.rawWaterLiq.scale.y = Math.max(0.1, UTIL.rawWaterLevel*5.2);
    if(U.softWaterLiq) U.softWaterLiq.scale.y = Math.max(0.1, UTIL.softWaterLevel*3.1);
    if(U.roLampMat){ U.roLampMat.emissive.set(UTIL.roRunning ? 0x2fbf8f : 0x8b9a92); U.roLampMat.emissiveIntensity = UTIL.roRunning ? 1.7 : 0.35; }
    if(U.roFlowMat){
      if(UTIL.roRunning){ U.roFlowMat.color.set(0x38bdf8); U.roFlowMat.emissive.set(0x38bdf8); U.roFlowMat.emissiveIntensity = 0.9 + Math.sin(t*8)*0.35; U.roFlowMat.opacity = 0.95; }
      else { U.roFlowMat.color.set(0x707880); U.roFlowMat.emissive.set(0x000000); U.roFlowMat.opacity = 0.55; }
    }
    if(U.coldUnits) U.coldUnits.forEach(function(cu, i){
      var run = i < UTIL.coldUnitsRunning;
      cu.lampMat.emissive.set(run ? 0x60a5fa : 0x8b9a92); cu.lampMat.emissiveIntensity = run ? 1.6 : 0.35;
      if(run) cu.spinner.rotation.z -= dt*7;
    });
    var doorT = (UTIL.coldRunning && (WH.sinceProduce < 1.5 || SHIP.active)) ? 1 : 0;   /* 库门与制冷+出入库节奏大致同步 */
    UTIL.coldDoor += (doorT - UTIL.coldDoor) * Math.min(1, dt*2);
    if(U.coldDoors) U.coldDoors.forEach(function(cd){ cd.mesh.position.x = cd.baseX + cd.dir * UTIL.coldDoor * 2.1; });
    if(D.rawTanker){
      var tz3 = RAW.tanker === "unloading" ? 34 : 150;
      D.rawTanker.position.z += (tz3 - D.rawTanker.position.z) * Math.min(1, dt*0.7);
    }
    if(U.unloadLampMat){
      var unl = RAW.tanker === "unloading";
      U.unloadLampMat.emissive.set(unl ? 0x2fbf8f : 0x8b9a92);
      U.unloadLampMat.emissiveIntensity = unl ? 1.5 + Math.sin(t*7)*0.6 : 0.35;
    }
  })();
}
function updateTruck(dt){
  /* R2 发货波次驱动：内核 SHIP 只管箱数守恒，本函数管卡车进出场动画状态机（渲染侧 rstate）。
   * waiting 空车在 8 号位待命（安静）→ SHIP.active 时 loading（车厢箱数随装车进度渐增）→ 装满后 departing 离场
   * → away 等待 → arriving 新车进场 → 回 waiting。无波次时永远停在 waiting，不乱跑。 */
  var tr = D.truck; if(!tr) return;
  if(tr.rstate === undefined){ tr.rstate = "waiting"; tr.rt = 0; }
  if(tr.rstate === "waiting"){
    tr.g.position.set(tr.bayX, 0, 39.4);
    if(SHIP.active) tr.rstate = "loading";
  } else if(tr.rstate === "loading"){
    tr.g.position.set(tr.bayX, 0, 39.4);
    if(!SHIP.active) tr.rstate = "departing";
  } else if(tr.rstate === "departing"){
    tr.g.position.z += dt*CONFIG.r19.truckDepartSpeed;   /* R19：卡车周转压缩（离场 11→15、场外等待 7→3 仿真秒、进场 8→11），每车周转总时长约 20→11 仿真秒 */
    if(tr.g.position.z >= 100){ tr.rstate = "away"; tr.rt = CONFIG.r19.truckAwaySec; }
  } else if(tr.rstate === "away"){
    tr.g.position.z = 100; tr.rt -= dt;
    if(tr.rt <= 0) tr.rstate = "arriving";
  } else if(tr.rstate === "arriving"){
    tr.g.position.z = Math.max(39.4, tr.g.position.z - dt*CONFIG.r19.truckArriveSpeed);
    if(tr.g.position.z <= 39.4) tr.rstate = "waiting";
  }
  if(tr.loadInst){
    var frac = SHIP.targetCases > 0 ? SHIP.loadCases/SHIP.targetCases : 0;
    var showN = (tr.rstate === "loading") ? Math.round(frac*CONFIG.r28.truckLoadInstances)
              : (tr.rstate === "departing" || tr.rstate === "away") ? CONFIG.r28.truckLoadInstances : 0;
    tr.loadInst.count = showN;   /* R28：前缀显隐与旧逐件 visible 等价（count 即应显数） */
  }
}

