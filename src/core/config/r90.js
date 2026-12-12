"use strict";
/* R96 · CONFIG.r90 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ================= R90 · 原料批次效期与 FEFO 清单（仓储 FEFO 先到期先出原则） =================
   * 起因 = 原料批次台账（R34 建账、R35 带供应商、上游批次体系）此前只服务
   * 谱系反查与原料召回，看不见「哪批料快到期了」——真实仓储的批次管理
   * 正是按效期 FEFO（First-Expired-First-Out，先到期先出）排队与预警。
   * 本轮在仓储/原料区原料覆盖节后新增「批次效期」节（#fefo90Meta /
   * #fefo90List，R59 懒渲染登记 fefo90）。
   * 数据源铁律：人口 = RAWLOTS34.lots 既有落账——入库时刻 arrivedMin 与
   * 剩余量 qty 只读既有值、不回溯编造（汇算不调 rawLotInit34 /
   * rawLotResync34，不触发任何收敛改写）；某批 arrivedMin 无落账
   * （null / 非有限）时该批如实列「无落账」、到期/剩余/状态不编造且不
   * 计入到期统计（计数口径在节内注明）。
   * 到期时刻 = arrivedMin + 保质期 × 1440；保质期 = 本 CONFIG 按物料
   * 类别给值（shelfDaysByCat）——为模型参数、非实测，节内明示。类别由
   * fefo90CatOf 派生：本厂原料为单一罐区池（R2/R34/R54 既有口径、多
   * 产品共用同一原料罐），当前仅 rawSyrup 一类，保质期表按类别预留
   * 多值结构、新增类别只改此表与派生函数。
   * 剩余天数 = (到期 − S.simMin) ÷ 1440（生产日）；状态：剩余 ≤ 0 =
   * 已过期、≤ nearDays（7 生产日）= 临期、其余 = 正常（恰界按含等号判，
   * 探针以恰 7.00 天与已过期合成批次验判定）。清单默认按到期时刻升序
   * = FEFO 序（无落账批次殿后、同到期按批号升序）。
   * 本节只做清单与预警显示，不改变既有出库/消耗机制：领料 FIFO 在
   * R34 rawLotDrain34（同类别同保质期下 FIFO 序与 FEFO 序一致，若类
   * 别保质期不同导致两序不一致，本节以 FEFO 序提示、不动出库）。纯只
   * 读汇算、零新状态、零新存档字段（RAWLOTS34 随 raw34 既有字段往
   * 返，r90assert.saveOk 以存档信封无 fefo90 字段把关）。读数口
   * window.__r90()，探针口 window.__r90Probe.fefoRun90，回归包
   * window.__r90Check()（断言链扩至 r36–r90）。计时：无独立计时（时
   * 间基准总表第 88 项）。 */
  CONFIG.r90 = {
    shelfDaysByCat: { rawSyrup: 180 },   /* 保质期（生产日）· 按物料类别给值 · 模型参数非实测 */
    catNames: { rawSyrup: "罐区原料" },
    defaultCat: "rawSyrup",              /* 单一罐区池当前唯一类别（fefo90CatOf 派生口） */
    nearDays: 7,                         /* 临期阈值：剩余 ≤ 7 生产日 */
    listCap: 60                          /* 节内清单列示上限（FEFO 序前 N 批；计数与读数口走全集） */
  };
