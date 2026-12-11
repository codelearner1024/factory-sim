"use strict";
/* ================= R58 · 审计包二刷 + 大屏补卡 + 组跑纪律固化 =================
 * 【A 项 · 审计包二刷】buildAuditPack35 按现行台账集合再刷新（清单口径版本
 * v3 / round R58）：新增 shifts53.json（R53 班次汇算行 + 关键合计）、
 * forecast55.json（R55 到达台账 + 回测 + 下一日预测落值）、alarms56.json
 * （R56 报警在册/活跃/留痕 + 事件流），共 16 份；auditPackVerify35 逐份以
 * 包内关键合计与源台账现读对账（shiftDiff/forecastDiff/almDiff/evDiff 应
 * = 0）。情景推演仍不进包（R49 已定理由：纯读数推演无落账数据，沿用
 * manifest.excluded 不变）。
 * 【B 项 · 大屏补卡】big58() 与 R57 驾驶舱同纪律：双线 OEE 直读
 * oee52Agg("day") + oee52Rates、未确认紧急直读 almCritUnacked56()、明日
 * 预测直读 fc55Forecast()——只搬运不重算；renderBigBand 在既有刷新点把三
 * 值写进大屏第二行（#bbOee58/#bbAlm58/#bbFc58），第一行七项与预警行零改动。
 * 【C 项 · 组跑纪律固化】GROUPRUN58 为组跑执行口的规范清单：每项场景探针
 * 标注独立页执行（page = "independent"）；固定条款——「同页首测红旗须独立
 * 页复跑 + 基线对照后才许定案」；ecoVerdictRun 标注相位敏感性（沿 R52-B
 * 定案口径：两段窗口须对齐生产相位，判据不变）。三项均为读数/呈现层，
 * 无新增仿真计时（时间基准总表第 56 项）。 */
