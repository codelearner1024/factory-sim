"use strict";
/* R96 · CONFIG.r49 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R49 打包轮参数（班次交接记录 + 审计包清单刷新，改这里） ----
   * handover = 交接班记录：换班时刻（R13 班制：白班 08:00 / 夜班 20:00 交界）由 step
   * 的跨界判定点调用 handoverMake49 生成结构化记录，内容全部取自交接当时真实状态
   * （未结故障/维修、BP 在制批次与阶段、双线产品与无菌罐水位、临期/已迟订单、
   * 待执行 CIP、原料告警）——生成只读、零副作用；keepMax = 交接节保留条数（倒序可查，
   * 超出移出最老一条，存档往返同口径）；接班确认只在最新记录上记 ackedMin，不阻塞
   * 任何生产判定。订单临期阈值沿用 CONFIG.r12.dueWarnMinutes（60 分，与订单卡同口径），
   * 不在此另立第二套。 */
  CONFIG.r49 = {
    handover: { keepMax: 30 }
  };
