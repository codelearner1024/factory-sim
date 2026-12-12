"use strict";
/* R96 · CONFIG.r14 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R14 码垛机参数（包装线末端 · 龙门整层码垛，改规格/速率只改这里） ----
   * 起因：此前成品瓶按产量直接「折托」出现在下线暂存位——没有码垛环节，托盘处理
   * 速度无从谈起（用户点名：线末应有码垛机）。本轮在包装下线簇建一台龙门式整层
   * 码垛机：整箱经进料输送带 → 成层台攒满一层 → 龙门抓手整层夹持 → 放到托盘上
   * 逐层码齐 → 满托沿出托辊道滑到下线暂存位，之后仍由入库 AGV 叉走上架（R9 链不变）。
   * 托盘规格（与既有守恒口径严格一致，改规格必须同步核对）：
   *   bottlesPerCase 12 瓶/箱 × casesPerLayer 5 箱/层 × layersPerPallet 5 层
   *   = 25 箱/托 × 12 = 300 瓶/托 = CONFIG.whBottlesPerCase（内核 PAL 有运行断言）。
   * 速率对齐：rateCasesPerMin 460 箱/分 ≥ 包装下线峰值——三线同开时 packRate
   *   1600 瓶/分/线 × 3 ÷ 12 瓶/箱 = 400 箱/分，运力比 1.15；默认负荷（2 线 ×
   *   灌装 800 瓶/分 = 1600 瓶/分 = 133 箱/分）运力比 3.45。成层与抓手周期并行
   *   （夹层后成层台立即续攒下一层，见 stepPalletizer 的 gripperLayer），故额定
   *   速率近乎即有效速率；满托滑出 slideDurMin 已计入运力核算（每托 25 箱的
   *   周期 5×(5/460)+0.008 ≈ 0.062 分 → 持续运力 400 箱/分量级，与下线峰值同级；
   *   且全厂可持续下线速率受上游调配/杀菌上限约束、远低于包装名义峰值，码垛机
   *   留有数倍余量）。故正常负荷下码垛机永远追得上、进料队列有界且可清空，
   *   不成为新瓶颈（证据口 window.__palletizer()）。
   * caseBufferCap 进料缓冲上限（箱，输送带 + 成层台可视容量）：满时未成箱的瓶暂存
   *   于 PAL.bottleBank（不丢瓶、不越过缓冲凭空成托），腾空后按额定速率追赶清空。
   * cycleClampAt / cycleReleaseAt 抓手周期内夹层 / 整层落托的时刻（0~1）；
   * slideDurMin 满托沿出托辊道滑到暂存位的时长（仿真分钟）。
   * pos = 码垛工位坐标（托盘位/成层台）。 */
  CONFIG.r14 = {
    bottlesPerCase: 12, casesPerLayer: 5, layersPerPallet: 5,
    rateCasesPerMin: 460, caseBufferCap: 60,
    cycleClampAt: 0.3, cycleReleaseAt: 0.8, slideDurMin: 0.008,
    pos: { x: 66.6, palletZ: -16.5, formZ: -11.2 }
  };
