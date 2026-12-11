"use strict";
/* ================================================================
   [M2] V5 · 人员与物流动线 buildPeopleLogistics
   地面：北墙内人行通道（绿带）+ 2 处斑马线 + AGV 专用车道标线。
   工人：简约低模（安全帽 + 反光背心），固定巡检路线、巡检点停顿并转身看设备；
   R8 起室内车辆只有无人托盘车队（D.agvs，本函数建）：环线 x=73.5/79.5、z=-26/31.4，
   与叉车（月台台面/外场，buildWarehouseDock）分区行驶、只在交接位交接托盘。
   工人/车辆均为视觉动线，不参与产能计算。
   ================================================================ */
function makeWorker(vestColor, hatColor, ppe){
  var g = new THREE.Group();
  var body = new THREE.Group(); g.add(body);
  function limb(parent, w, h, d, mat, x, y, z){
    var grp = new THREE.Group(); grp.position.set(x, y, z); parent.add(grp);
    B(grp, w, h, d, mat, 0, -h, 0); // 盒体挂在枢轴下方（B 的 y 为底边），rotation.x 即摆动
    return grp;
  }
  /* R43：躯干/手臂/腿改独立材质实例（不走 M 缓存）——动态换装要逐人改色，共享缓存材质会串色；
   * 头套双份（安全盔组 hatGrp / 发网+口罩组 netGrp），ppe.dynamic 的巡逻人员按所在区切换显隐。 */
  var vestMat = new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.7, metalness: 0 });
  var legMat = new THREE.MeshStandardMaterial({ color: (ppe && ppe.suit) ? vestColor : 0x2e3a42, roughness: 0.85, metalness: 0 });
  var legL = limb(body, 0.17, 0.8, 0.2, legMat, -0.12, 0.82, 0);
  var legR = limb(body, 0.17, 0.8, 0.2, legMat, 0.12, 0.82, 0);
  B(body, 0.54, 0.62, 0.3, vestMat, 0, 0.82, 0);              // 反光背心躯干
  B(body, 0.56, 0.09, 0.32, M(0xd8dee2, 0.4, 0.4), 0, 1.12, 0).castShadow = false; // 银色反光条
  var armL = limb(body, 0.13, 0.6, 0.15, vestMat, -0.36, 1.4, 0);
  var armR = limb(body, 0.13, 0.6, 0.15, vestMat, 0.36, 1.4, 0);
  var head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), M(0xe8b98d, 0.65, 0));
  head.position.set(0, 1.62, 0); head.castShadow = true; body.add(head);
  var hatGrp = new THREE.Group(); body.add(hatGrp);
  var hatTop = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 8, 0, Math.PI*2, 0, Math.PI/2), M(hatColor, 0.5, 0.1));
  hatTop.position.set(0, 1.7, 0); hatGrp.add(hatTop);
  CY(hatGrp, 0.24, 0.24, 0.045, M(hatColor, 0.5, 0.1), 0, 1.68, 0, 14).castShadow = false; // 帽檐
  var netGrp = null, maskMesh = null;
  if(ppe && (ppe.hairnet || ppe.dynamic)){   /* R43 分区 PPE：发网帽（贴合扁帽替代安全盔）+ 口罩（清洁区） */
    netGrp = new THREE.Group(); body.add(netGrp);
    CY(netGrp, 0.185, 0.198, 0.13, M(ppe.hairnet || CONFIG.r43.ppe.hairnet, 0.75, 0), 0, 1.70, 0, 14).castShadow = false;
    maskMesh = B(netGrp, 0.21, 0.12, 0.05, M(0xeef4f6, 0.6, 0), 0, 1.55, 0.15); maskMesh.castShadow = false;
    maskMesh.visible = !!ppe.mask;
    netGrp.visible = !!ppe.hairnet;
    hatGrp.visible = !ppe.hairnet;
  }
  scene.add(g);
  return { g:g, body:body, legL:legL, legR:legR, armL:armL, armR:armR, seg:1, wait:0, phase:Math.random()*6, speed:2.3, wps:[], pauseAt:{}, lookYaw:{}, ppe: ppe || null,
           mats: { vest: vestMat, leg: legMat }, hatGrp: hatGrp, netGrp: netGrp, maskMesh: maskMesh, zone: null };
}
function buildPeopleLogistics(){
  var g = new THREE.Group(); scene.add(g); D.staticGroups.push({ root:g, label:"地面导向" });   /* R5：本组只有地面导向标记（工人/AGV 另挂 scene，不在此组），登记待合并 */
  /* --- 地面导向：人行通道绿带（北墙内侧）+ 斑马线 ×2 + AGV 通道虚线 --- */
  var walkMat = new THREE.MeshBasicMaterial({ color:0x2fbf8f, transparent:true, opacity:0.28 });
  var walk = new THREE.Mesh(new THREE.PlaneGeometry(190, 2.2), walkMat);
  walk.rotation.x = -Math.PI/2; walk.position.set(0, 0.03, -42);   // 间距放大轮：通道北移到无菌罐排（z=-30）以北，罐与通道之间留整幅空地 g.add(walk);
  [-43.15, -40.85].forEach(function(ez){
    var edge = new THREE.Mesh(new THREE.PlaneGeometry(190, 0.16), new THREE.MeshBasicMaterial({ color:0xf5f2e8, transparent:true, opacity:0.75 }));
    edge.rotation.x = -Math.PI/2; edge.position.set(0, 0.035, ez); g.add(edge);
  });
  [-10.5, 30].forEach(function(zx){ /* 斑马线：从人行通道横穿到产线侧 */
    for(var zs=0; zs<6; zs++){
      var stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.55), new THREE.MeshBasicMaterial({ color:0xffffff, transparent:true, opacity:0.8 }));
      stripe.rotation.x = -Math.PI/2; stripe.position.set(zx, 0.03, -39.6 + zs*1.75); g.add(stripe);
    }
  });
  /* --- R8 AGV 专用车道标线（黄虚线中心线 + 交接段黄黑边线）：矩形环线 x=73.5/79.5、z=-26/31.4 ---
   * 旧虚线（x=68/78）已废除：x=68 西道横穿中线输送带东端（带面至 x=71）正是旧 AGV 撞设备的一段。 */
  var agvLineMat = new THREE.MeshBasicMaterial({ color:0xf2b01e, transparent:true, opacity:0.65 });
  function agvDash(x, z, alongZ){
    var dash = new THREE.Mesh(new THREE.PlaneGeometry(alongZ ? 0.22 : 1.7, alongZ ? 1.7 : 0.22), agvLineMat);
    dash.rotation.x = -Math.PI/2; dash.position.set(x, 0.03, z); g.add(dash);
  }
  for(var az=-24; az<=30; az+=3.2){ agvDash(73.5, az, true); agvDash(79.5, az, true); }        /* 南北双车道 */
  for(var ax=74; ax<=79; ax+=3.2){ agvDash(ax, -26, false); }                                  /* 北横道 */
  for(var ax2=65; ax2<=79; ax2+=3.2){ agvDash(ax2, CONFIG.r8.handoverZ, false); }              /* 交接横道（西延至 64 垛位） */
  for(var sx2=68; sx2<=72; sx2+=2){ agvDash(sx2, -19, false); }                                /* 缠膜取货支线虚线 */
  /* R9 取货车道标线：北横道 z=-31 东延至 C 巷 + 交接横道东延 + B/C 巷道内侧车道（x=95.5 / 111.5） */
  for(var ax3=70; ax3<=111; ax3+=3.2){ agvDash(ax3, CONFIG.r9.northZ, false); }
  for(var ax4=80; ax4<=111; ax4+=3.2){ agvDash(ax4, CONFIG.r8.handoverZ, false); }
  for(var az2=-24; az2<=24; az2+=3.2){ agvDash(95.5, az2, true); agvDash(111.5, az2, true); }
  [29.9, 32.9].forEach(function(ez){ /* 交接段双侧黄黑警戒边线（分段交替色） */
    for(var bx=62; bx<81; bx+=1.9){
      var segm = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.3), new THREE.MeshBasicMaterial({ color: ((bx/1.9)|0) % 2 ? 0x23272b : 0xf2b01e, transparent:true, opacity:0.85 }));
      segm.rotation.x = -Math.PI/2; segm.position.set(bx+0.95, 0.035, ez); g.add(segm);
    }
  });
  /* --- 工人 ×3：巡检路线（含停顿点与「看设备」朝向） --- */
  var w1 = makeWorker(CONFIG.r43.ppe.clean.vest, 0xf5f2e8, { hairnet: CONFIG.r43.ppe.hairnet, mask: true, suit: true, dynamic: true }); // R43 分区 PPE：跨区巡逻——__ppeTick43 按当前所在区即时换装（清洁=连体+发网+口罩 / 准清洁=白工装+发网 / 一般=蓝工装+盔）
  w1.wps = [ {x:-52,z:-25}, {x:-16,z:-9}, {x:2,z:-16}, {x:8,z:-21}, {x:42,z:-21}, {x:58,z:-16}, {x:30,z:-6}, {x:-24,z:-22} ];   /* 罐排南侧沿 z=-21 外缘走（罐排 z=-30±4.8，南缘 -25.2，路线在其南 4+），避开罐体 */
  w1.pauseAt = { 0:2.6, 1:2.2, 3:2.4, 4:2.0, 5:2.2 }; w1.lookYaw = { 0:Math.PI, 1:Math.PI, 3:Math.PI, 4:Math.PI, 5:0.6 };
  w1.g.position.set(-52, 0, -25); w1.speed = 2.4;
  var w2 = makeWorker(0x3f6fb5, 0xf2b01e, { dynamic: true }); // R43 分区 PPE：蓝工装 + 安全盔（一般区）——仓库货架巷道巡检（x=92 巷道，避开叉车矩形路线）
  w2.wps = [ {x:92,z:-22}, {x:92,z:22} ];
  w2.pauseAt = { 0:3.0, 1:3.0 }; w2.lookYaw = { 0:-Math.PI/2, 1:Math.PI/2 };
  w2.g.position.set(92, 0, -22); w2.speed = 2.0;
  var w3 = makeWorker(0x3f6fb5, 0xf2b01e, { dynamic: true }); // R43 分区 PPE：蓝工装 + 黄盔（一般区，入准清洁段由 __ppeTick43 换白工装+发网）——北侧人行通道往返（公用工程巡检）
  w3.wps = [ {x:-66,z:-42}, {x:-29,z:-42}, {x:4,z:-42}, {x:60,z:-42} ];
  w3.pauseAt = { 0:1.6, 1:2.4, 2:2.4, 3:1.6 }; w3.lookYaw = { 0:Math.PI, 1:Math.PI, 2:Math.PI, 3:Math.PI };
  w3.g.position.set(-66, 0, -42); w3.speed = 2.6;
  D.workers.push(w1, w2, w3);
  /* --- R8 无人驾驶托盘车队（室内唯一车辆；旧 AGV 小车并入本车队，不再有第二套车同道对穿） ---
   * 车体：低矮潜入式托盘车——双货叉板 + 托盘载荷、前激光雷达旋转圆盘 + 后立柱状态灯塔（绿行/黄让/灰停）、
   * 前防撞扫描扇面、橙色防撞裙边。两台同环同向行驶（环线：西道 x=73.5 南下 → 交接横道 z=31.4 东行 →
   * 东道 x=79.5 北上 → 北横道 z=-26 西行），靠跟驰状态机防追尾（见 updatePalletAgvs）。
   * 分工：inbound 车 = 缠膜下线点取成品托盘 → 货架巷道口放货入库；outbound 车 = 货架巷道口取出库托盘
   * → 交接位放货（垛位轮换 70→64→76）。停点动作按角色在到达处理里判定，不靠盲目翻转。 */
  D.agvs = [];
  function makePalletAgv(role){
    var ag = new THREE.Group(); scene.add(ag);
    var bodyMat = M(0x2e7d6b, 0.5, 0.3);
    B(ag, 1.5, 0.5, 2.9, bodyMat, 0, 0.16, -0.25);                                   // 低矮车身（尾部配重段）
    B(ag, 1.54, 0.13, 2.94, ORANGE, 0, 0.03, -0.25).castShadow = false;               // 防撞裙边（橙）
    B(ag, 0.28, 0.07, 2.3, DARKSTEEL, -0.45, 0.05, 0.55).castShadow = false;          // 双货叉板（潜入托盘）
    B(ag, 0.28, 0.07, 2.3, DARKSTEEL, 0.45, 0.05, 0.55).castShadow = false;
    var scan = new THREE.Mesh(new THREE.CircleGeometry(0.85, 14, -0.5, 1.0), new THREE.MeshBasicMaterial({ color:0xff8c1a, transparent:true, opacity:0.30, side:THREE.DoubleSide }));
    scan.rotation.x = -Math.PI/2; scan.position.set(0, 0.06, 1.95); ag.add(scan);     // 前向安全扫描扇面
    var lidar = new THREE.Group(); lidar.position.set(0, 0.66, -1.15); ag.add(lidar); // 车尾立柱激光雷达（旋转圆盘 + 标记块）
    CY(lidar, 0.05, 0.05, 0.3, DARK, 0, -0.3, 0, 8).castShadow = false;
    CY(lidar, 0.17, 0.17, 0.16, DARK, 0, 0, 0, 14);
    B(lidar, 0.1, 0.1, 0.1, ORANGE, 0.14, 0.03, 0).castShadow = false;
    var lampMat = new THREE.MeshStandardMaterial({ color:0x2c3430, emissive:0x8b9a92, emissiveIntensity:0.5, roughness:0.4 });
    var lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.22, 10), lampMat);
    lamp.position.set(0.55, 0.95, -1.3); ag.add(lamp);                                // 状态灯塔（材质逐车独立，updatePalletAgvs 驱动）
    CY(ag, 0.04, 0.04, 0.35, DARK, 0.55, 0.6, -1.3, 8).castShadow = false;
    [[-0.72,0.95],[0.72,0.95],[-0.72,-1.25],[0.72,-1.25]].forEach(function(wp){
      var wm = new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.3,0.16,12), DARK);
      wm.rotation.z = Math.PI/2; wm.position.set(wp[0], 0.3, wp[1]); ag.add(wm);
    });
    var load = new THREE.Group(); load.position.set(0, 0.14, 0.55); ag.add(load);     // 托盘载荷（叉板托举位）
    B(load, 1.7, 0.14, 1.7, WOOD, 0, 0, 0).castShadow = false;
    B(load, 1.05, 0.68, 0.8, CARDB, -0.3, 0.14, -0.3); B(load, 1.05, 0.68, 0.8, CARDB, 0.35, 0.14, 0.35); B(load, 1.05, 0.68, 0.8, CARDB, 0, 0.82, 0);
    load.visible = false;
    var v = { g:ag, lidar:lidar, lampMat:lampMat, load:load, role:role, seg:0, wait:0, speed:CONFIG.r9.agvSpeed,
              state:"home", homeIdx:0, baseY:0, wps:[{x:73.5,z:-26}],
              /* R9 任务制字段：phase 任务状态机 / route 动态路点列 / task 当前任务 / carry 在车托盘 /
               * xferT 转移计时与起讫点（托盘在车↔货位间可见移动）/ taskText 物流播报文案（与动作同源） */
              phase:"home", route:[], task:null, carry:null, xferT:0, xferFrom:null, xferTo:null, taskText:"空闲 · 待命位待机" };
    D.agvs.push(v);
    return v;
  }
  var agvA = makePalletAgv("inbound");  agvA.g.position.set(73.5, 0, -26); agvA.wps = [{x:73.5, z:-26}]; agvA.homeIdx = 0;
  var agvB = makePalletAgv("outbound"); agvB.g.position.set(124, 0, 31.4); agvB.wps = [{x:124, z:31.4}]; agvB.homeIdx = 0;   /* R19 死锁修复：原待命位 (79.5,-26) 正压在 A 巷取货车道上——出库 1 号停着待命时，南下取货的车被它堵在巷道里跟驰让行永不解开（2× 长跑实测 yieldT 积累 >1000 仿真秒）；迁至南横道东延尽头 (124, 31.4) 口袋位（与入库 2 号 (119,-31) 同法：所有路线端点以西/以北，此位不挡任何路点路径） */
  /* R17 同轮紧急插入（用户真机反馈「码垛机旁边还在堆积货物」）：分段埋点实测定案——码垛机出托
   * 间隔 8.2 秒/托，而入库交付间隔 14.0 秒/托（原两台车忙碌率 100%/97% 已饱和，单车往返 ≈28 秒），
   * 入库运力只有出托需求的约 59%：下线暂存位被钉死在 6/6、码垛位满托等取。源头是入库 AGV 往返
   * 节拍、不是码垛机（进料带峰值 0、成层台 ≤5 有界）。对症：入库车增至 2 台（本车 = 入库 2 号，
   * 待命位在仓库东北角 (119,-31)——北横道东延尽头，不在任何既有路点路径上、不挡道），与入库
   * 1 号分工（派单预订制天然分单：各取一托未预订暂存托 + 各订一货位）；出库车与互援口径不变。
   * 会车靠边让行已按车队优先级泛化（见 updatePalletAgvs），本车进 __navStats 与避让状态机
   * （agvBlockedAhead / sampleNavStats 均遍历 D.agvs，无需另注册）。 */
  var agvC = makePalletAgv("inbound"); agvC.g.position.set(119, 0, -31); agvC.wps = [{x:119, z:-31}]; agvC.homeIdx = 0;
  /* R18：出库车增至 2 台（本车 = 出库 2 号，待命位 (88,-26)——A 巷北侧口袋位，不在任何车道线上）。
   * 理由：R18 诊断实测出库链（出库 AGV 往返 + 月台叉车 + 卡车周转）只有 0.3–0.45 托/仿真分钟，
   * 而 1 倍速产量就是 1.59 托/分钟——货架迟早被填满、暂存随之钉死，与倍速补偿无关。
   * 车队至此入 2 + 出 2 共 4 台，分工与互援规则不变（见 [M1] R18 节）。 */
  var agvD = makePalletAgv("outbound"); agvD.g.position.set(88, 0, -26); agvD.wps = [{x:88, z:-26}]; agvD.homeIdx = 0;
  D.agv = agvA;   /* 兼容旧引用（合并排除/调试）：指向车队首车，车队本体以 D.agvs 为准 */
  /* R9 转移托盘（叉取/放货时在车与货位/暂存位/交接位之间可见移动的那一托，全场共用一个，
   * 两台车同时到转移点时后到者排队等它空出来——见 agvStartXfer）+ 出库目标货位高亮框 */
  var xf = new THREE.Group(); scene.add(xf);
  B(xf, 1.7, 0.14, 1.7, WOOD, 0, 0, 0).castShadow = false;
  B(xf, 1.05, 0.68, 0.8, CARDB, -0.3, 0.14, -0.3); B(xf, 1.05, 0.68, 0.8, CARDB, 0.35, 0.14, 0.35); B(xf, 1.05, 0.68, 0.8, CARDB, 0, 0.82, 0);
  xf.visible = false; D.xferPallet = xf; D.xferOwner = null;
  var hi9 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.3, 4.0), new THREE.MeshBasicMaterial({ color:0xff8c1a, wireframe:true, transparent:true, opacity:0.9 }));
  hi9.visible = false; scene.add(hi9); D.slotHi = hi9;
}
function updateWorker(w, dt){
  if(w.wait > 0){
    w.wait -= dt;
    w.legL.rotation.x *= 0.8; w.legR.rotation.x *= 0.8; w.armL.rotation.x *= 0.8; w.armR.rotation.x *= 0.8;
    var ly = w.lookYaw[w.segPrev];
    if(ly !== undefined){
      var dl = ((ly - w.g.rotation.y + Math.PI*3) % (Math.PI*2)) - Math.PI;
      w.g.rotation.y += dl * Math.min(1, dt*5);
    }
    return;
  }
  var target = w.wps[w.seg];
  var dx = target.x - w.g.position.x, dz = target.z - w.g.position.z;
  var dist = Math.hypot(dx, dz);
  if(dist < 0.35){
    w.segPrev = w.seg;
    if(w.pauseAt[w.seg]) w.wait = w.pauseAt[w.seg];
    w.seg = (w.seg+1) % w.wps.length;
    return;
  }
  var targetRot = Math.atan2(dx, dz);
  var d = ((targetRot - w.g.rotation.y + Math.PI*3) % (Math.PI*2)) - Math.PI;
  w.g.rotation.y += d * Math.min(1, dt*5);
  var sp = w.speed * (Math.abs(d) < 0.5 ? 1 : 0.3);
  w.g.position.x += Math.sin(w.g.rotation.y) * sp * dt;
  w.g.position.z += Math.cos(w.g.rotation.y) * sp * dt;
  w.phase += dt * 8.5;
  var sw = Math.sin(w.phase);
  w.legL.rotation.x = sw * 0.55; w.legR.rotation.x = -sw * 0.55;
  w.armL.rotation.x = -sw * 0.38; w.armR.rotation.x = sw * 0.38;
  w.body.position.y = Math.abs(Math.cos(w.phase)) * 0.045;
}
/* ================================================================
   [M2] R11 · 人员任务化（CREW：维修工 / CIP 班组 ×2 / 质检员）
   三个岗位由 makeWorker 既有机制建（安全帽 + 背心 + 四肢摆动），平时在岗位待命，
   由事件监视器（updateCrew）派活，不再只有巡检工人自顾自走：
   - 维修工（红背心 + 工具箱）：任一工位/产线 faultLeft>0 → 沿通道赶赴故障点，蹲姿 +
     工具臂作业；作业与内核 faultLeft 倒计时同源——故障计时结束（自然修好或信息卡
     抢修清零）他才收工，人回岗位那一刻任务才算完（中途故障消失就地转身回程）。
   - CIP 班组（蓝背心 + 软管卷）：杀菌 cipLeft>0 期间到 CIP 站泵阀作业位就位
     （站位 + 持管/转阀姿势），cipLeft 清零离场回岗位。
   - 质检员（白背心 + 样品瓶）：stepQC 每次抽检（QC.samples 递增为唯一事件源，与
     良品率联动同一 roll，绝不另掷随机）→ 从质检室出门、走东侧纵脊到无菌罐取样口
     取样停留 qcSampleSec，携样返回，进门任务完；忙碌时错过的一次不补队。
   路线只走既有通道：北人行通道 z=-42、罐间间隙 x=-14/-30、罐南通道 z=-24.5、
   东侧纵脊 x=76（产线东端 x=71 之外）+ 线间横通道、CIP 站平台、实验室门洞。
   任务人员与设备的全程最小净距由 updateNavStats 按 PERSON_OBSTACLES 逐帧采样，
   写 __navStats.personMinEquip（抽查口径，与车辆四值同行显示）。
   状态机（每人）：idle（岗位）→ go（沿 path 逐点走）→ work（站位作业；维修/CIP
   由条件清零结束、质检由计时结束）→ back（沿 path 反向回岗位）→ idle。
   ================================================================ */
