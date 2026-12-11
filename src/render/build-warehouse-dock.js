"use strict";
/* ---------------- [M2] 分区 builder · 立体仓库 + 月台 + 叉车 buildWarehouseDock ---------------- */
function makeForklift(){
  var g = new THREE.Group();
  B(g, 1.7, 0.85, 2.7, FORKY, 0, 0.45, -0.2);
  B(g, 1.5, 0.5, 1.1, DARK, 0, 1.28, -0.75);
  [[-0.8,-1.3],[0.8,-1.3],[-0.8,0.15],[0.8,0.15]].forEach(function(p){ B(g, 0.09, 1.15, 0.09, DARK, p[0], 1.3, p[1]).castShadow = false; });
  B(g, 1.7, 0.09, 1.6, DARK, 0, 2.42, -0.58).castShadow = false;
  B(g, 0.12, 2.6, 0.12, DARK, -0.62, 0.2, 1.28).castShadow = false;
  B(g, 0.12, 2.6, 0.12, DARK, 0.62, 0.2, 1.28).castShadow = false;
  B(g, 1.36, 0.14, 0.14, DARK, 0, 2.72, 1.28).castShadow = false;
  var fork = new THREE.Group(); fork.position.set(0, 0.1, 1.34); g.add(fork);
  B(fork, 1.15, 0.75, 0.08, DARKSTEEL, 0, 0, 0).castShadow = false;
  B(fork, 0.16, 0.06, 1.15, DARKSTEEL, -0.36, -0.32, 0.55).castShadow = false;
  B(fork, 0.16, 0.06, 1.15, DARKSTEEL, 0.36, -0.32, 0.55).castShadow = false;
  var carried = B(fork, 1.05, 0.68, 0.8, CARDB, 0, -0.26, 0.55); carried.visible = false;
  [[-0.85,0.85],[0.85,0.85],[-0.85,-1.05],[0.85,-1.05]].forEach(function(wp){
    var wm = new THREE.Mesh(new THREE.CylinderGeometry(0.42,0.42,0.3,14), DARK);
    wm.rotation.z = Math.PI/2; wm.position.set(wp[0], 0.42, wp[1]); g.add(wm);
  });
  /* forklift details: mast chains, seat + backrest, steering wheel, beacon, counterweight */
  B(g, 0.05, 2.3, 0.05, DARK, -0.3, 0.35, 1.3).castShadow = false;
  B(g, 0.05, 2.3, 0.05, DARK, 0.3, 0.35, 1.3).castShadow = false;
  B(g, 0.62, 0.14, 0.55, DARK, 0, 1.02, -0.55);
  B(g, 0.62, 0.6, 0.13, DARK, 0, 1.16, -0.86);
  /* R43 分区 PPE：叉车司机（一般区蓝工装 + 黄色安全帽）——原车只有空座椅，本轮补坐姿司机小人 */
  B(g, 0.5, 0.58, 0.27, M(0x3f6fb5, 0.7, 0), 0, 1.16, -0.55).castShadow = false;
  var drvHead = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), M(0xe8b98d, 0.65, 0)); drvHead.position.set(0, 1.9, -0.5); g.add(drvHead);
  var drvHat = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI*2, 0, Math.PI/2), M(0xf2b01e, 0.5, 0.1)); drvHat.position.set(0, 1.96, -0.5); g.add(drvHat);
  CY(g, 0.23, 0.23, 0.04, M(0xf2b01e, 0.5, 0.1), 0, 1.95, -0.5, 12).castShadow = false;
  var swheel = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 6, 14), DARK); swheel.position.set(0, 1.5, -0.28); swheel.rotation.x = 1.1; g.add(swheel);
  var beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 10), new THREE.MeshStandardMaterial({ color:0xff8c1a, emissive:0xff8c1a, emissiveIntensity:0.9 }));
  beacon.position.set(0.6, 2.56, -0.58); g.add(beacon);
  B(g, 1.66, 0.7, 0.5, FORKY, 0, 0.5, -1.75);
  scene.add(g);
  return { g:g, fork:fork, carried:carried, seg:1, wait:0, forkY:0.1, forkTarget:0.1, speed:7.5, wps:[], pauseAt:{} };
}
/* ================= R20 · 扩容排 3D（货架显形 / 施工围挡 / 撤场） =================
 * buildExpansionRack 在完工事件点调用：梁柱与基础排同材质同构（upMat/beamMat
 * 经 D.rackUpMat/BeamMat 复用，遮挡淡化 D.rackMeshes 一并登记），另加层板与
 * 新排取货车道标线 + 横道东延虚线。组挂 EXP.groups[rack]，重置时整组移除。
 * buildExpansionSite 在开工事件点调用：新排区域橙白围挡 + 2 名施工人员
 * （makeWorker 同机制，站位在围挡内、面朝新排）+ 警示牌；人员不进 D.workers
 * 巡逻系统（施工站位固定，updateScene 只给轻微作业摆动）。 */
