"use strict";
/* R96 · CONFIG.r23 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R23 打包轮参数（告警中心 + 班次产量目标 + 停机原因分析） ----
   * targetUtilization：班次产量目标 = 当前产品名义瓶颈产能（nominalCapPerMin，与交期
   *   核定同源、含班次产能系数）× 班长（720 分）× 此利用率——目标随产品/开线数/班次
   *   自动核定，不写死瓶数；进度按班次实例起点对 S.finished 做差（交接自动换班重计）。
   * satWarnBelow：满意度低于此值进告警中心；stageFullPallets：下线暂存达到此托数
   *   进告警（码垛出托快于入库节拍的钉满预警）；alertLogDedupeMin：同一严重告警
   *   写生产日志的去重窗（仿真分钟，文本数字归一后同键才算同一条）。 */
  CONFIG.r23 = {
    targetUtilization: 0.62,
    satWarnBelow: 60,
    stageFullPallets: 6,
    alertLogDedupeMin: 240,
    /* line4（A 项 · 产能扩容投资）：只许建一次——费用进当前产品台账、工期走仿真时钟；
     * 开工先把既有三线按 spacingAfter 重排让位（LINE_Z 由 [-40,0,40] 变 [-40.5,-13.5,13.5,40.5]），
     * 新线在南侧新线位（z=40.5）施工（围挡+施工人员、该线位不可用），完工 buildLine(3) 原位建线。
     * trend（B 项 · 多日经营趋势）：日报归档上限（旧口径 7），归档条目带结构化 data（与摘要同源做差）。 */
    line4: { costYuan: 120000, buildMinutes: 360, spacingAfter: 27 },
    trend: { historyCap: 30 }
  };
