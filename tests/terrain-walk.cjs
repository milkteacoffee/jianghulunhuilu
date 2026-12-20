// Actual street geometry and the camera contract. In-memory hero only.
'use strict';
require('./game-harness.cjs')(function(){
  seed(121);reset(false);
  let depth=0,places=0,walks=0;
  const noop=()=>{},ctx=new Proxy({canvas:{},save(){depth++},restore(){assert(--depth>=0)},measureText(){return {width:12}},createLinearGradient(){return {addColorStop:noop}},createRadialGradient(){return {addColorStop:noop}}},{get(o,k){return k in o?o[k]:noop;}});
  const W=1728,H=920;
  for(const town of [true,false])for(const [id,m] of Object.entries(town?TOWN_MAPS:LOCAL_MAPS)){
    for(const entry of [{scene:m,id:''},...m.spots.filter(sp=>sp.scene)]){
      const place=entry.scene,main=!entry.id;
      const spots=town&&main&&RIVER_FACES[id]?riverSeat(place.spots,id):place.spots;
      const layout=streetPlan(spots,town),pts=layout.points,g=streetGraph(layout);
      const cv={street:true,roomSites:pts.map((p,i)=>({...p,kind:spots[i].riverId?'person':inkWalkKind(spots[i])})),groundRoads:g.edges.map(e=>groundPath(e.d,0,0,1,1)),groundPiece:town?116:94};
      const key=main?(town?'town/':'local/')+id:'lane/'+id+'_'+entry.id;
      const start=Math.max(0,spots.findIndex(p=>['gate','leave','back'].includes(p.act)||['gate','back'].includes(p.type)));
      inkValley(ctx,W,H,(regionOfNode(id)||{}).key||'sky','sunny','day',town,key,cv);
      assert.equal(depth,0);assert(cv._land.street);places++;
      for(const p of pts){
        const a=pts[start].foot,b=p.foot,path=roamCourse(cv._land,a,b,W,H,23),note=key+' to '+p.id;
        assert(path,note);walks++;
        assert(wayDistance(path.point(0),a)<.01&&wayDistance(path.point(path.length),b)<.01,note);
        for(let d=0;d<path.length;d+=1.9){const q=path.point(d);assert(roamClear(cv._land,q.x,q.y,W,H,23),note+' intersects obstacle at '+JSON.stringify(q));}
      }
    }
  }
  const wall={sites:[],walls:[{x:80,y:80,rx:12,ry:20}]};
  assert(!streetOpen(wall,64,63,70,59));assert(streetOpen(wall,64,60,66,50));
  for(const [vw,vh] of [[1180,510],[390,570],[667,210],[320,390]]){
    const min=Math.max(vw/W,vh/H),frame=terrainFrame(W,H,vw,vh,0,25,-300);
    assert(Math.abs(frame.z-min)<1e-6&&frame.x<=.01&&frame.y<=.01&&frame.x+W*frame.z>=vw-.01&&frame.y+H*frame.z>=vh-.01);
    const feet={x:910,y:480},view=terrainFrame(W,H,vw,vh,1.3,vw/2-feet.x*1.3,vh/2-feet.y*1.3);
    assert(Math.abs((vw/2-view.x)/view.z-feet.x)<.01&&Math.abs((vh/2-view.y)/view.z-feet.y)<.01);
    assert.equal(windRange({street:true},vw,vh,windStep()),windRange({street:true},W,H,windStep()));
  }
  const duration=strideTime(1800,410);
  for(let i=1;i<8;i++)assert(Math.abs((strideProgress((i+1)/10,duration)-strideProgress(i/10,duration))*1800-410*duration/10000)<.001);
  const ns=state.nodes.filter(n=>n.layer!=='immortal'),trails=worldTrails(state.nodes),cam=MAP_WORLD,w=2440,h=1360,pitch=terrainPitch(w,h,cam,true),cv={};
  for(const n of ns)n.revealed=true;
  assert.equal(JSON.stringify([...trails]),JSON.stringify([...terrainTrails(ns)]));
  groundMap(cv,ns,Array.from(trails.values()),cam,w,h,pitch.size,pitch);
  const land=groundPlan(w,h,'region/all','luoxia',false,cv);let directions=0;
  for(const n of ns)for(const id of n.links)if(ns.some(a=>a.id===id)){
    const path=mapTrack(land,n.id,id),reverse=mapTrack(land,id,n.id);assert(path&&reverse,n.id+'-'+id);directions++;
    for(let j=0;j<=10;j++){const q=path.point(path.length*j/10);assert(q.x>0&&q.x<w&&q.y>0&&q.y<h);assert(wayDistance(q,reverse.point(reverse.length*(1-j/10)))<.001);}
  }
  console.log('PASS',places,'scenes',walks,'destinations',directions,'road directions; walk pace, camera, landing range, corners and fog');
});
