"use strict";
/* R96 · CONFIG.r44 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  CONFIG.r44 = {
  light: {
  panelY: 11.6, cleanPanel: 0xeaf3fb, cleanGlow: 0xf4faff, warmPanel: 0xffc98a, warmGlow: 0xffe3b0, cleanTint: 0xdcebf5,
  cleanPanelPos: [[-6,-13],[6,-13],[18,-13],[-6,13],[6,13],[18,13]],
  warmBayPos: [[100,-20],[100,10],[100,40],[62,0]],
  stainlessRough: 0.16, epoxyRough: 0.42 },
  link: { pulseSec: 2.4, pulseColor: 0x2fbf8f, camDur: 1.35 },
  areas: {
  workshop: { label: '生产车间（罐区/调配/UHT/灌装/包装）', rect: [-118,-58,66,44] },
  finishedWh: { label: '成品库（货架区+下线暂存）', rect: [66,-34,134,34] },
  rawWh: { label: '原辅料库（原料罐区+卸料）', rect: [-150,-30,-118,30] },
  power: { label: '动力站（水处理/空压/锅炉/冷库北带）', rect: [-118,-58,110,-44] },
  target: { workshop: 10, finishedWh: 4, rawWh: 1.5, power: 0.8 } }
  };
