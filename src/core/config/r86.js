"use strict";
/* R96 · CONFIG.r86 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R86 · 报警搁置（ISA-18.2 shelving 口径 · 与 R81 抑制双杠杆） =================
   * 起因 = ISA-18.2 报警治理有两根杠杆：R81 已落「同源重复抑制」（系统自
   * 动按窗判定）；另一根是操作员主动的「搁置 shelving」——已知原因的报
   * 警源（如已派工维修的设备、已知的库龄积压）在一段时间内不再逐次打
   * 扰值班，但账不能消失。本轮在 almTick56 触发同点、R81 抑制判定之
   * 前加搁置判定（搁置优先于抑制）：按「来源 source」设搁置（与 R77/
   * R81 分组同口径），时长三档 = durMin1（240 仿真分钟）/ durMin2
   * （720 仿真分钟）/ 至本班结束（shiftInfoAt 当刻 remain 推得班末）。
   * 搁置期内该源触发尝试落账为「搁置中」：逐源计数 bySrc + 总计
   * shelved + 逐次搁置日志 log{ min, key, source, level }（上限
   * logKeep 滚动），不记通过（不 count++、不入 log77、不刷新
   * raisedMin）、不记抑制（不更新 R81 的 st81.last）。治理恒等扩为
   * 三路：attempts = passed + suppressed + shelved（supp81Agg.
   * identOk 已扩三路，洪水节新增搁置读数行同式可查）。搁置的开始、
   * 手动提前解除、到期自动解除三类事件都写入搁置事件流 events
   * { min, type, source, untilMin }（上限 evKeep 滚动）并同步生产日
   * 志留痕（审计可查）；到期解除由 almTick56 每拍扫描生效集（simMin
   * ≥ untilMin 即解除），多源可独立搁置。铁律：无任何搁置生效时判
   * 定恒不搁置、触发落账与既有基线逐值不变（探针 shelveRun86 以无
   * 搁置基线段 + 指纹自证）。搁置状态（逐源计数 / 生效集 / 日志 /
   * 事件流）随 alm56 存档整体往返（saveRestore 显式回填 shelve86；
   * FSIM_SAVE v1 不变，旧档无此字段按全空重新起算）。与 R56 单条报
   * 警「搁置 120 分」（items 状态 shelved、管单条显示生命周期）分
   * 工：本轮管整源触发治理，两者互不改写。计时走仿真分钟（时间基
   * 准总表第 84 项）。 */
  CONFIG.r86 = {
    durMin1: 240,       /* 搁置时长档一（仿真分钟） */
    durMin2: 720,       /* 搁置时长档二（仿真分钟）；档三 = 至本班结束（无数值、读数时按班次推得） */
    logKeep: 4000,      /* 逐次搁置日志保留上限（与 R81 logKeep 同式滚动） */
    evKeep: 400         /* 搁置事件流保留上限（start/manual/auto 三类） */
  };
