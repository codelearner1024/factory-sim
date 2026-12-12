"use strict";
/* R96 · CONFIG.r28 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R28：作业态 DrawCall 攻坚 + 防撞断言常驻化 ----
   * workTarget/idleTarget = R25 复检口径（全厂俯瞰 · 桌面档 · __perfSnapshot 读
   * renderer.info.render.calls 含阴影通道）：作业态 = 四线满配生产 + 装车进行中。
   * runtimePostProcess：运行时新建的几何（第 4 条线完工事件点）必须补走建场后
   * 处理三件（阴影投射体审计 / 静态子件深合并 / farCull 重收），与建场三线同口径。
   * navGate（B 项）：防撞断言常驻口径——车辆侧无豁免（vehicleExempt 恒 false），
   * 人员仅 crewWork 作业接触单列（半径 = r27.crewWorkRadius）；判定读 __r27Probe
   * .navRun() 两段的最小值与 neg 计数，豁免外任一负值即不通过（见 __r28Probe.navGate）。 */
  CONFIG.r28 = {
    workTarget: 800, idleTarget: 650,
    runtimePostProcess: true,
    truckLoadInstances: 8,   /* 卡车装载箱实例数（与原逐件网格同位同序：count = 应显数） */
    navGate: { vehicleExempt: false, crewExemptKey: "crewWork" }
  };