function buildExpansionRack(rack){
  var C = CONFIG.r20.expand, rx = rackXOf(rack);
  var g = new THREE.Group(); scene.add(g);
  /* 立柱 14 根走 InstancedMesh（1 次绘制）：扩容排是运行期动态生成、进不了建场
   * 静态合并，逐件建网格会把 DrawCall 顶高（首版实测完工后生产中 675）——
   * 实例化后整排新增 ≈ 9 次绘制（立柱 1 + 梁 4 + 层板 3 + 标线 1）。 */
  var upInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 9, 0.35), D.rackUpMat, 14);
  var ud = new THREE.Object3D(), ui = 0;
  for(var uz = -27; uz <= 27; uz += 9){ [-1.15, 1.15].forEach(function(ox){ ud.position.set(rx + ox, 4.5, uz); ud.rotation.set(0, 0, 0); ud.updateMatrix(); upInst.setMatrixAt(ui++, ud.matrix); }); }
  upInst.count = ui; upInst.castShadow = false; g.add(upInst); D.rackMeshes.push(upInst);
  [0.35, 3.35, 6.35, 9].forEach(function(by){ var bm = B(g, 2.6, 0.32, 56, D.rackBeamMat, rx, by, 0); bm.castShadow = false; D.rackMeshes.push(bm); });
  C.levels.forEach(function(lv){ var bd = B(g, 2.5, 0.06, 52, M(0x2c3844, 0.8, 0.2), rx, lv - 0.08, 0); bd.castShadow = false; });
  /* 车道虚线（新排取货道 + 北/南横道东延）合并为一个 InstancedMesh（1 次绘制） */
  var dashPos = [];
  for(var az = -24; az <= 24; az += 3.2) dashPos.push({ x: rx - 4.5, z: az, rot: 0 });
  for(var ax = rx - 20; ax <= rx - 4; ax += 3.2){ dashPos.push({ x: ax, z: CONFIG.r9.northZ, rot: Math.PI / 2 }); dashPos.push({ x: ax, z: CONFIG.r8.handoverZ, rot: Math.PI / 2 }); }
  var dashInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 1.7), new THREE.MeshBasicMaterial({ color: 0xf2b01e, transparent: true, opacity: 0.65 }), dashPos.length);
  dashPos.forEach(function(dp, di){ ud.position.set(dp.x, 0.03, dp.z); ud.rotation.set(-Math.PI / 2, 0, dp.rot); ud.updateMatrix(); dashInst.setMatrixAt(di, ud.matrix); });
  dashInst.count = dashPos.length; g.add(dashInst);
  EXP.groups[rack] = g;
  return g;
}
function buildExpansionSite(rack){
  removeExpansionSite();
  var rx = rackXOf(rack);
  var g = new THREE.Group(); scene.add(g);
  var oMat = M(0xe8641e, 0.7, 0), wMat = M(0xf5f2e8, 0.6, 0);
  function run(x0, z0, x1, z1, n){
    for(var i = 0; i < n; i++){
      var cx = x0 + (x1 - x0) * (i + 0.5) / n, cz = z0 + (z1 - z0) * (i + 0.5) / n;
      var alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      var seg = B(g, alongX ? Math.abs(x1 - x0) / n - 0.08 : 0.1, 1.05, alongX ? 0.1 : Math.abs(z1 - z0) / n - 0.08, i % 2 ? wMat : oMat, cx, 0, cz);
      seg.castShadow = false;
    }
  }
  run(rx - 3.6, -29.5, rx - 3.6, 29.5, 16);   /* 西围挡（临取货车道一侧） */
  run(rx + 3.6, -29.5, rx + 3.6, 29.5, 16);   /* 东围挡 */
  run(rx - 3.6, -29.5, rx + 3.6, -29.5, 3);    /* 北端 */
  run(rx - 3.6, 29.5, rx + 3.6, 29.5, 3);     /* 南端 */
  var sign = B(g, 1.7, 1.0, 0.08, M(0xf2b01e, 0.5, 0), rx - 3.6, 1.25, -8); sign.castShadow = false;   /* 施工警示牌 */
  B(g, 0.09, 1.3, 0.09, DARKSTEEL, rx - 3.6, 0, -8.7).castShadow = false; B(g, 0.09, 1.3, 0.09, DARKSTEEL, rx - 3.6, 0, -7.3).castShadow = false;
  var crew = [];
  [[rx - 1.2, -5, 0.4], [rx + 1.1, 7, -0.5]].forEach(function(wp){
    var w = makeWorker(0xe8641e, 0xf5f2e8);   /* 橙背心白盔：施工人员 */
    w.g.position.set(wp[0], 0, wp[1]); w.g.rotation.y = wp[2];
    crew.push(w);
  });
  D.expSite = { g: g, crew: crew, rack: rack };
  return D.expSite;
}
function removeExpansionSite(){
  if(!D.expSite) return;
  scene.remove(D.expSite.g);
  D.expSite.crew.forEach(function(w){ scene.remove(w.g); });
  D.expSite = null;
}
/* ================= R9 · 逐货位模型（SLOTS） =================
 * 货位 = D.whCasePos 的每个箱位（生成序：A/B/C 三排 × 3 层 × 巷内 z 序）。占用唯一真相 = taken，
 * 只由 AGV 的放入（putXfer 完成）/取出（pickXfer 开始）事件改写；渲染按 taken 集逐位排实例。
 * syncWhStock 在每个物理事件点后重算 WH.stockCases = 货位实存 + 交接位实存 + 出库在途（出库车载），
 * 与 inCases（放入事件计数）/ outCases（叉车装车事件计数）保持 stock = 初始 + 入 − 出 恒等，
 * 自检读 window.__whCheck()。 */
