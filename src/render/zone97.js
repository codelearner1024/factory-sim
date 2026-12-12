"use strict";
/* ================= R97 · Phase 3 分区渲染（render 层登记制） =================
 * 目标：只改渲染调度，不碰模拟内核、步长、随机源、存档或断言链。
 * 总览只画厂房外壳、屋面、道路、堆场/外围与一组合并过的微缩剪影；拉近后
 * 当前区全显、相邻区只显核心件、远区只留外壳。显隐走 Three layers 而不是
 * visible：farCull、状态件、点选盒和既有探针对 visible 的语义全部保持原样。
 * 新厂区只往 ZONES97 清单加一条（边界、中心、相邻区、验收机位），不改调度器。
 * 本模块不新增闭包全局：状态与接口都挂在既有场景注册表 D.zone97 下。 */
D.zone97 = (function(){
  var HIDDEN_LAYER = 2;
  var OVERVIEW_IN = 185, OVERVIEW_OUT = 165, CHANGES_PER_FRAME = 120;
  /* 顺序即归区优先级：外围和北带/南月台先判，室内再按真实工艺横向分房间。
   * 杀菌链与无菌罐横跨调配、灌装之间，故单列 sterilize；包装从膜包机 x=40 起。 */
  var ZONES97 = [
    { id:"exterior", label:"厂区外围", center:[-158,100], adjacent:["dock","utilities"],
      view:[-104,38,158,-158,2,98], match:function(x,z){ return x < -154 || x > 154 || z < -70 || z > 80; } },
    { id:"utilities", label:"公用工程", center:[-12,-54], adjacent:["blending","sterilize","filling"],
      preset:"utilities", match:function(x,z){ return z <= -43; } },
    { id:"dock", label:"装卸月台", center:[38,46], adjacent:["filling","packaging","warehouse"],
      preset:"dock", match:function(x,z){ return z >= 34; } },
    { id:"raw", label:"原料罐区", center:[-88,0], adjacent:["blending","utilities"],
      preset:"tanks", match:function(x,z){ return x < -68; } },
    { id:"blending", label:"调配区", center:[-46,0], adjacent:["raw","sterilize","utilities"],
      preset:"blending", match:function(x,z){ return x < -28; } },
    { id:"sterilize", label:"杀菌无菌区", center:[-14,-8], adjacent:["blending","filling","utilities"],
      preset:"aseptic", match:function(x,z){ return x < 2; } },
    { id:"filling", label:"灌装车间", center:[20,0], adjacent:["sterilize","packaging","dock"],
      preset:"filling", match:function(x,z){ return x < 40; } },
    { id:"packaging", label:"包装码垛区", center:[60,0], adjacent:["filling","warehouse","dock"],
      preset:"packaging", match:function(x,z){ return x < 80; } },
    { id:"warehouse", label:"立体仓储区", center:[102,0], adjacent:["packaging","dock","utilities"],
      preset:"warehouse", match:function(){ return true; } }
  ];
  var byId = {};
  ZONES97.forEach(function(z){ byId[z.id] = z; });
  var state = { mode:"overview", zone:null, forced:null, entries:[], dynamics:[], queue:[],
                signature:null, proxyGroup:null, frame:0, transitions:0, lastChangeMs:0,
                refreshes:0, builtForZone:[],
                /* R98 观感修复：每区一层真实几何合并 LOD（lod[zone]={solid,glass,level,target,tris,parts}），
                 * 总览/远区/相邻区都画它——设备是真设备、位置是真位置，只是整区压成两枚网格。 */
                lod:{}, lodKey:null, lodBuilds:0, lodMs:0, fadeClock:0 };
  var warmSun = new THREE.Color(0xffd9ae);

  function classify(x, z){
    for(var i=0;i<ZONES97.length;i++) if(ZONES97[i].match(x,z)) return ZONES97[i].id;
    return "warehouse";
  }
  function under(o, root){ var p=o; while(p){ if(p===root) return true; p=p.parent; } return false; }
  function staticLabel(o){
    var label = null;
    (D.staticGroups || []).forEach(function(sg){ if(!label && under(o, sg.root)) label = sg.label; });
    return label;
  }
  function boundsOf(o){
    var box = new THREE.Box3(), v = new THREE.Vector3(), s = new THREE.Vector3();
    if(o.isInstancedMesh && o.instanceMatrix){
      var m = new THREE.Matrix4(), p = new THREE.Vector3(), n = Math.max(0, o.count || 0);
      if(n){
        for(var i=0;i<n;i++){ o.getMatrixAt(i,m); p.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld); box.expandByPoint(p); }
        if(o.geometry){ o.geometry.computeBoundingBox(); if(o.geometry.boundingBox){ o.geometry.boundingBox.getSize(s); box.expandByScalar(Math.max(s.x,s.y,s.z)/2); } }
      }
    }
    if(box.isEmpty()){
      try { box.setFromObject(o); } catch(e){ box.makeEmpty(); }
    }
    if(box.isEmpty()){ o.getWorldPosition(v); box.setFromCenterAndSize(v, new THREE.Vector3(0.1,0.1,0.1)); }
    box.getCenter(v); box.getSize(s);
    return { x:v.x, y:v.y, z:v.z, sx:s.x, sy:s.y, sz:s.z, maxEdge:Math.max(s.x,s.y,s.z) };
  }
  function zoneOfObject(o){
    if(o.userData && o.userData.zone97) return o.userData.zone97;
    if(o === D.steam) return "sterilize";
    if(o === D.boilerSmoke) return "utilities";
    if(o.userData && o.userData.plateAtlas45) return "atlas";
    if(typeof LINK44 !== "undefined" && LINK44 && o === LINK44.box) return "shell";
    if(D.shellGroup97 && under(o, D.shellGroup97)) return "shell";
    var label = staticLabel(o);
    if(label === "远景剪影" || label === "R47厂区外围与能源") return "exterior";
    if(label === "地面导向") return "shell";
    var b = boundsOf(o);
    return classify(b.x, b.z);
  }
  function isCoreObject(o){
    if(o.userData && o.userData.zoneCore97 !== undefined) return !!o.userData.zoneCore97;
    if(o.isInstancedMesh) return true;
    if(o.isPoints || o.isLine) return false;
    return boundsOf(o).maxEdge >= 9;   /* 核心级只认主体设备/罐体/货架/长管线；牌面、阀门、灯具等细碎件相邻区隐 */
  }
  function mergeZone(o){ return zoneOfObject(o); }
  function tagMerged(mesh, zone, sources){
    mesh.userData.zone97 = zone;
    mesh.userData.zoneCore97 = (sources || []).some(function(o){ return isCoreObject(o); });
    return mesh;
  }
  function setShown(o, shown){ o.layers.set(shown ? 0 : HIDDEN_LAYER); }
  function isShown(o){ return !!(o.layers.mask & 1); }
  function visibleChain(o){ var p=o; while(p){ if(!p.visible) return false; p=p.parent; } return true; }

  /* ---------- R98 · 真实几何合并 LOD（取代 R97 手搭稀疏剪影） ----------
   * R97 总览「空壳发灰」的根因：手写剪影只有几十个盒子/圆柱，真设备整区被图层藏掉。
   * R98 直接把每区已登记的真实网格烘焙合并：世界矩阵烘进几何、材质颜色（含自发光）
   * 烘进顶点色，整区收敛为「不透明 1 枚 + 玻璃/液位 1 枚」。罐群、产线、货架、管路、
   * 阀阵、灯具全是建场真几何，总览密度回到分区前，绘制数却只 +2/区。排除：实例化件
   * （瓶/箱/货架存货/树/光伏——总览与相邻区直接画真身，瓶子照常跑、库存照常变）、
   * 贴图牌面（铭牌图集 atlas 本身 1 枚真身常显）、线/点、自然不可见件（farCull 临时
   * 剔除不算自然不可见，按收集时 vis 还原判定）。液位/转盘等原地动件在 LOD 里是建层
   * 时刻的位姿，进区即换真身；车辆/AGV/人员走下方动态体通道，任何档位都真动。 */
  function naturalVisible98(o){
    var p=o.parent; while(p){ if(!p.visible) return false; p=p.parent; }
    if(o.visible) return true;
    var fc=D.farCull||[];   /* farCull 远距临时剔除：自然可见性以收集时 vis 为准 */
    for(var i=0;i<fc.length;i++) if(fc[i].m===o) return !!fc[i].vis;
    return false;
  }
  function lodColor98(mat,out){
    out.setRGB(0.7,0.72,0.74);
    if(mat && mat.color) out.copy(mat.color);
    if(mat && mat.emissive) out.r+=mat.emissive.r*(mat.emissiveIntensity||0),
      out.g+=mat.emissive.g*(mat.emissiveIntensity||0), out.b+=mat.emissive.b*(mat.emissiveIntensity||0);
    /* R98：LOD 色略压暗提饱和——真身多为浅钢/白机身，远景同色会与浅色地面糊成一片（发灰感来源之一） */
    var avg=(out.r+out.g+out.b)/3;
    out.r=Math.max(0,Math.min(1,(avg+(out.r-avg)*1.3)*0.9));
    out.g=Math.max(0,Math.min(1,(avg+(out.g-avg)*1.3)*0.9));
    out.b=Math.max(0,Math.min(1,(avg+(out.b-avg)*1.3)*0.9));
    return out;
  }
  function mergeLodMesh98(list, glass){
    var parts=[], total=0, col=new THREE.Color();
    list.forEach(function(o){
      var g=null;
      try { g=o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); } catch(e){ return; }
      if(!g.attributes.position || !g.attributes.normal){ g.dispose(); return; }
      g.applyMatrix4(o.matrixWorld);
      parts.push({ g:g, c:lodColor98(o.material,new THREE.Color()) });
      total+=g.attributes.position.count;
    });
    if(!total) return null;
    var pos=new Float32Array(total*3), nor=new Float32Array(total*3), clr=new Float32Array(total*3), off=0;
    parts.forEach(function(pt){
      var n=pt.g.attributes.position.count;
      pos.set(pt.g.attributes.position.array,off*3); nor.set(pt.g.attributes.normal.array,off*3);
      for(var i=0;i<n;i++){ clr[(off+i)*3]=pt.c.r; clr[(off+i)*3+1]=pt.c.g; clr[(off+i)*3+2]=pt.c.b; }
      off+=n; pt.g.dispose();
    });
    var geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.BufferAttribute(pos,3));
    geo.setAttribute("normal",new THREE.BufferAttribute(nor,3));
    geo.setAttribute("color",new THREE.BufferAttribute(clr,3));
    geo.computeBoundingSphere();
    var mat=glass
      ? new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.18, metalness:0.05,
          transparent:true, opacity:0.55, depthWrite:false, side:THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.52, metalness:0.18, side:THREE.DoubleSide });
    var mesh=new THREE.Mesh(geo,mat);
    mesh.castShadow=!glass; mesh.receiveShadow=true;
    mesh.userData.zoneLod98=true; mesh.userData.zoneOverviewProxy97=true;
    mesh.userData.lodTris98=Math.round(total/3); mesh.userData.lodParts98=parts.length;
    return mesh;
  }
  function buildZoneLod98(){
    if(!scene || !state.entries.length) return;
    var settled=(typeof STAGE62==="undefined") || STAGE62.settled;
    var key=state.entries.length+"|"+(settled?1:0);
    if(state.lodKey===key) return;
    if(state.lodKey && !settled) return;   /* 分批补建期不反复重烘；settle 后一次烘全，运行时扩建再重烘 */
    var t0=(window.performance&&performance.now)?performance.now():0;
    Object.keys(state.lod).forEach(function(z){
      [state.lod[z].solid,state.lod[z].glass].forEach(function(m){
        if(m){ scene.remove(m); m.geometry.dispose(); m.material.dispose(); } });
    });
    state.lod={};
    scene.updateMatrixWorld(true);
    var buckets={};
    state.entries.forEach(function(e){
      var o=e.o;
      if(e.zone==="shell" || e.zone==="atlas") return;
      if(!o.isMesh || o.isInstancedMesh || o.isLine || o.isPoints) return;
      if(!o.geometry || !o.material || o.material.map) return;
      if(!naturalVisible98(o)) return;
      if(!buckets[e.zone]) buckets[e.zone]={ solid:[], glass:[] };
      buckets[e.zone][(o.material.transparent && (o.material.opacity===undefined || o.material.opacity<0.92)) ? "glass" : "solid"].push(o);
    });
    Object.keys(buckets).forEach(function(z){
      var solid=mergeLodMesh98(buckets[z].solid,false), glass=mergeLodMesh98(buckets[z].glass,true);
      state.lod[z]={ solid:solid, glass:glass, level:0, target:0,
        tris:(solid?solid.userData.lodTris98:0)+(glass?glass.userData.lodTris98:0),
        parts:(solid?solid.userData.lodParts98:0)+(glass?glass.userData.lodParts98:0) };
      if(solid) scene.add(solid);
      if(glass) scene.add(glass);
    });
    state.lodKey=key; state.lodBuilds++;
    state.lodMs=Math.round((((window.performance&&performance.now)?performance.now():0)-t0)*10)/10;
    syncLod98(true);
  }
  /* LOD 档位：总览全区 LOD；区内当前区真身、其余每区 LOD 在位（相邻/远区房间永远是满的，
   * 不再有空洞与半截设备）。切换走 0.55 秒交叉淡化：进区时真身在 LOD 下先就位、LOD 再淡出；
   * 离区时 LOD 淡入盖住真身撤场。immediate（探针 settle）直接落位，绘制门口径不变。 */
  function lodTarget98(z){ return (state.mode==="overview" || z!==state.zone) ? 1 : 0; }
  function paintLod98(L){
    var shown=L.level>0.012;
    if(L.solid){
      setShown(L.solid,shown);
      L.solid.material.opacity=L.level;
      var tr=L.level<0.999;
      if(L.solid.material.transparent!==tr){ L.solid.material.transparent=tr; L.solid.material.needsUpdate=true; }
      L.solid.castShadow=L.level>0.5;
    }
    if(L.glass){ setShown(L.glass,shown); L.glass.material.opacity=0.55*L.level; }
  }
  function syncLod98(immediate){
    Object.keys(state.lod).forEach(function(z){
      var L=state.lod[z]; L.target=lodTarget98(z);
      if(immediate) L.level=L.target;
      paintLod98(L);
    });
  }
  function stepLodFade98(){
    var now=(window.performance&&performance.now)?performance.now():0;
    var dt=state.fadeClock ? Math.min(0.12,(now-state.fadeClock)/1000) : 0.016;
    state.fadeClock=now;
    Object.keys(state.lod).forEach(function(z){
      var L=state.lod[z];
      if(L.level===L.target) return;
      var d=dt/0.55;
      L.level=L.target>L.level ? Math.min(L.target,L.level+d) : Math.max(L.target,L.level-d);
      paintLod98(L);
    });
  }

  /* ---------- 跨区动态体：控制器永不冻结，远处只换一枚随根移动的代理 ---------- */
  function dynamicProxy(kind){
    /* R98：远处代理从单盒升级为多件顶点色合并的一枚网格（车有驾驶室/货厢/车轮，
     * AGV 驮托盘，人有头盔）——绘制数与 R97 相同（1 枚/台），总览里一眼认得出是什么。 */
    var P=[];   /* [geo, hex, x,y,z, ry] */
    function bx(w,h,d,c,x,y,z){ P.push([new THREE.BoxGeometry(w,h,d),c,x,y,z,0]); }
    function cy(r,h,c,x,y,z,rz){ var g=new THREE.CylinderGeometry(r,r,h,12); if(rz) g.rotateZ(Math.PI/2); P.push([g,c,x,y,z,0]); }
    if(kind==="agv"){ bx(1.5,0.5,2.6,0x1d8a6e,0,0.35,0); bx(1.3,0.16,1.3,0x2fbf8f,0,0.68,0);
      bx(1.25,0.14,1.25,0xb08954,0,0.84,0); bx(1.1,0.8,1.1,0xc7a06b,0,1.32,0);
      bx(0.5,0.3,0.2,0x24313a,0,0.62,1.35); }
    else if(kind==="forklift"){ bx(1.5,0.8,2.6,0xf0ae1d,0,0.65,-0.2); bx(1.4,0.12,1.5,0x2b343a,0,2.35,-0.5);
      [[-0.65,0.2],[0.65,0.2],[-0.65,-1.2],[0.65,-1.2]].forEach(function(q){ bx(0.1,1.3,0.1,0x2b343a,q[0],1.7,q[1]); });
      bx(0.12,2.6,0.12,0x3a454e,-0.6,1.3,1.25); bx(0.12,2.6,0.12,0x3a454e,0.6,1.3,1.25);
      bx(1.3,0.14,0.1,0x3a454e,0,2.55,1.25); bx(1.15,0.9,1.1,0xc7a06b,0,0.75,1.9);
      [[-0.8,0.75],[0.8,0.75],[-0.8,-1.05],[0.8,-1.05]].forEach(function(q){ cy(0.42,0.3,0x1c2226,q[0],0.42,q[1],1); }); }
    else if(kind==="person"){ cy(0.3,1.05,0x3f6fb5,0,0.95,0); cy(0.34,0.55,0x2c3e50,0,0.28,0);
      var hd=new THREE.SphereGeometry(0.24,10,8); P.push([hd,0xe8c39a,0,1.72,0,0]);
      cy(0.3,0.16,0xf2f4f5,0,1.92,0); }
    else if(kind==="truck"){   /* 原点/朝向与 makeTruck 真身一致：车尾 z=0、驾驶室 z≈12.4 */
      bx(3,3.3,11,0xe8ebee,0,2.9,5.5); bx(3.06,0.5,11.06,0xc2410c,0,4.6,5.5);
      bx(2.7,2.1,2.4,0xc2410c,0,1.8,12.4); bx(2.4,0.95,0.15,0x1d2a33,0,2.15,13.62);
      [[-1.45,2.5],[1.45,2.5],[-1.45,9],[1.45,9],[-1.45,12.6],[1.45,12.6]].forEach(function(q){ cy(0.58,0.35,0x161c20,q[0],0.58,q[1],1); }); }
    else {   /* 原料罐车：罐体 z=-1、驾驶室 z=5.6（与真身一致） */
      cy(1.9,10,0xc9d4da,0,3.1,-1,0); P[P.length-1][0].rotateX(Math.PI/2);
      bx(2.4,2.2,2.6,0x2b6cb0,0,2,5.6); bx(2.2,0.9,0.15,0x1d2a33,0,2.5,6.95);
      [[-1.1,3.9],[1.1,3.9],[-1.1,-3.4],[1.1,-3.4],[-1.1,-5.2],[1.1,-5.2]].forEach(function(q){ cy(0.62,0.4,0x161c20,q[0],0.62,q[1],1); }); }
    var parts=[], total=0;
    P.forEach(function(q){
      var g=q[0].index ? q[0].toNonIndexed() : q[0];
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(q[2],q[3],q[4]));
      parts.push({ g:g, c:new THREE.Color(q[1]) }); total+=g.attributes.position.count;
    });
    var pos=new Float32Array(total*3), nor=new Float32Array(total*3), clr=new Float32Array(total*3), off=0;
    parts.forEach(function(pt){
      var n=pt.g.attributes.position.count;
      pos.set(pt.g.attributes.position.array,off*3); nor.set(pt.g.attributes.normal.array,off*3);
      for(var i=0;i<n;i++){ clr[(off+i)*3]=pt.c.r; clr[(off+i)*3+1]=pt.c.g; clr[(off+i)*3+2]=pt.c.b; }
      off+=n; pt.g.dispose();
    });
    var geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.BufferAttribute(pos,3));
    geo.setAttribute("normal",new THREE.BufferAttribute(nor,3));
    geo.setAttribute("color",new THREE.BufferAttribute(clr,3));
    geo.computeBoundingSphere();
    var m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.5, metalness:0.15 }));
    m.castShadow=false; m.receiveShadow=true;
    m.userData.zoneDynamicProxy97=true; return m;
  }
  function collectDynamics(){
    var wanted=[];
    function add(kind,label,root){ if(root && root.traverse) wanted.push({kind:kind,label:label,root:root}); }
    (D.agvs||[]).forEach(function(a,i){ add("agv","AGV"+(i+1),a.g); });
    (D.forklifts||[]).forEach(function(f,i){ add("forklift","叉车"+(i+1),f.g); });
    (D.workers||[]).forEach(function(w,i){ add("person","巡检工"+(i+1),w.g); });
    if(D.crew){ add("person","维修工",D.crew.maint&&D.crew.maint.g);
      (D.crew.cip||[]).forEach(function(c,i){ add("person","CIP班组"+(i+1),c.g); });
      add("person","质检员",D.crew.qc&&D.crew.qc.g); }
    add("truck","发货卡车",D.truck&&D.truck.g); add("tanker","原料罐车",D.rawTanker);
    wanted.forEach(function(w){
      var old=null; state.dynamics.forEach(function(d){ if(d.root===w.root) old=d; });
      if(!old){
        old={kind:w.kind,label:w.label,root:w.root,objects:[],zone:null,full:null,proxy:dynamicProxy(w.kind)};
        w.root.userData.zoneDynamic97=w.kind; w.root.add(old.proxy); state.dynamics.push(old);
      }
      old.objects=[];
      w.root.traverse(function(o){
        if((o.isMesh||o.isLine||o.isPoints) && !o.userData.zoneDynamicProxy97 &&
           !(o.material && o.material.colorWrite===false)) old.objects.push(o);
      });
    });
    state.dynamics=state.dynamics.filter(function(d){ return wanted.some(function(w){ return w.root===d.root; }); });
  }
  function dynamicOf(o){
    for(var i=0;i<state.dynamics.length;i++) if(under(o,state.dynamics[i].root)) return state.dynamics[i];
    return null;
  }
  function refresh(){
    if(!scene) return false;
    collectDynamics(); scene.updateMatrixWorld(true);
    state.entries=[];
    scene.traverse(function(o){
      if(!(o.isMesh||o.isLine||o.isPoints)) return;
      if(o.userData.zoneOverviewProxy97 || o.userData.zoneDynamicProxy97) return;
      if(o.material && o.material.colorWrite===false) return; /* 点选盒留在 1 号图层 */
      if(dynamicOf(o)) return;
      var zone=zoneOfObject(o);
      o.userData.zone97=zone;
      var b97=boundsOf(o); state.entries.push({o:o,zone:zone,core:isCoreObject(o),x:b97.x,z:b97.z});
    });
    state.refreshes++;
    state.signature=signature();
    buildZoneLod98();   /* R98：登记表变了才重烘 LOD（settle 后一次烘全） */
    apply(true);
    return true;
  }
  function signature(){
    if(!scene) return "";
    var built=(typeof STAGE62!=="undefined") ? STAGE62.items.filter(function(i){ return i.built; }).length : 0;
    return scene.children.length+"|"+built+"|"+((typeof STAGE62!=="undefined"&&STAGE62.settled)?1:0);
  }
  function adjacent(id){ return (byId[id]&&byId[id].adjacent)||[]; }
  function entryShown(e){
    /* R98 档位：总览 = 外壳 + 外围真身 + 铭牌图集 + 全区真实 LOD + 实例化真身（瓶/存货在动）；
     * 区内 = 当前区全真身 + 相邻区实例化真身 + 其余每区 LOD 在位。R97 的「相邻核心半径
     * 截断 + 远区整区消失」正是破相来源（半截房间/空洞），本轮整区 LOD 取代之。 */
    if(e.zone==="atlas") return true;
    if(state.mode==="overview")
      return e.zone==="shell" || e.zone==="exterior" || !!e.o.isInstancedMesh;
    if(e.zone==="shell") return e.core;   /* 区内只留地面/墙体/屋面/立柱等大壳体，灯面细件不陪跑 */
    if(e.zone===state.zone) return true;
    if(e.o.isInstancedMesh && adjacent(state.zone).indexOf(e.zone)>=0) return true;
    return false;   /* 非当前区静态件由该区 LOD 整区代画 */
  }
  function apply(immediate){
    var t0=(window.performance&&performance.now)?performance.now():0;
    state.queue=[];
    state.entries.forEach(function(e){
      var shown=entryShown(e);
      if(isShown(e.o)!==shown) state.queue.push({o:e.o,shown:shown,rank:e.zone===state.zone?0:(shown?1:2)});
    });
    state.queue.sort(function(a,b){ return a.rank-b.rank; });
    syncLod98(!!immediate);   /* R98：LOD 目标档位；非 immediate 走 step 里的交叉淡化 */
    updateDynamics(true);
    if(immediate) drainQueue(Infinity);
    state.lastChangeMs=Math.round((((window.performance&&performance.now)?performance.now():0)-t0)*10)/10;
  }
  function drainQueue(n){
    var c=0;
    while(state.queue.length && c<n){ var q=state.queue.shift(); setShown(q.o,q.shown); c++; }
    return c;
  }
  function updateDynamics(force){
    var v=new THREE.Vector3();
    state.dynamics.forEach(function(d){
      d.root.getWorldPosition(v);
      var zone=classify(v.x,v.z);
      var full=state.mode!=="overview" && zone===state.zone;   /* 相邻/远区动态体用随根代理，控制器照常推进 */
      d.root.userData.zone97=zone;
      if(force || d.zone!==zone || d.full!==full){
        d.zone=zone; d.full=full;
        d.objects.forEach(function(o){ setShown(o,full); });
        setShown(d.proxy,!full);
      }
    });
  }
  function ensureZoneStage(){
    if(state.mode==="overview" || typeof STAGE62==="undefined") return;
    var next=null;
    STAGE62.items.forEach(function(i){ if(!next && !i.built && !i.post && i.zone===state.zone) next=i; });
    if(!next) STAGE62.items.forEach(function(i){ if(!next && !i.built && !i.post && adjacent(state.zone).indexOf(i.zone)>=0) next=i; });   /* R98：相邻区预建，切换不等补建 */
    if(next){ stage62BuildItem(next); state.builtForZone.push(next.id); }
  }
  function setMode(mode, zone, immediate){
    zone=mode==="overview"?null:(byId[zone]?zone:"filling");
    if(state.mode===mode && state.zone===zone && !immediate) return false;
    state.mode=mode; state.zone=zone; state.transitions++;
    ensureZoneStage();
    if(signature()!==state.signature) refresh(); else apply(!!immediate);
    return true;
  }
  function look(){
    if(!scene || !renderer) return;
    if(state.mode==="overview"){
      /* 移轴微缩感只靠暖光、雾和既有高机位；不加后期 pass、不升 Three。 */
      if(scene.fog){ scene.fog.near=640; scene.fog.far=1250; }   /* R98：R97 雾 450 起把总览远半厂洗白，推远只留天际层次 */
      if(D.shiftLights) D.shiftLights.sun.color.lerp(warmSun,0.16);
      renderer.toneMappingExposure += 0.035;
      /* R98：总览窗带/灯带微暖（applyDayNight48 每帧先复位，此处只加一档，不累积） */
      (D.nightWindowMats||[]).forEach(function(wm){ wm.emissiveIntensity += 0.35; });
      if(D.nightStripMat) D.nightStripMat.emissiveIntensity += 0.25;
    } else if(scene.fog){ scene.fog.near=CONFIG.light.fogNear; scene.fog.far=CONFIG.light.fogFar; }
  }
  function step(){
    if(!scene || !camera) return;
    state.frame++;
    if(!state.signature || signature()!==state.signature) refresh();
    if(state.forced){
      if(state.mode!==state.forced.mode || state.zone!==state.forced.zone) setMode(state.forced.mode,state.forced.zone,false);
    } else if(typeof camPos!=="undefined" && typeof camTgt!=="undefined"){
      var dist=camPos.distanceTo(camTgt);
      var overview=state.mode==="overview" ? dist>OVERVIEW_OUT : dist>OVERVIEW_IN;
      if(overview) setMode("overview",null,false);
      else setMode("zone",classify(camTgt.x,camTgt.z),false);
    }
    ensureZoneStage();
    if(signature()!==state.signature) refresh();
    drainQueue(CHANGES_PER_FRAME);
    stepLodFade98();   /* R98：LOD 交叉淡化推进 */
    updateDynamics(false);
    look();
  }
  function counts(){
    var out={};
    ZONES97.forEach(function(z){ out[z.id]={label:z.label,total:0,core:0,shown:0}; });
    out.shell={label:"厂房外壳/道路",total:0,core:0,shown:0};
    out.atlas={label:"铭牌图集",total:0,core:0,shown:0};
    state.entries.forEach(function(e){
      if(!out[e.zone]) out[e.zone]={label:e.zone,total:0,core:0,shown:0};
      out[e.zone].total++; if(e.core) out[e.zone].core++; if(isShown(e.o)&&visibleChain(e.o)) out[e.zone].shown++;
    });
    return out;
  }
  function readout(){
    return { mode:state.mode, zone:state.zone, zoneLabel:state.zone?byId[state.zone].label:"全厂总览",
      zones:ZONES97.map(function(z){ return {id:z.id,label:z.label,center:z.center,adjacent:z.adjacent}; }),
      counts:counts(), queue:state.queue.length, transitions:state.transitions, refreshes:state.refreshes,
      lastChangeMs:state.lastChangeMs, builtForZone:state.builtForZone.slice(),
      stage62:(typeof STAGE62!=="undefined")?STAGE62.items.map(function(i){ return {id:i.id,zone:i.zone||null,built:i.built}; }):[],
      dynamics:state.dynamics.map(function(d){
        var v=new THREE.Vector3(); d.root.getWorldPosition(v);
        return {kind:d.kind,label:d.label,zone:d.zone,full:d.full,proxyShown:isShown(d.proxy),
          detailShown:d.objects.filter(isShown).length,objects:d.objects.length,visible:visibleChain(d.root),
          x:Math.round(v.x*10)/10,z:Math.round(v.z*10)/10};
      }),
      gates:{overview:150,zone:250}, farCull:(typeof window.__farCull==="function")?window.__farCull():null,
      lod98:{ builds:state.lodBuilds, ms:state.lodMs, zones:Object.keys(state.lod).map(function(z){
        var L=state.lod[z]; return { zone:z, parts:L.parts, tris:L.tris, level:Math.round(L.level*100)/100,
          target:L.target, shown:!!(L.solid && isShown(L.solid)) }; }) } };
  }
  function placeCamera(view){
    if(typeof camPos!=="undefined"){
      camPos.set(view[0],view[1],view[2]); desiredPos.copy(camPos);
      camTgt.set(view[3],view[4],view[5]); desiredTgt.copy(camTgt); smoothTgt.copy(camTgt);
      camGoal=null;
    }
    camera.position.set(view[0],view[1],view[2]); camera.lookAt(view[3],view[4],view[5]);
  }
  function measure(mode, zone){
    var z=zone?byId[zone]:null;
    var view=mode==="overview" ? PRESETS.overview : (z.preset?PRESETS[z.preset]:z.view);
    state.forced={mode:mode,zone:mode==="overview"?null:zone};
    placeCamera(view); setMode(mode,zone,true); drainQueue(Infinity); updateDynamics(true);
    if(typeof farCullStep==="function") farCullStep();
    renderer.render(scene,camera);
    var info=renderer.info.render;
    var dyn=readout().dynamics;
    return { mode:mode, zone:zone||null, label:z?z.label:"全厂总览", view:view.slice(),
      drawCalls:info.calls, triangles:info.triangles, gate:mode==="overview"?150:250,
      ok:info.calls<=(mode==="overview"?150:250), queue:state.queue.length,
      farCull:(typeof window.__farCull==="function")?window.__farCull():null,
      dynamicsOk:dyn.every(function(d){ return d.visible && (d.proxyShown || d.detailShown>0); }),
      dynamics:dyn };
  }
  function zoneRun97(){
    if(typeof stage62EnsureAll==="function") stage62EnsureAll();
    refresh();
    if(window.__restoreQuality) window.__restoreQuality();
    var before=readout().dynamics.map(function(d){ return {label:d.label,x:d.x,z:d.z}; });
    var rows=[measure("overview",null)];
    ZONES97.forEach(function(z){ rows.push(measure("zone",z.id)); });
    rows.push(measure("overview",null));
    /* 控制器不冻结的实证：走既有 updateScene 推进巡检工人，车辆状态机同点照常被调用。 */
    if(typeof updateScene==="function") for(var i=0;i<8;i++) updateScene(0.25,100+i*0.25);
    updateDynamics(true);
    var after=readout().dynamics;
    var moved=after.filter(function(d,i){ return Math.hypot(d.x-before[i].x,d.z-before[i].z)>0.05; }).map(function(d){ return d.label; });
    state.forced=null; placeCamera(PRESETS.overview); setMode("overview",null,true);
    if(typeof farCullStep==="function") farCullStep();
    renderer.render(scene,camera);
    return { rows:rows, zones:readout().zones, counts:counts(), stage62:readout().stage62,
      dynamicsMoved:moved, dynamics:after,
      overviewOk:rows[0].ok && rows[rows.length-1].ok,
      zoneOk:rows.slice(1,-1).every(function(r){ return r.ok; }),
      dynamicsOk:rows.every(function(r){ return r.dynamicsOk; }) && moved.length>0,
      ok:rows.every(function(r){ return r.ok && r.dynamicsOk && r.queue===0; }) && moved.length>0 };
  }
  /* ---------- R98 · 导航与区状态（ui/zone98-nav.js 标签/返回按钮只调这里） ---------- */
  function goZone98(id){
    var z=byId[id]; if(!z) return false;
    if(z.preset && typeof goPreset==="function") goPreset(z.preset);
    else { if(typeof stopTour==="function") stopTour();
      flyTo(z.view[0],z.view[1],z.view[2], z.view[3],z.view[4],z.view[5], 1.55); }
    return true;
  }
  function goOverview98(){ if(typeof goPreset==="function") goPreset("overview"); return true; }
  function worst98(keys){   /* 故障 > 阻塞/待料 > 换型 > 运行 > 待机/停线 */
    var rank={ fault:5, blocked:4, starved:4, changeover:3, run:2, idle:1, off:0 }, best="idle";
    keys.forEach(function(k){ if((rank[k]||0)>(rank[best]||0)) best=k; });
    return best;
  }
  function zoneStatus98(id){
    try {
      if(id==="raw") return stationStatus(stations[0]).key;
      if(id==="blending") return stationStatus(stations[1]).key;
      if(id==="sterilize") return stationStatus(stations[2]).key;
      if(id==="filling" || id==="packaging")
        return worst98(lines.filter(function(l){ return l.on; }).map(function(l){ return lineStatus(l).key; }));
      if(id==="warehouse"){
        if(typeof WH!=="undefined" && typeof SLOTS!=="undefined" && SLOTS.length && WH.stockCases>=SLOTS.length) return "blocked";
        return S.running ? "run" : "idle";
      }
      if(id==="dock") return (D.truck && D.truck.rstate && D.truck.rstate!=="waiting") ? "run" : (S.running ? "run" : "idle");
      if(id==="utilities") return stations[2].cipLeft>0 ? "changeover" : (S.running ? "run" : "idle");
      return S.running ? "run" : "idle";
    } catch(e){ return "idle"; }
  }
  window.__r97=function(){ return readout(); };
  window.__r97Probe={ zoneRun97:zoneRun97, measure97:measure,
    force97:function(mode,zone){ state.forced=mode?{mode:mode,zone:mode==="overview"?null:zone}:null; if(mode) setMode(mode,zone,true); return readout(); },
    refresh97:function(){ refresh(); return readout(); } };
  return { zones:ZONES97, classify:classify, mergeZone:mergeZone, tagMerged:tagMerged,
           isCoreObject:isCoreObject, refresh:refresh, step:step, readout:readout, measure:measure,
           goZone98:goZone98, goOverview98:goOverview98, zoneStatus98:zoneStatus98,
           mode98:function(){ return { mode:state.mode, zone:state.zone }; } };
})();
