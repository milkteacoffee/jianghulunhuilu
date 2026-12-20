// Exercise actual town, wilderness and interior routes with an isolated hero.
'use strict';
require('./game-harness.cjs')(function(){
  seed(27);reset(false);
  let routes=0,indoor=0;
  function walk(m,a,b,note){
    const path=roamCourse(m,a,b,m.w,m.h,23);
    assert(path,note+' unreachable');routes++;
    assert(wayDistance(path.point(0),a)<.001&&wayDistance(path.point(path.length),b)<.001,note);
    for(let i=1;i<path.points.length;i++){
      const u=path.points[i-1],v=path.points[i];assert(u.x===v.x||u.y===v.y,note+' diagonal');
    }
    for(let k=0;k<path.length;k+=2){const p=path.point(k);assert(roamClear(m,p.x,p.y,m.w,m.h,23),note+' blocked '+JSON.stringify(p));}
    return path;
  }
  for(const town of [true,false])for(const [id,def] of Object.entries(town?TOWN_MAPS:LOCAL_MAPS)){
    state.currentId=id;state.town=town?{id,sub:null}:null;state.localNode=town?null:id;
    const cases=[[(town?'town/':'local/')+id,def.spots],...def.spots.filter(x=>x.scene).map(x=>['lane/'+id+'_'+x.id,x.scene.spots])];
    for(const [key,sp] of cases){
      const main=key.startsWith('town/'),spots=main?riverSeat(sp.filter(x=>!x.hidden),id):sp;
      const layout=streetPlan(spots,town,key),pts=layout.points,graph=streetGraph(layout);
      const cv={street:true,roomSites:pts.map((p,i)=>({...p,act:spots[i].act,kind:spots[i].riverId?'person':inkWalkKind(spots[i])})),groundRoads:graph.edges.map(e=>groundPath(e.d,0,0,1,1)),groundPiece:town?116:94};
      const m=districtLand(cv,key,town),start=pts.find(p=>p.exit||p.gate)||pts[0];
      for(const v of pts)walk(m,start.foot,v.foot,key+' '+v.id);
      for(const s of m.segments)for(let k=0;k<=100;k++)assert(districtClear(m,s[0]+(s[2]-s[0])*k/100,s[1]+(s[3]-s[1])*k/100),key+' pedestrian path obstructed');
      if(id!=='n24'||!main)continue;
      const pt=(x,y)=>districtPoint(m,x,y);
      for(const q of [pt(60,11),pt(49,55),pt(45,14)]){
        assert.equal(strollLanding(m,q,m.w,m.h,23),null);assert.equal(roamCourse(m,start.foot,q,m.w,m.h,23),null);
      }
      const door=walk(m,pt(60,8),pt(31,35),'north wall');
      let gate=false;for(let k=0;k<door.length;k+=2){const p=door.point(k);if(p.y>130&&p.y<160){assert(p.x>=324&&p.x<414);gate=true;}}assert(gate);
      const bank=walk(m,pt(39,55),pt(65,55),'canal');let bridge=false;
      for(let k=0;k<bank.length;k+=2){const p=bank.point(k);if(p.x>774&&p.x<936){assert((p.y>=330&&p.y<380)||(p.y>=730&&p.y<780));bridge=true;}}assert(bridge);
      const pivot=bank.point(bank.length*.41);walk(m,pivot,start.foot,'redirect mid-walk');
      assert(districtLeap(m,pt(42,55),pt(52,55),{water:false}));assert.equal(districtLeap(m,pt(42,55),pt(52,55),{water:true}),'');
      assert(districtLeap(m,pt(31,8),pt(31,19),{water:true}));
      const tree=m.pieces.find(p=>p.kind==='pine'&&p.x===59*18);assert(tree);assert(districtCover(m,tree.x+tree.w/2,tree.y+tree.h-44));
    }
  }
  for(const [id,def] of Object.entries(INTERIOR_DEFS)){
    const spots=def.spots,w=1080,h=600,points=lensRoomLayout(spots,walkLayout(spots,w,h).points,w,h);
    hallStops(spots,points,w,h);const land=hallLand(points.map((p,i)=>({...p,act:spots[i].act})),w,h);
    for(const a of points)for(const b of points)if(a!==b){walk(land,a.foot,b.foot,id+' '+a.id+' to '+b.id);indoor++;}
  }
  console.log('PASS physical routes',routes,'including',indoor,'indoor pairs, north gate, crown, mid-course change, bridges and water skills');
});
