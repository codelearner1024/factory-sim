"use strict";
/* R96 · CONFIG.r83 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R83 · 审计包生成即校验（数据治理口径） =================
   * 审计包导出流程改「生成即校验」：24 份产出（包内 23 份文件 + R77 的
   * CSV 台账包）在序列化成字节后、触发下载前，逐份从字节重新解析
   * （JSON.parse / CSV 逐行），并按每份文件既有探针口径抽取关键合计
   * 与当前活台账独立重算核对（audit83Samples：每份 ≥ samplesPerFile=3
   * 个关键值，容差 tol——包内值为 r2/r3 取整、活值同式取整后比对）。
   * 全部一致才放行下载；任一不一致即阻断下载、在界面点名出问题的文件
   * 与字段（audit83BadText），不静默降级。校验结果写回 manifest
   * （auditPackFinalize83：version 升 auditPackVersion=7 / round R83，
   * 新增 verification 块 = 逐文件抽查结果 + 总 verdict + 校验时刻的
   * sim 时间）；包内文件集合、文件名与既有结构不变，仅 manifest 新增
   * 此块。CSV 捆绑下载同理先从字节重解析抽查（csvBundleVerify83）。
   * 校验纯只读核对、不回写任何台账（探针以指纹自证）；计时走仿真分钟
   * （时间基准总表第 81 项：校验时刻以 sim 时间入 manifest）。 */
  CONFIG.r83 = {
    auditPackVersion: 7,
    samplesPerFile: 3,
    tol: 0.02
  };