var PERSON_OBSTACLES = [
  [-13,-41,71,-39], [-13,-1,71,1], [-13,39,71,41],                       /* 三线输送带（薄带，宽约 2） */
  [-1,-45,9,-35], [-1,-5,9,5], [-1,35,9,45],                             /* 三线灌装一体机（x≈4 转盘） */
  [-62.8,-34.8,-53.2,-25.2], [-43.8,-34.8,-34.2,-25.2], [-24.8,-34.8,-15.2,-25.2], [-5.8,-34.8,3.8,-25.2], [13.2,-34.8,22.8,-25.2], /* 无菌罐 5 罐逐罐（r4.8，罐距 19 留间隙） */
  [-61,-21,-55,-15], [-37,-21,-31,-15], [-17,-21,-11,-15], [-37,15,-31,21], [-61,15,-55,21], [-49,27,-43,33],  /* 调配罐群 6 罐（r≈3） */
  [-28,-16,-22,-12],                                                    /* UHT 柜机 */
  [-9,5,-3,11], [-57,5,-51,11], [-35,19,-29,25], [17,5,23,11],          /* 杀菌机组 / 预热 / 均质 / 冷却 */
  [-93,-7,-79,7],                                                       /* 原料罐区 */
  [82.7,-28,85.3,28], [98.7,-28,101.3,28], [114.7,-28,117.3,28],        /* 货架三排（与 AGV 口径同源） */
  [64.3,-20.7,67.7,-17.3], [63.7,17.2,68.3,18.8],                       /* 缠绕膜机 / 分拣复核工位 */
  [63.4,-22.6,69.8,-10.0],                                              /* R14 码垛机单元（人员任务路线不进入此区，与 AGV 口径同源） */
  [-39,-57,-19,-53.2],                                                  /* CIP 站罐区（罐 r1.85 @ z=-55） */
  [-37.75,-50.1,-36.25,-48.9], [-29.75,-50.1,-28.25,-48.9], [-21.75,-50.1,-20.25,-48.9]  /* CIP 泵组三台（作业位在其间/南侧） */
];
function crewInit(c){
  c.mode = "idle"; c.path = []; c.pathI = 0; c.pathGo = []; c.workT = 0; c.workDur = null; c.target = null; c.faceYaw = 0; c.waiting = false;   /* R12：等待备件状态（维修工专用） */
}
function buildCrew(){
  var maint = makeWorker(0xc22e2e, 0xf5f2e8);   /* 红背心白盔：维修工，岗位在北人行通道东段 */
  maint.homePos = { x:52, z:-42 }; maint.g.position.set(52, 0, -42);
  maint.speed = CONFIG.r11.maintSpeed; maint.workPose = "crouch"; maint.propOn = "always";
  var tb = B(maint.body, 0.36, 0.24, 0.18, M(0xb91c1c, 0.5, 0.2), -0.48, 0.62, 0); tb.castShadow = false;
  maint.prop = tb;
  crewInit(maint);
  var cipHomes = [{x:-40.5,z:-46.6},{x:-36.5,z:-46.6}], cipStands = [{x:-33,z:-51.2},{x:-25,z:-51.2}];
  var cips = cipHomes.map(function(h, i){
    var c = makeWorker(0xf5f2e8, 0xf2b01e, { hairnet: CONFIG.r43.ppe.hairnet });   /* R43 分区 PPE：白工装 + 发网（准清洁区，岗位固定不跨区、不走动态换装）——CIP 班组，岗位在 CIP 站控制柜旁 */
    c.homePos = h; c.g.position.set(h.x, 0, h.z);
    c.speed = CONFIG.r11.crewSpeed; c.workPose = "valve"; c.propOn = "task"; c.standPos = cipStands[i];
    var hose = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 18), M(0x37424e, 0.8, 0));
    hose.position.set(0, 1.05, 0.22); hose.castShadow = false; hose.visible = false; c.body.add(hose);
    c.prop = hose;
    crewInit(c);
    return c;
  });
  var qc = makeWorker(0xf5f2e8, 0x2fbf8f, { hairnet: CONFIG.r43.ppe.hairnet, mask: true, suit: true });   /* R43 分区 PPE：白服 + 发网 + 口罩（进无菌罐取样口 = 清洁侧）——质检员，岗位在质检实验室内 */
  qc.homePos = { x:38, z:-50 }; qc.g.position.set(38, 0, -50);
  qc.speed = CONFIG.r11.crewSpeed + 0.6; qc.workPose = "sample"; qc.propOn = "back"; qc.lastSample = 0;
  qc.routeGo = [{x:41,z:-46.3},{x:41,z:-44},{x:76,z:-44},{x:76,z:-24},{x:-9,z:-24}];   /* 出门 → 东纵脊 → 罐南通道 → 无菌罐取样口 */
  var bottle = CY(qc.body, 0.05, 0.06, 0.3, M(0xd97706, 0.35, 0), 0.42, 0.75, 0.1, 8); bottle.castShadow = false; bottle.visible = false;
  qc.prop = bottle;
  crewInit(qc);
  D.crew = { maint: maint, cip: cips, qc: qc };
}
function crewReset(){
  if(!D.crew) return;
  [D.crew.maint, D.crew.cip[0], D.crew.cip[1], D.crew.qc].forEach(function(c){
    c.mode = "idle"; c.path = []; c.pathI = 0; c.target = null; c.workT = 0;
    c.g.position.set(c.homePos.x, 0, c.homePos.z);
    c.body.rotation.x = 0; c.body.position.y = 0;
    if(c.prop && c.propOn !== "always") c.prop.visible = false;
  });
  D.crew.qc.lastSample = 0;
}
window.__crew = function(){
  if(!D.crew) return null;
  function s(c){ return { mode: c.mode, x: Math.round(c.g.position.x*10)/10, z: Math.round(c.g.position.z*10)/10, target: c.target ? c.target.name : null, waiting: !!c.waiting }; }
  return { maint: s(D.crew.maint), cip: D.crew.cip.map(s), qc: s(D.crew.qc), qcLastSample: D.crew.qc.lastSample, qcSamples: QC.samples };
};
function crewDispatch(c, pathGo, faceYaw, workDur){
  c.pathGo = pathGo; c.path = pathGo; c.pathI = 0; c.mode = "go";
  c.faceYaw = faceYaw; c.workDur = workDur; c.workT = 0;
  c.standPos = pathGo.length ? pathGo[pathGo.length - 1] : c.homePos;   /* R27：派单站位（作业接触豁免的判定原点） */
  if(c.prop && c.propOn === "task") c.prop.visible = true;
}
function crewStartBack(c){
  /* R27：go 途中收工（目标故障先被修好/抢修清零）时只回溯已走过的路点——
   * 旧版整表反转会把还没到的站位当成返程第一点，成员先横穿设备带去站位
   * 再折返（实测自 z=−46.5 北通道直穿 1 号输送带占地北上）。work 完成收工
   * 时成员就在站位，整表反转的首点即当前位置、由 crewWalk 到达半径跳过。 */
  var upto27 = (c.mode === "go") ? c.pathI : c.pathGo.length;
  c.path = c.pathGo.slice(0, upto27).reverse();
  var lp = c.path[c.path.length-1];
  if(!lp || Math.hypot(lp.x - c.homePos.x, lp.z - c.homePos.z) > 0.5) c.path.push({ x:c.homePos.x, z:c.homePos.z });
  c.pathI = 0; c.mode = "back";
  if(c.prop && c.propOn === "back") c.prop.visible = true;   /* 质检员：取样完成，携样品瓶返回 */
}
function crewWalk(c, dt){
  if(c.pathI >= c.path.length) return true;
  var tp = c.path[c.pathI];
  var dx = tp.x - c.g.position.x, dz = tp.z - c.g.position.z;
  var dist = Math.hypot(dx, dz);
  if(dist < 0.3){ c.pathI++; return c.pathI >= c.path.length; }
  var targetRot = Math.atan2(dx, dz);
  var d = ((targetRot - c.g.rotation.y + Math.PI*3) % (Math.PI*2)) - Math.PI;
  c.g.rotation.y += d * Math.min(1, dt*5);
  var sp = c.speed * (Math.abs(d) < 0.5 ? 1 : 0.3);
  /* R27：步长钳到剩余距离且朝向偏差 >75° 时先原地转向——旧版沿车头方向整步
   * 迈出（泵送口径下单步可达数单位）会绕路点大摆幅横切，把行走样本甩进
   * 输送带矩形边缘（实测 z=−41.0 边界擦碰）。 */
  var stepLenC = Math.min(sp * dt, dist);
  if(Math.abs(d) > 1.3) stepLenC = 0;
  c.g.position.x += Math.sin(c.g.rotation.y) * stepLenC;
  c.g.position.z += Math.cos(c.g.rotation.y) * stepLenC;
  c.phase += dt * 8.5;
  var sw = Math.sin(c.phase);
  c.legL.rotation.x = sw * 0.55; c.legR.rotation.x = -sw * 0.55;
  c.armL.rotation.x = -sw * 0.38; c.armR.rotation.x = sw * 0.38;
  c.body.position.y = Math.abs(Math.cos(c.phase)) * 0.045;
  c.body.rotation.x *= 0.8;
  return false;
}
function crewWorkPose(c, dt, t){
  var dl = ((c.faceYaw - c.g.rotation.y + Math.PI*3) % (Math.PI*2)) - Math.PI;
  c.g.rotation.y += dl * Math.min(1, dt*5);
  c.legL.rotation.x *= 0.75; c.legR.rotation.x *= 0.75;
  var k = Math.min(1, dt*6);
  if(c.waiting){                       /* R12：等待备件——直立待命、放下工具臂、偶尔张望（送达后 faultMeta.waitLeft 清零自动转作业姿势） */
    c.body.rotation.x += (0 - c.body.rotation.x) * k;
    c.body.position.y *= 0.8;
    c.armR.rotation.x = -0.12 + Math.sin(t*1.1) * 0.05;
    c.armL.rotation.x = -0.12 + Math.cos(t*0.9) * 0.05;
    c.g.rotation.y += Math.sin(t*0.6) * 0.0016;   /* 张望：朝向小幅来回 */
  } else if(c.workPose === "crouch"){          /* 维修：弯腰蹲姿 + 工具臂往复作业 */
    c.body.rotation.x += (0.34 - c.body.rotation.x) * k;
    c.body.position.y += (-0.1 - c.body.position.y) * k;
    c.armR.rotation.x = -1.15 + Math.sin(t*7) * 0.22;
    c.armL.rotation.x = -0.55 + Math.sin(t*7 + 1.2) * 0.1;
  } else if(c.workPose === "valve"){    /* CIP：双臂在阀门/软管位缓慢转阀 */
    c.body.rotation.x += (0.16 - c.body.rotation.x) * k;
    c.body.position.y *= 0.8;
    c.armR.rotation.x = -0.95 + Math.sin(t*2.4) * 0.3;
    c.armL.rotation.x = -0.85 + Math.cos(t*2.4) * 0.15;
  } else {                             /* 取样：举瓶对着取样口接样 */
    c.body.rotation.x += (0.05 - c.body.rotation.x) * k;
    c.body.position.y *= 0.8;
    c.armR.rotation.x = -1.5;
    c.armL.rotation.x = -0.25 + Math.sin(t*1.8) * 0.06;
  }
}
function updateCrewMember(c, dt, t){
  if(c.mode === "go" || c.mode === "back"){
    if(crewWalk(c, dt)){
      if(c.mode === "go"){ c.mode = "work"; c.workT = 0; }
      else {
        c.mode = "idle";
        c.g.position.set(c.homePos.x, 0, c.homePos.z);   /* 回岗位站定，任务此刻才算完 */
        if(c.prop && c.propOn !== "always") c.prop.visible = false;
      }
    }
    return;
  }
  if(c.mode === "work"){
    /* R12：维修工等待备件判定——目标故障为无备件单且等待期未过（faultMeta.waitLeft 由 step 与故障同步递减） */
    c.waiting = !!(c.target && c.target.ref && c.target.ref.faultMeta && !c.target.ref.faultMeta.spare && c.target.ref.faultMeta.waitLeft > 0);
    crewWorkPose(c, dt, t);
    if(c.workDur !== null && c.workDur !== undefined){
      c.workT += dt;
      if(c.workT >= c.workDur) crewStartBack(c);
    }
    return;
  }
  c.legL.rotation.x *= 0.8; c.legR.rotation.x *= 0.8; c.armL.rotation.x *= 0.8; c.armR.rotation.x *= 0.8;
  c.body.rotation.x *= 0.8; c.body.position.y *= 0.8;
}
/* 故障目标解析（维修工派单）：工位优先于产线、先故障先修；stand/路线均为既有通道坐标 */
function crewFindFault(){
  for(var i=0; i<stations.length; i++){
    var st = stations[i];
    if(st.faultLeft > 0){
      /* R27 路径修正：东西向段原走 z=−42 会穿 1 号线一体机占地矩形（x −1..9、z −45..−35），
       * 改走 z=−46.5 北通道绕行；供应站位由罐区东缘线上（x=−79 与矩形边重合）外移
       * 到栅口外 x=−80.2；杀菌站位由 UHT 链占地内 (−14,−19) 南移到链旁 (−14,−17.5)。 */
      if(st.id === "supply") return { ref: st, name: st.name, faceYaw: -0.5, path: [{x:52,z:-46.5},{x:-30,z:-46.5},{x:-30,z:-24.5},{x:-80.2,z:-24.5},{x:-80.2,z:-13}] };
      if(st.id === "blend") return { ref: st, name: st.name, faceYaw: Math.PI, path: [{x:52,z:-46.5},{x:-30,z:-46.5},{x:-30,z:-24.5},{x:-40,z:-24.5}] };
      return { ref: st, name: st.name, faceYaw: -1.14, path: [{x:52,z:-46.5},{x:-30,z:-46.5},{x:-30,z:-13.8},{x:-14,z:-13.8}] };   /* sterilize：罐间间隙 + 罐南通道到 UHT 链南侧（x=−14 纵段会被 UHT 本体占地 [−17,−21,−11,−15] 拦腰，故站位落链南 1.2 处） */
    }
  }
  for(var j=0; j<lines.length; j++){
    var l = lines[j];
    if(l.faultLeft > 0){
      if(j === 0) return { ref: l, name: l.name + " 灌装线", faceYaw: 0, path: [{x:12,z:-42},{x:12,z:-46.5}] };   /* 1 号线作业位在走道北侧（南侧是无菌罐排） */
      var isSouth = (j === lines.length - 1);   /* R23：原写死 LINE_Z===40（南侧末线）改按末线判定——三线布局下逐值一致（末线 sz=34/yaw=0、2 号线 sz=6/yaw=π），第 4 条线建成后自动适配新线位 */
      var sz = isSouth ? LINE_Z[j] - 6 : LINE_Z[j] + 6;
      return { ref: l, name: l.name + " 灌装线", faceYaw: isSouth ? 0 : Math.PI, path: [{x:76,z:-42},{x:76,z:sz},{x:12,z:sz}] };   /* 东纵脊南下 + 线间横通道 */
    }
  }
  return null;
}
function updateCrew(dt, t){
  if(!D.crew) return;
  var m = D.crew.maint;
  if(m.mode === "idle"){
    var ft = crewFindFault();
    if(ft){ m.target = ft; crewDispatch(m, ft.path, ft.faceYaw, null); }
  } else if((m.mode === "go" || m.mode === "work") && m.target && m.target.ref.faultLeft <= 0){
    m.target = null; crewStartBack(m);   /* 故障计时结束（或被抢修清零）：收工回岗位 */
  }
  var cipActive = stations[2].cipLeft > 0;
  D.crew.cip.forEach(function(c){
    if(c.mode === "idle" && cipActive) crewDispatch(c, [{ x:c.standPos.x, z:c.standPos.z }], Math.PI, null);
    else if((c.mode === "go" || c.mode === "work") && !cipActive) crewStartBack(c);
  });
  var q = D.crew.qc;
  if(q.mode === "idle" && QC.samples > q.lastSample){
    q.lastSample = QC.samples;   /* 与 stepQC 同一事件：只认 samples 递增，不另掷随机、不补队 */
    crewDispatch(q, q.routeGo, Math.PI, CONFIG.r11.qcSampleSec);
  }
  updateCrewMember(m, dt, t);
  D.crew.cip.forEach(function(c){ updateCrewMember(c, dt, t); });
  updateCrewMember(q, dt, t);
}

