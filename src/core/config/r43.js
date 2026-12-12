"use strict";
/* R96 · CONFIG.r43 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R43 · 真实感对表（二）：人员净化动线 / 工人分区 PPE / CIP 四罐对表 =================
   * 依据：同轮调研报告（2026-10-23，源：GB 14881-2013 人员净化与分区着装条款 / 食品人员净化操作
   * 规范实例 / CIP 厂商标准配置）。口径标注：净化动线序列（更衣→洗手消毒→风淋）与「穿与区域清洁
   * 程度相匹配的工作服」为规范硬原则；风淋 ≥30 s、洗手池数量、CIP 罐容 500–4,000 L 为行业惯例值。
   * 实现全在 buildRealism43 + makeWorker 的 ppe 参数，读数口 window.__r43()、探针 window.__r43Probe、
   * 回归包 window.__r43Check()。净化间为纯视觉隔断：不登记障碍、不改任何人员/车辆既有路线。 */
  CONFIG.r43 = {
    suite: { x0: -13.5, x1: -5.5, z0: 27, z1: 43, wallH: 2.7,          /* 净化间群：南接人行道、北出风淋接洁净间气锁门 */
             rooms: ["一更 · 换鞋更衣", "二更 · 洁净服", "洗手消毒", "风淋室 · 双门互锁"] },
    ppe: { hairnet: 0xd7e6f5,                                          /* 发网帽色（浅蓝白，贴合扁帽替代安全盔） */
           clean:  { vest: 0xf5f2e8, suit: true,  mask: true  },       /* 清洁区：白连体服 + 发网 + 口罩 */
           quasi:  { vest: 0x5b8dd9, suit: false, mask: false } },     /* 准清洁区：蓝工装 + 发网 */
    cip: { concX: [-36, -33], concZ: -44.6, valves: 6,                  /* 浓酸/浓碱配制小罐位 + 阀阵阀门数 */
           tankPlates: ["酸罐", "碱罐", "热水罐", "回收水罐"],          /* 标准四罐（与 buildCipStation 罐位同序） */
           /* CIP 程序阶段（报告 1.4 标准时序）：按 cipLeft 占总时长比例派生，阶段色脉冲挂此表——
            * 预冲洗（水绿）→ 碱洗（紫）→ 中间水冲（水绿）→ 酸洗（浅紫）→ 终冲洗（水蓝）→ 热水消毒（红） */
           phases: [ { to: 1.00, id: "pre",    name: "预冲洗 · 常温水", color: 0x00A651 },
                     { to: 0.88, id: "alkali", name: "碱洗 1–2% NaOH · 60–80℃", color: 0x7D3C98 },
                     { to: 0.55, id: "mid",    name: "中间水冲", color: 0x00A651 },
                     { to: 0.45, id: "acid",   name: "酸洗 · 60–80℃", color: 0xb07cc6 },
                     { to: 0.25, id: "final",  name: "终冲洗 · 纯水至中性", color: 0x38bdf8 },
                     { to: 0.12, id: "hot",    name: "热水消毒 >90℃", color: 0xE60012 },
                     { to: 0.00, id: "hot",    name: "热水消毒 >90℃", color: 0xE60012 } ] },
    ppeZones: {   /* B 项动态换装（巡逻人员按当前所在区即时换色，简化说明见 R43 文档节） */
      clean:   { vest: 0xe8f1f2, leg: 0xe8f1f2, head: "hairnet", mask: true  },   /* 清洁区：连体洁净服浅色 + 发网 + 口罩 */
      quasi:   { vest: 0xf5f2e8, leg: 0xd8dee2, head: "hairnet", mask: false },   /* 准清洁区：白工装 + 发网 */
      general: { vest: 0x3f6fb5, leg: 0x2e3a42, head: "helmet",  mask: false }    /* 一般区：蓝工装 + 安全盔 */
    },
    util: { dryerX: [-55.8, -54.2], dryerZ: -47, coolRoofY: 9.35, coolX: [70, 82, 94], coolZ: -56, roShellRows: 3 },  /* D 动力站辨识件 */
    tags: { states: ["运行中", "已清洁", "待清洗"] }                     /* E 状态挂牌三态（纹理预生成、按真实状态切换） */
  };
