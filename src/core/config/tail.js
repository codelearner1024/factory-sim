"use strict";
/* R96 · CONFIG 尾部非轮次键（layout/queueCap/…/ranges）+ STATUS 枚举：自原 core/config.js
 * 单体字面量尾段机械摘出，逐键 CONFIG.<key> = <原值> 按原序合并，值逐字未改。 */
  /* R44 口径（详见交接文档 R44 节）：light=报告2.2-13光照材质分区（零新增实时光源、灯面自发光示意）；link=案例5双向联动；areas=报告1.2经验比例10:4:1.5:0.8只报告不改布局；图例由renderLegend44从CONFIG.r42/r43拼装 */
  
  /* ---- 布局参数（间距放大轮：各区间距/设备坐标收敛到这里，接手改间距先改这里再核对 builder 内的硬坐标） ----
   * 厅内墙体跨度 hallW×hallD = 300×116（x ±150 / z ±58，buildShell 按此写线）；杀菌工艺链沿 chainZ 一字拉开：
   * 预热 preheatX → 均质 homogenizer（偏南 homogenizerZ，与链主线错开一台位）→ 管式杀菌 sterilizerSkidX → 冷却 coolingX，
   * 相邻机组中心距 ≥20（旧版仅 7~9，设备贴设备）；无菌罐排 asepticTankZ，罐距 asepticTankSpacing（罐径 9.6，净间隙 ≈9.4）；
   * 货架列 rackX（列距 16，巷道净宽 ≈13）；月台车位 dockBays（车距 30）。调配罐位/产线坐标仍在各 builder 内（见交接文档布局节）。 */
  CONFIG.layout = {
    hallW: 300, hallD: 116,
    chainZ: 8, preheatX: -54, homogenizerX: -32, homogenizerZ: 22, sterilizerSkidX: -6, coolingX: 20,
    asepticTankX0: -58, asepticTankSpacing: 19, asepticTankZ: -30,
    rackX: [84, 100, 116], dockBays: [8, 38, 68]
  };

  CONFIG.queueCap = 2600;
               // 上游工位队列可视上限（调配/杀菌缓冲按 upstreamBufferFactor 倍计）
  CONFIG.upstreamBufferFactor = 1.6;
    // 上游缓冲容量 = queueCap × 此系数（调配/杀菌队列的实际注水上限）
  CONFIG.lineQueueCap = 1500;
           // 单线灌装队列上限
  CONFIG.capRate = 1500;
                // 封盖工位额定速度（瓶/分，各线共用同一工艺值）
  CONFIG.packRate = 1600;
               // 膜包/装箱出瓶速度（瓶/分）
  CONFIG.blendPerTank = 240;
            // 每台调配罐贡献的调配速度（瓶/分）× 产品 blendFactor
  CONFIG.changeoverMinutes = 15;
        // 真实换产停线时长
  CONFIG.changeoverFee = 1500;
          // 换型费，计入新产品账本
  /* R6 排空换型（预约换型）：预约后停新料注入，调配/杀菌队列 + 无菌库存 + 产线在制全部顺流
   * 灌装成成品，totalWip 降到 epsilonBottles 以下即自动执行换型（清洗时长/换型费仍走上面两项，
   * 排空省的是料不是清洗）。口径详见交接文档 R6 节与 reserveChangeover/step 的注释。 */
  CONFIG.drainChangeover = { epsilonBottles: 1 };

  CONFIG.repairFee = 800;
               // 点选抢修单次费用，计入当前产品账本
  CONFIG.fixedCostPerHour = 1450;
       // 全厂固定成本（元/仿真小时）：人工+折旧，停线/换型期间照走
  /* 公用工程三分账（V6 修复：原来只有一个 energyKwh 却按电价折算水/蒸汽，单位与计价失真）。
   * perFlow = 每「瓶次流量」（totalFlow，见 step）的消耗量；价格各自独立，改价只改这里。
   * cipEvent / changeoverEvent = 一次 CIP / 一次换产清洗的整场消耗（水冲洗 + 蒸汽加热 + 泵电）。 */
  CONFIG.utilities = {
    water: { perFlow: 0.00006, pricePerM3: 4.5 },   // 用水：m³/瓶次流量 · 元/m³（工艺水+洗瓶+CIP 摊分）
    power: { perFlow: 0.008,   pricePerKwh: 0.72 }, // 用电：kWh/瓶次流量 · 元/kWh
    steam: { perFlow: 0.006,   pricePerKg: 0.30 },  // 蒸汽：kg/瓶次流量 · 元/kg（UHT 杀菌加热为主）
    cipEvent:        { waterM3: 2.4, powerKwh: 9,  steamKg: 160 },
    changeoverEvent: { waterM3: 6.0, powerKwh: 25, steamKg: 450 }
  };

  /* 性能预算（V6）：像素比上限 / 阴影贴图 / 动画 LOD / 自适应降级阈值，详见 buildScene 与 loop 的注释 */
  CONFIG.cameraMoveSpeed = 30;
          // 前进/后退移动速度（世界单位/真实秒，updateCamera 的 moveDir 平移段引用）
  CONFIG.perf = {
    pixelRatioCap: 1.75, mobilePixelRatioCap: 1.25, // 桌面/移动像素比上限（帧率友好优先于极致锐利）
    shadowMapSize: 2048, mobileShadowMapSize: 1024, // 旧版双档阴影贴图边长（R3 起仅作对照：阴影分级统一由 CONFIG.light.shadowTiers 管理，改档改那一处）
    lodDistance: 150, lodSkip: 3,                   // 相机距产线 > lodDistance 时，该线动画每 lodSkip 帧才更新一次（步长等比放大，速度不变）
    particleFactor: { high: 1, mid: 0.6, eco: 0.3, low: 0.3 }, // R4：粒子保留比例随画质档（__setShadowTier 同步 setDrawRange + 缩短每帧粒子更新循环）；R5 加 eco（移动低端档，与 low 同量级）
    /* R5 移动端独立低端档 mobileLow：触屏（pointer:coarse）或视口 <820 时整档生效——像素比上限 1.0、
     * 初始阴影 eco 档（512，见 CONFIG.light.shadowTiers.eco）、粒子 eco 0.3、LOD 距离收紧到 110；
     * 桌面判定与三档（high/mid/low）行为不变。判定在 buildScene 一次完成（window.__perfTier），
     * 自动降级从本档起步（mobileLow → 关阴影 → 像素比 0.85），手动恢复回本档（见 sampleFps / restoreQuality）。 */
    mobileLow: { pixelRatioCap: 1.0, shadowTier: "eco", lodDistance: 110 },
    /* R7 深砍 Draw Call：设备静态子件深合并开关与分桶阈值（mergeEquipmentStatic，见 buildScene 前 R7 一节）。
     * mergeMinBucket = 同组同材质签名至少几个网格才值得合并（1 件合并无收益反增一次构建开销）。 */
    mergeEquipmentStatic: true, mergeMinBucket: 2,
    lowFpsThreshold: 45, fpsSampleSeconds: 2        // 每 fpsSampleSeconds 采样一次帧率，低于阈值逐级降质（像素比→关阴影），只降不升
  };

  /* ---- R3 视觉真实感：光影体系 light + 材质分级 mats（改光影/材质只改这里，builder 禁止再散写魔法值） ----
   * 色温取向 = 工业冷白：主光略偏冷白、半球光天蓝/地灰绿，ACESFilmic 色调映射 + sRGB 输出，曝光 exposure 可调。
   * shadowTiers 阴影分级：high/mid = 阴影贴图边长，low = 0 表示关阴影；初始档按设备选（桌面 high / 移动 mid），
   * 自适应降级 1 级降 mid、2 级关阴影（loop 的 sampleFps 调 window.__setShadowTier，只降不升，与既有降级链一致）。
   * fog 与天空必须同源：fogColor 必须等于 skyHorizon，否则厂界处会出现雾色与天空的断层色带；
   * silhouette 远景剪影色略深于地平线，被雾冲淡后只剩空间参照、不抢主体。
   * envIntensity：buildScene 用程序渐变画布生成 PMREM 环境反射（无外部资源），全场 Standard 材质共用此强度——
   * 没有环境反射时高金属度只会发黑，不锈钢的镜面感全靠它，关掉它必须同步降低 mats 的 metal 值。 */
  CONFIG.light = {
    exposure: 1.02, sunColor: 0xf3f7ff, sunIntensity: 1.05,
    hemiSky: 0xdfeaf2, hemiGround: 0x565a4c, hemiIntensity: 0.75, ambientIntensity: 0.12,
    skyTop: "#5d87a0", skyHorizon: "#a9c2cf", skyGround: "#c7d5d3",
    fogColor: 0xa9c2cf, fogNear: 470, fogFar: 1000,
    silhouette: 0x8ba3b1,
    shadowTiers: { high: 2048, mid: 1024, eco: 512, low: 0 },   /* R5：eco=512 为移动低端档初始阴影（R5 前移动端只有 mid 1024 一档） */
    envIntensity: 0.55
  };

  /* 材质分级（粗糙度 rough / 金属度 metal）：M() 预设与各 builder 的独立材质一律从这里取——
   * stainless 不锈钢罐体（高金属低粗糙）/ steel 管道阀门 / machine 涂装机架 / frame 结构钢件 /
   * plastic 塑料件（瓶/箱）/ glass 玻璃（视镜/窗/护罩）/ epoxy 环氧地坪（生产区，带轻微反光）/ concrete 水泥（仓储/月台）。 */
  CONFIG.mats = {
    stainless: { rough: 0.16, metal: 0.85 }, /* R44:粗糙再降一档强化环境反射,与CONFIG.r44.light.stainlessRough同值 */
    steel:     { rough: 0.34, metal: 0.6 },
    machine:   { rough: 0.45, metal: 0.25 },
    frame:     { rough: 0.52, metal: 0.55 },
    plastic:   { rough: 0.55, metal: 0.0 },
    glass:     { rough: 0.08, metal: 0.1, opacity: 0.38 },
    epoxy:     { rough: 0.42, metal: 0.04 }, /* R44:环氧中粗糙带轻微反光,与CONFIG.r44.light.epoxyRough同值 */
    concrete:  { rough: 0.95, metal: 0.0 }
  };

  CONFIG.faultProbPerMin = 0.0016;
      // 每工位每分钟随机故障概率（期望约每 10 小时一台次）
  CONFIG.faultMinMinutes = 2;
 CONFIG.faultSpanMinutes = 4;
 // 故障时长 = Min + random × Span
  CONFIG.cipIntervalMinutes = 90;
       // CIP 触发间隔（杀菌机累计运行）
  CONFIG.cipDurationMinutes = 8;
        // 单次 CIP 时长
  CONFIG.simMinutesPerRealSecond = 0.55;
