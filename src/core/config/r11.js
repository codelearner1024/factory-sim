"use strict";
/* R96 · CONFIG.r11 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R11 打包轮参数（界面偏好会话内保持 / SMED 换型计时 / 人员任务化，改节奏只改这里） ----
   * crewSpeed 任务人员步行速度（场景单位/秒，巡检工人 2.0~2.6 同量级）；maintSpeed 维修工
   * 赶赴故障点略快；qcSampleSec 质检员在取样点的取样停留（真实秒，纯视觉，与抽检事件同源、
   * 不产生第二次随机）；smedHistoryCap SMED 换型记录保留条数。 */
  CONFIG.r11 = {
    crewSpeed: 2.6, maintSpeed: 3.1,
    qcSampleSec: 3.5,
    smedHistoryCap: 10
  };
