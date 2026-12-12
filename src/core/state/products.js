"use strict";
/* R96 · state 清单化（Phase 2，只加注释不改代码）：本模块归属 core/state，
 * 状态变量：PRODUCTS / product；
 * 同居函数（随状态节走、未拆）：recipeOf / activeStages / stageDuration / sterProcOf。
 * 初始化顺序与变量名逐字未动；存档捕获登记见 platform/save.js 的 SAVE_CAPTURE_REGISTRY96。 */
/* ================= [M1] 仿真内核 · 产品目录 =================
 * blendFactor/fillFactor：同一设备跑不同产品的工艺系数（碳酸灌装慢、矿泉水快）；
 * price/cost/quality 进入分产品账本，换产后互不追溯（见 ledger）。 */
var PRODUCTS = [
  { id:"lemon",  name:"冰红茶", full:"冰红茶 · 便利店渠道", color:"#d97706", capColor:"#92400e", labelColor:"#f59e0b", price:2.40, cost:1.55, blendFactor:1.0,  fillFactor:1.0,  quality:0.992 },
  { id:"orange", name:"橙汁",   full:"NFC 橙汁 · 商超渠道",   color:"#f97316", capColor:"#c2410c", labelColor:"#fb923c", price:3.60, cost:2.45, blendFactor:0.8,  fillFactor:0.9,  quality:0.988 },
  { id:"cola",   name:"碳酸可乐", full:"碳酸可乐 · 餐饮渠道", color:"#7c2d12", capColor:"#991b1b", labelColor:"#b91c1c", price:2.10, cost:1.30, blendFactor:1.1,  fillFactor:0.82, quality:0.985 },
  { id:"water",  name:"矿泉水", full:"矿泉水 · 电商渠道",     color:"#38bdf8", capColor:"#0284c7", labelColor:"#7dd3fc", price:1.50, cost:0.82, blendFactor:1.35, fillFactor:1.25, quality:0.996 },
  /* R13 第五产品：苏打气泡水。color=瓶液色（近透明的浅青，气泡水本体无色、取 CO₂ 气泡的冷青色调）、
   * capColor=深青瓶盖、labelColor=青绿标签；blendFactor 高（基水无糖浆/果胶、调配简单），
   * fillFactor 低（碳酸灌装易起泡、须降速稳压），price/cost 含 CO₂ 与耐压瓶成本。 */
  { id:"soda",   name:"苏打气泡水", full:"苏打气泡水 · 便利店渠道", color:"#a5f3fc", capColor:"#0f766e", labelColor:"#2dd4bf", price:2.80, cost:1.45, blendFactor:1.25, fillFactor:0.86, quality:0.990 }
];
var product = PRODUCTS[0];

/* ================= [M0] 配方系统 CONFIG.recipes + 调配工艺 CONFIG.blendProcess =================
 * 每产品一张配方（以一个调配批 batchL 升为单位）：ingredients[].stage 指明该料在哪个阶段投加，
 * source 是来源罐/站（须与调配区实体罐分工一致，见 buildUpstream 的罐位角色表 BLEND_TANK_ROLES）。
 * 投料顺序遵循行业常见序：先水 → 糖浆 → 浓缩液 → 酸/小料（香精靠后）→ 定容 → 搅拌 → 取样 → 出料。
 * 阶段时长（仿真分钟）与搅拌时长都在这里，改工艺只改本节；批次状态机 BP 在 [M1] 内核里推进。 */
