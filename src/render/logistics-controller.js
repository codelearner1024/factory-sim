"use strict";
/* ================================================================
   [M2] R8 车辆导航核心：moveVehicle 通用循线器 + 避让状态机 + 净距统计
   moveVehicle(v, dt, active, onArrive)：沿 v.wps 逐点行驶；到达带 act 的路点时回调
   onArrive(v, wp, active) 返回停顿秒数（0 = 不停直接通过）。无任务（!active）时车辆
   继续沿环线走到 homeIdx 待命位后停齐（到待命位不推进 seg、滚动短等，任务恢复即出发），
   杜绝无任务时室内/月台车辆乱跑。状态 v.state ∈ run/wait/yield/home 由 updateScene 灯色读取。
   避让（AGV）：跟驰——前方 agvFollowDist 内有同向前车或行人即 state=yield 停车等待，
   占用消失自动恢复；叉车与 AGV 分区行驶、路线不交叉（分区本身即第一层防撞）。
   净距统计：NAV_OBSTACLES 为逐点核算用的设备占地矩形（x1,z1,x2,z2），每帧算各车到
   最近矩形的表面距离 − 车体半径，取全程最小值写入 window.__navStats（自检证据）。
   ================================================================ */
var NAV_OBSTACLES_AGV = [
  [-13,-43.7,71,-36.3], [-13,-3.7,71,3.7], [-13,36.3,71,43.7],   /* 三条产线设备带（输送带东端 x=71） */
  [82.7,-28,85.3,28], [98.7,-28,101.3,28], [114.7,-28,117.3,28], /* R9：货架阵列拆三排单体（排间巷道是 AGV 取货车道，不算障碍） */
  [64.3,-20.7,67.7,-17.3],                                      /* 缠绕膜机转盘（R8 西移后占地） */
  [63.4,-22.6,69.8,-10.0],                                      /* R14 码垛机单元（龙门架+成层台+托盘位）：AGV 西道 73.5 对其东缘净距 3.7−0.75≈2.95 */
  [63.7,17.2,68.3,18.8],                                        /* 分拣复核工位（R8 西移后占地） */
  [-5,33.05,81,38.55]                                           /* 月台台体（AGV 在其北侧交接横道放货） */
];
var NAV_OBSTACLES_FORK = [
  [6.5,38.85,9.5,53], [36.5,38.85,39.5,53], [66.5,38.85,69.5,53], /* 三个车位的卡车车体（车尾 z=38.85） */
  [-5,33.05,81,38.55]                                           /* 月台台体（外场叉车在其东/南侧活动） */
];
var NAV_RAD = { agv: 0.75, fork: 0.9 };
window.__navStats = { agvMinEquip: Infinity, forkMinEquip: Infinity, minVehicle: Infinity, minPerson: Infinity, personMinEquip: Infinity, samples: 0,
  /* R27 取证：每类最小值的发生上下文（车辆/阶段/障碍/坐标）与负样本计数、豁免样本计数 */
  worst: {}, neg: { agvEquip: 0, forkEquip: 0, vehicle: 0, person: 0, personEquip: 0 }, exempt: { crewWork: 0 } };
