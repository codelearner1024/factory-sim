"use strict";
/* R96 · CONFIG.r17 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R17 打包轮参数（DrawCall 活页面实测清零 + 大屏总览模式 + 市场账目核对，改口径只改这里） ----
   * DrawCall 实测（A 项）：口径与 R15/R16 完全一致——全厂俯瞰机位 · 桌面档 ·
   * window.__perfSnapshot() 读 renderer.info.render.calls（含阴影通道），待机目标沿用
   * CONFIG.r16.idleTarget（≤650）；实测由构建环境内同栈 Chromium 自跑活页面取得
   * （不再依赖平台审计服务），待机/生产中两值 + 分区贡献前五写当轮交付汇报与
   * #perfSource 来源说明，不在本节预填。
   * 大屏模式（B 项）：bigScreen.orbitSecondsPerLoop = 沿导览轨迹（tourCurvePos/Tgt）
   * 低速环视一圈的真实秒数（导览全程约 72 秒且带解说停留，大屏关停留、只匀速巡航，
   * 取 96 秒更慢）；warnDueMinutes = 当前单剩余交期低于此值时大屏 KPI 带出临近提示。
   * 进入大屏不暂停生产（step 照常），退出恢复进入前的面板显隐（只加/去 body.big-mode，
   * 不碰 R6 独立隐藏与 UIPREFS）。
   * 市场核对（C 项）：marketAudit.tolYuan = 逐笔重算 procure 与台账/日报对账的容差（元，
   * 覆盖浮点累加误差）；核对口径见 [M1] R17 节：procure 台账 = Σ（实到量 × 基准价 ×
   * 完成时指数）（MARKET.buysLog 逐笔留痕重算）；varCost 差值构成 = 质检隔离报废与
   * 换型清线报废按 product.cost 全额计入 varCost 时内嵌的原料部分（AUDIT17 留痕），
   * 正常产量部分 varCost 只含非原料成本——两项相加与 varCost 总额的残差应 ≈ 0。 */
  CONFIG.r17 = {
    bigScreen: { orbitSecondsPerLoop: 96, warnDueMinutes: 60 },
    marketAudit: { tolYuan: 0.5 }
  };
