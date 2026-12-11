"use strict";
/* ---------------- [M2] 分区 builder · 杀菌无菌大区 buildAsepticZone（V6 扩容） ----------------
 * 为什么独立成区：杀菌是食品安全命门，真实工厂里 UHT + 无菌罐区占地很大——CONFIG.asepticCount 台大型无菌罐
 * （调配→杀菌后的半成品在此无菌暂存）+ 管式杀菌机组放大段，与既有 UHT 柜机/板换同属 sterilize 工位。
 * 间距放大轮：链上机组坐标全读 CONFIG.layout（预热→均质→机组→冷却中心距 ≥20），无菌罐排 z/罐距读 layout.asepticTank*。
 * 动线（场景里可读）：调配罐群 →（西侧管桥）→ 管式杀菌机组/UHT →（北向管）→ 无菌罐区 →（东向总管 x=4）→ 灌装线。
 * 本区只建模与注册点选/液位，业务状态一律读 sterilize 工位（stationStatus），不自存状态。 */
function buildAsepticZone(){
  var g = new THREE.Group(); scene.add(g);
  var pipeMat2 = M(0xc9a227,0.45,0.5);
  var AR = CONFIG.asepticRadius, AH = CONFIG.asepticHeight;
  var AZ = CONFIG.layout.asepticTankZ;   // 无菌罐排 z（间距放大轮：-19 → layout.asepticTankZ，与杀菌链/人行通道都拉开）   // 无菌罐体量只读 CONFIG（扩容轮：r 3.4→4.8 / h 11.5→16）
  B(g, 96, 0.25, 24, CONC, -20, 0, AZ).castShadow = false;   // 无菌罐区地坪 x -68..28 / z -42..-18（罐距放大后）
  B(g, 118, 0.22, 27, CONC, -14, -0.03, 11).castShadow = false; // 杀菌链地坪 x -73..45 / z -2.5..24.5（链上机组逐台拉开；高度错 0.03 防与调配垫共面闪烁）
  /* --- 大型无菌罐 ×CONFIG.asepticCount（成排，体量由 CONFIG 派生）：保温层色带/人孔/液位柱/顶部管桥/爬梯/阀 --- */
  var tankX = [];
  for(var ati=0; ati<CONFIG.asepticCount; ati++) tankX.push(CONFIG.layout.asepticTankX0 + ati*CONFIG.layout.asepticTankSpacing);   // 罐距 11→layout 19（罐径 9.6，净间隙 ≈9.4，不再罐贴罐）
  tankX.forEach(function(tx, ti){
    CY(g, AR, AR, AH, STEEL, tx, 0.25, AZ);
    var dome2 = new THREE.Mesh(new THREE.SphereGeometry(AR, 24, 12, 0, Math.PI*2, 0, Math.PI/2), STEEL);
    dome2.scale.y = 0.42; dome2.position.set(tx, AH+0.25, AZ); dome2.castShadow = true; g.add(dome2);
    [0.22, 0.47, 0.72].forEach(function(bf){ var by = AH*bf; var band = new THREE.Mesh(new THREE.TorusGeometry(AR+0.03, 0.08, 6, 34), DARKSTEEL); band.rotation.x = Math.PI/2; band.position.set(tx, by, AZ); g.add(band); }); // 保温层压环（随高度等比）
    CY(g, 0.6, 0.6, 0.4, DARKSTEEL, tx+1.8, AH+1.1, AZ+1, 12);                       // 顶部人孔
    CY(g, 0.34, 0.34, 1.0, DARKSTEEL, tx, AH+0.9, AZ, 10);                        // 呼吸阀座
    CY(g, 0.7, 0.7, 1.7, DARKSTEEL, tx, AH*0.3, AZ+AR+0.1, 14);                    // 侧人孔（南面）
    var tube2 = new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.22,AH*0.82,10), SIGHTTUBE);
    tube2.position.set(tx+2.6, AH*0.42, AZ+AR+0.35); g.add(tube2);                // 液位视镜管（随罐高放大）
    var liqGeo2 = new THREE.BoxGeometry(0.26,1,0.26); liqGeo2.translate(0,0.5,0);
    var liq2 = new THREE.Mesh(liqGeo2, sightLiquidMat); liq2.position.set(tx+2.6, 1.2, AZ+AR+0.35); g.add(liq2);
    D.asepticLiquids.push({ mesh:liq2, tankIdx: ti });                               /* R1：液位柱按 ASEPTIC.stock 顺序充填驱动（updateScene），不再用随机正弦 */
    ladder(g, tx-AR-0.2, AZ, 0.3, AH+0.3, Math.PI/2);
    CY(g, 0.15, 0.15, 1.1, DARKSTEEL, tx, 0.25, AZ+AR+0.15, 8).rotation.x = Math.PI/2;    // 出料管
    handwheel(g, tx, 1.1, AZ+AR+0.6, 0.44, 0);
    flange(g, tx, AH*0.62, AZ, 0.5); flange(g, tx, 1.0, AZ, 0.55);
    var plate2 = nameplateMesh("无菌罐 "+(ti+1)+" 号", "ASEPTIC TANK · "+CONFIG.asepticCapacityM3+" m³", 3.4);
    plate2.position.set(tx, AH*0.45, AZ+AR+0.5); g.add(plate2);
  });
  /* 罐顶管桥：连通各罐顶部 + 两端支柱（长度按罐列跨度派生） */
  var spanX = tankX[tankX.length-1] - tankX[0];
  var topPipe = CY(g, 0.28, 0.28, spanX+4, pipeMat2, 0, AH+1.6, AZ, 12); topPipe.rotation.z = Math.PI/2; topPipe.position.set(tankX[0]+spanX/2, AH+1.85, AZ);
  [tankX[0]-3, tankX[tankX.length-1]+3].forEach(function(sx){ CY(g, 0.16, 0.16, AH+1.6, DARKSTEEL, sx, 0.25, AZ, 8); });
  hitbox(g, spanX+10, AH+3, 11, tankX[0]+spanX/2, 0, AZ, { kind:"aseptic" });
  /* --- 管式杀菌机组（大型成套段）：卧式管束 ×CONFIG.sterilizerTubes + 端盖 + 蒸汽/热水管组 + 控制柜群 --- */
  var skid = new THREE.Group(); skid.position.set(CONFIG.layout.sterilizerSkidX, 0, CONFIG.layout.chainZ); g.add(skid);
  B(skid, 19, 0.5, 7.5, DARKSTEEL, 0, 0, 0);
  for(var tb=0; tb<CONFIG.sterilizerTubes; tb++){
    var tube3 = CY(skid, 0.46, 0.46, 17, tb%2 ? STEEL : M(0xb9c2c7,0.4,0.5), 0, 1.1 + (tb%4)*1.05, -1.7 + Math.floor(tb/4)*3.4, 16);
    tube3.rotation.z = Math.PI/2; tube3.position.y = 1.6 + (tb%4)*1.05;
  }
  [-9.6, 9.6].forEach(function(ex){ B(skid, 0.8, 5.6, 7.2, MACH, ex, 0.5, 0); });    // 两端封头箱
  CY(skid, 0.24, 0.24, 4.2, M(0xd9c9a8,0.7,0.1), -6.5, 5.9, 2.4, 10);                  // 蒸汽进管（保温色，加粗）
  CY(skid, 0.2, 0.2, 3.8, M(0xd9c9a8,0.7,0.1), -2.5, 5.9, 2.4, 10);                   // 热水管
  CY(skid, 0.2, 0.2, 3.8, pipeMat2, 2.5, 5.9, 2.4, 10);                               // 产品管
  CY(skid, 0.18, 0.18, 3.4, M(0x7dd3fc,0.5,0.3), 6.5, 5.9, 2.4, 10);                   // 冷却水管（蓝）
  var sg1 = gaugeMesh(0.44); sg1.position.set(-6.5, 10.4, 3.1); skid.add(sg1);
  handwheel(skid, -6.5, 9.0, 2.95, 0.42, 0);
  controlCabinet(skid, 5.6, 0, 4.4, 0, 0xf87171); controlCabinet(skid, 7.8, 0, 4.4, 0, 0xf5a623); controlCabinet(skid, 3.4, 0, 4.4, 0, 0x60a5fa); // 控制柜群（组内 ×3）
  controlCabinet(g, -13.5, 0, 10.6, 0, 0xf87171); alarmTower(g, -13.5, 2.3, 10.6);
  hitbox(skid, 21, 11, 9.5, 0, 0, 0, { kind:"st", id:"sterilize" });
  /* --- 扩容细化 · 杀菌前后处理链：预热换热段 → 高压均质机 →（管式杀菌）→ 冷却段 → 无菌罐；不合格料回流管回调配 ---
   * 顺序铭牌沿南侧管廊一字排开，巡游/近景都能读出：调配→预热→均质→杀菌→冷却→无菌罐→灌装。 */
  var pre = new THREE.Group(); pre.position.set(CONFIG.layout.preheatX, 0, CONFIG.layout.chainZ); g.add(pre);       // ① 预热段：板式换热堆增高
  B(pre, 0.4, 6.8, 4.2, DARKSTEEL, -1.9, 0, 0); B(pre, 0.4, 6.8, 4.2, DARKSTEEL, 1.9, 0, 0);
  for(var pp=0; pp<13; pp++) B(pre, 0.14, 5.9, 3.6, pp%2 ? STEEL : M(0xb9c2c7,0.4,0.5), -1.6 + pp*0.27, 0.4, 0).castShadow = false;
  var hom = new THREE.Group(); hom.position.set(CONFIG.layout.homogenizerX, 0, CONFIG.layout.homogenizerZ); g.add(hom);      // ② 高压均质机：柱塞泵体 + 大电机 + 均质阀
  B(hom, 3.6, 1.6, 1.8, MACH, 0, 0.4, 0);
  CY(hom, 0.55, 0.55, 2.4, M(0x2b6cb0,0.5,0.3), -0.6, 2.0, 0, 14).rotation.z = Math.PI/2;
  [-0.9, 0, 0.9].forEach(function(hx3){ CY(hom, 0.2, 0.2, 1.1, DARKSTEEL, hx3, 2.0, 0.95, 10); }); // 三柱塞
  CY(hom, 0.42, 0.42, 0.7, ORANGE, 1.35, 2.0, 0, 12);                              // 均质阀体
  var hg = gaugeMesh(0.32); hg.position.set(1.35, 3.1, 0.5); hom.add(hg);
  var cool = new THREE.Group(); cool.position.set(CONFIG.layout.coolingX, 0, CONFIG.layout.chainZ); g.add(cool);      // ④ 冷却段：蓝色调板换 + 冷水管组
  B(cool, 0.4, 5.8, 3.8, DARKSTEEL, -1.7, 0, 0); B(cool, 0.4, 5.8, 3.8, DARKSTEEL, 1.7, 0, 0);
  for(var cp2=0; cp2<11; cp2++) B(cool, 0.14, 5.0, 3.2, cp2%2 ? M(0x9fc6d8,0.4,0.4) : STEEL, -1.4 + cp2*0.27, 0.4, 0).castShadow = false;
  [-0.8, 0.8].forEach(function(cz2){ var cwp = CY(cool, 0.17, 0.17, 3.4, M(0x7dd3fc,0.5,0.3), cz2, 5.8, 1.4, 10); });
  var ret = CY(g, 0.14, 0.14, 52, M(0x8a94a6,0.5,0.4), -32, 1.1, 27, 8); ret.rotation.z = Math.PI/2; ret.position.set(-6, 1.25, 27); // 回流管：冷却段向西回调配区（不合格料）
  handwheel(g, 14, 1.9, 27.6, 0.32, 0);                                          // 回流切换阀
  [["① 预热","PREHEAT",-54],["② 均质","HOMOGENIZE",-32],["③ 杀菌","UHT STERILIZE",-6],["④ 冷却","COOLING",20]].forEach(function(lp){
    var lpl = nameplateMesh(lp[0], lp[1], 2.6); lpl.position.set(lp[2], 7.6, 13.4); g.add(lpl);
  });
  /* --- 流程管路（读得出链路）：调配 → 杀菌机组 → UHT → 无菌罐 → 灌装总管 --- */
  var pIn = CY(g, 0.26, 0.26, 11, pipeMat2, -26, 6.2, 8, 12); pIn.rotation.z = Math.PI/2; pIn.position.set(-21, 6.45, 8);  // 调配桥头 → 机组西端（长管段 + 下方留检修空地）  // 调配桥头 → 机组西端
  var pMid = CY(g, 0.26, 0.26, 18, pipeMat2, -14, 6.2, -10, 12); pMid.rotation.x = Math.PI/2; pMid.position.set(-14, 6.45, -1); // 机组 → UHT 柜机（向南长管段） // 机组 → UHT 柜机（向南）
  var pUp = CY(g, 0.26, 0.26, 17, pipeMat2, -29.5, 8.2, -22, 12); pUp.rotation.x = Math.PI/2; pUp.position.set(-29.5, 8.45, -22.5);    // UHT → 无菌罐区（向北上行长管段，落在两罐间隙正下方）    // UHT → 无菌罐区（向北上行）
  var pFeed = CY(g, 0.24, 0.24, 31, pipeMat2, 4.5, 6.45, -15, 12); pFeed.rotation.x = Math.PI/2; pFeed.position.set(4.5, 6.7, -14.5); // 无菌罐 → 灌装总管（x=4 竖管，接既有 hp2） // 无菌罐 → 灌装总管（x=4 竖管，接既有 hp2）
  /* --- R1 杀菌链分段管路 + 段灯 + 动态参数牌（预热→均质→UHT杀菌→冷却→无菌罐，逐段可读） ---
   * 每段一条独立材质的管路 + 一盏段灯，updateScene 按段驱动：料流经该段时管显料色脉冲、段灯亮产品色；
   * 全链无料/待机时各段回暗灰。既有 pMid/pUp/pFeed 三根长管改挂对应段材质，成为间距的视觉证据兼流动证据。 */
  (function(){
    function segPipe(mat, x1, z1, x2, z2, y){
      var len = Math.hypot(x2-x1, z2-z1); if(len < 0.1) return;
      var p = CY(g, 0.19, 0.19, len, mat, x1, y, z1, 10);
      if(Math.abs(x2-x1) > Math.abs(z2-z1)){ p.rotation.z = Math.PI/2; p.position.set((x1+x2)/2, y+0.19, z1); }
      else { p.rotation.x = Math.PI/2; p.position.set(x1, y+0.19, (z1+z2)/2); }
      return p;
    }
    function makeSeg(id, segs, lx, ly, lz, phase){
      var mat = sterFlowMat();
      segs.forEach(function(s){ segPipe(mat, s[0], s[1], s[2], s[3], s[4]); });
      var lampMat = new THREE.MeshStandardMaterial({ color:0x2c3430, emissive:0x8b9a92, emissiveIntensity:0.4, roughness:0.4 });
      var lb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), lampMat); lb.position.set(lx, ly, lz); g.add(lb);
      CY(g, 0.06, 0.06, Math.max(0.4, ly-0.3), DARKSTEEL, lx, 0.25, lz, 6).castShadow = false;
      D.sterFlow[id] = { mat: mat, lampMat: lampMat, phase: phase };
      return mat;
    }
    var mPre = makeSeg("preheat", [[-58,8,-54,8,6.3],[-54,8,-36,8,6.3]], -54, 7.9, 12.6, 0);
    var mHom = makeSeg("homog", [[-36,8,-32,8,6.3],[-32,8,-32,22,6.3],[-32,22,-15,22,5.2]], -32, 5.1, 25.4, 1);
    var mUht = makeSeg("uht", [[-15,22,-15,8,5.2]], -6, 11.3, 12.2, 2);
    var mCool = makeSeg("cooling", [[3,8,20,8,6.3],[20,8,20,-14,6.6]], 20, 7.1, 12.4, 3);
    var mAsep = makeSeg("aseptic", [[20,-14,20,-22,6.6],[20,-22,-10,-22,6.6]], -20, CONFIG.asepticHeight+3.4, -24.5, 4);
    /* 既有长管改挂段材质：pMid（机组→UHT）归 UHT 段、pUp（UHT→无菌罐）与 pFeed（无菌罐→灌装总管）归无菌段、pIn 归预热段 */
    if(pIn) pIn.material = mPre;
    if(pMid) pMid.material = mUht;
    if(pUp) pUp.material = mAsep;
    if(pFeed) pFeed.material = mAsep;
    /* 动态参数牌：UHT 牌立在管式机组南侧、均质牌立在均质机南侧，数值由 updateScene 低频重绘（运行升温/待机回落） */
    var uhtPlate = makeDynPlate(5.2); uhtPlate.group.position.set(-6, 8.6, 13.9); g.add(uhtPlate.group); D.sterPlates.uht = uhtPlate;
    var homPlate = makeDynPlate(4.4); homPlate.group.position.set(-32, 5.6, 25.9); g.add(homPlate.group); D.sterPlates.homog = homPlate;
    var prePlate = makeDynPlate(4.0); prePlate.group.position.set(-54, 8.3, 13.9); g.add(prePlate.group); D.sterPlates.preheat = prePlate;
  })();
  /* --- 放大立牌：杀菌无菌区（双立柱大牌，面朝灌装车间；立柱随罐体放高） --- */
  CY(g, 0.11, 0.11, 7.2, DARKSTEEL, -30.5, 0, 26.5, 8); CY(g, 0.11, 0.11, 7.2, DARKSTEEL, -1.5, 0, 26.5, 8);
  var big = signMesh("杀菌 · 无菌罐区", "UHT STERILIZE + ASEPTIC TANKS ×"+CONFIG.asepticCount, 15, "#f87171");
  big.position.set(-16, 8.4, 26.5); g.add(big);
}

