"use strict";
/* R96 · CONFIG.r67 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R67 · 物流设备利用率（沿 R66 忙时账范式） =================
   * 对象 = 室内 AGV 群（D.agvs 4 台）/ 月台叉车群（D.forklifts 2 台：dock 装车 +
   * yard 外场短驳）/ 龙门码垛机（PAL 单台）。忙时账 LU67 在既有事件/步进点同点
   * 累计：AGV/叉车在车辆步进点（updateScene 车辆段，vdt = 车辆时钟仿真秒）按
   * 「步前位置 → 步后位置」实测位移与步后任务/载荷状态增记（忙 = AGV 有在途
   * 任务、叉车位移中或持托作业中；移动 = 本步实测位移 > 0；载荷移动 = 移动且
   * 载荷在车），码垛在 step 内与 bn66Tick66 同点按 palletizerState 增记；任务
   * 计数在既有完成事件点同点落账（AGV = agvFinishTask、叉车装车 = 月台叉车
   * truck 装车兑现点与 WH.outCases 同点、外场短驳 = yard pick 放托点、码垛 =
   * PAL.completed 增量点），事件流 LU67.events 同点追加（上限 evCap 滚动）。
   * 窗口 = 当日（archiveDay 翻页点 lu67ArchiveDay67 与 bn66ArchiveDay66 同点
   * 快照 dayBase + 车辆窗口时长清零；码垛窗口时长复用 BN66.dayElapsed 同钟）。
   * 利用率 = 当日忙时 ÷ 当日窗口时长（仿真分钟），钳 [0,1]；空驶占比 = 空载
   * 移动 ÷ 总移动（空载 + 载荷 = 总移动恒等）。读数时绝不瞬时采样回算忙时。 */
  CONFIG.r67 = {
    evCap: 600,
    fleetNames: { agv: "室内 AGV 群", fork: "月台叉车群", pal: "龙门码垛机" }
  };
