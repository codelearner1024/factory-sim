"use strict";
/* R96 · CONFIG.r48 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R48 · 数字孪生：情景推演 + 昼夜节律 =================
   * whatif = 情景推演（对标调研报告案例 1 PepsiCo×Siemens 孪生 what-if）：纯读当前台账
   * 基线、用模拟自身公式（nominalCapPerMin 名义瓶颈产能 / dueOffsetMin 交期核定 /
   * CONFIG.r12.penaltyPerMinute 罚金 / satArrivalInterval+satSizeFactor 到达期望 /
   * CONFIG.r35 乙供应商提前期 / marketUnitPrice 原料现价）向前推演 horizonMin 一个
   * 生产日；推演零副作用（不写任何台账/状态），输出逐项标注假设来源、明示非实测。
   * daynight = 昼夜光照节律：与 R47 光伏曲线 pvDaylightFactor47 同源（正午满发=昼间
   * 峰值、夜间发电 0=夜间氛围），只调既有 3 盏基础光源与既有材质参数，零新增光源。 */
  CONFIG.r48 = {
    whatif: { horizonMin: 1440,                       /* 推演周期：一个生产日（仿真分钟） */
              demandMultMin: 0.7, demandMultMax: 1.5, /* 需求倍率范围（乘到达率期望） */
              rawFluctMin: -0.20, rawFluctMax: 0.30,  /* 原料价波动范围（乘原料单价） */
              supDelayMaxMin: 30,                     /* 乙供应商延迟加码上限（分钟） */
              defMult: 1.0, defFluct: 0, defDelay: 0 },
    daynight: { duskWarm: 0xff9448,                   /* 黄昏暖调目标色（日光 lerp 目标） */
                warmBand: 0.45,                       /* 暖调带：日光因子 < 此值且 >0 时按比例染暖 */
                warmLerp: 0.6,                        /* 暖调最大混合比 */
                lampBoost: 0.40 }                     /* 夜间灯面相对醒目：灯面色倍增上限（×(1+此值×夜混)） */
  };
