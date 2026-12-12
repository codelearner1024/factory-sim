"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/stress22.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderStressStatus(){
  var el = $("stressStatus"); if(el){
    if(STRESS.powerLeft > 0) el.textContent = "🔌 停电中：余 " + Math.ceil(STRESS.powerLeft) + " 仿真分钟（复电后爬坡 " + CONFIG.r22.stress.powerRampMin + " 分）";
    else if(STRESS.active){ var a = STRESS.active; el.textContent = "🧪 「" + a.name + "」进行中 · 已 " + Math.round(S.simMin - a.triggerMin) + " 分" + (S.simMin >= a.effectEndMin ? " · 效果已结束，等恢复判据达成" : " · 效果余 " + Math.ceil(a.effectEndMin - S.simMin) + " 分"); }
    else if(STRESS.records.length){ var r = STRESS.records[STRESS.records.length - 1]; el.textContent = "最近一场：「" + r.name + "」恢复 " + r.recoverMin + " 分 · 损失 " + fmtMoney(r.lossYuan) + "（共 " + STRESS.records.length + " 场记录）"; }
    else el.textContent = "暂无演练记录。点场景先看影响说明、确认才触发。";
  }
  var ss = $("staffSummary"); if(ss){
    var cur = currentShift(), t = staffTier(cur.key);
    ss.textContent = "当前" + cur.name + "：「" + t.name + "」档生效中——人工 ×" + t.labor + " · 维修/保养速度 ×" + t.repair + " · 抽检频率 ×" + t.qc + "。白班=" + staffTier("day").name + " / 夜班=" + staffTier("night").name + "（交接自动切换，成本按班进台账与日报）。";
  }
  document.querySelectorAll("[data-staff-day],[data-staff-night]").forEach(function(btn){
    var key = btn.getAttribute("data-staff-day") ? "day" : "night";
    var tier = btn.getAttribute("data-staff-day") || btn.getAttribute("data-staff-night");
    btn.classList.toggle("on", STAFF.sel[key] === tier);
  });
  var sd = $("staffDayOut"); if(sd) sd.textContent = staffTier("day").name + "（人工 ×" + staffTier("day").labor + "）";
  var sn = $("staffNightOut"); if(sn) sn.textContent = staffTier("night").name + "（人工 ×" + staffTier("night").labor + "）";
}