function big58(){
  var agg = oee52Agg("day");
  var oeeLines = agg.sums.map(function(c, i){ var r = oee52Rates(c); return { line: lines[i].name, oee: r.oee, avail: r.avail, perf: r.perf, qual: r.qual }; });
  var fc = fc55Forecast();
  return { oee: oeeLines, critUnacked: almCritUnacked56(),
           fcDay: fc.dayIdx, fcOrders: fc.orders, fcBottles: fc.bottles, fcCorr: fc.corr };
}
var GROUPRUN58 = [
  { probe: "soakRun(20000) 守恒", page: "independent" },
  { probe: "navGate5 五连", page: "independent" },
  { probe: "traceAudit 谱系自检", page: "independent" },
  { probe: "queueRun 双链灭菌", page: "independent" },
  { probe: "schedRun 排产建议", page: "independent" },
  { probe: "dualRun 双线分工", page: "independent" },
  { probe: "五本对账 + ESG 三行 + 水平衡", page: "independent" },
  { probe: "satRun 满意度", page: "independent" },
  { probe: "shipStdRun(3,1) 出库链速标准窗", page: "independent" },
  { probe: "drawRun DrawCall 双态", page: "independent" },
  { probe: "saveRoundTrip 存档往返", page: "independent" },
  { probe: "demoRun 演示日", page: "independent" },
  { probe: "tourRun 24 站", page: "independent" },
  { probe: "recallRun（R51-A 拆旗口径）", page: "independent" },
  { probe: "rawSpanRun 原料召回两段", page: "independent" },
  { probe: "oeeRun / shiftRun / slotRun", page: "independent" },
  { probe: "maintRun / coverRun", page: "independent" },
  { probe: "fcRun / ucRun", page: "independent" },
  { probe: "alarmRun / replayRun", page: "independent" },
  { probe: "dashRun 驾驶舱 / audit58Run / big58Run", page: "independent" },
  { probe: "bnRun66 瓶颈雷达 / audit66Run 审计包三刷（R66 新增）", page: "independent" },
  { probe: "luRun67 物流利用率（R67 新增）", page: "independent" },
  { probe: "fnRun68 履约漏斗（R68 新增）", page: "independent" },
  { probe: "leverRun69 推演扩杠杆（R69 新增）", page: "independent" },
  { probe: "accRun70 预测精度台账（R70 新增）", page: "independent" },
  { probe: "calRun71 预测校准建议（R71 新增）", page: "independent" },
  { probe: "monthlyRun72 月度经营评审（R72 新增）", page: "independent" },
  { probe: "tankRun73 罐组运营（R73 新增）", page: "independent" },
  { probe: "scoreRun74 供应商绩效记分卡（R74 新增）", page: "independent" },
  { probe: "chalRun75 挑战第四季（R75 新增）", page: "independent" },
  { probe: "archiveRun76 批次档案 / audit76Run 审计包四刷（R76 新增）", page: "independent" },
  { probe: "floodRun77 报警洪水分析 / csvRun77 CSV 导出包（R77 新增）", page: "independent" },
  { probe: "scenRun78 情景剧本开局指纹/守恒/存档互通/标准局不变（R78 新增）", page: "independent" },
  { probe: "scenRun87 剧本扩容 极寒淡季指纹/成品预置落账/守恒 + 产线会战预购台账恒等/双线预设/存档互通/标准局零增量（R87 新增）", page: "independent" },
  { probe: "fillRun79 订单满足率 OTIF/Fill-Rate（R79 新增）", page: "independent" },
  { probe: "cfRun80 七日现金流展望 五分项重算/贷款逐笔/余额恒等/最低点（R80 新增）", page: "independent" },
  { probe: "suppRun81 报警同源重复抑制 三态/恒等/洪水口径/关态指纹（R81 新增）", page: "independent" },
  { probe: "handRun82 交接班报告 七节同窗重算/边界归属/只读指纹/HTML 同源（R82 新增）", page: "independent" },
  { probe: "healthRun84 数据体检 七项同口径对齐/只读指纹 + mutRun84 篡改定位（R84 新增）", page: "independent" },
  { probe: "chalRun85 挑战第五季 四卡双态/样本门/现金双判据/源台账重算（R85 新增）", page: "independent" },
  { probe: "shelveRun86 报警搁置 搁置中落账/到期解除/三路恒等/日志留痕（R86 新增）", page: "independent" },
  { probe: "intRun88 单位产品强度 四项分子分母重算/算术复核/窗口不重叠/零产量无 NaN（R88 新增）", page: "independent" },
  { probe: "packRun89 经营复盘包 同状态冻结比对/顾问逐字摘录/体检未运行不代跑/来源清单六项齐备（R89 新增）", page: "independent" },
  { probe: "fefoRun90 原料批次效期与 FEFO 集合对账/到期算术/FEFO 单调/计数重算/边界状态/无落账列示（R90 新增）", page: "independent" },
  { probe: "gateRun92 零产出哨兵 三态（全线停用点名停用/在灌批冻结待检/正常开局不误触发）+ 边沿单条告警 + 开线恢复自动消警 + 瓶颈闸门纠偏（R92 新增）", page: "independent" },
  { probe: "ecoVerdictRun", page: "independent", note: "相位敏感（R52-B 定案）：两段窗口须对齐生产相位、关段等料产量 0 与 ECO/ESG 本体无关；判据沿 R52-B 净口径不变，不因组跑改判据" }
];
var PROBE_CLAUSE58 = "同页首测红旗须独立页复跑 + 基线对照后才许定案";
window.__r58 = function(){
  return { cfg: CONFIG.r58, big: big58(), groupRun: GROUPRUN58, clause: PROBE_CLAUSE58,
           auditFiles: buildAuditPack35().manifest.files.map(function(f){ return f.name; }) };
};
window.__r58Probe = {
  /* A 项探针：审计包二刷——16 份齐、三份新文件在册、manifest v3/R58、verify
   * 校验和全对 + 既有对账（采购/利润/ESG 恒等）+ 新文件关键合计与源台账逐份
   * 对账差全 = 0、推演排除注沿用。 */
  audit58Run: function(){
    var pack = buildAuditPack35();
    var v = auditPackVerify35(pack);
    var names = pack.files.map(function(f){ return f.name; });
    var has = function(n){ return names.indexOf(n) >= 0; };
    return { fileCount: names.length, files: names, verify: v, round: pack.manifest.round, version: pack.manifest.version,
             hasShifts: has("shifts53.json"), hasForecast: has("forecast55.json"), hasAlarms: has("alarms56.json"),
             excludedNoted: !!(pack.manifest.excluded && pack.manifest.excluded.length),
             ok: names.length >= 16 && has("shifts53.json") && has("forecast55.json") && has("alarms56.json")
                 && pack.manifest.version >= 3 && v.shaOk   /* R66 口径更新：清单三刷后份数/version 只设下限（R58 三份在册 + 核心对账判据不变，沿 R49 auditRun49 宽容先例）；清单现行口径由 __r66Probe.audit66Run 按 19 份 / version 4 / round R66 严格把关 */
                 && v.procureDiff < 0.01 && v.profitDiff !== null && v.profitDiff < 0.01 && v.esgIdentDiff !== null && v.esgIdentDiff < 0.01
                 && v.shiftDiff !== null && v.shiftDiff < 0.01 && v.forecastDiff !== null && v.forecastDiff < 0.01
                 && v.almDiff !== null && v.almDiff < 0.01 && v.evDiff !== null && v.evDiff < 0.01 && !!(pack.manifest.excluded && pack.manifest.excluded.length) };
  },
  /* B 项探针：大屏三卡逐项与源节同源现读对账差 = 0——OEE 对
   * oee52Rates(oee52Today()) 独立重算、报警对 almCritUnacked56、预测对
   * fc55Forecast；再实开大屏验第二行三格 DOM 落值与 big58() 格式化一致、
   * 第一行七格仍在位；聚合指纹纯度。 */
  big58Run: function(){
    var b = big58();
    var oeeInd = lines.map(function(l, i){ return oee52Rates(oee52Today()[i]).oee; });
    var oeeDiff = 0;
    b.oee.forEach(function(o, i){ var x = o.oee, y = oeeInd[i]; if(x == null && y == null) return; oeeDiff = Math.max(oeeDiff, Math.abs((x || 0) - (y || 0))); });
    var fc = fc55Forecast();
    var diffs = { oee: oeeDiff, alm: Math.abs(b.critUnacked - almCritUnacked56()),
                  fcOrders: Math.abs(b.fcOrders - fc.orders), fcBottles: Math.abs(b.fcBottles - fc.bottles) };
    var maxDiff = Math.max(diffs.oee, diffs.alm, diffs.fcOrders, diffs.fcBottles);
    var fpA = maintFp54(); big58(); var fpB = maintFp54();
    var wasBig = BIG.on;
    if(!wasBig) enterBigScreen(); else renderBigBand();
    var dom = { oee: ($("bbOee58") || {}).textContent || "", alm: ($("bbAlm58") || {}).textContent || "", fc: ($("bbFc58") || {}).textContent || "",
                row1: ["bbProduct", "bbTotal", "bbOee", "bbProfit", "bbStock", "bbOrder", "bbSat"].every(function(id){ return !!document.getElementById(id); }) };
    var domOk = dom.oee.indexOf("%") >= 0 || dom.oee.indexOf("—") >= 0;
    if(!wasBig) exitBigScreen();
    return { diffs: diffs, maxDiff: maxDiff, pure: fpA === fpB, dom: dom,
             ok: maxDiff === 0 && fpA === fpB && domOk && dom.row1 && dom.alm.indexOf("条") >= 0 && dom.fc.indexOf("瓶") >= 0 };
  },
  /* C 项探针：组跑清单纪律——每项标注独立页、固定条款原文在册、eco 项带
   * 相位敏感标注且不改其判据口径。 */
  groupRun58: function(){
    var allInd = GROUPRUN58.every(function(g){ return g.page === "independent"; });
    var eco = GROUPRUN58.filter(function(g){ return g.probe.indexOf("ecoVerdict") === 0; })[0];
    return { items: GROUPRUN58.length, allIndependent: allInd, clause: PROBE_CLAUSE58,
             ecoNote: eco ? eco.note : null,
             ok: allInd && !!eco && /相位敏感/.test(eco.note || "") && PROBE_CLAUSE58.indexOf("独立页复跑") >= 0 };
  }
};
window.__r58Check = function(){
  var c57 = window.__r57Check();
  var out = {}; Object.keys(c57).forEach(function(k){ out[k] = c57[k]; });
  var pack = buildAuditPack35();
  var v = auditPackVerify35(pack);
  out.r58 = { big: big58(), auditFileCount: pack.files.length };
  out.r58assert = { configOk: !!(CONFIG.r58 && CONFIG.r58.auditPackVersion === 3 && CONFIG.r58.probeDiscipline === "independent-page"),
                    auditOk: pack.files.length >= 16 && pack.manifest.version >= 3 && v.shaOk   /* R66 口径更新：清单三刷（19 份 / version 4）后份数与 version 改下限判定，R58 三份关键对账判据不变；现行清单严格口径见 r66assert.auditOk */
                             && v.shiftDiff !== null && v.shiftDiff < 0.01 && v.forecastDiff !== null && v.forecastDiff < 0.01
                             && v.almDiff !== null && v.almDiff < 0.01 && v.evDiff !== null && v.evDiff < 0.01,
                    bigPanelOk: ["bbOee58", "bbAlm58", "bbFc58"].every(function(id){ return !!document.getElementById(id); }),
                    groupOk: GROUPRUN58.length >= 20 && GROUPRUN58.every(function(g){ return g.page === "independent"; }),
                    whOk: window.__whCheck().ok };
  out.r58assert.ok = out.r58assert.configOk && out.r58assert.auditOk && out.r58assert.bigPanelOk && out.r58assert.groupOk && out.r58assert.whOk;
  return out;
};

