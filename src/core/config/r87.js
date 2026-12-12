"use strict";
/* R96 · CONFIG.r87 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R87 · 剧本扩容（R78 剧本系统续册 · 两新剧本） =================
   * 沿 R78 全部规矩：只用既有参数与既有机制拼装、无新系统无后门、增量
   * 清单在选局界面逐条明示（scen78Defs78 由本 CONFIG 现场生成）、剧本存
   * 档与标准局同格式互通（FSIM_SAVE v1 不变、scen78 元状态同字段往返）、
   * 标准局零增量逐值不变（scen78Apply 仍先走真实复位路径再施增量）。
   * ④ 极寒淡季 winter：winterDoy = 冬季谷底日序——seasonInfo29 需求因子
   * = 1 + demandAmp·cos(2π(doy−peakDoy)/360)，doy = peakDoy + 180 时 cos
   * 恰 −1、需求 = 1 − demandAmp = ×0.70、价格 = 1 − priceAmp = ×0.85（纯
   * 派生、与旺季达峰同式对称）；winterStockPallets = 成品库存预置（逐产
   * 品托数，走既有入库落账路径 scen87PostPallets87——与 AGV putXfer 落
   * 位同点同式：taken/seq/productId/batchKey=null 期初库存/inAtMin/
   * slot53OnPut/WH.inCases++/syncWhStock，仅无物理运单与谱系托记录、
   * 与种子托 batchKey=null 同口径）；winterRawLevel = 原料开局液位（充
   * 裕、> 安全线 safetyFrac，批账由 rawLotResync34 既有 resync 收敛）；
   * 现金与订单不设增量（= 标准局，清单如实列示）。
   * ⑤ 产线会战 battle：预购 = 开局即调用既有购买函数 startSter2Build37
   * 本人（与手动点「新建第二灭菌链 → 确认投资」逐字同一代码路径：费用
   * CONFIG.r37.ster2.costYuan 计入当前产品台账 fixedCost、现金派生同额
   * 扣减、工期 buildMinutes 走既有 stepSter2 施工推进），不直接改
   * STER2 状态绕过台账；battleLinePids = 双线预设产品（[1 号线, 2 号
   * 线]，走既有本线换型 setLineProduct36——开局在制为零、无清线报废，
   * 本线停 CO_MINUTES 换型后生效）；battleOrders = 中等规模预置单（逐
   * 单走 scen78Enqueue78 既有到达落账点，合计 70,000 瓶 vs 旺季
   * 172,000 瓶）。计时走仿真分钟（时间基准总表第 85 项）。 */
  CONFIG.r87 = {
    winterDoy: 315,
    winterRawLevel: 0.92,
    winterStockPallets: [
      { pid: "lemon", pallets: 16 }, { pid: "orange", pallets: 12 },
      { pid: "cola", pallets: 8 }, { pid: "soda", pallets: 6 }
    ],
    battleLinePids: ["cola", "soda"],
    battleOrders: [
      { pid: "cola", target: 28000 }, { pid: "soda", target: 26000 }, { pid: "lemon", target: 16000 }
    ]
  };
