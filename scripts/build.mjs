// R96 · 架构重构 Phase 2 拼接构建（Phase 1 拼接路线延续：节内分层 render 摘 ui、CONFIG 按 rNN 拆分合并、save 注册表、探针登记表）（参照 factory-skill build.mjs 极简路线：朴素拼接，无打包器）
// 源码真相 = src/ 模块文件；本脚本按原序拼接产出根目录 index.html（出货形态与 R94 相同：
// index.html + assets/three.min.js vendored 外链，three r128 原样不内联——内联会打破与
// R94 出货字节的等价证明），并产出 dev.html 分块入口（多 script 标签按序加载 src 模块，
// 备自托管，本期只产出不部署）。先校验、后写文件：校验不过不出货。
// 接缝说明：每个 JS 模块首行 '"use strict";' 是为 dev 分块加载保留严格模式的接缝行，
// 拼接进出货 IIFE 后为无副作用字符串字面量语句；core/three-guard.shipped.js 含顶层
// return，只能存在于出货 IIFE 内，dev 入口以条件加载整组模块等价替代（THREE 缺失时
// 整组不加载、只显示 fallback，与出货 return 语义一致）。
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import vm from "node:vm";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// [路径, 类型] 类型: html=文档片段 / js=JS 模块(首行 strict 接缝) / seam=仅出货接缝
const PARTS = [
  ["src/ui/head.html", "html"],
  ["src/ui/pull-guard.html", "html"],
  ["src/ui/dom.html", "html"],
  ["src/platform/three-loader.html", "html"],
  ["src/platform/main-open.html", "html"],
  ["src/core/prelude.js", "js"],
  ["src/core/three-guard.shipped.js", "seam"],
  ["src/core/config/base.js", "js"],
  ["src/core/config/r2.js", "js"],
  ["src/core/config/r8.js", "js"],
  ["src/core/config/r9.js", "js"],
  ["src/core/config/r10.js", "js"],
  ["src/core/config/r11.js", "js"],
  ["src/core/config/r12.js", "js"],
  ["src/core/config/r13.js", "js"],
  ["src/core/config/r14.js", "js"],
  ["src/core/config/r15.js", "js"],
  ["src/core/config/r16.js", "js"],
  ["src/core/config/r17.js", "js"],
  ["src/core/config/r18.js", "js"],
  ["src/core/config/r19.js", "js"],
  ["src/core/config/r20.js", "js"],
  ["src/core/config/r21.js", "js"],
  ["src/core/config/r22.js", "js"],
  ["src/core/config/r23.js", "js"],
  ["src/core/config/r24.js", "js"],
  ["src/core/config/r25.js", "js"],
  ["src/core/config/r26.js", "js"],
  ["src/core/config/r27.js", "js"],
  ["src/core/config/r28.js", "js"],
  ["src/core/config/r29.js", "js"],
  ["src/core/config/r30.js", "js"],
  ["src/core/config/r31.js", "js"],
  ["src/core/config/r32.js", "js"],
  ["src/core/config/r33.js", "js"],
  ["src/core/config/r34.js", "js"],
  ["src/core/config/r35.js", "js"],
  ["src/core/config/r37.js", "js"],
  ["src/core/config/r38.js", "js"],
  ["src/core/config/r42.js", "js"],
  ["src/core/config/r43.js", "js"],
  ["src/core/config/r44.js", "js"],
  ["src/core/config/r45.js", "js"],
  ["src/core/config/r46.js", "js"],
  ["src/core/config/r47.js", "js"],
  ["src/core/config/r48.js", "js"],
  ["src/core/config/r49.js", "js"],
  ["src/core/config/r50.js", "js"],
  ["src/core/config/r51.js", "js"],
  ["src/core/config/r52.js", "js"],
  ["src/core/config/r53.js", "js"],
  ["src/core/config/r54.js", "js"],
  ["src/core/config/r55.js", "js"],
  ["src/core/config/r56.js", "js"],
  ["src/core/config/r57.js", "js"],
  ["src/core/config/r58.js", "js"],
  ["src/core/config/r59.js", "js"],
  ["src/core/config/r60.js", "js"],
  ["src/core/config/r61.js", "js"],
  ["src/core/config/r62.js", "js"],
  ["src/core/config/r63.js", "js"],
  ["src/core/config/r64.js", "js"],
  ["src/core/config/r65.js", "js"],
  ["src/core/config/r66.js", "js"],
  ["src/core/config/r67.js", "js"],
  ["src/core/config/r68.js", "js"],
  ["src/core/config/r69.js", "js"],
  ["src/core/config/r70.js", "js"],
  ["src/core/config/r71.js", "js"],
  ["src/core/config/r72.js", "js"],
  ["src/core/config/r73.js", "js"],
  ["src/core/config/r74.js", "js"],
  ["src/core/config/r75.js", "js"],
  ["src/core/config/r76.js", "js"],
  ["src/core/config/r77.js", "js"],
  ["src/core/config/r78.js", "js"],
  ["src/core/config/r79.js", "js"],
  ["src/core/config/r80.js", "js"],
  ["src/core/config/r81.js", "js"],
  ["src/core/config/r82.js", "js"],
  ["src/core/config/r83.js", "js"],
  ["src/core/config/r84.js", "js"],
  ["src/core/config/r85.js", "js"],
  ["src/core/config/r86.js", "js"],
  ["src/core/config/r87.js", "js"],
  ["src/core/config/r88.js", "js"],
  ["src/core/config/r89.js", "js"],
  ["src/core/config/r90.js", "js"],
  ["src/core/config/r92.js", "js"],
  ["src/core/config/tail.js", "js"],
  ["src/core/state/products.js", "js"],
  ["src/core/state/aseptic.js", "js"],
  ["src/core/state/util-raw-wh.js", "js"],
  ["src/core/kernel/market.js", "js"],
  ["src/core/features/market-audit17.js", "js"],
  ["src/core/kernel/veh-sat.js", "js"],
  ["src/core/state/logi-slots.js", "js"],
  ["src/core/kernel/palletizer-pal.js", "js"],
  ["src/core/kernel/station-line.js", "js"],
  ["src/core/kernel/dual-line36.js", "js"],
  ["src/core/state/ledger.js", "js"],
  ["src/core/state/global-s.js", "js"],
  ["src/core/kernel/qc-orderq.js", "js"],
  ["src/core/kernel/penalty-eco-spares.js", "js"],
  ["src/core/kernel/shift-staff.js", "js"],
  ["src/core/features/dayrep.js", "js"],
  ["src/ui/features/dayrep-render.js", "js"],
  ["src/core/features/smed.js", "js"],
  ["src/ui/features/smed-render.js", "js"],
  ["src/core/state/trace.js", "js"],
  ["src/core/features/recall33.js", "js"],
  ["src/ui/features/recall33-render.js", "js"],
  ["src/core/features/raw-lots34.js", "js"],
  ["src/ui/features/raw-lots34-render.js", "js"],
  ["src/core/features/trace-audit34.js", "js"],
  ["src/ui/features/trace-audit34-render.js", "js"],
  ["src/core/kernel/pm.js", "js"],
  ["src/platform/probes/r15.js", "js"],
  ["src/core/kernel/blend-batch-bp.js", "js"],
  ["src/ui/log.js", "js"],
  ["src/core/kernel/changeover.js", "js"],
  ["src/ui/bindings-r10.js", "js"],
  ["src/ui/dispatch-r36.js", "js"],
  ["src/core/features/exp20-age.js", "js"],
  ["src/core/features/promo21.js", "js"],
  ["src/ui/features/promo21-render.js", "js"],
  ["src/core/features/stress22.js", "js"],
  ["src/ui/features/stress22-render.js", "js"],
  ["src/core/features/alert23.js", "js"],
  ["src/core/features/oee52-sub.js", "js"],
  ["src/ui/features/oee52-sub-render.js", "js"],
  ["src/core/features/alertc24.js", "js"],
  ["src/core/kernel/ster37-ster2.js", "js"],
  ["src/core/features/sched38.js", "js"],
  ["src/ui/features/sched38-render.js", "js"],
  ["src/core/kernel/palup.js", "js"],
  ["src/core/kernel/exp4.js", "js"],
  ["src/core/features/trend23.js", "js"],
  ["src/ui/features/trend23-render.js", "js"],
  ["src/core/kernel/step.js", "js"],
  ["src/core/kernel/derived.js", "js"],
  ["src/core/features/gate92.js", "js"],
  ["src/ui/kpi-render.js", "js"],
  ["src/render/scene-registry.js", "js"],
  ["src/render/zone97.js", "js"],
  ["src/ui/zone98-nav.js", "js"],
  ["src/render/build-realism42.js", "js"],
  ["src/render/build-realism43.js", "js"],
  ["src/render/build-realism44.js", "js"],
  ["src/render/build-realism45.js", "js"],
  ["src/render/build-realism46.js", "js"],
  ["src/render/build-realism47.js", "js"],
  ["src/core/features/r48-twin.js", "js"],
  ["src/core/features/r49-handover.js", "js"],
  ["src/ui/features/r49-handover-render.js", "js"],
  ["src/core/features/r50-water-targets.js", "js"],
  ["src/ui/features/r50-water-targets-render.js", "js"],
  ["src/platform/probes/r51-governance.js", "js"],
  ["src/core/features/r52-oee.js", "js"],
  ["src/ui/features/r52-oee-render.js", "js"],
  ["src/core/features/r53-shift-slot.js", "js"],
  ["src/ui/features/r53-shift-slot-render.js", "js"],
  ["src/core/features/r54-maint-cover.js", "js"],
  ["src/ui/features/r54-maint-cover-render.js", "js"],
  ["src/core/features/r55-demand-cost.js", "js"],
  ["src/ui/features/r55-demand-cost-render.js", "js"],
  ["src/core/features/r70-forecast-accuracy.js", "js"],
  ["src/ui/features/r70-forecast-accuracy-render.js", "js"],
  ["src/core/features/r71-calibration.js", "js"],
  ["src/ui/features/r71-calibration-render.js", "js"],
  ["src/core/features/r56-alarm.js", "js"],
  ["src/ui/features/r56-alarm-render.js", "js"],
  ["src/core/features/r57-cockpit.js", "js"],
  ["src/ui/features/r57-cockpit-render.js", "js"],
  ["src/core/features/r58-audit-big.js", "js"],
  ["src/platform/r59-perf.js", "js"],
  ["src/core/features/r60-trend.js", "js"],
  ["src/ui/features/r60-trend-render.js", "js"],
  ["src/core/features/r61-weekly.js", "js"],
  ["src/ui/features/r61-weekly-render.js", "js"],
  ["src/core/features/r72-monthly.js", "js"],
  ["src/ui/features/r72-monthly-render.js", "js"],
  ["src/render/r62-stage-readout.js", "js"],
  ["src/core/features/r63-order-structure.js", "js"],
  ["src/ui/features/r63-order-structure-render.js", "js"],
  ["src/core/features/r64-changeover-cost.js", "js"],
  ["src/ui/features/r64-changeover-cost-render.js", "js"],
  ["src/core/features/r65-age.js", "js"],
  ["src/ui/features/r65-age-render.js", "js"],
  ["src/core/features/r66-bottleneck.js", "js"],
  ["src/ui/features/r66-bottleneck-render.js", "js"],
  ["src/core/features/r67-logistics-util.js", "js"],
  ["src/ui/features/r67-logistics-util-render.js", "js"],
  ["src/core/features/r68-funnel.js", "js"],
  ["src/ui/features/r68-funnel-render.js", "js"],
  ["src/core/features/r79-fulfillment.js", "js"],
  ["src/ui/features/r79-fulfillment-render.js", "js"],
  ["src/core/features/r80-cashflow.js", "js"],
  ["src/ui/features/r80-cashflow-render.js", "js"],
  ["src/core/features/r81-suppression.js", "js"],
  ["src/ui/features/r81-suppression-render.js", "js"],
  ["src/core/features/r86-shelving.js", "js"],
  ["src/ui/features/r86-shelving-render.js", "js"],
  ["src/core/features/r82-handover-report.js", "js"],
  ["src/ui/features/r82-handover-report-render.js", "js"],
  ["src/core/features/r83-audit-verify.js", "js"],
  ["src/core/features/r84-health.js", "js"],
  ["src/ui/features/r84-health-render.js", "js"],
  ["src/core/features/r73-tank.js", "js"],
  ["src/ui/features/r73-tank-render.js", "js"],
  ["src/core/features/r74-supplier.js", "js"],
  ["src/ui/features/r74-supplier-render.js", "js"],
  ["src/core/features/r75-challenge4.js", "js"],
  ["src/ui/features/r75-challenge4-render.js", "js"],
  ["src/core/features/r85-challenge5.js", "js"],
  ["src/ui/features/r85-challenge5-render.js", "js"],
  ["src/core/features/r77-flood-csv.js", "js"],
  ["src/core/features/r78-scenario.js", "js"],
  ["src/core/features/r87-scenario2.js", "js"],
  ["src/core/features/r88-intensity.js", "js"],
  ["src/ui/features/r88-intensity-render.js", "js"],
  ["src/core/features/r89-review-pack.js", "js"],
  ["src/ui/features/r89-review-pack-render.js", "js"],
  ["src/core/features/r90-fefo.js", "js"],
  ["src/ui/features/r90-fefo-render.js", "js"],
  ["src/core/features/r92-readout.js", "js"],
  ["src/core/features/r76-archive.js", "js"],
  ["src/core/features/r69-levers.js", "js"],
  ["src/render/build-shell-upstream.js", "js"],
  ["src/render/build-aseptic-zone.js", "js"],
  ["src/render/build-line.js", "js"],
  ["src/render/build-warehouse-dock.js", "js"],
  ["src/render/build-palletizer.js", "js"],
  ["src/render/build-utilities.js", "js"],
  ["src/render/build-cip-qc.js", "js"],
  ["src/render/build-people.js", "js"],
  ["src/render/logistics-controller.js", "js"],
  ["src/render/build-safety-backdrop.js", "js"],
  ["src/render/merge-static.js", "js"],
  ["src/render/build-scene.js", "js"],
  ["src/render/update-scene.js", "js"],
  ["src/render/camera-tour.js", "js"],
  ["src/ui/info-card.js", "js"],
  ["src/ui/controls.js", "js"],
  ["src/render/fps-quality.js", "js"],
  ["src/render/profiling-farcull.js", "js"],
  ["src/core/kernel/cash29.js", "js"],
  ["src/platform/probes/r16.js", "js"],
  ["src/ui/big-screen.js", "js"],
  ["src/platform/probes/r17.js", "js"],
  ["src/platform/probes/r18-pump.js", "js"],
  ["src/platform/probes/r19.js", "js"],
  ["src/platform/probes/r20.js", "js"],
  ["src/platform/probes/r21.js", "js"],
  ["src/platform/probes/r22.js", "js"],
  ["src/platform/probes/r23.js", "js"],
  ["src/platform/probes/r24.js", "js"],
  ["src/core/features/demo25.js", "js"],
  ["src/platform/save.js", "js"],
  ["src/platform/probes/r25.js", "js"],
  ["src/core/features/mix26.js", "js"],
  ["src/ui/features/mix26-render.js", "js"],
  ["src/platform/probes/r26.js", "js"],
  ["src/platform/probes/r27.js", "js"],
  ["src/platform/probes/r28.js", "js"],
  ["src/core/features/review30-tasks.js", "js"],
  ["src/ui/features/review30-tasks-render.js", "js"],
  ["src/core/features/chal32.js", "js"],
  ["src/ui/features/chal32-render.js", "js"],
  ["src/ui/cmdk32.js", "js"],
  ["src/platform/probes/r29.js", "js"],
  ["src/platform/probes/r30.js", "js"],
  ["src/core/features/r31-review.js", "js"],
  ["src/core/features/r32-pallet-stack.js", "js"],
  ["src/platform/probes/r33.js", "js"],
  ["src/platform/probes/r34.js", "js"],
  ["src/core/features/sup35-auditpack.js", "js"],
  ["src/ui/features/sup35-auditpack-render.js", "js"],
  ["src/core/features/audit83-impl.js", "js"],
  ["src/core/features/csv77.js", "js"],
  ["src/platform/loop-boot.js", "js"],
  ["src/platform/probes/registry.js", "js"],
  ["src/platform/main-close.html", "html"],
];

