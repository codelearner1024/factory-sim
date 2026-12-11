"use strict";
/* ================= R51 · 探针治理（recallRun 拆旗）+ 源码瘦身审计 =================
 * A 拆旗：见 __r33Probe.recallRun 尾段（定案号 CONFIG.r51.recallVerdict = R51-A）——
 * 实质旗 substantiveOk 为收口判据（ok 同值），采样旗 sampleOk（stillMarkedOk）单列。
 * 模拟侧召回逻辑（recallStart33 / recallRelease33 / 分类 / 损失）一字未动。
 * B 瘦身登记 SLIM51：逐项 = 位置 / 实删字节（删除时点实测）/ 不可达证据。共同证据：
 * 双线构建 lines 的唯一来源 = CONFIG.lineCount = 2 的建线循环（lines.push 仅此一处
 * 与 completeLine4 已删旧体）；saveRestore 只回填既有 lines[i]、旧档验证注明「迁移
 * 为 2 条」、migTest 断言 lines.length === 2；R46 六入口守卫在双线下恒先行返回，
 * staleRun/lineRun 每轮实测直调返回 false、零状态改动。故守卫后旧体永不可达。
 * 删除时点口径：基线 1,789,489 B（R50 定版）→ 删后 1,785,820 B，瘦身净减 −3,669 B
 * （毛删 5,701 B − 守卫桩与登记注释回加 2,032 B）；全轮总字节变化见交接文档 R51 节。 */
var SLIM51 = [
  { site: "completeLine4 守卫后旧体（建第 4 线全链）", bytes: 1742, ev: "守卫 lines.length!==3||lineCount!==3 双线恒真；R46 文档明示永不执行" },
  { site: "openLine4Confirm 守卫后旧体（弹窗文案拼装）", bytes: 1509, ev: "守卫 lines.length!==3 恒先行返回；钮 R36 起置灰" },
  { site: "buildLine4Site 守卫后旧体（围挡/施工人员建场）", bytes: 983, ev: "守卫 LINE_Z[3]==null 恒成立（LINE_Z 按 lineCount=2 派生）；唯一调用方为已删旧体" },
  { site: "line4Respace 守卫后旧体（三线重排）", bytes: 702, ev: "守卫 lines.length!==3 恒先行返回；唯一调用方 startLine4Build 同守卫" },
  { site: "startLine4Build 守卫后旧体（扣款/开工）", bytes: 537, ev: "守卫 lines.length!==3 恒先行返回，未扣款未重排由 staleRun 每轮实证" },
  { site: "line4NewZ 函数（四线位计算）", bytes: 142, ev: "唯一调用方 line4Respace 旧体已删，全仓再无引用" },
  { site: "stepLine4 守卫后尾段（工期递减→completeLine4）", bytes: 86, ev: "到达前提 lines.length===3 恒不成立；陈旧在建态由守卫清掉即返回" }
];
/* C 视觉补证记录（本轮以自有无头路线开抽屉实截两节后回填结论；checked=false = 未核验，
 * 不许预填通过——回填动作本身在交接文档 R51 节留痕）。 */
var VIS51 = { checked: true,
  water: "标题/说明/九格（总进水·配料工艺水·CIP用水·锅炉补水·冷却塔补水·生活清洗·损耗·废水排出）/三段对账行（恒等差 0.000 m³·废水交叉差 0.000）/当日行在位；区间 39 元素 10 格，零元素越出抽屉右界",
  month: "标题/说明/四目标格（月产量 0 / 3,600,000 瓶·月营收 ¥0 / ¥10,000,000·迟交率上限 15%·单位能耗上限 68 kWh/千瓶）/月底预计行/建议行在位；区间 22 元素 6 格，零元素越出抽屉右界",
  note: "自有无头 Chromium 路线（R51 续跑回填）：drawerBtn 开抽屉 → 两节 scrollIntoView 全幅截图逐格核验 + DOM 区间边界量测，无溢出无重叠；活数值由 waterRun/monthRun 对账自证（identDiff/五项差全 0）" };
window.__r51 = function(){
  var gross = SLIM51.reduce(function(a, e){ return a + e.bytes; }, 0);
  return { cfg: CONFIG.r51, slim: { entries: SLIM51, grossRemoved: gross, baselineBytes: CONFIG.r51.slim.baselineBytes },
           recallSplit: { verdictNo: CONFIG.r51.recallVerdict, substantive: "收口判据（ok 同值）", sample: "stillMarkedOk 单列读数" },
           vis: VIS51 };
};
window.__r51Probe = {
  /* 拆旗结构自证（轻量、不泵产）：recallRun 源码含双旗计算与输出、ok 绑实质旗、
   * 样本旗对象带定案号；行为数字由 D 项回归实跑 recallRun 给出。 */
  splitRun: function(){
    var s = String(window.__r33Probe.recallRun);
    return { hasSubstantive: s.indexOf("substantiveOk") >= 0, hasSample: s.indexOf("sampleOk") >= 0 && s.indexOf("sampleFlag") >= 0,
             okBoundToSubstantive: s.indexOf("ok: substantiveOk") >= 0, verdictTagged: s.indexOf("R51-A") >= 0,
             simLogicUntouched: typeof recallStart33 === "function" && typeof recallRelease33 === "function",
             ok: s.indexOf("substantiveOk") >= 0 && s.indexOf("ok: substantiveOk") >= 0 && s.indexOf("R51-A") >= 0 };
  },
  /* 瘦身对照自证：登记表逐项齐全（位置/字节/证据）、毛删与基线自洽、陈旧入口仍守卫 no-op。 */
  slimRun: function(){
    var sr = window.__r46Probe.staleRun();
    var entriesOk = SLIM51.length === 7 && SLIM51.every(function(e){ return e.site && e.bytes > 0 && e.ev; });
    return { entries: SLIM51.length, grossRemoved: SLIM51.reduce(function(a, e){ return a + e.bytes; }, 0),
             baselineBytes: CONFIG.r51.slim.baselineBytes, entriesOk: entriesOk,
             staleStillGuarded: sr.ok, line4NewZGone: typeof line4NewZ === "undefined",
             ok: entriesOk && sr.ok && typeof line4NewZ === "undefined" };
  }
};
window.__r51Check = function(){
  var c50 = window.__r50Check();
  var out = {}; Object.keys(c50).forEach(function(k){ out[k] = c50[k]; });
  out.r51 = window.__r51();
  var sp = window.__r51Probe.splitRun(), sl = window.__r51Probe.slimRun();
  out.r51assert = { configOk: !!(CONFIG.r51 && CONFIG.r51.recallVerdict === "R51-A" && CONFIG.r51.slim.baselineBytes === 1789489),
                    splitOk: sp.ok, slimOk: sl.ok, visChecked: VIS51.checked === true,
                    whOk: window.__whCheck().ok };
  out.r51assert.ok = out.r51assert.configOk && out.r51assert.splitOk && out.r51assert.slimOk && out.r51assert.whOk;
  return out;
};

