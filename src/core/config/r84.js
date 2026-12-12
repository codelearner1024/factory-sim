"use strict";
/* R96 · CONFIG.r84 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R84 · 数据体检（七项只读自检面板） =================
   * 复盘区交接班报告后新增「数据体检」节：一键运行七项只读自检，逐项
   * 列示名称 / 结论（通过 / 异常）/ 实测值，异常点名到具体检查与数值：
   * ① 守恒残差——常驻守恒口径 __whCheck（仓库恒等式 库存 = 期初 + 入
   * − 出）+ 瓶账（累计成品 S.finished vs 分产品台账 Σfinished）；
   * ② 五本账交叉残差（逐本列示）——罚金账（产品台账 Σfine vs 结算台
   * 账 ORD63 逐单 Σfine）/ 现金账（派生余额 cashBalance29 vs 期初 +
   * Σ产品利润 + 净借款 + 应付利息逐项重算）/ 采购账（marketAudit 常驻
   * 对账三方 + 变动成本残差）/ 召回账（成品段 totalRecallLoss vs
   * RECALL.events Σloss、上游段 totalRawRecallLoss34 vs RAWREC34 事
   * 件流 ΣlossUpstream）/ 成本账（uc55Agg 当日段分类合计 vs 台账成本
   * 做差，R55 常驻口径）；③ 谱系完整率——常驻自检 traceAudit34 既有
   * 结论（六项硬断言 + 字段填充率），直调既有函数不另算第二份；
   * ④ 订单台账一致（R63 口径）——到达侧 SAT.arrivals vs 到达台账
   * FC55（同点落账两路）、结算侧 ORD63.settled vs ORDERS_DONE /
   * ORD50 / MIXSTAT 逐产品与迟交三路互证；⑤ 报警日志完整——log77 逐
   * 次触发时刻落账率（带时刻条数 ÷ 日志条数）+ R81 抑制恒等
   * attempts = passed + suppressed（supp81Agg 既有汇算 + 逐源合计复
   * 核）；⑥ 存档格式健全——当前状态经 saveBuildEnvelope 内存序列化
   * → JSON 重解析往返，saveValidate 全口径 + 字段数与关键值一致；
   * ⑦ 断言链总状态——__r83Check() 聚合 r36–r83 全部 rXXassert（45
   * 键，chainKeys），全真才算通过、本轮 r84assert 不自含防递归。
   * 架构铁律：能复用常驻检查函数的（守恒 / 谱系 / 采购 / 成本 / 抑制
   * / 断言链）一律直调既有函数取数，不另写会漂移的第二份口径；仅外
   * 部探针才有的交叉（罚金 / 现金 / 召回 / 订单三路）在面板内按同口
   * 径只读汇算，并由探针 healthRun84 证明面板读数与外部独立重算差
   * = 0。面板纯只读（指纹自证）；体检含断言链全量聚合为重型汇算，
   * 只在点「运行」时执行，平时节内只显最近一次结论（renderKpis 懒构
   * 建门内只渲染缓存结果、不自动重跑）。计时：无独立计时（时间基准
   * 总表第 82 项）。 */
  CONFIG.r84 = {
    tol: 0.02,          /* 金额类交叉残差容差（¥，与 R83 校验 tol 同值） */
    bottleTol: 0.01,    /* 瓶账守恒残差容差（瓶，两路浮点累加序位尾差） */
    chainKeys: 45       /* 断言链聚合键数（r36–r83 的 rXXassert 在册数） */
  };