function slotLabel(s){ return "货架 " + "ABCDE"[s.rack] + " 巷 " + (s.within + 1) + " 号位"; }   /* R20：排名扩到 E（基础 A/B/C + 扩容 D/E） */
function rackNameOf(rack){ return "ABCDE"[rack] || String(rack + 1); }   /* R20 */
function syncWhStock(){
  var n = 0;
  SLOTS.forEach(function(s){ if(s.taken) n++; });
  LOGI.handover.forEach(function(h){ if(h) n++; });
  if(typeof RECALL !== "undefined") n += RECALL.quar.length;   /* R33：隔离区封存托仍是在厂库存（未出库），与货位实存同口径计入 */
  if(typeof D !== "undefined" && D.agvs) D.agvs.forEach(function(a){ if(a.carry && a.task && (a.task.type === "out" || a.task.type === "quar" || a.task.type === "quarBack")) n++; });   /* R33：隔离转运/返架在途托同计 */
  if(typeof D !== "undefined" && D.forklifts) D.forklifts.forEach(function(f){ if(f.role === "dock" && f.carried && f.carried.visible) n++; });   /* 叉车在途（交接位→卡车）的一托仍属未出库库存 */
  WH.stockCases = n;
}
function initRackSlots(){
  var per = CONFIG.r20.slotsPerRack;   /* R20：每排恒 33 位（3 层 × 11），扩容排同构——不再按总数 /3 推排号 */
  SLOTS = D.whCasePos.map(function(p, i){
    return { idx: i, pos: p, rack: Math.min(4, Math.floor(i / per)), within: i % per, taken: false, reserved: false, seq: 0, productId: null, batchKey: null, inAtMin: null };   /* R15：batchKey 谱系键（种子库存为 null = 期初库存）；R20：inAtMin 库龄起算（落位事件时刻，种子托为建账时刻） */
  });
  for(var i = 0; i < CONFIG.whBaseCases && i < SLOTS.length; i++){ SLOTS[i].taken = true; SLOTS[i].seq = i + 1; SLOTS[i].productId = PRODUCTS[0].id; SLOTS[i].inAtMin = (typeof S !== "undefined" ? S.simMin : 480); }
  LOGI.nextSeq = CONFIG.whBaseCases + 1;
  LOGI.stage = []; LOGI.handover = CONFIG.r8.handoverSlots.map(function(){ return null; }); LOGI.handoverRsv = CONFIG.r8.handoverSlots.map(function(){ return false; }); LOGI.rackDirty = true;   /* R19：同 LOGI 初始化口径，按垛位数派生 */
  if(typeof SLOT53 !== "undefined" && SLOT53.seedMin == null) SLOT53.seedMin = (typeof S !== "undefined" ? S.simMin : 480);   /* R53：种子托滞留起算（仅首次建账定版，重置走 slot53Reset53 显式清零，不在此覆盖流水） */
  syncWhStock();
}
window.__whCheck = function(){
  var taken = 0; SLOTS.forEach(function(s){ if(s.taken) taken++; });
  var ho = 0; LOGI.handover.forEach(function(h){ if(h) ho++; });
  var expected = CONFIG.whBaseCases + WH.inCases - WH.outCases;
  return { stock: WH.stockCases, expected: expected, ok: WH.stockCases === expected, slotsTaken: taken, handover: ho, stage: LOGI.stage.length, inCases: WH.inCases, outCases: WH.outCases };
};
/* R18 诊断口：出库链逐环节状态（波次/交接位/叉车段位与载货/卡车状态机），与 __logiState 同源，供探针定位出库瓶颈 */
window.__shipChain = function(){
  return { simMin: Math.round(S.simMin * 10) / 10, orderDone: Math.round(S.orderDone),
    ship: { active: SHIP.active, load: SHIP.loadCases, target: SHIP.targetCases, trips: SHIP.trips, nextWaveAt: SHIP.nextWaveAt },
    handover: LOGI.handover.map(function(h){ return h ? 1 : 0; }),
    forklifts: (typeof D !== "undefined" && D.forklifts ? D.forklifts.map(function(f){ return { role: f.role, seg: f.seg, wait: Math.round(f.wait * 10) / 10, carrying: !!(f.carried && f.carried.visible), x: Math.round(f.g.position.x), z: Math.round(f.g.position.z) }; }) : []),
    truck: (typeof D !== "undefined" && D.truck ? D.truck.rstate : null) };
};
window.__logiState = function(){
  return { stage: LOGI.stage, slots: SLOTS, handover: LOGI.handover,
           agvs: (typeof D !== "undefined" && D.agvs ? D.agvs.map(function(a){ return { role: a.role, phase: a.phase, state: a.state, task: a.task, text: a.taskText,
             pos: { x: Math.round(a.g.position.x * 10) / 10, z: Math.round(a.g.position.z * 10) / 10 }, rot: Math.round(a.g.rotation.y * 100) / 100,
             routeLen: a.route ? a.route.length : 0, nextWp: (a.route && a.route[0]) ? { x: a.route[0].x, z: a.route[0].z } : null,
             yieldT: Math.round((a.yieldT || 0) * 10) / 10, xferT: Math.round((a.xferT || 0) * 100) / 100 }; }) : []) };
};
function buildWarehouseDock(){
  var g = new THREE.Group(); scene.add(g);
  /* racks: 3 rows running along z */
  var upMat = new THREE.MeshStandardMaterial({ color:0x3f6fb5, roughness:0.55, metalness:0.35, transparent:true });
  var beamMat = new THREE.MeshStandardMaterial({ color:0xe07b26, roughness:0.6, metalness:0.1, transparent:true });
  D.rackMats.push(upMat, beamMat);
  D.rackUpMat = upMat; D.rackBeamMat = beamMat;   /* R20：扩容排货架复用同材质（遮挡淡化/外观与基础排一致） */
  CONFIG.layout.rackX.forEach(function(rx){
    for(var uz=-27; uz<=27; uz+=9){ var u1 = B(g, 0.35, 9, 0.35, upMat, rx-1.15, 0, uz); u1.castShadow=false; D.rackMeshes.push(u1); var u2 = B(g, 0.35, 9, 0.35, upMat, rx+1.15, 0, uz); u2.castShadow=false; D.rackMeshes.push(u2); }
    [0.35, 3.35, 6.35, 9].forEach(function(by){ var bm = B(g, 2.6, 0.32, 56, beamMat, rx, by, 0); bm.castShadow = false; D.rackMeshes.push(bm); });
  });
  /* upright hole pattern (instanced dark slots) + case sealing-tape strips (instanced, count follows cases) */
  var holeGeo = new THREE.BoxGeometry(0.04, 0.15, 0.2);
  var holes = new THREE.InstancedMesh(holeGeo, new THREE.MeshBasicMaterial({ color:0x24405f }), 336);
  var hd = new THREE.Object3D(); var hi = 0;
  CONFIG.layout.rackX.forEach(function(rx){ [-1.15, 1.15].forEach(function(ox){ for(var uz2=-27; uz2<=27; uz2+=9){ for(var hy=0; hy<8; hy++){
    hd.position.set(rx + ox + (ox < 0 ? -0.19 : 0.19), 0.9 + hy*0.98, uz2);
    hd.rotation.set(0, 0, 0); hd.updateMatrix(); if(hi < 336) holes.setMatrixAt(hi++, hd.matrix);
  } } }); });
  holes.count = hi; g.add(holes);
  /* stored cases (instanced, count grows with output) */
  var caseGeo = new THREE.BoxGeometry(2.1, 0.95, 3.6);
  D.whCases = new THREE.InstancedMesh(caseGeo, new THREE.MeshStandardMaterial({ roughness:0.9 }), 220);   /* R20：容量按扩容上限 165 位 + 余量预建，扩容不重建实例网格 */
  var dummy = new THREE.Object3D(); var ci = 0;
  var palette = [new THREE.Color(0xb08954), new THREE.Color(0xc7a06a), new THREE.Color(0x9c7c4c), new THREE.Color(0xa8b8a0)];
  CONFIG.layout.rackX.forEach(function(rx){ [0.55, 3.55, 6.55].forEach(function(by){ for(var cz=-24; cz<=24; cz+=4.4){
    dummy.position.set(rx, by+0.48, cz); dummy.rotation.set(0,0,0); dummy.updateMatrix();
    D.whCases.setMatrixAt(ci, dummy.matrix);
    D.whCases.setColorAt(ci, palette[ci % palette.length]);
    D.whCasePos.push([rx, by+0.48, cz]);   /* R2：箱位按生成顺序即入库先后，FIFO 窗口渲染读此表 */
    ci++;
  } }); });
  D.whCases.count = D.whTarget;
  g.add(D.whCases);
  var tapeGeo = new THREE.BoxGeometry(2.14, 0.05, 0.55);
  D.whTape = new THREE.InstancedMesh(tapeGeo, new THREE.MeshStandardMaterial({ color:0x8a6f4d, roughness:0.85 }), 220);   /* R20：同 whCases 容量口径 */
  var td2 = new THREE.Object3D(); var ti = 0;
  CONFIG.layout.rackX.forEach(function(rx){ [0.55, 3.55, 6.55].forEach(function(by){ for(var cz2=-24; cz2<=24; cz2+=4.4){
    td2.position.set(rx, by + 0.98, cz2); td2.rotation.set(0,0,0); td2.updateMatrix(); D.whTape.setMatrixAt(ti++, td2.matrix);
    D.whTapePos.push([rx, by + 0.98, cz2]);
  } }); });
  D.whTape.count = D.whTarget; g.add(D.whTape);
  initRackSlots();   /* R9：箱位表已生成，逐货位模型在此定版（种子库存 26 托，渲染首帧按 taken 集重排） */
  D.baseSlotCount = D.whCasePos.length;   /* R20：基础货位数（99）——重置时扩容排按此回滚、EXP 清零 */
  /* R20：临期/滞销标记（红色倒锥，悬在被标记托盘上方）——实例数随 rackDirty 重排，容量 = 扩容上限 */
  D.ageMarks = new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 0.85, 4), new THREE.MeshBasicMaterial({ color:0xe5322d }), 165);
  D.ageMarks.count = 0; D.ageMarks.frustumCulled = false; g.add(D.ageMarks);
  hitbox(g, 48, 11, 62, 100, 0, 0, { kind:"zone", id:"warehouse" });
  /* --- 扩容细化 · 分拣复核工位（R8 西移至 x=66：原 x=74 正压在 AGV 西车道上，现让道给托盘车）：复核台 + 扫码拱门 + 待分拣托盘 --- */
  B(g, 4.6, 0.95, 1.6, DARKSTEEL, 66, 0, 18);
  B(g, 0.2, 2.3, 0.2, DARK, 66, 0.95, 16.9).castShadow = false; B(g, 0.2, 2.3, 0.2, DARK, 66, 0.95, 19.1).castShadow = false;
  B(g, 0.35, 0.28, 2.4, DARK, 66, 3.25, 18).castShadow = false;
  B(g, 2.0, 0.14, 1.4, WOOD, 66, 0, 13.5).castShadow = false;
  B(g, 1.05, 0.68, 0.8, CARDB, 66, 0.14, 13.5);
  controlCabinet(g, 69.6, 0, 18, -Math.PI/2, 0x2fbf8f);
  /* --- 扩容细化 · 托盘缠绕膜机（R8 同步西移至 x=66，与复核工位组成包装下线簇，AGV 在其东侧 x=73.5 车道取货）：旋转底盘 + 立柱膜架 + 待缠托盘垛 --- */
  CY(g, 1.7, 1.7, 0.22, DARKSTEEL, 66, 0, -19, 22);
  B(g, 0.35, 3.4, 0.5, DARKSTEEL, 64.2, 0, -20.6);
  CY(g, 0.3, 0.3, 1.1, M(0xdfeef5,0.3,0), 64.2, 1.2, -20.3, 12);
  /* R32 假垛清除：此处原有一垛常驻的「待缠托盘 + 3 箱」静态货物——它正坐在码垛机
   * 单元内、与下线暂存位 0 号位同 z，看着像码好的货却不属任何账本、永不被 AGV 取走
   * （用户实拍的「码垛机旁还在堆积」之一）。已删货物本体，只留缠膜机设备件（转盘/
   * 立柱/膜卷）：自此码垛机旁每一垛可见货物都有账（PAL / LOGI.stage 同源）。 */
  /* ================= R9 下线暂存位（包装下线簇东侧、西车道西沿）：成品折箱在此码成托盘，
   * 入库 AGV 从车道侧叉走送货架。地面框：前 stageMarked 个黄框 = 下线暂存位、其余橙框 = 地面暂存区
   * （暂存位满后继续码到这里，再满则下线停推）；垛体登记 D.stageStacks，可见性与 LOGI.stage 同源。 */
  D.stageStacks = [];
  CONFIG.r9.stagePos.forEach(function(sp2, spi){
    var marked = spi < CONFIG.r9.stageMarked;
    var frameMat = new THREE.MeshBasicMaterial({ color: marked ? 0xf2b01e : 0xff8c1a, transparent: true, opacity: 0.85 });
    [[sp2[0]-1.05, sp2[1]-0.95, 2.3, 0.16],[sp2[0]-1.05, sp2[1]+0.79, 2.3, 0.16],[sp2[0]-1.05, sp2[1]-0.95, 0.16, 1.9],[sp2[0]+0.99, sp2[1]-0.95, 0.16, 1.9]].forEach(function(fr){
      var fm = new THREE.Mesh(new THREE.PlaneGeometry(fr[2], fr[3]), frameMat);
      fm.rotation.x = -Math.PI/2; fm.position.set(fr[0]+fr[2]/2, 0.04, fr[1]+fr[3]/2); g.add(fm);
    });
    var stack = new THREE.Group(); stack.position.set(sp2[0], 0, sp2[1]); scene.add(stack);
    B(stack, 1.7, 0.14, 1.7, WOOD, 0, 0, 0).castShadow = false;
    B(stack, 1.05, 0.68, 0.8, CARDB, -0.3, 0.14, -0.3); B(stack, 1.05, 0.68, 0.8, CARDB, 0.35, 0.14, 0.35); B(stack, 1.05, 0.68, 0.8, CARDB, 0, 0.82, 0);
    stack.visible = false;
    D.stageStacks.push({ g: stack, x: sp2[0], z: sp2[1] });
  });
  var stPlate = nameplateMesh("下线暂存位", "包装下线码托 · 无人车取货上架", 5.2);
  stPlate.position.set(70.2, 0, -33.2); stPlate.rotation.y = Math.PI; g.add(stPlate);
  /* ================= R33 隔离区（仓库北侧 · 质检实验室同北区）：召回隔离托的封存垛位——
   * 红框 + 红白警戒柱 + 铭牌；每垛位 quarPerPos 层垛体（托盘 + 箱垛），显隐与 RECALL.quar
   * 逐层同源（syncQuarVisual33）。位置在北横道以北净空带，AGV 沿巷道纵线北上直达。 */
  D.quarStacks = [];
  /* 地面红框 20 段合用一个 InstancedMesh（逐段一网格会 +20 次绘制、顶破待机 DrawCall
   * 护栏——实测 639→660；实例化后 +1，与货架胶带同口径） */
  var qFrameInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xd92c2c, transparent: true, opacity: 0.9 }), CONFIG.r33.quarPos.length * 4);
  var qDummy = new THREE.Object3D(), qfi = 0;
  CONFIG.r33.quarPos.forEach(function(qp){
    [[qp[0]-1.05, qp[1]-0.95, 2.3, 0.16],[qp[0]-1.05, qp[1]+0.79, 2.3, 0.16],[qp[0]-1.05, qp[1]-0.95, 0.16, 1.9],[qp[0]+0.99, qp[1]-0.95, 0.16, 1.9]].forEach(function(fr){
      qDummy.position.set(fr[0]+fr[2]/2, 0.04, fr[1]+fr[3]/2); qDummy.rotation.set(-Math.PI/2, 0, 0); qDummy.scale.set(fr[2], fr[3], 1); qDummy.updateMatrix();
      qFrameInst.setMatrixAt(qfi++, qDummy.matrix);
    });
  });
  qFrameInst.instanceMatrix.needsUpdate = true; qFrameInst.frustumCulled = false;
  g.add(qFrameInst);
  CONFIG.r33.quarPos.forEach(function(qp, qpi){
    var layers = [];
    for(var li33 = 0; li33 < CONFIG.r33.quarPerPos; li33++){
      var lg = new THREE.Group(); lg.position.set(qp[0], li33 * 1.62, qp[1]); scene.add(lg);
      B(lg, 1.7, 0.14, 1.7, WOOD, 0, 0, 0).castShadow = false;
      B(lg, 1.05, 0.68, 0.8, CARDB, -0.3, 0.14, -0.3); B(lg, 1.05, 0.68, 0.8, CARDB, 0.35, 0.14, 0.35); B(lg, 1.05, 0.68, 0.8, CARDB, 0, 0.82, 0);
      var band = B(lg, 1.76, 0.16, 1.76, M(0xd92c2c, 0.5, 0.1), 0, 0.2, 0); band.castShadow = false;   /* 红色隔离带：与普通垛一眼可分 */
      lg.visible = false;
      layers.push(lg);
    }
    D.quarStacks.push({ x: qp[0], z: qp[1], layers: layers });
  });
  var qPlate = nameplateMesh("隔离区 · 召回封存", "质检隔离垛位 · 非解除不得出库", 5.2);
  qPlate.position.set(104, 0, -41.5); qPlate.rotation.y = Math.PI; g.add(qPlate);
  /* dock platform + parked truck at bay 32 */
  B(g, 86, 1.1, 5.5, CONC, 38, 0, 35.8).castShadow = false;
  function makeTruck(color){
    var t = new THREE.Group();
    B(t, 3, 3.3, 11, M(0xe8ebee,0.5,0.2), 0, 1.25, 5.5);
    B(t, 3.06, 0.5, 11.06, M(color,0.5,0.3), 0, 4.35, 5.5).castShadow = false;
    B(t, 2.7, 2.1, 2.4, M(color,0.45,0.3), 0, 0.75, 12.4);
    var shield = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 0.12), M(0x1d2a33,0.15,0.4)); shield.position.set(0, 2.15, 13.62); t.add(shield);
    [[-1.45,2.5],[1.45,2.5],[-1.45,9],[1.45,9],[-1.45,12.6],[1.45,12.6]].forEach(function(wp){
      var wm = new THREE.Mesh(new THREE.CylinderGeometry(0.58,0.58,0.35,14), DARK);
      wm.rotation.z = Math.PI/2; wm.position.set(wp[0], 0.58, wp[1]); t.add(wm);
    });
    /* corrugated cargo sides, cab bumper / lights / mirrors, exhaust stack, rear door split */
    for(var cg=-4.6; cg<=4.6; cg+=1.15){
      B(t, 0.06, 3.0, 0.3, M(0xc9ced2,0.55,0.2), -1.53, 1.4, 5.5 + cg).castShadow = false;
      B(t, 0.06, 3.0, 0.3, M(0xc9ced2,0.55,0.2), 1.53, 1.4, 5.5 + cg).castShadow = false;
    }
    B(t, 2.75, 0.35, 0.25, DARK, 0, 0.55, 13.65).castShadow = false;
    [-1.05, 1.05].forEach(function(lx){
      var hl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.06), new THREE.MeshStandardMaterial({ color:0xfff3b0, emissive:0xffe98a, emissiveIntensity:0.8 }));
      hl.position.set(lx, 1.05, 13.63); t.add(hl);
      B(t, 0.08, 0.3, 0.35, DARK, lx*1.35, 2.3, 13.3).castShadow = false;
    });
    CY(t, 0.09, 0.09, 2.4, DARKSTEEL, -1.5, 2.6, 11.2, 8);
    B(t, 0.05, 3.1, 0.08, DARK, 0, 1.3, -0.55).castShadow = false;
    return t;
  }
  var parked = makeTruck(0x2b6cb0); parked.position.set(38, 0, 39.4); scene.add(parked);
  var parked2 = makeTruck(0x3f6fb5); parked2.position.set(68, 0, 39.4); scene.add(parked2);   // 扩容：第三个月台位也常驻一台待装车
  /* 伸缩装车带：从 52 号门洞向车厢方向伸出的辊道带（装车时伸入车厢） */
  var beltOut = B(g, 1.4, 0.35, 7.5, DARKSTEEL, 68, 1.15, 44.5); beltOut.rotation.x = 0.06;
  for(var br=0; br<6; br++) CY(g, 0.07, 0.07, 1.3, STEEL, 68, 1.42, 41.4 + br*1.25, 8).rotation.z = Math.PI/2;
  D.truck = { g: makeTruck(0xc2410c), bayX: 8, state:"waiting", t: 0, rstate:"waiting", rt: 0 };
  D.truck.g.position.set(8, 0, 39.4); scene.add(D.truck.g);
  /* R2 卡车装载可视：车厢内 8 个箱位按 SHIP.loadCases/targetCases 比例渐次出现，离场时随车走、空车进场时清空 */
  /* R28：8 个装载箱改单个 InstancedMesh——显隐是严格前缀式（先显第 1..n 个），
   * count = 应显数与逐件 visible 逐位等价；位姿与旧逐件网格同位同序（B 口径 y=底边）。 */
  D.truck.loadMeshes = null;
  D.truck.loadInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.05, 0.68, 0.8), CARDB, CONFIG.r28.truckLoadInstances);
  D.truck.loadInst.castShadow = false; D.truck.loadInst.receiveShadow = true; D.truck.loadInst.frustumCulled = false;
  var ld28 = new THREE.Object3D();
  for(var lbx=0; lbx<CONFIG.r28.truckLoadInstances; lbx++){
    ld28.position.set(lbx<4 ? -0.55 : 0.55, 1.35 + 0.34, 1.1 + (lbx%4)*1.15);
    ld28.rotation.set(0, 0, 0); ld28.scale.set(1, 1, 1); ld28.updateMatrix();
    D.truck.loadInst.setMatrixAt(lbx, ld28.matrix);
  }
  D.truck.loadInst.count = 0;
  D.truck.g.add(D.truck.loadInst);
  hitbox(g, 86, 7, 10, 38, 0, 37, { kind:"zone", id:"dock" });
  /* ================= R8 交接位（月台内侧 z=handoverZ）：AGV 从北侧放托盘、叉车从南侧（台面）取托盘 =====
   * 3 个垛位地面黄框 + 托盘垛（垛体登记 D.handoverStacks 供 AGV 放货/叉车取货切换可见性，并进 R7
   * 合并排除集）；叉车台面车道边线（台面顶 y=dockForkliftY 上贴黄线，车道中心 dockLaneZ）。 */
  D.handoverStacks = [];
  CONFIG.r8.handoverSlots.forEach(function(sx){
    var hz = CONFIG.r8.handoverZ;
    [[sx-1.7,hz-1.35,3.7,0.18],[sx-1.7,hz+1.17,3.7,0.18],[sx-1.7,hz-1.35,0.18,2.7],[sx+1.52,hz-1.35,0.18,2.7]].forEach(function(fr){
      var fm = new THREE.Mesh(new THREE.PlaneGeometry(fr[2], fr[3]), new THREE.MeshBasicMaterial({ color:0xf2b01e, transparent:true, opacity:0.85 }));
      fm.rotation.x = -Math.PI/2; fm.position.set(fr[0]+fr[2]/2, 0.04, fr[1]+fr[3]/2); g.add(fm);
    });
    var stack = new THREE.Group(); stack.position.set(sx, 0, hz); scene.add(stack);
    B(stack, 1.7, 0.14, 1.7, WOOD, 0, 0, 0).castShadow = false;
    B(stack, 1.05, 0.68, 0.8, CARDB, -0.3, 0.14, -0.3); B(stack, 1.05, 0.68, 0.8, CARDB, 0.35, 0.14, 0.35); B(stack, 1.05, 0.68, 0.8, CARDB, 0, 0.82, 0);
    stack.visible = false;
    D.handoverStacks.push({ g:stack, slotX:sx });
  });
  var hoPlate = nameplateMesh("AGV ⇄ 叉车交接位", "室内 AGV 放货 · 室外叉车取货", 5.2);
  hoPlate.position.set(59.6, 0, CONFIG.r8.handoverZ); hoPlate.rotation.y = Math.PI/2; g.add(hoPlate);
  [34.3, 37.3].forEach(function(lz2){
    var lm = new THREE.Mesh(new THREE.PlaneGeometry(78, 0.22), new THREE.MeshBasicMaterial({ color:0xf2b01e, transparent:true, opacity:0.7 }));
    lm.rotation.x = -Math.PI/2; lm.position.set(41, CONFIG.r8.dockForkliftY + 0.02, lz2); g.add(lm);
  });
  /* ================= R8 叉车（全部室外：退出室内，只在月台台面 + 东侧外场活动） =================
   * fl1 装车叉车：台面车道（y=dockForkliftY）交接位取货 → 波次卡车车厢装货，无波次回东端待命位；
   * fl2 外场叉车：东侧外场待命/短驳（台面东端 ↔ 外场暂存），无波次在待命位停齐。旧路线（fl1 绕货架
   * 矩形 z=±29 蹭货架梁端、fl2 沿 z=33.5 穿月台台体）已废除，净距核算见交接文档 R8 节。 */
  var R8C = CONFIG.r8, DL = R8C.dockLaneZ;
  var fl1 = makeForklift();
  fl1.role = "dock"; fl1.homeIdx = 0; fl1.speed = CONFIG.r19.dockForkSpeed; fl1.baseY = R8C.dockForkliftY;   /* R18：装车叉车提速至 10（仿真时钟口径）——出库链天花板 = 交接位↔卡车约 142 单位/趟，10 u/仿真秒时单趟 ≈17.6 仿真秒 ≈ 3.4 托/分钟，方能覆盖 2 倍速产量 3.18 托/分钟（见 [M1] R18 节）。R19：再提至 CONFIG.r19.dockForkSpeed=11.5，单趟 ≈15.5 仿真秒 ≈ 3.9 托/分钟 */
  /* R18 动态直达路线（替代 R8 固定巡游环线）：R8 的环线每趟约 230 单位、逐个探三个交接位，
   * 实测整条出库链只有 0.3–0.5 托/仿真分钟，货架被产量填满后暂存随之钉死（R18 诊断）。
   * 改为：待命点（wps[0]）到达时按交接位实存选目标，重写 wps 为「待命→目标交接位→卡车→待命」
   * 直达路线（重写逻辑在 updateDockForklifts 的 wait 到达回调）；无货则 wps 收缩为待命点自身、原地待命。 */
  fl1.wps = [ {x:79,z:DL,act:"wait"} ];
  fl1.seg = 0;
  fl1.g.position.set(79, R8C.dockForkliftY, DL);
  var fl2 = makeForklift();
  fl2.role = "yard"; fl2.homeIdx = 0; fl2.speed = R8C.forkliftSpeed + 0.8; fl2.baseY = 0;
  fl2.wps = [
    {x:92,z:42,act:"wait"},
    {x:84,z:36,act:"pick"},{x:84,z:46},{x:100,z:46,act:"pick"},{x:100,z:42}
  ];
  fl2.g.position.set(92, 0, 42); fl2.seg = 1;
  D.forklifts.push(fl1, fl2);
}