window.__resetNavStats = function(){
  window.__navStats = { agvMinEquip: Infinity, forkMinEquip: Infinity, minVehicle: Infinity, minPerson: Infinity, personMinEquip: Infinity, samples: 0,
    worst: {}, neg: { agvEquip: 0, forkEquip: 0, vehicle: 0, person: 0, personEquip: 0 }, exempt: { crewWork: 0 } };
  return window.__navStats;
};
function navAabbDist(px, pz, r){
  var dx = Math.max(r[0]-px, 0, px-r[2]), dz = Math.max(r[1]-pz, 0, pz-r[3]);
  return Math.hypot(dx, dz);
}
/* R27：车辆描述（定位负净距用：角色/序号/阶段/状态/坐标） */
function navVehDesc(v){
  var o = v.obj;
  if(v.kind === "agv") return "AGV[" + (o.role || "?") + "#" + v.idx + " phase=" + (o.phase || "-") + " state=" + (o.state || "-") + " @(" + v.p.x.toFixed(1) + "," + v.p.z.toFixed(1) + ") route0=" + (o.route && o.route[0] ? "(" + o.route[0].x.toFixed(1) + "," + o.route[0].z.toFixed(1) + (o.route[0].aside ? ",aside" : "") + ") n=" + o.route.length : "-") + " rot=" + (o.g.rotation.y || 0).toFixed(2) + "]";
  return "FORK[#" + v.idx + " state=" + (o.state || "-") + " seg=" + (o.seg != null ? o.seg : "-") + " @(" + v.p.x.toFixed(1) + "," + v.p.z.toFixed(1) + ")]";
}
function updateNavStats(){
  var ns = window.__navStats; ns.samples++;
  if(!ns.worst) { ns.worst = {}; ns.neg = { agvEquip: 0, forkEquip: 0, vehicle: 0, person: 0, personEquip: 0 }; ns.exempt = { crewWork: 0 }; }
  var veh = [];
  (D.agvs || []).forEach(function(a, i){ veh.push({ p:a.g.position, rad:NAV_RAD.agv, kind:"agv", obj:a, idx:i }); });
  (D.forklifts || []).forEach(function(f, i){ veh.push({ p:f.g.position, rad:NAV_RAD.fork, kind:"fork", obj:f, idx:i }); });
  veh.forEach(function(v){
    /* R27 取证轨迹：每台 AGV 留最近 240 个采样点（位置+阶段），负值创新低时随 worst 一并冻结 */
    if(v.kind === "agv"){
      var tk27 = "agv" + v.idx;
      if(!ns.trails) ns.trails = {};
      if(!ns.trails[tk27]) ns.trails[tk27] = [];
      ns.trails[tk27].push([Math.round(v.p.x * 10) / 10, Math.round(v.p.z * 10) / 10, v.obj.phase || "-"]);
      if(ns.trails[tk27].length > 240) ns.trails[tk27].shift();
    }
    var list = v.kind === "agv" ? NAV_OBSTACLES_AGV : NAV_OBSTACLES_FORK;
    /* 装车叉车在台面上行驶，台体是其路面而非障碍——按 role 剔除台体矩形 */
    for(var i=0; i<list.length; i++){
      if(v.kind === "fork" && list[i][3] === 38.55 && v.p.y > 0.5) continue;
      var d = navAabbDist(v.p.x, v.p.z, list[i]) - v.rad;
      if(d < 0) ns.neg[v.kind === "agv" ? "agvEquip" : "forkEquip"]++;
      if(v.kind === "agv"){ if(d < ns.agvMinEquip){ ns.agvMinEquip = d; ns.worst.agvEquip = navVehDesc(v) + " obs#" + i + " " + JSON.stringify(list[i]); ns.worst.agvTrail = (ns.trails["agv" + v.idx] || []).slice(); } }
      else if(d < ns.forkMinEquip){ ns.forkMinEquip = d; ns.worst.forkEquip = navVehDesc(v) + " obs#" + i + " " + JSON.stringify(list[i]); }
    }
  });
  for(var i=0; i<veh.length; i++) for(var j=i+1; j<veh.length; j++){
    var dd = Math.hypot(veh[i].p.x-veh[j].p.x, veh[i].p.z-veh[j].p.z) - veh[i].rad - veh[j].rad;
    if(dd < 0) ns.neg.vehicle++;
    if(dd < ns.minVehicle){ ns.minVehicle = dd; ns.worst.vehicle = navVehDesc(veh[i]) + " <-> " + navVehDesc(veh[j]) + " centerDist=" + Math.hypot(veh[i].p.x-veh[j].p.x, veh[i].p.z-veh[j].p.z).toFixed(2); }
  }
  (D.workers || []).forEach(function(w){
    veh.forEach(function(v){
      var dd = Math.hypot(w.g.position.x-v.p.x, w.g.position.z-v.p.z) - v.rad - 0.35;
      if(dd < 0 && ns.neg) ns.neg.person++;
      if(dd < ns.minPerson){ ns.minPerson = dd; if(ns.worst) ns.worst.person = navVehDesc(v) + " <-> PERSON @(" + w.g.position.x.toFixed(1) + "," + w.g.position.z.toFixed(1) + ")"; }
    });
  });
  /* R11：任务人员 ↔ 设备净距抽查——维修工/CIP 班组/质检员全程位置对 PERSON_OBSTACLES
   * 逐帧采样取最小（已减人员半径 0.35）；>0 即任务路线全程未穿设备 */
  if(D.crew){
    var crewAll = [D.crew.maint, D.crew.cip[0], D.crew.cip[1], D.crew.qc];
    for(var ci=0; ci<crewAll.length; ci++){
      var cm = crewAll[ci], cp = cm.g.position;
      if(!ns.trails) ns.trails = {};
      var ctk27 = "crew" + ci;
      if(!ns.trails[ctk27]) ns.trails[ctk27] = [];
      ns.trails[ctk27].push([Math.round(cp.x * 10) / 10, Math.round(cp.z * 10) / 10, cm.mode || "-"]);
      if(ns.trails[ctk27].length > 240) ns.trails[ctk27].shift();
      /* R27 作业接触豁免：mode=work 且人就在派单站位 crewWorkRadius 内时，人与
       * 设备面的贴近是作业本身（维修工贴着故障机位、质检员贴着取样口）——
       * 此类样本单列 exempt.crewWork、不进 personMinEquip；行走/待命样本照常计。 */
      var atStand = cm.mode === "work" && cm.standPos && Math.hypot(cp.x - cm.standPos.x, cp.z - cm.standPos.z) < CONFIG.r27.crewWorkRadius;
      if(atStand){ if(ns.exempt) ns.exempt.crewWork++; continue; }
      for(var oi=0; oi<PERSON_OBSTACLES.length; oi++){
        var pd = navAabbDist(cp.x, cp.z, PERSON_OBSTACLES[oi]) - 0.35;
        if(pd < 0 && ns.neg) ns.neg.personEquip++;
        if(pd < ns.personMinEquip){ ns.personMinEquip = pd; if(ns.worst){ ns.worst.personEquip = "CREW[" + ci + " mode=" + (cm.mode || "-") + " pd=" + pd.toFixed(3) + " @(" + cp.x.toFixed(2) + "," + cp.z.toFixed(2) + ")] obs#" + oi + " " + JSON.stringify(PERSON_OBSTACLES[oi]); ns.worst.personTrail = (ns.trails["crew" + ci] || []).slice(); } }
      }
    }
  }
}
function moveVehicle(v, dt, active, onArrive){
  if(v.wait > 0){
    v.wait -= dt;
    if(!active && v.seg === v.homeIdx && v.wait <= 0) v.wait = 0.6;   /* 待命位滚动短等：任务一恢复就出发 */
    v.state = (!active && v.seg === v.homeIdx) ? "home" : "wait";
    return;
  }
  var target = v.wps[v.seg];
  var dx = target.x - v.g.position.x, dz = target.z - v.g.position.z;
  var dist = Math.hypot(dx, dz);
  if(dist < 0.45){
    var isHome = v.seg === v.homeIdx;
    if(!active && isHome){ v.wait = 0.6; v.state = "home"; return; }  /* 无任务：停在待命位不推进 */
    var w = onArrive ? onArrive(v, target, active) : 0;
    v.wait = w || 0;
    v.state = v.wait > 0 ? "wait" : "run";
    v.seg = (v.seg+1) % v.wps.length;
    return;
  }
  var targetRot = Math.atan2(dx, dz);
  var d = ((targetRot - v.g.rotation.y + Math.PI*3) % (Math.PI*2)) - Math.PI;
  v.g.rotation.y += d * Math.min(1, dt*4.5);
  var sp = v.speed * Math.min(1, Math.abs(d) < 0.6 ? 1 : 0.35);
  var stepLen = Math.min(sp * dt, dist);   /* R18：同 agvDrive——步长钳到剩余距离防振荡 */
  var fnx27 = v.g.position.x + Math.sin(v.g.rotation.y) * stepLen, fnz27 = v.g.position.z + Math.cos(v.g.rotation.y) * stepLen;
  if(navSeparationBlocked(v, NAV_RAD.fork, fnx27, fnz27)){ v.state = "yield"; return; }   /* R27：叉车同守车车硬间隔 */
  v.g.position.x = fnx27;
  v.g.position.z = fnz27;
  v.state = "run";
}
function agvBlockerInfo(a, dirX, dirZ, skipVehicles){
  /* R19：agvBlockedAhead 的结构化版——返回最近的阻挡者 { along, obj, isPerson }（obj 为
   * AGV 本体、行人时为 null），供 agvDrive 做同向跟驰蠕行判定；判定几何与旧版完全一致。 */
  var fx = (dirX !== undefined) ? dirX : Math.sin(a.g.rotation.y);
  var fz = (dirZ !== undefined) ? dirZ : Math.cos(a.g.rotation.y);
  var lim = CONFIG.r8.agvFollowDist;
  var best = null;
  if(!skipVehicles) D.agvs.forEach(function(o){
    if(o === a) return;
    var ox = o.g.position.x - a.g.position.x, oz = o.g.position.z - a.g.position.z;
    var along = ox*fx + oz*fz, side = Math.abs(ox*fz - oz*fx);
    if(along > 0.5 && along < lim && side < 1.6 && (!best || along < best.along)) best = { along: along, obj: o, isPerson: false };
  });
  D.workers.forEach(function(w){
    var ox = w.g.position.x - a.g.position.x, oz = w.g.position.z - a.g.position.z;
    var along = ox*fx + oz*fz, side = Math.abs(ox*fz - oz*fx);
    if(along > 0.5 && along < lim && side < 1.6 && (!best || along < best.along)) best = { along: along, obj: null, isPerson: true };
  });
  return best;
}
function agvBlockedAhead(a, dirX, dirZ, skipVehicles){
  /* 前方占用检测：同向同行——另一台 AGV 或行人在行进方向 agvFollowDist 内即停车让行。
   * R10 补证修复：投影方向优先用「指向当前路点的方向」（dirX/dirZ，agvDrive 传入）而非车头
   * 朝向——车头朝向在原地让行时冻结，若按朝向判定，靠边路点永远进不了判定方向、车转不了头，
   * 死锁解不开（harness 实测）。无传入时回退车头朝向（旧口径）。
   * R18：skipVehicles=true 时只查行人——供靠边腿使用：四车集群互让时靠边方向也常被邻车
   * 压住，靠边腿若仍被车辆占用冻结，集群永远解不开（R18 诊断实测四车在北横道/B 巷口
   * 互让环冻结 ≥49 仿真分钟）；行人不在豁免内，靠边腿遇人照样停。 */
  return !!agvBlockerInfo(a, dirX, dirZ, skipVehicles);
}
/* ================= [M2] R9 物流任务控制器（任务制 AGV 状态机） =================
 * 取代 R8 的环线盲跑：两台 AGV 各带任务状态机 phase——
 *   入库：home → toStage（到下线暂存位）→ loadXfer（托盘从暂存位移到车上）→ toSlot（沿车道到目标
 *         货架巷的取货车道、停在货位正西）→ putXfer（托盘移入货位：此刻 taken=true、inCases+1）→ toHome；
 *   出库：home → toPick（到 FIFO 最老货位）→ pickXfer（货位变空、托盘上车）→ toHand（到预订交接位）
 *         → dropXfer（托盘落交接位）→ toHome。无任务回待命位（入库车 NW / 出库车 NE）。
 * 路线由 agvRoute 在车道网（西道 73.5 / A 巷道 79.5 / B 巷道 95.5 / C 巷道 111.5 × 北横道 -31 /
 * 南横道 31.4）上拼三段（纵→横→纵），不穿货架、不进月台。跟驰让行沿用 agvBlockedAhead。
 * 派单 assignAgv：出库车先出后入、入库车先入后出（互相支援）；出库需求 = 波次未装数 − 交接位
 * 已有 − 在途出库任务，永远只取 seq 最小的实存货位（FIFO），派单即预订货位与交接位防抢。
 * 播报文案 agvText 只读当前任务与 phase，与车辆实际动作同源；抽屉两行与此对应。 */
