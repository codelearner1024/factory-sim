"use strict";
/* R96 · CONFIG.r22 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R22 打包轮参数（压力测试场景包 + 排班人力深化） ----
   * stress：四场景——rawCutHours 罐车停运时长（仿真小时，期间罐车状态机冻结、禁下单，
   *   罐存硬撑、断料如实发生）；powerOutMin 全厂停电时长（仿真分钟，触发瞬间产线在制
   *   按 powerScrapFrac 报废走例外报废口径、杀菌队列与无菌库存/调配在制保压保留，
   *   复电后 powerRampMin 分钟爬坡期产能 ×powerRampFactor 按开机顺序恢复）；
   *   powerScrapFrac 的报废池 = 未灭菌全在制（产线 queue+capQ + 杀菌/调配队列），
   *   已灭菌 ASEPTIC.stock 保压不报（见 startStress 的 power 分支注释）；
   *   surgeDurationMin 爆单时长（到达间隔 ×surgeIntervalFactor、单规模 ×surgeSizeFactor，
   *   与满意度/促销因子并存相乘）；chainGapMin 连环故障第二台滞后分钟、两台时长
   *   chainDurMin。恢复耗时 = 触发 → 效果结束且恢复判据达成（见 stressTick），与损失
   *   （Δ报废×现价全成本 + Δ罚金 + Δ备件费，全部既有台账量做差）一并进 STRESS.records、
   *   日志与日报。场景计时全走仿真分钟（时间基准总表第 21 项）。
   * staffing：白/夜班各三档——labor 人工成本系数（accrueShiftLabor 按段乘）、repair
   *   故障/保养倒计时速度系数（精简慢、加强快）、qc 抽检节拍系数（elapsed 按系数累计，
   *   精简班抽检变稀）。默认双班 standard（系数全 1，与 R21 及以前逐值一致）。 */
  CONFIG.r22 = {
    stress: { rawCutHours: 3, powerOutMin: 45, powerScrapFrac: 0.5, powerRampMin: 10, powerRampFactor: 0.5,
              surgeDurationMin: 480, surgeIntervalFactor: 0.5, surgeSizeFactor: 2,
              chainGapMin: 10, chainDurMin: [26, 34] },
    staffing: { tiers: {
      lean:       { name: "精简", labor: 0.7,  repair: 0.6, qc: 0.6 },
      standard:   { name: "标准", labor: 1.0,  repair: 1.0, qc: 1.0 },
      reinforced: { name: "加强", labor: 1.45, repair: 1.5, qc: 1.4 }
    } }
  };
