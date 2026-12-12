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
                refreshes:0, builtForZone:[] };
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

  /* ---------- 总览微缩剪影：真实设备坐标的合并 LOD，不是第二套业务状态 ---------- */
  function mergedProxyMesh(parts, mat){
    var geos=[], total=0;
    parts.forEach(function(p){
      var g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(p.x,p.y,p.z));
      geos.push(g); total += g.attributes.position.count;
    });
    var pos=new Float32Array(total*3), nor=new Float32Array(total*3), off=0;
    geos.forEach(function(g){
      pos.set(g.attributes.position.array,off*3); nor.set(g.attributes.normal.array,off*3);
      off += g.attributes.position.count; g.dispose();
    });
    var geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.BufferAttribute(pos,3));
    geo.setAttribute("normal",new THREE.BufferAttribute(nor,3));
    geo.computeBoundingSphere();
    var mesh=new THREE.Mesh(geo,mat);
    mesh.castShadow=true; mesh.receiveShadow=true; mesh.userData.zoneOverviewProxy97=true;
    return mesh;
  }
  function buildOverviewProxy(){
    if(state.proxyGroup || !scene) return;
    var buckets={};
    function put(key, geo, x,y,z){ if(!buckets[key]) buckets[key]=[]; buckets[key].push({geo:geo,x:x,y:y,z:z}); }
    function box(key,w,h,d,x,z,y){ put(key,new THREE.BoxGeometry(w,h,d),x,(y||0)+h/2,z); }
    function cyl(key,r,h,x,z,y){ put(key,new THREE.CylinderGeometry(r,r,h,18),x,(y||0)+h/2,z); }
    /* 剖切微缩底色：房间边界一眼可读，仍合并进同一批材质桶、不加绘制。 */
    box("cold",38,0.12,72,-88,0,0.02); box("teal",38,0.12,72,-48,0,0.02);
    box("red",28,0.12,72,-13,0,0.02); box("teal",36,0.12,72,20,0,0.02);
    box("orange",38,0.12,72,60,0,0.02); box("blue",52,0.12,72,104,0,0.02);
    box("dark",250,0.12,15,0,-52,0.02); box("card",120,0.12,18,38,43,0.02);
    [-100,-88,-76].forEach(function(x){ [-16,16].forEach(function(z){ cyl("steel",5,15.5,x,z,0.3); }); });
    [[-58,-18],[-58,18],[-34,-18],[-34,18]].forEach(function(p){ cyl("steel",3,8.6,p[0],p[1],0.25); });
    for(var i=0;i<CONFIG.asepticCount;i++) cyl("steel",CONFIG.asepticRadius,CONFIG.asepticHeight,
      CONFIG.layout.asepticTankX0+i*CONFIG.layout.asepticTankSpacing,CONFIG.layout.asepticTankZ,0.25);
    box("red",19,6.2,7.5,CONFIG.layout.sterilizerSkidX,CONFIG.layout.chainZ,0);
    box("dark",5,6.8,4.5,CONFIG.layout.preheatX,CONFIG.layout.chainZ,0);
    box("dark",5,5.8,4.2,CONFIG.layout.coolingX,CONFIG.layout.chainZ,0);
    LINE_Z.forEach(function(z){
      box("dark",84,0.55,2.1,29,z,0.55);
      box("machine",13.5,5.4,7.4,5.5,z,0); cyl("teal",4.4,0.5,5.5,z,5.4);
      box("machine",5.6,3.6,4.6,16.5,z,0); box("machine",4.2,2.6,3.6,26,z,0);
      box("orange",5.4,2.8,4,44,z,0); box("machine",5,3,4.2,54,z,0);
    });
    [[63,-22],[71,-22],[63,-10],[71,-10]].forEach(function(p){ box("orange",0.45,6,0.45,p[0],p[1],0); });
    box("orange",8.5,0.55,0.6,67,-22,5.7); box("orange",8.5,0.55,0.6,67,-10,5.7);
    CONFIG.layout.rackX.forEach(function(x){
      [-1.15,1.15].forEach(function(dx){ box("blue",0.35,9,56,x+dx,0,0); });
      [0.4,3.4,6.4,8.8].forEach(function(y){ box("orange",2.6,0.3,56,x,0,y); });
      for(var z=-22;z<=22;z+=7.3){ box("card",2,1.7,4.8,x,z,0.7); box("card",2,1.7,4.8,x,z+2,3.7); }
    });
    cyl("steel",3.1,7.2,-102,-54,0.25); box("blue",12,3.2,5,-86,-54,0);
    box("orange",8,2.8,7,-61,-54,0); box("machine",18,4.8,6,-29,-54,0);
    box("red",9,4.4,5,0,-54,0); cyl("steel",1.35,23,13,-58,0.25);
    box("machine",24,4.6,13,36,-52,0); box("cold",36,8.6,17,82,-54,0.25);
    box("dark",86,1.1,5.5,38,35.8,0);
    var mats={
      steel:new THREE.MeshStandardMaterial({color:0xb8c5cc,roughness:0.28,metalness:0.55}),
      machine:new THREE.MeshStandardMaterial({color:0xcfd8d2,roughness:0.48,metalness:0.18}),
      dark:new THREE.MeshStandardMaterial({color:0x46515a,roughness:0.62,metalness:0.3}),
      teal:new THREE.MeshStandardMaterial({color:0x178a70,roughness:0.5,metalness:0.12}),
      orange:new THREE.MeshStandardMaterial({color:0xc9661d,roughness:0.58,metalness:0.1}),
      red:new THREE.MeshStandardMaterial({color:0xb6534a,roughness:0.58,metalness:0.15}),
      blue:new THREE.MeshStandardMaterial({color:0x2f6394,roughness:0.55,metalness:0.2}),
      card:new THREE.MeshStandardMaterial({color:0xb78d5d,roughness:0.9,metalness:0}),
      cold:new THREE.MeshStandardMaterial({color:0xc7d7dc,roughness:0.5,metalness:0.12})
    };
    var g=new THREE.Group(); g.userData.zoneOverviewProxy97=true;
    Object.keys(buckets).forEach(function(k){ g.add(mergedProxyMesh(buckets[k],mats[k])); });
    scene.add(g); state.proxyGroup=g;
  }

  /* ---------- 跨区动态体：控制器永不冻结，远处只换一枚随根移动的代理 ---------- */
  function dynamicProxy(kind){
    var spec={
      agv:{geo:new THREE.BoxGeometry(1.6,0.65,3),color:0x24977d,y:0.36,z:0},
      forklift:{geo:new THREE.BoxGeometry(1.8,1.7,3.4),color:0xf0ae1d,y:0.95,z:0},
      person:{geo:new THREE.CylinderGeometry(0.3,0.36,1.75,10),color:0x3f6fb5,y:0.9,z:0},
      truck:{geo:new THREE.BoxGeometry(3,3.8,13.5),color:0xe8ebee,y:2.15,z:6.5},
      tanker:{geo:new THREE.BoxGeometry(3.2,3.4,12),color:0xd7dde0,y:2,z:0}
    }[kind];
    var m=new THREE.Mesh(spec.geo,new THREE.MeshStandardMaterial({color:spec.color,roughness:0.55,metalness:0.15}));
    m.position.set(0,spec.y,spec.z); m.castShadow=false; m.receiveShadow=true;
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
    buildOverviewProxy(); collectDynamics(); scene.updateMatrixWorld(true);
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
    if(state.mode==="overview") return e.zone==="shell" || e.zone==="exterior";
    if(e.zone==="atlas") return true;
    if(e.zone==="shell") return e.core;   /* 区内只留地面/墙体/屋面/立柱等大壳体，灯面细件不陪跑 */
    if(e.zone==="exterior") return state.zone==="exterior" || (state.zone==="dock" && e.core);
    if(e.zone===state.zone) return true;
    if(!e.core || adjacent(state.zone).indexOf(e.zone)<0) return false;
    var c=byId[state.zone].center;
    return Math.hypot(e.x-c[0],e.z-c[1])<=48;   /* 相邻核心只留视野上下文半径内的主体，隔壁房间深处不陪跑 */
  }
  function apply(immediate){
    var t0=(window.performance&&performance.now)?performance.now():0;
    state.queue=[];
    state.entries.forEach(function(e){
      var shown=entryShown(e);
      if(isShown(e.o)!==shown) state.queue.push({o:e.o,shown:shown,rank:e.zone===state.zone?0:(shown?1:2)});
    });
    state.queue.sort(function(a,b){ return a.rank-b.rank; });
    if(state.proxyGroup) state.proxyGroup.children.forEach(function(o){ setShown(o,state.mode==="overview"); });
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
      if(scene.fog){ scene.fog.near=450; scene.fog.far=980; }
      if(D.shiftLights) D.shiftLights.sun.color.lerp(warmSun,0.16);
      renderer.toneMappingExposure += 0.035;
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
      gates:{overview:150,zone:250}, farCull:(typeof window.__farCull==="function")?window.__farCull():null };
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
  window.__r97=function(){ return readout(); };
  window.__r97Probe={ zoneRun97:zoneRun97, measure97:measure,
    force97:function(mode,zone){ state.forced=mode?{mode:mode,zone:mode==="overview"?null:zone}:null; if(mode) setMode(mode,zone,true); return readout(); },
    refresh97:function(){ refresh(); return readout(); } };
  return { zones:ZONES97, classify:classify, mergeZone:mergeZone, tagMerged:tagMerged,
           isCoreObject:isCoreObject, refresh:refresh, step:step, readout:readout, measure:measure };
})();