/* R27 车车硬间隔守卫：候选位置 (nx,nz) 若使与任一其他车辆的中心距小于
 * 「双方半径和 + CONFIG.r27.guardMargin」且该步不是在拉开距离（候选距 ≤ 当前距），
 * 则本步禁止移动——与跟驰/让行逻辑无关的物理兜底，专堵两车驶向同一共用路点时
 * 投影漏判导致的中心重合（实测 centerDist 0.00）。已在阈值内时只许分离方向移动，
 * 存档恢复等极端情形也不会锁死。 */
function navSeparationBlocked(self, selfRad, nx, nz, mExtra){
  var minExtra = (mExtra === undefined) ? CONFIG.r27.guardMargin : mExtra;
  var hit = false;
  function chk(o, oRad){
    if(o === self || hit) return;
    var op = o.g.position;
    var curD = Math.hypot(self.g.position.x - op.x, self.g.position.z - op.z);
    var candD = Math.hypot(nx - op.x, nz - op.z);
    if(candD < selfRad + oRad + minExtra && candD <= curD + 1e-9) hit = true;
  }
  (D.agvs || []).forEach(function(o){ chk(o, NAV_RAD.agv); });
  (D.forklifts || []).forEach(function(o){ chk(o, NAV_RAD.fork); });
  return hit;
}
/* R27 靠边点障碍钳制：候选点到任一 AGV 障碍矩形的表面距离须 ≥ 车体半径 + asideClear */
function asidePointClear(x, z){
  var m = NAV_RAD.agv + CONFIG.r27.asideClear;
  for(var i = 0; i < NAV_OBSTACLES_AGV.length; i++){ if(navAabbDist(x, z, NAV_OBSTACLES_AGV[i]) < m) return false; }
  return true;
}
function agvRoute(fx, fz, tx, tz){
  var R9 = CONFIG.r9, pts = [];
  function push(x, z){ var l = pts[pts.length-1]; if(!l || Math.abs(l.x-x) > 0.01 || Math.abs(l.z-z) > 0.01) pts.push({ x:x, z:z }); }
  /* R27 起点归一化：旧三段拼法默认起点已在纵向车道上——从交接位落托点
   * （x=58..82、z=31.4 横道上）或靠边点出发时，第一段 (fx,zc) 会沿 x=fx
   * 直穿产线设备带/货架（实测自 (64,31.4) 沿 x=64 北上穿中线设备带）。
   * 起点不在车道上时先沿当前 z 横移到最近纵向车道（在横道上即沿横道走、
   * 在巷间靠边点即横回本巷），再按标准三段拼。 */
  var laneXs27 = [73.5].concat(R9.serviceLaneX);
  for(var ri27 = 3; ri27 < 5; ri27++){ try { laneXs27.push(serviceLaneOf(ri27)); } catch(e){} }
  function nearestLane27(x){ var b = laneXs27[0], bd = Infinity; laneXs27.forEach(function(lx){ var d = Math.abs(lx - x); if(d < bd){ bd = d; b = lx; } }); return b; }
  if(Math.abs(fx - nearestLane27(fx)) > 0.01){
    var lx0 = nearestLane27(fx);
    push(lx0, fz);
    fx = lx0;
  }
  if(Math.abs(fx-tx) < 0.01){ push(tx, tz); return pts; }
  if(Math.abs(fz-tz) < 0.01 && (Math.abs(tz-R9.northZ) < 0.01 || Math.abs(tz-R9.southZ) < 0.01)){ push(tx, tz); return pts; }
  var zc = R9.northZ, best = Infinity;
  [R9.northZ, R9.southZ].forEach(function(c){ var d = Math.abs(fz-c) + Math.abs(tz-c); if(d < best){ best = d; zc = c; } });
  push(fx, zc); push(tx, zc); push(tx, tz);
  return pts;
}
function agvDrive(a, dt){
  if(!a.route.length) return true;
  var tp = a.route[0];
  var dx = tp.x - a.g.position.x, dz = tp.z - a.g.position.z;
  var dist = Math.hypot(dx, dz);
  if(dist < 0.45){ var shifted32 = a.route.shift(); if(shifted32 && !shifted32.aside && !shifted32.asideReturn) a.stallN = 0; return a.route.length === 0; }   /* R32：驶过普通路点 = 有进展，结内计数清零（靠边/回归点不算） */
  /* R10 补证修复：占用判定沿「指向当前路点」的方向投影（见 agvBlockedAhead 注释）。
   * R18：当前路点为靠边点（aside）时车辆占用豁免（行人仍拦）——见 agvBlockedAhead 注。 */
  var asideLeg = !!(a.route[0] && a.route[0].aside);
  var dirUx = dist > 0.001 ? dx/dist : undefined, dirUz = dist > 0.001 ? dz/dist : undefined;
  var bi19 = agvBlockerInfo(a, dirUx, dirUz, asideLeg);
  var creepCap = Infinity;
  if(bi19){
    /* R19 同向跟驰蠕行：阻挡者是同向行驶中的 AGV（非行人、非停等车）且间距 >2.6 时，
     * 不再全停让行，改为限速跟随（步长钳到「保持 ≥2.2 间距」）——四车共用车道时全停
     * 让行频繁触发是 2× 长跑约 8-15% 运力损耗的主因（实测相位占比）。领队停/让/作业、
     * 行人、相向车仍全停，靠边逃逸与让行计时口径不变。 */
    var creep = false;
    if(!bi19.isPerson && bi19.obj && bi19.obj.state === "run" && bi19.along > 2.6 && dirUx !== undefined){
      var lx19 = Math.sin(bi19.obj.g.rotation.y), lz19 = Math.cos(bi19.obj.g.rotation.y);
      if(lx19 * dirUx + lz19 * dirUz > 0.5) creep = true;
    }
    if(!creep){ a.state = "yield"; a.yieldT = (a.yieldT || 0) + dt; return false; }
    creepCap = Math.max(0.15, (bi19.along - 2.2) / Math.max(dt, 0.001));
  }
  a.yieldT = Math.max(0, (a.yieldT || 0) - dt * 0.5);   /* R18：让行计时改衰减不清零——集群里占用闪烁（对方 run/yield 跳变）时受阻信用不被瞬间清掉，靠边逃逸触发得上 */
  a.state = "run";
  var targetRot = Math.atan2(dx, dz);
  var d = ((targetRot - a.g.rotation.y + Math.PI*3) % (Math.PI*2)) - Math.PI;
  a.g.rotation.y += d * Math.min(1, dt*4.5);
  var sp = Math.min(a.speed * Math.min(1, Math.abs(d) < 0.6 ? 1 : 0.35), creepCap);
  var stepLen = Math.min(sp * dt, dist);   /* R18：步长钳到剩余距离——仿真时钟下单步可达数单位，不钳会绕路点振荡永远到不了 */
  var nx27 = a.g.position.x + Math.sin(a.g.rotation.y) * stepLen, nz27 = a.g.position.z + Math.cos(a.g.rotation.y) * stepLen;
  /* R27：车车硬间隔守卫——候选步会侵入他车安全间隔且非分离方向时本步改让行
   * （yieldT 继续积累，既有靠边逃逸照常接管解开对峙）。
   * 靠边/回归腿（wp.aside / asideReturn）是密集集群里的低速错车编排：余量收窄到
   * 0.05（硬地板仍为半径和 +0.05、永不重叠）——全余量 0.15 会把结内每一步都判
   * 侵入、靠边腿寸步难行，集群结实测位置冻结（与长滞自救配套）。 */
  var mExtra27 = (tp && (tp.aside || tp.asideReturn)) ? 0.05 : undefined;
  if(navSeparationBlocked(a, NAV_RAD.agv, nx27, nz27, mExtra27)){ a.state = "yield"; a.yieldT = (a.yieldT || 0) + dt; return false; }
  a.g.position.x = nx27;
  a.g.position.z = nz27;
  return false;
}
function agvHomePos(a){ if(a.wps && a.wps[a.homeIdx]) return a.wps[a.homeIdx]; return a.role === "inbound" ? { x:73.5, z:-26 } : { x:79.5, z:-26 }; }   /* R17：待命位以车辆自身 wps[homeIdx] 为准（入库 2 号在仓库东北角），与重置回位同源 */
function freeSlotForPut(){ for(var i=0; i<SLOTS.length; i++){ if(!SLOTS[i].taken && !SLOTS[i].reserved) return SLOTS[i]; } return null; }
function oldestTakenSlot(){ var best = null; SLOTS.forEach(function(s){ if(s.taken && !s.reserved && !s.quar && (!best || s.seq < best.seq)) best = s; }); return best; }   /* R33：隔离托（s.quar 非空）恒被 FIFO 跳过 */
function outDemandLeft(){
  if(!SHIP.active) return 0;
  var n = SHIP.targetCases - SHIP.loadCases;
  LOGI.handover.forEach(function(h){ if(h) n--; });
  if(D.agvs) D.agvs.forEach(function(a){ if(a.task && a.task.type === "out") n--; });
  return n;
}
function agvText(a){
  var tk = a.task;
  if(!tk){ a.taskText = a.phase === "home" ? "空闲 · 待命位待机" : "空闲 · 返程待命位"; return; }
  if(tk.type === "in"){
    var pn = prodNameOf(tk.pallet.productId);
    if(a.phase === "toStage" || a.phase === "loadXfer") a.taskText = "入库中：到下线暂存位取第 " + tk.pallet.seq + " 托 " + pn;
    else a.taskText = "入库中：第 " + tk.pallet.seq + " 托 " + pn + " → " + slotLabel(tk.slot);
  } else if(tk.type === "quar"){
    a.taskText = "🧫 召回隔离中：第 " + tk.pallet.seq + " 托（" + slotLabel(tk.slot) + "）→ 隔离垛位 " + (tk.qIdx + 1) + " 封存";
  } else if(tk.type === "quarBack"){
    a.taskText = "↩ 召回解除返架中：第 " + tk.pallet.seq + " 托（隔离垛位 " + (tk.qEntry.qIdx + 1) + "）→ " + slotLabel(tk.slot);
  } else {
    if(a.phase === "toPick" || a.phase === "pickXfer") a.taskText = "出库中：取最早批次 第 " + tk.slot.seq + " 托（" + slotLabel(tk.slot) + "）→ 交接位 " + (tk.handIdx + 1);
    else a.taskText = "出库中：第 " + tk.slot.seq + " 托 " + prodNameOf(tk.slot.productId) + " → 交接位 " + (tk.handIdx + 1) + " · 待叉车装车";
  }
}
function assignAgv(a){
  if(a.task) return false;
  /* R33：召回隔离转运优先于常规出入库（隔离是质量事件，迟转运 = 隔离托在货架多停留）；
   * 返架（quarBack）次之。两类任务都是「货位 ↔ 隔离区」的单向搬运，与既有 pick/put
   * 相位机共用（toPick/pickXfer/toSlot/putXfer），不另立第二套车辆系统。 */
  function tryQuar(){
    var s = null;
    SLOTS.forEach(function(x){ if(x.taken && x.quar && !x.reserved && (!s || x.seq < s.seq)) s = x; });   /* R34：隔离转运认货位 quar 标记本身（R33 单批召回与 R34 原料召回多批成品段共用同一转运链；标记由各自发起方置、解除方清） */
    if(!s) return false;
    var qi = recallQuarFreeIdx(); if(qi < 0) return false;   /* 隔离区满：托留在货位保持隔离标记，待有空位再转运 */
    s.reserved = true;
    a.task = { type: "quar", slot: s, qIdx: qi, pallet: { seq: s.seq, productId: s.productId, batchKey: s.batchKey } };
    a.phase = "toPick";
    a.route = agvRoute(a.g.position.x, a.g.position.z, serviceLaneOf(s.rack), s.pos[2]);
    if(D.slotHi){ D.slotHi.position.set(s.pos[0], s.pos[1], s.pos[2]); D.slotHi.visible = true; }
    agvText(a); return true;
  }
  function tryQuarBack(){
    var e = null;
    for(var i = 0; i < RECALL.quar.length; i++){ if(RECALL.quar[i].returning && !RECALL.quar[i].rsv){ e = RECALL.quar[i]; break; } }
    if(!e) return false;
    var s = freeSlotForPut(); if(!s) return false;
    e.rsv = true; s.reserved = true;
    a.task = { type: "quarBack", qEntry: e, slot: s, pallet: e.pallet };
    a.phase = "toQuarPick";
    a.route = agvRoute(a.g.position.x, a.g.position.z, CONFIG.r33.quarPos[e.qIdx][0], CONFIG.r33.quarPos[e.qIdx][1]);
    agvText(a); return true;
  }
  if(tryQuar()) return true;
  if(tryQuarBack()) return true;
  function tryOut(){
    if(outDemandLeft() <= 0) return false;
    var s = oldestTakenSlot(); if(!s) return false;
    var hi = -1; for(var i=0; i<LOGI.handover.length; i++){ if(!LOGI.handover[i] && !LOGI.handoverRsv[i]){ hi = i; break; } }   /* R19：交接位 5 个，派单扫描全垛位 */
    if(hi < 0) return false;
    s.reserved = true; LOGI.handoverRsv[hi] = true;
    a.task = { type:"out", slot:s, handIdx:hi, pallet:{ seq:s.seq, productId:s.productId, batchKey:s.batchKey } };   /* R33 修复：快照漏带 batchKey 曾使 traceOnShip 恒空转——已发托波次/车次从未落进谱系（R15 断链），召回流出分类亦无源；补齐后谱系与召回同源 */
    a.phase = "toPick";
    a.route = agvRoute(a.g.position.x, a.g.position.z, serviceLaneOf(s.rack), s.pos[2]);   /* R20：车道按排名派生（基础三排与 CONFIG.r9.serviceLaneX 同值，扩容排续推） */
    if(D.slotHi){ D.slotHi.position.set(s.pos[0], s.pos[1], s.pos[2]); D.slotHi.visible = true; }
    agvText(a); return true;
  }
  function tryIn(){
    if(!LOGI.stage.length) return false;
    var s = freeSlotForPut(); if(!s) return false;
    var p = null;
    for(var i=0; i<LOGI.stage.length; i++){ if(!LOGI.stage[i].rsv && !LOGI.stage[i].sliding){ p = LOGI.stage[i]; break; } }   /* R14：还在码垛机辊道上滑行的托盘不可取（未落位） */
    if(!p) return false;   /* 暂存托盘已被另一台车预订（仍在暂存位上等它来取），不能重复派单 */
    p.rsv = true;
    s.reserved = true;
    a.task = { type:"in", pallet:p, slot:s };
    a.phase = "toStage";
    a.route = agvRoute(a.g.position.x, a.g.position.z, 73.5, CONFIG.r9.stagePos[p.posIdx][1]);
    agvText(a); return true;
  }
  if(a.role === "outbound"){
    if(tryOut()) return true;
    /* R18 互援限流：出库车帮入库同时最多一台——两台出库车一起涌向暂存位/北横道，
     * 是四车集群互让环的诱因之一（R18 诊断）；限流后另一台留守出库侧待命。 */
    var aidBusy = false;
    D.agvs.forEach(function(o){ if(o !== a && o.role === "outbound" && o.task && o.task.type === "in") aidBusy = true; });
    /* R32 暂存满位增援：下线暂存钉满（码垛机满托待取）时解除 R18 互援限流——第二台
     * 出库车也可增援入库，先把码垛位旁的满托清走；暂存未满时维持限流（防四车集群互让环）。 */
    if(aidBusy && LOGI.stage.length < CONFIG.r9.stagePos.length) return false;
    /* R32 复核修正（lineRun 隔离窗实测定案）：跨向互援必须互斥——满位增援放行后曾出现
     * 两台出库车入巷道送货（in 任务）+ 两台入库车因暂存托全被预订而反向接出库（out 任务
     * 入巷道取货），四车在单宽巷道内相向成环、inCases 330 仿真分钟零增长。故：任一入库车
     * 正执行出库任务时，出库车不再增援入库（下方入库车接出库同理互斥）——单向互援与满位
     * 增援都保留，只是永不同时双向跨援。 */
    var crossOut = false;
    D.agvs.forEach(function(o){ if(o.role === "inbound" && o.task && o.task.type === "out") crossOut = true; });
    if(crossOut) return false;
    return tryIn();
  }
  if(tryIn()) return true;
  var crossIn = false;
  D.agvs.forEach(function(o){ if(o.role === "outbound" && o.task && o.task.type === "in") crossIn = true; });
  if(crossIn) return false;   /* R32 复核修正：出库车增援入库中，入库车不反向接出库（同上互斥） */
  return tryOut();
}
function agvStartXfer(a, fromV, toV, nextPhase){
  if(D.xferPallet && D.xferPallet.visible && D.xferOwner !== a) return false;   /* 转移托盘被另一台车占用：原地排队 */
  a.xferFrom = fromV; a.xferTo = toV; a.xferT = CONFIG.r9.xferSeconds; a.phase = nextPhase;
  if(D.xferPallet){ D.xferPallet.visible = true; D.xferPallet.position.copy(fromV); D.xferOwner = a; }
  a.load.visible = false;
  agvText(a);
  return true;
}
function agvFinishTask(a){
  if(typeof lu67TaskDone67 === "function") lu67TaskDone67(a);   /* R67：AGV 任务完成在既有完成点同点落账（计数 + 事件流） */
  a.task = null; a.carry = null;
  var h = agvHomePos(a);
  a.phase = "toHome";
  a.route = agvRoute(a.g.position.x, a.g.position.z, h.x, h.z);
  agvText(a);
}
function updatePalletAgvs(dt, t, rdt){
  if(!D.agvs) return;
  if(rdt === undefined) rdt = dt;
  /* 下线暂存位垛可见性同步在本函数末尾（相位处理之后）执行——见函数尾 R32 注 */
  if(D.slotHi && D.slotHi.visible) D.slotHi.material.opacity = 0.6 + Math.sin(t*6)*0.3;
  D.agvs.forEach(function(a){
    if(a.task) VEH.kwhPending += CONFIG.r18.vehPowerKw.agv * dt / 3600;   /* R18：有任务即按平均功率耗电（dt 为仿真秒：干的仿真活越多耗电越多） */
    a.lidar.rotation.y += rdt * 7;   /* R18：雷达转速是纯视觉，按真实秒转（不随仿真时钟狂转） */
    if(a.state === "yield"){ a.lampMat.emissive.set(0xf5a623); a.lampMat.emissiveIntensity = 1.6 + Math.sin(t*8)*0.7; }
    else if(a.phase === "home"){ a.lampMat.emissive.set(0x8b9a92); a.lampMat.emissiveIntensity = 0.35; }
    else if(a.phase.indexOf("Xfer") >= 0){ a.lampMat.emissive.set(0xf5a623); a.lampMat.emissiveIntensity = 1.2; }
    else { a.lampMat.emissive.set(0x2fbf8f); a.lampMat.emissiveIntensity = 1.5; }

    if(a.phase === "home" || a.phase === "toHome"){
      if(assignAgv(a)) return;
      if(a.phase === "toHome" && agvDrive(a, dt)){ a.phase = "home"; a.state = "home"; agvText(a); }
      return;
    }
    if(a.phase === "loadXfer" || a.phase === "putXfer" || a.phase === "pickXfer" || a.phase === "dropXfer" || a.phase === "quarPickXfer"){
      a.state = "wait";
      a.xferT -= dt;
      var pr = 1 - Math.max(0, a.xferT) / CONFIG.r9.xferSeconds;
      var ez = pr*pr*(3 - 2*pr);
      if(D.xferPallet && a.xferFrom && a.xferTo){
        D.xferPallet.position.lerpVectors(a.xferFrom, a.xferTo, ez);
        D.xferPallet.position.y += Math.sin(ez*Math.PI) * 0.35;
      }
      if(a.xferT > 0) return;
      if(D.xferPallet){ D.xferPallet.visible = false; D.xferOwner = null; }
      var tk2 = a.task;
      if(a.phase === "loadXfer"){
        a.carry = tk2.pallet; a.load.visible = true;
        a.phase = "toSlot";
        a.route = agvRoute(a.g.position.x, a.g.position.z, serviceLaneOf(tk2.slot.rack), tk2.slot.pos[2]);   /* R20：同 assignAgv 车道派生 */
      } else if(a.phase === "putXfer"){
        tk2.slot.taken = true; tk2.slot.seq = tk2.pallet.seq; tk2.slot.productId = tk2.pallet.productId; tk2.slot.reserved = false; tk2.slot.batchKey = tk2.pallet.batchKey || null;   /* R15：货位承接托盘谱系键 */
        tk2.slot.inAtMin = S.simMin;   /* R20：库龄起算 = 本次落位事件（与谱系 traceOnSlot 同一事件点同源） */
        if(typeof slot53OnPut === "function") slot53OnPut(tk2.slot);   /* R53：库位周转流水同点追加（入库事件） */
        if(tk2.type === "in") WH.inCases++;   /* R33：隔离返架（quarBack）不是新入库——该托从未出库（隔离区计入库存），inCases 不动、恒等式靠 syncWhStock 的隔离计数保持 */
        LOGI.rackDirty = true; syncWhStock();          /* 库存只在托盘真实落位这一刻 +1 */
        traceOnSlot(tk2.pallet, slotLabel(tk2.slot));   /* R15：入位事件点记谱系货位 */
        agvFinishTask(a);
      } else if(a.phase === "pickXfer"){
        a.carry = tk2.pallet; a.load.visible = true;
        if(D.slotHi) D.slotHi.visible = false;
        if(tk2.type === "quar"){   /* R33：隔离转运——目的地是隔离垛位，不是交接位 */
          a.phase = "toQuar";
          a.route = agvRoute(a.g.position.x, a.g.position.z, CONFIG.r33.quarPos[tk2.qIdx][0], CONFIG.r33.quarPos[tk2.qIdx][1]);
        } else {
          a.phase = "toHand";
          a.route = agvRoute(a.g.position.x, a.g.position.z, CONFIG.r8.handoverSlots[tk2.handIdx], CONFIG.r9.southZ);
        }
      } else if(a.phase === "quarPickXfer"){   /* R33：隔离区取托完成（解除召回返架）→ 去目标货位走既有 toSlot/putXfer */
        a.carry = tk2.pallet; a.load.visible = true;
        a.phase = "toSlot";
        a.route = agvRoute(a.g.position.x, a.g.position.z, serviceLaneOf(tk2.slot.rack), tk2.slot.pos[2]);
      } else if(a.phase === "dropXfer"){
        if(tk2.type === "quar"){   /* R33：隔离落垛——进 RECALL.quar 封存（垛体显隐与之一行同步），不进交接位、永不被叉车装车 */
          RECALL.quar.push({ pallet: tk2.pallet, qIdx: tk2.qIdx, returning: false, rsv: false });
          a.carry = null;
          syncQuarVisual33(); syncWhStock();
          agvFinishTask(a);
        } else {
          LOGI.handover[tk2.handIdx] = tk2.pallet; LOGI.handoverRsv[tk2.handIdx] = false;
          D.handoverStacks.forEach(function(hs){ if(hs.slotX === CONFIG.r8.handoverSlots[tk2.handIdx]) hs.g.visible = true; });
          a.carry = null;   /* 先卸车再同步：同一托不能既算「交接位实存」又算「出库在途」 */
          syncWhStock();
          agvFinishTask(a);
        }
      }
      agvText(a);
      return;
    }
    /* R10 补证修复 · 会车死锁解开：两车在 NW 角/暂存位一带相向时，跟驰判定会让双方互相判「前方有车」
     * 双双停车（harness 实测双车 yield 冻结 400 秒）。口径：让行超时 yieldEscapeSec 且对方也在让行时，
     * 低优先车横移靠边让出通道（路点插队首、x 钳制在车道安全带内），高优先车先行；靠边冷却
     * sideCool 内不重复触发。行人占用不触发本逻辑（行人会自己走开）。
     * R17 泛化：车队扩至 3 台后优先级按车队序（入库 1 号 > 出库车 > 入库 2 号，序小者优先），
     * 靠边者 = 与更高优先车相向让行的一方——原两台车行为不变（出库车序 1 > 入库 1 号序 0，
     * 仍是出库车靠边），新增入库 2 号（序 2）对任何车都靠边。 */
    if(a.sideCool > 0) a.sideCool -= dt;
    /* R32 结内计数：以「相位+任务类型」为段键，换段清零；段内每次逃逸插入 +1、
     * 驶过普通路点清零（agvDrive 内）——达 stallEscapes 仍无进展即判集群结。 */
    var stallKey32 = a.phase + "|" + (a.task ? a.task.type : "");
    if(a.stallKey !== stallKey32){ a.stallKey = stallKey32; a.stallN = 0; }
    /* 长路段内靠边成功也会前进数十单位（未及下一路点）：自上次逃逸插入点位移 >3
     * 即算有进展、结内计数清零——防流动繁忙路段误触发后退（只有原地打转才累积）。 */
    if(a.stallPos && Math.hypot(a.g.position.x - a.stallPos.x, a.g.position.z - a.stallPos.z) > 3) a.stallN = 0;
    if(a.state === "yield" && (a.yieldT || 0) > CONFIG.r9.yieldEscapeSec && !(a.sideCool > 0)){
      var myIdx17 = D.agvs.indexOf(a), obA = null;
      /* R18：对方「也在让行」的判定放宽为 state=yield 或其 yieldT 已积累 >1.2（集群闪烁口径下原判定凑不齐） */
      D.agvs.forEach(function(o){ if(o !== a && (o.state === "yield" || (o.yieldT || 0) > 1.2) && D.agvs.indexOf(o) < myIdx17) obA = o; });
      /* R27 长滞自救：最高优先车（无更高优先让行者可参照）或对方 yieldT 闪烁凑不齐
       * 阈值时，互让可永久僵持——R27 车车硬间隔让两车在交接横道正对停车后实测
       * 最高优先车 yieldT 累积 >15,000 仿真秒、出库链冻死。yieldT 超过逃逸阈值
       * 4 倍仍未解开时，不再等优先级参照：取 6 内最近车辆作相向参照自行靠边，
       * 优先级语义只让位于「已确认僵持」这一种情形。 */
      if(!obA && (a.yieldT || 0) > CONFIG.r9.yieldEscapeSec * 4){
        var nd27 = Infinity;
        D.agvs.forEach(function(o){ if(o !== a){ var dd27 = Math.hypot(o.g.position.x - a.g.position.x, o.g.position.z - a.g.position.z); if(dd27 < nd27){ nd27 = dd27; obA = o; } } });
        if(nd27 > 6) obA = null;
      }
      if(obA){
        /* 靠边方向按相向轴向选（R17 修正：原版只按 NW 角写死 x 钳制 71.6..80.6，B/C 巷车辆
         * 会被钳成横穿货架）——纵向车道内相向（z 向分离为主）横移 x、钳制在当前车道 ±2.6 内
         * 且不越西道西界；横道上相向（x 向分离为主）纵移 z 错开。NW 角原案例（西道 x≈73.5）
         * 横移结果与 R10 版一致（73.5−2.4 钳到 71.6）。 */
        var dxo17 = obA.g.position.x - a.g.position.x, dzo17 = obA.g.position.z - a.g.position.z, ssWp = null;
        /* R27：靠边候选按「主方向 → 反方向 → 后退点」依次过 asidePointClear 障碍钳制
         * （表面距离 ≥ 车体半径 + asideClear），全不过则本轮不靠边（保持 yield、
         * 冷却后重试）——堵掉旧版只按全局范围钳制、且从已靠边位置再次触发逐级
         * 棘轮外扩、把车推入货架 (83.8,−3.0) / 月台台体 (69.3,33.5) 的真穿模。 */
        function asideTry(dirSign){
          if(Math.abs(dzo17) >= Math.abs(dxo17)){
            var ssX = a.g.position.x + dirSign * (dxo17 > 0 ? -1 : 1) * CONFIG.r9.sideStep;
            ssX = Math.max(71.6, Math.min(117, ssX));
            ssX = Math.max(a.g.position.x - 2.6, Math.min(a.g.position.x + 2.6, ssX));
            return { x: ssX, z: a.g.position.z, aside: true };
          }
          var ssZ = Math.max(-33.5, Math.min(33.5, a.g.position.z + dirSign * (dzo17 > 0 ? -1 : 1) * CONFIG.r9.sideStep));
          return { x: a.g.position.x, z: ssZ, aside: true };
        }
        /* R32 结内后退（lineRun 隔离窗四车结实测定案）：暂存角 (71.6~74.3, 29~31.4)
         * 四车两两间距 2.2~3.5 全在守卫阈值内、且各自的下一路点恰被另一台车占据，
         * 常规靠边点按「避开最近车」横移反而扎进结里（靠边目标与他车位置重合），
         * 逃逸反复插入而位置冻结（新旧两版同测、非单版回归）。同一行驶段内逃逸达
         * stallEscapes 次仍无进展时改「沿车头反向后退」：后退与前方阻挡者必然分离，
         * 距离候选依次过障碍钳制，退到结外空地再按回归点续行——结由最外侧车先解。 */
        if((a.stallN || 0) >= CONFIG.r27.stallEscapes){
          var rtSteps32 = CONFIG.r27.retreatSteps;
          for(var rti32 = 0; rti32 < rtSteps32.length && !ssWp; rti32++){
            var rbX32 = a.g.position.x - Math.sin(a.g.rotation.y) * rtSteps32[rti32], rbZ32 = a.g.position.z - Math.cos(a.g.rotation.y) * rtSteps32[rti32];
            var rcand32 = { x: Math.max(68, Math.min(120, rbX32)), z: Math.max(-34, Math.min(34, rbZ32)), aside: true };
            if(asidePointClear(rcand32.x, rcand32.z) && Math.hypot(rcand32.x - a.g.position.x, rcand32.z - a.g.position.z) >= 1.2) ssWp = rcand32;
          }
        }
        var candA = null, candB = null;
        if(!ssWp){
          candA = asideTry(1); candB = asideTry(-1);
          if(asidePointClear(candA.x, candA.z) && Math.hypot(candA.x - a.g.position.x, candA.z - a.g.position.z) >= 0.5) ssWp = candA;
          else if(asidePointClear(candB.x, candB.z) && Math.hypot(candB.x - a.g.position.x, candB.z - a.g.position.z) >= 0.5) ssWp = candB;
        }
        /* R19 死锁修复（保留）：靠边点与当前位置几乎重合时改走「沿车头反向后退让行」；
         * R27：后退点同样过障碍钳制，不过则放弃本轮靠边。 */
        if(!ssWp){
          var bkX = a.g.position.x - Math.sin(a.g.rotation.y) * 7, bkZ = a.g.position.z - Math.cos(a.g.rotation.y) * 7;
          var candC = { x: Math.max(68, Math.min(120, bkX)), z: Math.max(-34, Math.min(34, bkZ)), aside: true };
          if(asidePointClear(candC.x, candC.z)) ssWp = candC;
        }
        if(!ssWp){ a.sideCool = 12; a.stallN = (a.stallN || 0) + 1; }   /* 三候选全被障碍钳制挡下：不靠边、不写日志，冷却后重试（R32：计入结内计数） */
        else {
          /* R27 回归段：靠边点本身合法还不够——自靠边点斜穿回原路点会切货架角
           * （实测自北横道南偏靠边点 (108.8,−26.2) 斜穿 B 排 NW 角至 (98.7,−27.9)）。
           * 故靠边机动成对插入：[靠边点, 回归点]，回归点 = 当前段车道线在靠边点
           * 纵/横坐标上的投影，先轴向回归车道再续原路线，全程不切角。 */
          var segTgt27 = (a.route.length && a.route[0].aside && a.route[1]) ? a.route[1] : a.route[0];
          var retWp = null;
          if(segTgt27){
            if(Math.abs(segTgt27.z - a.g.position.z) >= Math.abs(segTgt27.x - a.g.position.x))
              retWp = { x: segTgt27.x, z: ssWp.z, asideReturn: true };
            else
              retWp = { x: ssWp.x, z: segTgt27.z, asideReturn: true };
            if(Math.hypot(retWp.x - ssWp.x, retWp.z - ssWp.z) < 0.3) retWp = null;
          }
          if(a.route.length && a.route[0].aside){
            a.route[0] = ssWp;   /* 已靠边未脱困时只更新靠边点，回归点同步更新 */
            if(retWp){ if(a.route[1] && a.route[1].asideReturn) a.route[1] = retWp; else a.route.splice(1, 0, retWp); }
            else if(a.route[1] && a.route[1].asideReturn) a.route.splice(1, 1);
          } else if(retWp) a.route.unshift(ssWp, retWp);
          else a.route.unshift(ssWp);
          a.yieldT = 0; a.sideCool = 12; a.stallN = (a.stallN || 0) + 1; a.stallPos = { x: a.g.position.x, z: a.g.position.z };   /* R32：逃逸插入计入结内计数并记插入点（有进展时由路点驶过/位移清零） */
          log("无人托盘车会车避让：低优先车靠边让行，高优先车先行通过（相向跟驰死锁已自动解开）。");
        }
      }
    }
    /* 行驶段（toStage / toSlot / toPick / toHand）：agvDrive 返回 true = 已抵达终点路点 */
    if(!agvDrive(a, dt)) return;
    var tk = a.task; if(!tk){ a.phase = "toHome"; return; }
    if(a.phase === "toStage"){
      var sp = CONFIG.r9.stagePos[tk.pallet.posIdx];
      if(!agvStartXfer(a, new THREE.Vector3(sp[0], 0, sp[1]), a.load.getWorldPosition(new THREE.Vector3()), "loadXfer")) return;
      LOGI.stage.splice(LOGI.stage.indexOf(tk.pallet), 1);            /* 托盘离开暂存位（垛同步消失） */
    } else if(a.phase === "toSlot"){
      if(!agvStartXfer(a, a.load.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(tk.slot.pos[0], tk.slot.pos[1] - 0.55, tk.slot.pos[2]), "putXfer")) return;
    } else if(a.phase === "toPick"){
      if(!agvStartXfer(a, new THREE.Vector3(tk.slot.pos[0], tk.slot.pos[1] - 0.55, tk.slot.pos[2]), a.load.getWorldPosition(new THREE.Vector3()), "pickXfer")) return;
      if(typeof slot53OnPick === "function") slot53OnPick(tk.slot);   /* R53：库位周转流水同点追加（出库事件，须在 inAtMin 清零前读滞留） */
      tk.slot.taken = false; tk.slot.reserved = false; tk.slot.inAtMin = null; tk.slot.quar = null; LOGI.rackDirty = true;   /* 货位在叉起开始即变空；R20：库龄随之清零；R33：隔离标记随托走（托盘本体带 batchKey，隔离状态由 RECALL.quar/任务承接） */
      a.carry = tk.pallet; syncWhStock();
    } else if(a.phase === "toQuar"){   /* R33：抵达隔离垛位 → 落垛封存（dropXfer 完成点分流进 RECALL.quar） */
      if(!agvStartXfer(a, a.load.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(CONFIG.r33.quarPos[tk.qIdx][0], 0, CONFIG.r33.quarPos[tk.qIdx][1]), "dropXfer")) return;
    } else if(a.phase === "toQuarPick"){   /* R33：抵达隔离垛位 → 取托返架；取托开始即摘除封存条目（与 loadXfer 摘暂存同口径） */
      if(!agvStartXfer(a, new THREE.Vector3(CONFIG.r33.quarPos[tk.qEntry.qIdx][0], 0, CONFIG.r33.quarPos[tk.qEntry.qIdx][1]), a.load.getWorldPosition(new THREE.Vector3()), "quarPickXfer")) return;
      var qi33 = RECALL.quar.indexOf(tk.qEntry); if(qi33 >= 0) RECALL.quar.splice(qi33, 1);
      syncQuarVisual33(); syncWhStock();
    } else if(a.phase === "toHand"){
      if(!agvStartXfer(a, a.load.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(CONFIG.r8.handoverSlots[tk.handIdx], 0, CONFIG.r9.southZ), "dropXfer")) return;
    }
  });
  /* R32 定案修正：暂存垛可见性与 LOGI.stage 同源同步——哪号暂存位有托盘，画面上
   * 就是哪号（R14 口径：满托还在辊道上滑行时不提前显形）。同步点由函数头移到
   * 相位处理之后：旧顺序下 AGV 在本调用内完成 loadXfer 摘除 stage 条目时，垛会
   * 多显一帧（泵边界采样即「画面 1 / 账本 0」，stage60 实测 2/22 片）；后置后任
   * 一采样瞬间画面 = 账本，真实帧循环下亦无一帧残影。 */
  if(D.stageStacks) D.stageStacks.forEach(function(st, i){
    st.g.visible = LOGI.stage.some(function(p){ return p.posIdx === i && !p.sliding; });
  });
}
function updateDockForklifts(dt, activeShip){
  if(!D.forklifts) return;
  D.forklifts.forEach(function(fl){
    /* R18：叉车耗电按实际位移计（待命不动不耗电；dt 已含倍速补偿，跑得越多耗得越多） */
    if(fl._epx !== undefined){ var fdx = fl.g.position.x - fl._epx, fdz = fl.g.position.z - fl._epz; if(fdx * fdx + fdz * fdz > 0.000001) VEH.kwhPending += CONFIG.r18.vehPowerKw.forklift * dt / 3600; }
    fl._epx = fl.g.position.x; fl._epz = fl.g.position.z;
    fl.fork.position.y += (fl.forkTarget - fl.fork.position.y)*Math.min(1, dt*3);
    var active = fl.role === "dock" ? activeShip : activeShip;
    moveVehicle(fl, dt, active, function(v, wp, act){
      if(!act) return 0;
      if(wp.act === "wait"){
        /* R18：装车叉车动态派单——按交接位实存选第一个有托的交接位，重写为直达路线；
         * 无货则收缩到待命点原地待命（moveVehicle 推进 seg 时 %(len) 会回到 wps[0] 自身）。
         * seg 在本回调返回后由 moveVehicle +1：路线表 seg=1 起即第一个路线点，顺序正确。 */
        if(v.role === "dock" && !v.carried.visible){
          var DL3 = CONFIG.r8.dockLaneZ, ti3 = -1, hi3;
          for(hi3 = 0; hi3 < LOGI.handover.length; hi3++){ if(LOGI.handover[hi3]){ ti3 = hi3; break; } }
          if(ti3 >= 0){
            var sx3 = CONFIG.r8.handoverSlots[ti3];
            v.wps = [ {x:79,z:DL3,act:"wait"}, {x:sx3,z:DL3}, {x:sx3,z:34.6,act:"pick",slot:sx3}, {x:sx3,z:DL3},
                      {x:8,z:DL3}, {x:8,z:36.9,act:"truck"}, {x:8,z:DL3}, {x:79,z:DL3} ];
          } else {
            v.wps = [ {x:79, z:DL3, act:"wait"} ];
          }
          v.homeIdx = 0;
        }
        return 0.8;
      }
      if(v.role === "dock" && wp.act === "pick"){
        if(!v.carried.visible){
          var hs = null;
          D.handoverStacks.forEach(function(h){ if(h.slotX === wp.slot) hs = h; });
          var hi9 = CONFIG.r8.handoverSlots.indexOf(wp.slot);
          /* R9：只取交接位上真实存在的托盘（LOGI.handover 与垛体可见性同源），空位不停靠装车 */
          if(hs && hs.g.visible && hi9 >= 0 && LOGI.handover[hi9]){ v.carryPallet = LOGI.handover[hi9]; LOGI.handover[hi9] = null; hs.g.visible = false; v.carried.visible = true; v.forkTarget = 1.0; syncWhStock(); return 1.3; }   /* R15：叉车暂存所取托盘，装车点据此记谱系去向 */
        }
        return 0;
      }
      if(v.role === "dock" && wp.act === "truck"){
        if(v.carried.visible){
          v.carried.visible = false; v.forkTarget = 0.1;
          /* R9：装车事件 = 出库兑现点——每真实装上一托，loadCases/outCases 才 +1，库存随之 −1；
           * 装满本车即在事件点结波次（取代 R2 内核按速率凭空扣库存）。 */
          if(SHIP.active && SHIP.loadCases < SHIP.targetCases){
            SHIP.loadCases++; WH.outCases++; syncWhStock();
            if(typeof lu67ForkTask67 === "function") lu67ForkTask67(v, "truck");   /* R67：叉车装车任务与出库兑现同点落账（计数 + 事件流） */
            if(typeof PROMO !== "undefined" && PROMO.active && v.carryPallet && v.carryPallet.productId === PROMO.active.pid){ PROMO.shipPallets++; PROMO.totalShipPallets++; }   /* R21：促销期该产品出货托计数（装车兑现点，与 outCases 同一事件） */
            traceOnShip(v.carryPallet, WAVES, SHIP.trips + 1); v.carryPallet = null;   /* R15：装车事件点记谱系最终去向（波次/车次） */
            if(SHIP.loadCases >= SHIP.targetCases){
              SHIP.active = false; SHIP.trips++;
              SHIP.nextWaveAt += CONFIG.r2.shipWaveOrderStep;
              log("发货完成：第 "+SHIP.trips+" 车次发运 "+SHIP.targetCases+" 箱（累计出库 "+WH.outCases+" 箱），卡车离场、新车随后进场待命。","good");
            }
          }
          return 1.3;
        }
        return 0;
      }
      if(v.role === "yard" && wp.act === "pick"){
        v.carried.visible = !v.carried.visible; v.forkTarget = v.carried.visible ? 1.0 : 0.1;
        if(!v.carried.visible && typeof lu67ForkTask67 === "function") lu67ForkTask67(v, "yard");   /* R67：外场短驳放托完成同点落账 */
        return 1.2;
      }
      return 0;
    });
  });
}

