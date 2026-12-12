"use strict";
/* R96 · CONFIG.r51 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R51 · 探针治理与源码瘦身 =================
   * recallVerdict = recallRun 拆旗定案号（R51-A）：实质旗为收口判据、采样旗
   * （stillMarkedOk，在途托伪影）单列读数。slim = 源码瘦身口径：基线字节 =
   * R50 定版源码（v48），只删有不可达证据的守卫后旧体，逐项登记 SLIM51。
   * vis = R50 新节视觉补证口径（自有无头路线开抽屉截两节核验，结论入 VIS51）。 */
  CONFIG.r51 = {
    recallVerdict: "R51-A",
    slim: { baselineBytes: 1789489 },
    vis: { sections: ["wbTotal50", "mtFin50"] }
  };
