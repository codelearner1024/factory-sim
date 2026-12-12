"use strict";
/* R96 · CONFIG.r76 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R76 · 批次全生命周期档案 + 审计包四刷 =================
   * archive 落点 = 数据抽屉「批次追溯」区内、谱系卡之后（追溯区，交接文档
   * R76 节注明）：ba76Archive(key) 对单个批次只读汇算其全生命周期——调配
   * 段（开批 bornMin / 出料 dischargeMin 为 TRACE 谱系落账；八段序列与各段
   * 标称时长取 CONFIG.blendProcess 工艺定版，各段起止时刻谱系未落账、如
   * 实标「无落账」不推算）、灭菌段（STER37 段账 bornMin 入队 / startedMin
   * 上链 / doneMin 完成，等待 = 上链 − 入队两落账之差；链号只在段在链时
   * 有落账——段完成收口时 chain 复位、已完成段链号未留存，如实标无落账）、
   * 无菌罐驻留（入罐 = dischargeMin、出罐完成 = fillEnd，驻留 = 两者之差，
   * 与 R73 tk73Dwell73 同式；罐号按产品分区记账、未逐批落账，如实标无落
   * 账）、灌装（TRACE lines/fillStart/fillEnd/bottles）、质检（TRACE qc 谱
   * 系 12 字段之一的抽检落账）、码垛与入库（TRACE pallets 托号/货位 + 在
   * 库托直读 SLOTS 实存 inAtMin 按 R65 口径算当前库龄）、出库（pallets 的
   * wave/trip 落账；逐托出库时刻未落账、归属订单只有订单级 R68 FIFO 分摊
   * 口径（非逐单实测、更非逐批实测），批次级均如实标无落账不编造）。
   * 铁律：档案只读汇算零副作用、字段直读源台账既有落账、不重算不推测；
   * 存档零新增字段（全部数据源 TRACE/STER37/SLOTS 均已随档往返）。
   * auditPackVersion / auditNewFiles = 审计包四刷（R35 v1 / R49 v2 /
   * R58 v3 / R66 v4 沿革）：新纳 tanks.json（R73 罐组四格 tk73Agg）/
   * monthly.json（R72 月度十一节 monthly72Build）/ challenges.json（挑战
   * 二/三/四季状态与进度——本厂无独立「第一季」系统、另有 R30 新手任务
   * 链非挑战季，文件内 note 明示不编造）/ batches76.json（本项批次档案全
   * 量），共 23 份；auditUpgradedFiles = suppliers.json 为 R49 既有文件
   * 名、本轮按规格升级内嵌 R74 记分卡双窗口汇算（sup74Agg），不重复计
   * 数。verify 新增四项对账 tankDiff/supDiff/monthDiff/chalDiff 并入既
   * 有对账组。计时走仿真分钟（时间基准总表第 74 项）。 */
  CONFIG.r76 = {
    auditPackVersion: 5,
    auditNewFiles: ["tanks.json", "monthly.json", "challenges.json", "batches76.json"],
    auditUpgradedFiles: ["suppliers.json"]
  };
