"use strict";

function buildScene(){
  scene = new THREE.Scene();
  /* R3 天空：程序渐变画布（顶空 → 地平线 → 地面雾色）作背景纹理，零外部资源；
   * 地平线色与雾色同源（CONFIG.light.skyHorizon / fogColor 必须一致），厂界才不会出现色带断层。 */
  scene.background = canvasTex(32, 512, function(ctx, w, h){
    var gr = ctx.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, CONFIG.light.skyTop); gr.addColorStop(0.52, CONFIG.light.skyHorizon); gr.addColorStop(0.62, CONFIG.light.skyGround); gr.addColorStop(1, CONFIG.light.skyGround);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
  });
  /* R13 夜班背景：同法程序生成的深夜渐变（颜色在 CONFIG.r13.night），updateScene 按 nightMix 切换 */
  D.dayBg = scene.background;
  D.nightBg = canvasTex(32, 512, function(ctx, w, h){
    var grn = ctx.createLinearGradient(0, 0, 0, h);
    grn.addColorStop(0, CONFIG.r13.night.skyTop); grn.addColorStop(0.52, CONFIG.r13.night.skyHorizon); grn.addColorStop(0.62, CONFIG.r13.night.skyGround); grn.addColorStop(1, CONFIG.r13.night.skyGround);
    ctx.fillStyle = grn; ctx.fillRect(0, 0, w, h);
  });
  scene.fog = new THREE.Fog(CONFIG.light.fogColor, CONFIG.light.fogNear, CONFIG.light.fogFar);   // 远景雾：给厂界纵深，剪影/邻厂在雾里渐隐（参数在 CONFIG.light）
  camera = new THREE.PerspectiveCamera(46, innerWidth/innerHeight, 0.5, 1200);
  renderer = new THREE.WebGLRenderer({ antialias:true });
  /* 画质档（CONFIG.perf）：移动端默认低一档（像素比上限更低、阴影贴图更小），桌面用标准档；
   * 运行时若帧率持续低于阈值，loop 里的自适应降级还会再逐级下调（见 qualityLevel）。 */
  /* R5 设备档判定（一次定版）：触屏或视口 <820 → 移动低端档 mobileLow（像素比 1.0 / 阴影 eco 512 /
   * 粒子 eco / LOD 110），桌面维持原三档行为。__isMobileGL 保留旧语义（是否移动）供降级/恢复链引用，
   * __perfTier/__basePixelCap/__baseShadowTier/__baseLodDistance 为本档基准，自动降级与手动恢复都以此为锚。 */
  var isMobileGL = (window.matchMedia && matchMedia("(pointer: coarse)").matches) || innerWidth < 820;
  window.__isMobileGL = isMobileGL;
  window.__perfTier = isMobileGL ? "mobileLow" : "desktop";
  window.__basePixelCap = isMobileGL ? CONFIG.perf.mobileLow.pixelRatioCap : CONFIG.perf.pixelRatioCap;
  window.__baseShadowTier = isMobileGL ? CONFIG.perf.mobileLow.shadowTier : "high";
  window.__baseLodDistance = isMobileGL ? CONFIG.perf.mobileLow.lodDistance : CONFIG.perf.lodDistance;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1, window.__basePixelCap));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = CONFIG.light.exposure;   /* R3：曝光收进 CONFIG.light，调亮/调暗只改一处 */
  $("scene-wrap").appendChild(renderer.domElement);
  /* R3 环境反射：用一张程序渐变全景画布（天色 + 高光斑 + 地面色）经 PMREM 生成环境贴图，
   * 全场 MeshStandardMaterial 共用——不锈钢罐体/管道的镜面感来自这里（无环境反射时高金属度只会发黑）。
   * 强度由 CONFIG.light.envIntensity 在建场末尾统一写到每个 Standard 材质的 envMapIntensity。 */
  var envTex = canvasTex(512, 256, function(ctx, w, h){
    var gr2 = ctx.createLinearGradient(0, 0, 0, h);
    gr2.addColorStop(0, "#7d9db2"); gr2.addColorStop(0.46, "#c3d5dd"); gr2.addColorStop(0.52, "#eef4f5"); gr2.addColorStop(0.58, "#9aa79b"); gr2.addColorStop(1, "#68766a");
    ctx.fillStyle = gr2; ctx.fillRect(0, 0, w, h);
    var rg = ctx.createRadialGradient(w*0.68, h*0.3, 4, w*0.68, h*0.3, 95);
    rg.addColorStop(0, "rgba(255,252,240,.95)"); rg.addColorStop(1, "rgba(255,252,240,0)");
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
  });
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  var pmrem = new THREE.PMREMGenerator(renderer); pmrem.compileEquirectangularShader();
  scene.environment = pmrem.fromEquirectangular(envTex).texture;
  envTex.dispose(); pmrem.dispose();
  /* R3 光源体系（参数全在 CONFIG.light，工业冷白）：半球光给天/地环境色，方向光主光带全场阴影，环境光只补暗部。 */
  var hemi = new THREE.HemisphereLight(CONFIG.light.hemiSky, CONFIG.light.hemiGround, CONFIG.light.hemiIntensity); scene.add(hemi);
  var sun = new THREE.DirectionalLight(CONFIG.light.sunColor, CONFIG.light.sunIntensity);
  sun.position.set(70, 95, 55); sun.castShadow = true;
  window.__sunLight = sun; /* 供自适应降级切阴影档用（qualityLevel → __setShadowTier） */
  /* 阴影相机范围按厂房尺寸派生（覆盖全厂 360×230 并留边），改厂房大小不用再回来改这里 */
  sun.shadow.camera.left = -(CONFIG.factory.floorW/2 + 24); sun.shadow.camera.right = CONFIG.factory.floorW/2 + 24;
  sun.shadow.camera.top = CONFIG.factory.floorD/2 + 42; sun.shadow.camera.bottom = -(CONFIG.factory.floorD/2 + 42);
  sun.shadow.camera.far = 480; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  var ambLight = new THREE.AmbientLight(0xffffff, CONFIG.light.ambientIntensity);
  scene.add(ambLight);
  D.shiftLights = { hemi: hemi, sun: sun, amb: ambLight };   /* R13：夜班照明插值的灯光句柄（updateScene 只改强度/色温，不新建光源、不增 draw call） */
  /* R3 阴影分级（CONFIG.light.shadowTiers）：high/mid = 贴图边长、low = 关阴影；
   * 切档时必须释放旧 shadow.map 才会按新尺寸重建；只切 castShadow 不动 shadowMap.enabled，避免全场材质重编译。 */
  window.__shadowTier = null;
  window.__setShadowTier = function(tier){
    var sz = CONFIG.light.shadowTiers[tier] || 0;
    window.__shadowTier = tier;
    /* R4 粒子减量随档生效：保留比例读 CONFIG.perf.particleFactor——setDrawRange 限渲染数，
     * updateScene 的粒子循环也按 window.__particleFactor 缩短（建场初期粒子未建时只存比例，建场末尾会重调本函数应用）。 */
    window.__particleFactor = (CONFIG.perf.particleFactor && CONFIG.perf.particleFactor[tier]) || 1;
    if(typeof D !== "undefined"){
      if(D.steam && D.steam.geometry) D.steam.geometry.setDrawRange(0, Math.max(1, Math.floor(40 * window.__particleFactor)));
      if(D.boilerSmoke && D.boilerSmoke.geometry) D.boilerSmoke.geometry.setDrawRange(0, Math.max(1, Math.floor(26 * window.__particleFactor)));
    }
    if(!window.__sunLight) return;
    if(sz > 0){
      window.__sunLight.castShadow = true;
      if(window.__sunLight.shadow.mapSize.x !== sz){
        window.__sunLight.shadow.mapSize.set(sz, sz);
        if(window.__sunLight.shadow.map){ window.__sunLight.shadow.map.dispose(); window.__sunLight.shadow.map = null; }
      }
    } else {
      window.__sunLight.castShadow = false;
    }
  };
  window.__setShadowTier(window.__baseShadowTier);   /* 初始档：桌面 high(2048) / 移动 R5 低端档 eco(512)（R5 前移动为 mid 1024） */
  bottleMat = new THREE.MeshStandardMaterial({ color:product.color, roughness:0.16, metalness:0, transparent:true, opacity:0.9 });   /* R3：瓶液降粗糙 + 微透，透光感来自环境反射与透明度 */
  buildShell(); buildUpstream();
  for(var i=0;i<CONFIG.lineCount;i++) buildLine(i);
  buildWarehouseDock();
  buildPalletizer();     /* R14 包装线末端龙门码垛机（进料输送带/成层台/龙门抓手/出托辊道，状态与 PAL 内核同源） */
  buildAsepticZone();    /* V6 杀菌无菌大区：4 台大型无菌罐 + 管式杀菌机组放大段 + 流程管路 */
  buildUtilities();      /* V5 北侧公用工程带：水处理 / 空压站 / 锅炉蒸汽 / 冷库 */
  buildCipStation();     /* V5 CIP 清洗站（独立成区，可视状态由 updateScene 驱动） */
  buildQcLab();          /* V5 质检实验室 */
  buildPeopleLogistics();/* V5 人行通道/斑马线 + 巡检工人 + AGV 动线 */
  buildCrew();           /* R11 任务人员：维修工 / CIP 班组 / 质检员（makeWorker 同机制，D.crew 注册保动态不被合并） */
  buildSafety();         /* V5 安全标识体系：警戒围栏 / 消防点位 / 出口绿标 / 通道地灯 */
  buildSignage(); /* 区域立牌 + 设备铭牌（坐标对图，见 buildSignage） */
  buildRealism42();      /* R42 真实感对表（一）：洁净间玻璃罩 + 参观走廊 + 区域吊牌/压差牌 + 地面划线 + 管道色环/箭头/名牌 + CO₂ 支线 + Andon 塔灯 */
  buildRealism43();      /* R43 真实感对表（二）：人员净化间群（更衣→洗手→风淋）+ CIP 四罐对表（铭牌/浓酸碱小罐/阀阵/换热器/洗眼器/围堰）；分区 PPE 在 makeWorker 调用处 */
  buildRealism44();      /* R44 真实感对表（三）：分区灯面（洁净冷白平板灯阵 / 仓库暖黄高棚灯 / 洁净冷色氛围罩），零新增实时光源 */
  buildRealism45();      /* R45 细节互动：洁净间铰链门扇（接管 CRDOORS42 门洞）+ 风淋双门互锁演示（接管 ASDOOR43）+ 传递窗 */
  buildRealism46();      /* R46 功能间补完：微生物室 annex + 留样格柜 + 理化台水槽 / CO₂ 气瓶间 / 月台门封·挡鼠板·充电区 / 湿区地沟盖板（静态组合并、牌面进图集） */
  buildRealism47();      /* R47 厂区外围与能源：屋面光伏阵列 + 汇流箱 / 厂门综合体（围栏·门卫·地磅·双道闸·停车场·绿化带） / 消防点（消火栓·灭火器·沙箱） */
  buildBackdrop();       /* R3 远景剪影：北侧缓丘 / 邻厂烟囱厂房 / 东侧水塔，给厂界纵深参照 */
  /* R3 环境反射强度统一收口：PMREM 环境贴图对全场 Standard 材质生效，强度只认 CONFIG.light.envIntensity 一处 */
  scene.traverse(function(o){
    if(o.isMesh && o.material && o.material.isMeshStandardMaterial) o.material.envMapIntensity = CONFIG.light.envIntensity;
  });
  /* perf: small parts don't need to cast shadows
   * R16 阴影投射体审计：阈值由 R3 的 3.2 上调到 CONFIG.r16.casterAuditMaxEdge——
   * 最大边小于此值的非实例网格一律不投阴影。依据：renderer.info 的 calls 含阴影
   * 通道，每个 castShadow 网格在阴影图里多画一次；俯瞰口径下 <5.2 的设备件阴影
   * 不可辨（罐体 9.6、机身 13.5、转盘 8.8 等大件 ≥ casterAuditKeepBig 量级，
   * 投射全部保留）。合并在下一步执行，合并桶的 cast 取来源并集——小件桶整桶
   * 不投射、大件桶照常投射，与逐件口径一致。审计计数写入 __casterAudit。 */
  var casterKept = 0, casterCut = 0;
  scene.traverse(function(o){
    if(o.isMesh && !o.isInstancedMesh){
      var sz = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
      if(Math.max(sz.x, sz.y, sz.z) < CONFIG.r16.casterAuditMaxEdge){ if(o.castShadow) casterCut++; o.castShadow = false; }
      else if(o.castShadow) casterKept++;
    }
  });
  window.__casterAudit = { kept: casterKept, cut: casterCut, maxEdge: CONFIG.r16.casterAuditMaxEdge };
  mergeAllStaticGroups();   /* R5：纯静态组按材质合并（在小件阴影规则之后执行，合并网格继承来源 cast/receive 标记；策略与范围见 buildScene 前 R5 一节）。R62：登记了装饰级待补建内容的组（STAGE62.pendingRoots）整组跳过，补建时同口径合并 */
  /* R62：铭牌图集 + 透明合并改为装饰级末项——图集须等全部装饰组牌面到齐才与
   * 全同步构建同结果；分级关闭时在此照旧同步执行（与 R61 及以前逐字同路）。 */
  if(!stage62Defer("atlas45", "铭牌图集 + 透明合并（后处理）", null, stage62BuildAtlas, "atlas")){ atlasMerge45(); mergeSharedTransparent45(); }
  else STAGE62.byId["atlas45"].post = true;
  window.__setShadowTier(window.__shadowTier);   /* R4：粒子系统此时已建好，重调一次让当前档的粒子保留比例（drawRange）真正落到几何上 */
}
window.__setProductColor = function(hex, labelHex){
  if(bottleMat) bottleMat.color.set(hex);
  if(blendLiquidMat) blendLiquidMat.color.set(hex);
  if(sightLiquidMat) sightLiquidMat.color.set(hex);
  /* R13：标签色独立于瓶液色——产线饰条（标签带语义）与货架箱贴带改走 labelColor，未传时回退瓶液色 */
  var lc = labelHex || hex;
  D.stripeMats.forEach(function(m, mi){ var ll36 = (typeof lines !== "undefined" && lines[mi]) ? lines[mi] : null; var pp36 = ll36 ? lineProd36(ll36) : null; m.color.set(pp36 ? pp36.labelColor : lc); });   /* R36：每条线的饰条（标签带）用本线产品的标签色——双线双色一眼可分 */
  if(D.whTape && D.whTape.material) D.whTape.material.color.set(lc);
};
