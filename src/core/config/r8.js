"use strict";
/* R96 · CONFIG.r8 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R8 室内外物流分工 + 防撞参数（改车道/净距/车速只改这里，路线坐标见 buildPeopleLogistics / buildWarehouseDock） ----
   * 分工：室内（生产区 + 仓库）只准无人托盘车（AGV）行驶；叉车只在月台台面与东侧外场（室外装卸区）活动，
   * 两区在月台内侧交接位（handoverZ / handoverSlots）交接托盘，互不进入对方区域。
   * laneWidth AGV 车道宽；clearanceMin 规划净距下限（所有路线逐点核算 ≥ 此值，实测见 window.__navStats）；
   * agvCount/agvSpeed 托盘车台数与速度；agvFollowDist 跟驰停车距离（前方占用小于此值即减速停车）；
   * forkliftSpeed 叉车速度；dockLaneZ 月台台面叉车车道中心；dockForkliftY 台面高度（叉车在台面上行驶）。 */
  CONFIG.r8 = {
    laneWidth: 2.6, clearanceMin: 0.5,
    agvCount: 3, agvSpeed: 4.2, agvFollowDist: 5.5,   /* R17：台数 2→3（入库 2 台 + 出库 1 台，见 buildWarehouseDock 的 R17 注） */
    forkliftSpeed: 5.2, dockLaneZ: 35.8, dockForkliftY: 1.1,
    handoverSlots: [58, 64, 70, 76, 82], handoverZ: 31.4   /* R19：交接位 3→5（向西/东各扩一垛）——出库 AGV 落托与叉车取托的解耦缓冲加深，AGV 不再因 3 个垛位全满/全预订而在巷道口空等；垛位几何/播报/守恒计数全部按本数组长度派生（LOGI.handover 同长） */
  };