function fail(msg) { console.error("build FAILED: " + msg); process.exit(1); }

// ---- 校验 1: 清单完整性（无重复、文件齐、非空、js 首行接缝、seam 恰一）----
const seen = new Set(); let seamCount = 0;
const texts = PARTS.map(([path, kind]) => {
  if (seen.has(path)) fail("duplicate part " + path);
  seen.add(path);
  const abs = join(ROOT, path);
  if (!existsSync(abs)) fail("missing part " + path);
  const text = readFileSync(abs, "utf8");
  if (!text.length) fail("empty part " + path);
  if (kind === "js" && !text.startsWith('"use strict";\n')) fail("js part lacks strict seam: " + path);
  if (kind === "seam") seamCount++;
  return text;
});
if (seamCount !== 1) fail("expected exactly 1 seam part, got " + seamCount);
if (!existsSync(join(ROOT, "assets/three.min.js"))) fail("assets/three.min.js missing");

// ---- 校验 2: 每个 JS 模块单独可解析（dev 分块加载有效性）----
PARTS.forEach(([path, kind], i) => {
  if (kind !== "js") return;
  try { new vm.Script(texts[i], { filename: path }); }
  catch (e) { fail("module parse error " + path + ": " + e.message); }
});

// ---- 校验 3: 拼接后主脚本整体可解析（按出货 IIFE 结构包裹后只解析不执行）----
const jsConcat = PARTS.map(([, kind], i) => (kind === "js" || kind === "seam") ? texts[i] : "").join("");
try { new vm.Script("(function(){\n" + jsConcat + "\n})();", { filename: "index-main.js" }); }
catch (e) { fail("concatenated main script parse error: " + e.message); }