CONFIG.blendProcess = {
  sugarTempC: 80,               // 溶糖热水温度（℃）：白砂糖在溶糖罐以约 80℃ 热水 + 搅拌溶化，过滤后入糖浆暂存罐
  stages: [                     // 八阶段（dur=仿真分钟；mix 阶段 dur=0 表示取当前产品配方的 mixMinutes）
    { id:"water",     name:"进处理水",   dur:3,   source:"water",  color:"#38bdf8" },
    { id:"syrup",     name:"糖浆送料",   dur:2.5, source:"syrup",  color:"#f5a623" },
    { id:"conc",      name:"浓缩液送料", dur:2,   source:"conc",   color:"#f97316" },
    { id:"minor",     name:"小料投加",   dur:1,   source:"minor",  color:"#b48ce8" },
    { id:"topup",     name:"定容补水",   dur:1.5, source:"water",  color:"#38bdf8" },
    { id:"mix",       name:"搅拌混合",   dur:0,   source:null,     color:null },
    { id:"sample",    name:"取样静置",   dur:2,   source:null,     color:null },
    { id:"discharge", name:"出料送杀菌", dur:3,   source:"out",    color:null }   // color=null → 用当前产品成品色
  ]
};
CONFIG.recipes = {
  lemon: { name:"冰红茶标准配方", batchL:5000, mixMinutes:18, note:"茶香精靠后投加，避免搅拌挥发；柠檬酸在浓缩液之后入罐。", ingredients:[
    { name:"处理水",       amount:3900, unit:"L",  source:"water", from:"水处理缓冲罐" },
    { name:"白砂糖（糖浆）", amount:420,  unit:"kg", source:"syrup", from:"溶糖罐 → 糖浆暂存罐" },
    { name:"茶浓缩液",     amount:180,  unit:"L",  source:"conc",  from:"浓缩液罐" },
    { name:"柠檬酸",       amount:6,    unit:"kg", source:"minor", from:"小料投加站" },
    { name:"茶香精",       amount:2.5,  unit:"L",  source:"minor", from:"小料投加站" } ] },
  orange: { name:"NFC 橙汁配方", batchL:5000, mixMinutes:12, note:"果胶先随糖浆分散防结团；维生素 C 靠后投加减少氧化损失。", ingredients:[
    { name:"处理水",       amount:3050, unit:"L",  source:"water", from:"水处理缓冲罐" },
    { name:"白砂糖（糖浆）", amount:380,  unit:"kg", source:"syrup", from:"溶糖罐 → 糖浆暂存罐" },
    { name:"橙浓缩汁",     amount:1450, unit:"L",  source:"conc",  from:"浓缩液罐" },
    { name:"果胶",         amount:8,    unit:"kg", source:"minor", from:"小料投加站" },
    { name:"维生素 C",     amount:3,    unit:"kg", source:"minor", from:"小料投加站" } ] },
  cola: { name:"碳酸可乐配方", batchL:5000, mixMinutes:15, note:"CO₂ 不在调配罐投加——糖浆与水在主调配罐混合成基料，CO₂ 于灌装前在碳酸化环节注入（配方表按整批折算列示）。", ingredients:[
    { name:"处理水",       amount:3980, unit:"L",  source:"water", from:"水处理缓冲罐" },
    { name:"白砂糖（糖浆）", amount:520,  unit:"kg", source:"syrup", from:"溶糖罐 → 糖浆暂存罐" },
    { name:"焦糖色",       amount:12,   unit:"L",  source:"conc",  from:"浓缩液罐（色素预混）" },
    { name:"咖啡因",       amount:0.5,  unit:"kg", source:"minor", from:"小料投加站" },
    { name:"CO₂（灌装前注入）", amount:190, unit:"kg", source:"minor", from:"CO₂ 储罐 · 灌装前碳酸化" } ] },
  water: { name:"矿泉水配方（近乎直供）", batchL:5000, mixMinutes:6, note:"矿泉水调配最简：处理水加矿物质后短时搅拌均匀即出料，无糖浆与浓缩液阶段（批次时钟自动跳过空阶段）。", ingredients:[
    { name:"处理水",       amount:4960, unit:"L",  source:"water", from:"水处理缓冲罐" },
    { name:"矿物质浓缩液", amount:40,   unit:"L",  source:"minor", from:"小料投加站（矿物质罐）" } ] },
  /* R13 苏打气泡水配方：调配罐里只做基水（处理水 + 矿物质 + 碳酸氢钠调 pH），CO₂ 与可乐同
   * 口径——不在调配罐投加，基水热处理并深冷至 8℃ 后、灌装前在碳酸化机注入（低温利溶解）；
   * 无糖浆/浓缩液来源，批次阶段序列自动跳过 syrup/conc 两段（activeStages 按来源过滤）。 */
  soda: { name:"苏打气泡水配方（基水 + 灌装前碳酸化）", batchL:5000, mixMinutes:8, note:"CO₂ 不在调配罐投加：基水完成热处理并深冷至 8℃ 后，于灌装前在碳酸化机注入（低温下 CO₂ 溶解度更高、灌装不起泡溢）。", ingredients:[
    { name:"处理水",       amount:4915, unit:"L",  source:"water", from:"水处理缓冲罐" },
    { name:"矿物质浓缩液", amount:35,   unit:"L",  source:"minor", from:"小料投加站（矿物质罐）" },
    { name:"碳酸氢钠",     amount:4,    unit:"kg", source:"minor", from:"小料投加站" },
    { name:"CO₂（灌装前注入）", amount:210, unit:"kg", source:"minor", from:"CO₂ 储罐 · 灌装前碳酸化机" } ] }
};
function recipeOf(p){ return CONFIG.recipes[p.id]; }
/* 某产品实际执行的阶段序列：配方里没有对应来源的送料阶段自动跳过（如矿泉水无糖浆/浓缩液阶段） */
function activeStages(p){
  var r = recipeOf(p);
  var have = {};
  r.ingredients.forEach(function(ing){ have[ing.source] = true; });
  return CONFIG.blendProcess.stages.filter(function(st){ return !st.source || st.source==="out" || have[st.source]; });
}
function stageDuration(st, p){ return st.id==="mix" ? recipeOf(p).mixMinutes : st.dur; }
function sterProcOf(p){ return CONFIG.sterilizeProcess[(p||product).id] || CONFIG.sterilizeProcess.lemon; }
