"use strict";
/* R96 · CONFIG.r85 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R85 · 挑战第五季（CHAL85，挂 R76–R84 新系统） =================
   * 四条全挂既有台账读数时判定、不新建第二套计数（沿 R64/R75 先例），窗口
   * 均为近 winDays=7 个生产日（simMin 日界，与第四季罐组生产周同界口径）：
   * fillMinRate / fillMinOrders = 履约达标——R79 订单满足率 d7 窗（到期未
   * 撤销订单、FIFO 分摊归属口径）瓶数满足率 ≥ 0.90；到期订单 < 5 单判样
   * 本不足、只显进度不判负（沿第四季供应商卡先例；样本门为本季自有值，
   * 与 r79.minSample 的节内标注门槛分开）。
   * chatMaxRatio / chatMinTriggers = 报警治理见效——R77 逐次触发日志
   * （log77 只含通过触发、被抑制不入账，R81 口径）窗口内按来源分组，
   * 重复数 = 触发数 − 来源数（每来源首触不计重复），抖动重复占比
   * ≤ 0.20；通过触发 < 10 次判样本不足不判负。
   * 现金纪律为双判据（无参数、阈值同为 0）：(a) 窗口内现金余额最低点
   * ≥ 0——DAYREP.history 归档 data.cashEnd（R29 落账、dayIdx 在窗口内）
   * 逐点取最小并入当前派生余额 cashBalance29()；(b) R80 展望窗口最低
   * 点 cf80Agg().minBal ≥ 0（展望现值）。两条独立成立才达标。
   * archNodes = 档案完整——窗口内灌装完成（TRACE.fillEnd 落入窗口）的
   * 批次逐批走 R76 ba76Archive 取九节点（开批 / 八段出料 / 灭菌段完成 /
   * 驻留 / 灌装 / 质检 / 码垛 / 入库 / 出库）落账齐全度，齐全率 = 100%
   * 才达标；完成批次为 0 判样本不足不判负。判定全为纯函数 + 只读汇算、
   * 零副作用（探针指纹自证），进度随存档 chal85 字段往返。计时走仿真
   * 分钟（时间基准总表第 83 项）。 */
  CONFIG.r85 = {
    winDays: 7,
    fillMinRate: 0.90,
    fillMinOrders: 5,
    chatMaxRatio: 0.20,
    chatMinTriggers: 10,
    archNodes: 9
  };