// ---- 产出 1: index.html（原序拼接全部部件）----
const indexHtml = texts.join("");
if (!indexHtml.startsWith("<!doctype html>")) fail("index.html does not start with doctype");
if (!indexHtml.includes('<script src="assets/three.min.js"></script>')) fail("three loader tag missing");
if (!indexHtml.trimEnd().endsWith("</html>")) fail("index.html does not end with </html>");

// ---- 产出 2: dev.html（文档片段 + 条件加载整组 JS 模块）----
const devHead = PARTS.map(([path, kind], i) =>
  (kind === "html" && !path.endsWith("main-open.html") && !path.endsWith("main-close.html")) ? texts[i] : "").join("");
const moduleTags = PARTS.filter(([, kind]) => kind === "js")
  .map(([path]) => '<script src="' + path + '"><' + "/script>").join("");
// dev 垫片 3 的函数体自 cash29 源码抽取（单源防漂移）：seasonInfo29 是只读 CONFIG 的纯函数，
// r55/r70 求值期即调用（出货靠 IIFE 提升，dev 中 cash29 后加载）；提前整模块加载会改变
// 现金基线快照口径，故只预置此纯函数，cash29 加载时以同一定义覆盖。
const cash29Text = texts[PARTS.findIndex(([p]) => p === "src/core/kernel/cash29.js")];
const seasonFnMatch = cash29Text.match(/function seasonInfo29\(simMin\)\{[\s\S]*?\n\}/);
if (!seasonFnMatch) fail("seasonInfo29 not found in cash29.js for dev shim extraction");
const seasonFn = seasonFnMatch[0].replace("function seasonInfo29", "window.seasonInfo29 = function seasonInfo29") + ";";
const devLoader = "<script>\n" +
  "/* dev 分块入口: THREE 在场才按序加载全部 src 模块; 缺失时整组不加载只显 fallback,\n" +
  " * 与出货版 three-guard 顶层 return 语义一致 (document.write 保证解析期顺序执行)。\n" +
  " * 两处 dev 垫片 (出货版在单 IIFE 闭包内无此问题, 故只在 dev 入口):\n" +
  " * 1) 内核全局 var history 与 window.history (只读 getter) 撞名, 先重定义为可写数组;\n" +
  " *    本应用不使用 History API。\n" +
  " * 2) ui/bindings-r10 冷启动即调 refreshResume59 (出货靠 IIFE 内函数提升), 真实定义在\n" +
  " *    platform/r59-perf.js 后加载覆盖此桩; 冷启动 SAVE25 未定义、续档条默认隐藏,\n" +
  " *    桩返回 false 与原调用等价。\n" +
  " * 3) seasonInfo29 纯函数预置 (构建时自 core/kernel/cash29.js 抽取原文, 加载后同定义覆盖):\n" +
  " *    r55/r70 求值期调用, 出货靠 IIFE 提升。 */\n" +
  "if(window.THREE){\n" +
  "  Object.defineProperty(window, \"history\", { value: [], writable: true, configurable: true });\n" +
  "  window.refreshResume59 = function(){ return false; };\n" +
  "  " + seasonFn.replace(/\n/g, "\n  ") + "\n" +
  "  document.write(" + JSON.stringify(moduleTags).replace(/<\/script/g, "<\\/script") + ");\n" +
  "}\n" +
  "else { document.getElementById(\"fallback\").classList.add(\"show\"); }\n" +
  "<" + "/script>\n</body>\n</html>\n";
const devHtml = devHead + devLoader;

// ---- 全部校验通过才写文件 ----
writeFileSync(join(ROOT, "index.html"), indexHtml);
writeFileSync(join(ROOT, "dev.html"), devHtml);
const sha = createHash("sha256").update(indexHtml).digest("hex");
console.log("parts=" + PARTS.length +
  " js=" + PARTS.filter(([, k]) => k === "js").length +
  " index.html=" + Buffer.byteLength(indexHtml) + "B sha256=" + sha +
  " dev.html=" + Buffer.byteLength(devHtml) + "B");