// 1× 速时：1 真实秒 = 0.55 仿真分钟（× S.speed 倍速）
  CONFIG.historySamples = 72;
           // 产能曲线保留点数
  CONFIG.sampleSteps = 5;
               // 产能采样聚合步数：每 sampleSteps 个 step 聚合 1 个曲线点（勿在 pushSample 写死）
  CONFIG.oeeAvailFloor = 0.55;
          // OEE 开动率下限：故障再多，开动率也不低于此值（避免早期样本把 OEE 压到 0）
  CONFIG.oeeFaultPenalty = 0.012;
       // OEE 开动率扣减：每发生 1 次故障，开动率 −此值
  CONFIG.oeePerfFloor = 0.55;
           // OEE 性能率下限：已有产出时性能率不低于此值（爬坡期不把 OEE 打穿）
  CONFIG.starvedRatio = 0.3;
            // 「饥饿」判定阈值：实际流量 < 额定能力 × 此比例且队列见底 → STARVED
  CONFIG.whBaseCases = 26;
              // 仓库初始存箱数（视觉）
  CONFIG.whExtraCases = 82;
             // 仓库随产量最多再增长的箱数（视觉）
  CONFIG.whBottlesPerCase = 300;
        // 每累计产出多少瓶，仓库视觉 +1 箱
  CONFIG.bottleneckWeights = { util:300, queue:0.6, fault:15000 };
 // 瓶颈评分权重（利用率/积压/故障置顶）
  CONFIG.defaults = { filler:800, tanks:2, supply:1600, sterilize:1600, orderTarget:30000, activeLines:2 };

  CONFIG.ranges = {                     // 调度台滑杆范围（min/max/step）：HTML 不写死，init 时由 applyRange() 注入
    filler:    { min:200,  max:1400,   step:50 },
    tanks:     { min:1,    max:4,      step:1 },   // max 受调配区实体罐数（4 台）限制，加罐需同步 buildUpstream 的 blendPos
    sterilize: { min:600,  max:2600,   step:100 },
    supply:    { min:300,  max:2600,   step:50 },
    order:     { min:5000, max:120000, step:5000 }
  }
;

/* 状态枚举（集中定义，禁止在业务代码里散写字符串）：
 * key 同时用作 STATUS_COLORS 的键与灯光/信息卡的语义标识，改名需全码同步。 */
var STATUS = { RUNNING:"run", FAULT:"fault", STARVED:"starved", BLOCKED:"blocked", CHANGEOVER:"changeover", IDLE:"idle", OFF:"off" };

