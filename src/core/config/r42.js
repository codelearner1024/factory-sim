"use strict";
/* R96 · CONFIG.r42 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R42 · 真实感对表（一）：卫生三区 / 地面划线 / 管道介质标识 / Andon 三色塔灯 =================
   * 依据：同轮调研报告《真实工厂与优秀 3D 案例参考》（2026-10-23，源：GB 12695-2016 / GB 14881-2013 /
   * GB 7231-2003（内容已并入 GB 2894-2025）/ 洁净行业惯例 / OSHA 划线解读 / Krones·PepsiCo·图扑案例）。
   * 口径标注：三区划分与压差梯度 = 规范分区原则 + 许可审查惯例（灌装间 ISO 7 背景 / +10 Pa、准清洁 +5 Pa）；
   * 划线线宽 100 mm 与人行净宽 1.2–1.5 m = 中国工厂 5S 惯例值（非国标强制）；管道色 Hex = 报告给出的
   * Three.js 近似渲染值（国标只给色名/色号，不当规范值引用）。实现全在 buildRealism42 + 地面贴图分区，
   * 读数口 window.__r42()、探针 window.__r42Probe、回归包 window.__r42Check()。 */
  CONFIG.r42 = {
    zones: {   /* rect = [x0, z0, x1, z1] 世界坐标，边界对齐既有功能分区（罐区垫/杀菌链垫/产线带） */
      clean:   { color: "#c9d6c4", band: "#2fbf8f", rect: [-14, -27, 24, 27],  label: "清洁作业区 · 灌装/封盖" },
      quasi:   { color: "#87977f", band: "#7fb069", rect: [-74, -44, 46, 34],  label: "准清洁区 · 调配/UHT/无菌罐" },
      quasiCip:{ rect: [-42, -58, -8, -44] },                                   /* CIP 站（清洗液侧）同属准清洁区 */
      general: { color: "#969e97", label: "一般作业区 · 包装/仓储/月台" }        /* = 地面水泥基底色 */
    },
    markings: { defaultOn: true,           /* 大屏模式默认开（= 默认值），抽屉可显隐 */
      lineW: 0.1,                          /* 主车道黄边线宽 100 mm（1:1 米制） */
      walkW: 1.4,                          /* 人行绿道净宽（惯例区间 1.2–1.5 m） */
      yellow: 0xF5C518, walkGreen: 0x2E9E5B, white: 0xF2F2F2, red: 0xD32F2F, black: 0x23272b, corridor: 0x9fb6bd },
    pipes: { steam: 0xE60012, air: 0xB5B5B5, water: 0x00A651, gas: 0xFFD200,  /* GB 7231：蒸汽大红/空气淡灰/水艳绿/气体中黄 */
             cip: 0x7D3C98,               /* 酸/碱 = 紫 */
             ringLen: 0.22,               /* 色环长（规范 150 mm，略放大保可读） */
             hazardLen: 0.5 },            /* 浓酸碱危险带：黄带 + 两侧黑环 */
    cleanroom: { x0: -2, x1: 22, halfD: 5.2, h: 5.6, doorX0: -3.2, doorX1: -0.2 },  /* 灌装 Bloc 玻璃罩（每线，x 覆盖灌装+封盖、南墙留人员气锁门洞） */
    corridor: { x0: -4, x1: 24, z0: 25.6, z1: 28.0 },                              /* 2 号线洁净间外侧参观走廊（宽 2.4 m） */
    andon: { segH: 0.34, segW: 0.36, poleH: 2.7,                                  /* 塔灯：emissive 小几何批量合并、零点光源 */
             on:  { r: 0xff2213, y: 0xffc400, g: 0x00c853 },
             off: { r: 0x38120d, y: 0x38300e, g: 0x10301c }, pole: 0x23272b }
  };
