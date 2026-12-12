# 食品饮料工厂模拟 · 源码管理仓库（镜像）

这是工件「食品饮料工厂模拟 MVP」（space: mvp）的**源码版本管理仓库**。

## 为什么是镜像仓库
工件本体存放在平台管理目录（ts-spaces/mvp），只能通过工件构建工具修改，本身没有 git 历史。
本仓库在每轮构建交付后，把当时的 `index.html` + `assets/` + `space.json` 同步进来并提交，
于是获得完整的 git 提交记录、diff 与标签；它就是这个项目的版本账本。

## 结构（R95 Phase 1 起 src/ 为源码真相；R96 Phase 2 节内分层；R97 Phase 3 分区渲染）
- `src/` — 模块源码（按 ARCHITECTURE_PLAN_V2 §4.2 函数簇切分：`core/config/`（R96 Phase 2 起：base 基础键 + rNN 每轮一文件 + tail 尾部键，构建按原序合并回同一 CONFIG）、`core/state`（文件头有状态清单注释）、`core/kernel`、`core/features/*` 每轮一节（汇算/探针/assert；render* 已摘至 `ui/features/*-render.js`）、`render/`（含 `zone97.js` 九区 manifest 与总览/当前/相邻三档图层调度，新区只加清单条目）、`ui/`、`platform/`（save 存档注册表 SAVE_CAPTURE_REGISTRY96、probes/registry.js 探针登记表）。改代码改这里，不要直接改 `index.html`。
- `scripts/build.mjs` — 朴素拼接构建（无打包器）：先校验（清单完整性 / 每模块单独可解析 / 拼接后主脚本可解析）再写文件；按原序拼接 `src/` 产出根目录 `index.html`，并产出 `dev.html` 分块入口（多 script 标签按序加载 `src/` 模块，备自托管）。用法：`node scripts/build.mjs`。
- `index.html` — 构建产物（出货形态：index.html + assets/three.min.js）。函数体与全局名与拆分前逐字一致，拼接接缝仅每模块首行 `"use strict";`。
- `dev.html` — 分块版 dev 入口（构建产物，只产出不部署）。
- `assets/three.min.js` — 自托管的 Three.js r128（vendored 原样，外链加载不内联）
- `docs/handover-and-acceptance.md` — 交接文档与验收清单（R94 Phase 0 自页面出仓，此后随版本提交维护）
- `space.json` — 工件元信息

## 版本与标签
- 每轮交付 = 一个 commit，提交信息写明该轮改了什么；稳定版打 tag（如 `v0.1.0`）。
- 基线：`v0.1.0` = 2026-10-05 控制台可隐藏版（3 小时优化马拉松开始前的稳定版），与
  `~/workspace/factory-sim-versions/v01-20261005-2222-stable-console-hide/` 快照为同一份源码（sha256 f44d07f0…）。

## 回滚
1. `git log --oneline` 找到目标版本，`git checkout <tag或commit> -- index.html assets` 取出那一版源码（或直接打开看）。
2. 让工件本体回滚：把取出的那一版作为依据，走一轮工件恢复构建恢复到该版，再把恢复结果作为新 commit 提交（回滚本身也留痕）。
3. 临时先用旧版：打开 factory-sim-versions 对应快照目录里的 exported-standalone.html（需与 assets 同目录）。

## 远程
目前仅本地仓库。需要多人协作/异地备份时可再接 GitHub 远程（私有仓库），push 后本仓库照常逐轮同步提交。

## 版本管理

- 规范（2026-10-06 起）：每轮迭代固定走「构建 → 快照（factory-sim-versions + VERSION_LOG）→ 本地提交并打语义化标签 → 推送本仓库 → 独立核验」流水线；标签与轮次对应：v0.1.0 基线 / v0.2.0 R1 杀菌工艺 / v0.3.0 R2 物流公用联动 / v0.4.0 R3 视觉光影 / v0.5.0 R4 性能回归。
- 回滚：按标签检出或从快照恢复源码重建；回滚本身同样留痕提交。
- 后续轮次（R5 起）继续沿用同一流水线持续迭代。
