"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/oee52-sub.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderR23(){
  var al = alerts23();
  var el = $("alertList23");
  if(el){
    if(!al.length) el.innerHTML = "✅ 当前无告警（原料 / 设备 / 交期 / 库龄 / 备件 / 满意度均在阈值内）";
    else {
      /* R24：按严重度排序（严重在前，同级未确认在前、计数高在前），同类带聚合计数 ×N，
       * 未确认的带「确认」钮（data-ack = 编码后的稳定键，委托处理 ackAlert24），已确认的带时刻留痕。 */
      var sorted = al.slice().sort(function(a, b){
        var ia = ALERTC.items[a.key], ib = ALERTC.items[b.key];
        var sa = (b.sev - a.sev) || (((ia && ia.acked) ? 0 : 1) - ((ib && ib.acked) ? 0 : 1)) || (((ib && ib.count) || 1) - ((ia && ia.count) || 1));
        return sa;
      });
      el.innerHTML = sorted.map(function(a){
        var it = ALERTC.items[a.key];
        var cnt = it && it.count > 1 ? ' <b>×' + it.count + '</b>' : "";
        var ack = it && it.acked ? ' <span style="opacity:.75">· 已确认 ' + fmtSimClock(it.ackMin) + '</span>'
                                  : ' <button class="btn ackbtn" data-ack="' + encodeURIComponent(a.key) + '" style="padding:1px 8px;font-size:12px">确认</button>';
        return '<div style="margin:2px 0">' + a.txt + cnt + ack + '</div>';
      }).join("");
    }
  }
  var ad = $("alertDay24");
  if(ad) ad.textContent = alertDayText24();
  var tg = shiftTargetState23(), te = $("shiftTarget23");
  if(te) te.textContent = tg.shift + "目标 " + fmt(tg.target) + " 瓶（名义产能 × 班长 " + tg.elapsedMin + "/" + (tg.elapsedMin + tg.remainMin) + " 分 × " + Math.round(CONFIG.r23.targetUtilization * 100) + "%）· 已完成 " + fmt(tg.done) + " 瓶（" + Math.round(tg.pct * 100) + "%）· 本班剩 " + tg.remainMin + " 分" + (tg.pct >= 1 ? " · 🎉 已达标" : "");
  var de = $("downtime23");
  if(de){
    var tot = DOWN23.fault + DOWN23.cip + DOWN23.changeover + DOWN23.maint + DOWN23.outage + DOWN23.starved;
    de.textContent = DOWN23.runMin <= 0 ? "尚未运行" : "运行时长 " + DOWN23.runMin.toFixed(0) + " 分 · 停机合计 " + tot.toFixed(1) + " 分（占运行 " + (tot / DOWN23.runMin * 100).toFixed(1) + "%）· 归因：" + downTopText(DOWN23);
  }
  var lt = $("alertLeanTxt23");
  if(lt) lt.textContent = al.length ? al.length + " 条告警（严重 " + al.filter(function(a){ return a.cls === "bad"; }).length + "）· 班次目标 " + Math.round(tg.pct * 100) + "%" : "暂无告警 · 班次目标 " + Math.round(tg.pct * 100) + "%";
  renderLine4();
  renderPalUp();
  renderSter2Card37();   /* R37：第二灭菌链投资卡同节奏刷新 */
  renderTrend();
  renderSave25();   /* R25：存档状态行随抽屉节奏刷新 */
}
