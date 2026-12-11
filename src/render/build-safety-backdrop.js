"use strict";
/* ================================================================
   [M2] V5 · 安全标识体系 buildSafety（按区分布，坐标对图）
   危险区黄黑围栏：锅炉前 / CIP 罐前 / 冷库机组后 / UHT 蒸汽角；
   消防点位 ×5；安全出口绿标：月台门 ×3 / 北墙 / 实验室 / 冷库 / 罐区西门；
   人行通道引导灯：沿北侧人行通道每 16 单位一盏绿色地灯。
   ================================================================ */
function buildSafety(){
  var g = new THREE.Group(); scene.add(g); D.staticGroups.push({ root:g, label:"安全标识" });   /* R5：纯静态组，登记待合并 */
  hazardBarrier(g, -9, -45.2, 15, -45.2);        // 锅炉房前（高温区）
  hazardBarrier(g, -40, -45.6, -18, -45.6);      // CIP 罐区前（化学品区）
  hazardBarrier(g, 66, -66.8, 98, -66.8);        // 冷库制冷机组后（设备区）
  hazardBarrier(g, -30.8, -11, -30.8, -6.5);     // UHT 蒸汽管西侧（高温管线，UHT 柜机新位 -25,-14）
  firePoint(g, -70, -38.2, 0);                   // 北墙内 · 罐区侧
  firePoint(g, 58, -38.2, 0);                    // 北墙内 · 灌装侧
  firePoint(g, 76, 31.5, -Math.PI/2);            // 仓库西南角
  firePoint(g, 17.5, -45.8, Math.PI);            // 锅炉房前
  firePoint(g, -44, -45.8, Math.PI);             // CIP 站旁
  CONFIG.layout.dockBays.forEach(function(dx){ exitSign(g, dx, 6.1, 57.85, Math.PI); }); // 月台门上方（门洞随间距放大轮南移至 z≈58，车位读 layout.dockBays）
  exitSign(g, -30, 13, -57.85, 0);              // 北墙（墙体已随扩容北移至 z≈-48）
  exitSign(g, 41, 4.35, -45.9, 0);               // 实验室门上方
  exitSign(g, 82, 6.6, -45.15, 0);               // 冷库门上方
  exitSign(g, -146, 6.4, -20, Math.PI/2);      // 罐区西门
  for(var gx=-72; gx<=72; gx+=16){               // 通道引导地灯（绿）
    var gl2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.2), new THREE.MeshStandardMaterial({ color:0x1d7a4c, emissive:0x2fe07c, emissiveIntensity:0.85 }));
    gl2.position.set(gx, 0.07, -43.35); g.add(gl2);
  }
}

/* ---------------- [M2] R3 · 远景剪影 buildBackdrop（厂外天际线） ----------------
 * 为什么要：纯色背景 + 雾会让厂界没有纵深参照；一圈极淡的低多边形剪影（北侧缓丘 / 邻厂厂房烟囱 /
 * 东侧水塔）以略深于地平线的颜色（CONFIG.light.silhouette）贴在地平线处，再被雾冲淡一层，
 * 只提供空间感、不抢主体。全部 MeshBasicMaterial（不受光照、随雾衰减），十余个网格、不投阴影，成本可忽略；
 * 位置在厂外空地（半径约 300~470，仍在 1000×1000 地面大平面内）。 */
function buildBackdrop(){
  var g = new THREE.Group(); scene.add(g); D.staticGroups.push({ root:g, label:"远景剪影" });   /* R5：纯静态组，登记待合并 */
  var mat = new THREE.MeshBasicMaterial({ color: CONFIG.light.silhouette });
  function hill(x, z, r, h){ var m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mat); m.position.set(x, -1 + h/2, z); g.add(m); }
  function block(x, z, w, h, d){ var b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, -1 + h/2, z); g.add(b); }
  function chimney(x, z, h){
    var c = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, h, 10), mat); c.position.set(x, -1 + h/2, z); g.add(c);
    var band = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 2.6, 10), mat); band.position.set(x, -1 + h - 3.2, z); g.add(band);
  }
  hill(-330, -310, 150, 34); hill(-140, -390, 195, 46); hill(120, -395, 175, 38); hill(335, -325, 150, 30); /* 北侧缓丘带 */
  hill(-425, 60, 130, 26); hill(432, 30, 145, 28);                                                          /* 东西两侧丘 */
  block(-300, 245, 92, 16, 40); block(-175, 305, 62, 11, 34); block(315, 215, 56, 13, 30);                  /* 南侧邻厂厂房 */
  chimney(252, 262, 54); chimney(294, 270, 41);                                                            /* 南侧邻厂烟囱 ×2 */
  var tleg = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.6, 13, 8), mat); tleg.position.set(392, 5.5, -140); g.add(tleg);
  var ttank = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 10, 12), mat); ttank.position.set(392, 17, -140); g.add(ttank); /* 东侧水塔 */
}

