'use strict';
// Drive real room generation, furniture and canvas paths without a browser or a save file.
require('./game-harness.cjs')(function(){
  seed(329);state.flags.openingDone=state.immortalUnlocked=true;P.realmId=REALMS.length-1;uiPrefs.motion=false;
  state.clearedDungeons={one:true,two:true};
  const shapes=new Set(),styles=new Set(),pieces=new Set();let depth=0,commands=0,rooms=0;
  const canvas=new Proxy({}, {get(o,k){
    if(k in o)return o[k];
    return o[k]=function(...args){
      if(k==='save')depth++;if(k==='restore')assert(--depth>=0);
      if(k==='ellipse'||k==='arc')assert(args[2]>=0&&!(k==='ellipse'&&args[3]<0));
      if(args.some(n=>n==null||typeof n==='number'&&!Number.isFinite(n)))throw Error('Invalid '+k+' geometry '+args.join(','));
      commands++;if(k==='createLinearGradient'||k==='createRadialGradient')return {addColorStop:noop};
    };
  }});
  const create=document.createElement;document.createElement=function(name){const el=create(name);if(name==='canvas')el.getContext=()=>canvas;return el;};
  function go(id){state.town=null;state.place=null;state.screen='map';state.currentId=id;state.layer=getNode(id).layer||'mortal';state.visited[id]=true;settleGround();for(const s of TOWN_MAPS[id]?.spots||[])if(s.hidden)state.flags['town_'+id+'_'+s.id]=true;}
  function check(sp,lane){
    const id=state.currentId;
    if(lane){state.screen='town';state.town={id:id,sub:sp.scene,lane:{}};}
    else{state.town=TOWN_MAPS[id]?{id:id,sub:null}:null;state.place={town:id,spot:sp.id};state.screen='interior';}
    const spots=lane?sp.scene.spots:roomDefinition(interiorSpot()).spots,key=inkSceneryKey();
    const build=()=>tileWorld(spots,key,!!lane,true),m=build(),a=m.roomArt;
    if(!a.style)return;
    rooms++;styles.add(a.style);const sig=x=>JSON.stringify([x.floor,Array.from(x.solid),x.actors.map(o=>[o.u,o.v,o.kind,o.scale,o.seed])]);
    assert.equal(sig(m),sig(build()),key);assert(m.floor.filter(f=>f==='beyond').length>44,key);
    if(sp.type==='inn'){shapes.add(JSON.stringify(a.rows));assert.equal(m.points.find(o=>o.id==='stairs').kind,'room');}
    const occupied=new Set();for(const o of m.actors){
      const cell=o.u+','+o.v;assert(!occupied.has(cell),key+' collision '+cell);occupied.add(cell);
      if(o.group==='furn'){pieces.add(o.kind);tileFurniture(canvas,o.kind,o.name,o.seed,false);tileFurniture(canvas,o.kind,o.name,o.seed,true);}
    }
    for(const o of m.points)assert(tilePath(m,m.start,o.foot)&&tileAccess(m,o),key+' '+o.id);
    assert(tileAccess(m,tileStop(m,Object.assign(tilePoint(m,1,1),{grid:1}))),key+' legacy stop');
    if(a.style==='sanqing')assert(m.actors.some(o=>o.kind==='daoShrine')&&m.actors.filter(o=>o.kind==='column').length>=4);
    if(a.style==='sutra')assert(m.actors.some(o=>o.kind==='sutraGate')&&m.actors.filter(o=>o.kind==='scrollRack').length>=3);
    for(const night of [false,true]){
      const solar=sceneSun;sceneSun=()=>({night,id:night?'moon':'sunny'});tileBackdrop(m,!!m.snow);sceneSun=solar;assert.equal(depth,0,key);
    }
  }
  for(const id of state.nodes.map(n=>n.id)){
    go(id);const map=TOWN_MAPS[id]||LOCAL_MAPS[id];
    for(const sp of map.spots){if(['leave','gate','back'].includes(sp.act||sp.type))continue;go(id);check(sp,!!sp.scene);}
  }
  assert(shapes.size>=7);assert(styles.size>=16);assert(commands>50000);
  go('n25');const sp=LOCAL_MAPS.n25.spots.find(o=>o.act==='enter');assert(localSpotAct(sp));
  assert.equal(roomDefinition(interiorSpot()).title,'少林藏经阁');visitFixture(interiorSpot(),'use');assert.equal(state.screen,'dungeon');leaveDungeon();assert.equal(state.screen,'interior');
  console.log('PASS indoor art',{rooms,styles:styles.size,innShapes:shapes.size,pieces:pieces.size,commands});
});
