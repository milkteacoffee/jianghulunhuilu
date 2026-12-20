// Large local terrain, without touching browser storage.
'use strict';
require('./game-harness.cjs')(function(){
  reset(false);seed(42);
  let checked=0,climbs=0;
  for(const town of [true,false])for(const [id,def] of Object.entries(town?TOWN_MAPS:LOCAL_MAPS)){
 state.currentId=id;state.town=town?{id,sub:null}:null;state.localNode=town?null:id;
 for(const [key,sp] of [[(town?'town/':'local/')+id,def.spots],...def.spots.filter(x=>x.scene).map(x=>['lane/'+id+'_'+x.id,x.scene.spots])]){
 const main=key.startsWith('town/'),spots=main?riverSeat(sp.filter(x=>!x.hidden),id):sp,layout=streetPlan(spots,town,key),pts=layout.points,graph=streetGraph(layout);
 const cv={street:true,roomSites:pts.map((p,i)=>({...p,act:spots[i].act,kind:spots[i].riverId?'person':inkWalkKind(spots[i])})),groundRoads:graph.edges.map(e=>groundPath(e.d,0,0,1,1)),groundPiece:town?116:94};
 const core=districtLand(cv,key,town),m=ridgeGround(core),first=(pts.find(p=>p.gate||p.exit)||pts[0]).foot,from=ridgeFoot(m,pts.find(p=>p.gate||p.exit)||pts[0]);const target=m.lookouts[0];

  const reachable=new Uint8Array(m.solid.length),q=[districtCell(m,from.x,from.y)];
  assert(districtClear(m,from.x,from.y),key+' blocked entrance');reachable[q[0]]=1;
  for(let i=0;i<q.length;i++)for(const k of [q[i]+1,q[i]-1,q[i]+m.cols,q[i]-m.cols]){
    if(!reachable[k]&&m.solid[k]===0){reachable[k]=1;q.push(k);}
  }
  assert(q.length>core.solid.length*2,key+' traversable ground');
  for(const point of m.lookouts)assert(reachable[districtCell(m,point.x,point.y)],key+' '+point.name);
  for(const p of pts){const fp=ridgeFoot(m,p);assert(reachable[districtCell(m,fp.x,fp.y)],key+' '+p.id);}
  if(key==='local/n4'){
    const point=id=>ridgeFoot(m,pts.find(p=>p.id===id));
    assert.equal(ridgeHeight(m,point('table')),13);assert.equal(ridgeHeight(m,point('hut')),25);
    const walk=districtPath(m,point('leave'),point('hut'));assert(walk);
    let bridge=false;for(let d=0;d<walk.length;d+=2){const p=walk.point(d);assert(districtClear(m,p.x,p.y));if(p.y>=1440&&p.y<1460&&[51,135].some(x=>Math.abs(x+.5-p.x/18)<2.51))bridge=true;}
    assert(bridge,'竹屋须过溪桥');
  }
  const bamboo=m.groves.find(t=>t.kind==='bamboo');assert(bamboo&&ridgeBehind(m,bamboo.x,bamboo.y-bamboo.s*.44));
  assert(!districtClear(m,bamboo.x,bamboo.y));
  checked++;
  if(!['town/n1','town/n24','local/n4','local/n2','local/n13','local/n41'].includes(key))continue;
  const path=roamCourse(m,from,target,m.w,m.h,23);assert(path&&path.length>2000,key);
  const seen=new Set();let prev=0;
  for(let step=0;step<=path.length;step+=3){
    const p=path.point(step);assert(districtClear(m,p.x,p.y),key+' walked into cliff');
    const h=ridgeHeight(m,p);assert(Math.abs(h-prev)<=1,key+' skipped a rise');prev=h;seen.add(h);
  }
  assert.equal(seen.size,26,key);assert.equal(ridgeHeight(m,target),25);
  for(const rim of m.rims){
    const i=8,j=rim.wall[i],p=districtPoint(m,i,j+2),low=districtPoint(m,i,j+rim.rises+1),high=districtPoint(m,i,j-1);
    assert(!districtClear(m,p.x,p.y));assert(districtLeap(m,low,high,{water:true}),key+' cliff bypass');
  }
  if(key==='town/n1'){
    for(const [x,y] of [[903,355],[886,695]]){
      const drawn=quayDeck(m,x+RIDGE.x,y+RIDGE.y,false);
      assert(Math.abs(drawn-quayDeck(core,x,y,false)-RIDGE.y)<.001);
      assert(Math.abs(quayDeck(m,x+RIDGE.x,drawn,true)-RIDGE.y-y)<.001);
    }
  }
  climbs++;
 }}
 console.log('PASS connected scenes',checked,'full hill walks',climbs);
});
