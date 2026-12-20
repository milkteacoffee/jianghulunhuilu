// node tests/grounding.cjs [game.html]
'use strict';
require('./game-harness.cjs')(function(){
  const panels=[[1090,472],[1180,530],[648,221],[365,602],[314,425]],seen=new Set();let crossed=0,styles=new Set(),runs=0;
  const old=Math.random;Math.random=()=>{throw Error('painting used game randomness')};
  function verify(plan){
    runs++;styles.add(plan.style);
    if(plan.urban){assert(!plan.river&&!plan.boat);return;}
    if(plan.river){const a=plan.river;
      for(const p of plan.sites){assert(Math.abs((a.axis?p.y:p.x)-a.mid)>a.wave+1.25*a.r+(a.axis?p.ry:p.rx),p.id+' on water');}
      for(const seg of plan.segments){const v=seg[1-a.axis],u=groundFlow(a,v);if((seg[a.axis]-u)*(seg[a.axis+2]-u)<0){assert(plan.bridges.some(b=>Math.abs(b-v)<plan.width*1.23));crossed++;}}
      if(plan.boat)for(const v of plan.bridges)assert(Math.abs(v-plan.boat.center)>plan.boat.reach+20);
    }else assert(!plan.boat);
  }
  const before=JSON.stringify([state,P]);
  for(const [W,H] of panels){
    for(const reg of REGIONS){
      const ns=state.nodes.filter(n=>reg.ids.includes(n.id)).map(n=>({...n,revealed:true}));
      const cam=fitMapCamera(ns),routes=[];
      for(const p of ns)for(const id of p.links){const q=ns.find(n=>n.id===id);if(q&&q.id>p.id)routes.push(mapRoutePath(p,q,p.id+'-'+q.id,ns));}
      const cv={};groundMap(cv,ns,routes,cam,W,H,Math.min(114,MAP_GRID.dx*W/cam.w*.72,MAP_GRID.dy*H/cam.h*.72));
      assert(cv.groundRoads.every(p=>p.length>=2&&p.every(a=>a.every(Number.isFinite))));
      verify(groundPlan(W,H,'region/'+reg.key,reg.key,false,cv));
    }
    for(const town of [true,false])for(const [id,place] of Object.entries(town?TOWN_MAPS:LOCAL_MAPS)){
      const sites=town?riverSeat(place.spots,id):place.spots;
      for(const marks of [sites,...sites.filter(p=>p.scene).map(p=>p.scene.spots)]){
        const layout=walkLayout(marks,W,H),paths=walkGraph(layout.points).edges.map(e=>groundPath(e.d,0,0,1,1));
        assert.equal(paths.length,marks.length-1);assert(paths.every(p=>p.length>=2));
        const plan=groundPlan(W,H,(town?'town/':'local/')+id,'luoxia',town,{roomSites:layout.points,groundPiece:Math.min(layout.width*.72,layout.height-29,87),groundRoads:paths});
        verify(plan);seen.add(id);
      }
    }
    const steps=lensRoomLayout(INTERIOR_DEFS.inn.spots,walkLayout(INTERIOR_DEFS.inn.spots,W,H).points,W,H);
    const stairs=steps.find(p=>p.id==='stairs'),q=innFlight(W,H,stairs);
    assert(q.topY>0&&q.topY<stairs.y&&q.topX+q.wide*.5<W);assert(Math.abs(q.topY+q.rise-stairs.y)<.1);
  }
  for(const id of Object.keys(LOCAL_MAPS)){
    const spots=LOCAL_MAPS[id].spots,forms=spots.map(p=>inkWalkKind(p));
    assert(new Set(forms).size>=3,id+' lacks distinct local landmarks');
    for(const sp of spots){
      const markup=inkMini(inkWalkKind(sp),''),start=markup.indexOf('<svg'),end=markup.indexOf('</svg>');
      // Check coordinates in the SVG only. A neighbouring WebP data URL can legally contain 'NaN'.
      assert(start>=0&&end>start,sp.name);
      assert(!/NaN|undefined|Infinity/.test(markup.slice(start,end)),sp.name);
    }
  }
  for(const [id,place] of Object.entries(TOWN_MAPS)){
    for(const sp of place.spots){
      if(!sp.scene)continue;
      for(const [W,H] of panels){
        const marks=sp.scene.spots,layout=walkLayout(marks,W,H),paths=walkGraph(layout.points).edges.map(e=>groundPath(e.d,0,0,1,1));
        const plan=groundPlan(W,H,'lane/'+id+'_'+sp.id,'luoxia',true,{roomSites:layout.points,groundPiece:48,groundRoads:paths});
        verify(plan);
      }
    }
  }
  const sample=state.nodes.filter(n=>REGIONS[0].ids.includes(n.id)&&!n.hidden).map(n=>({...n,revealed:['n1','n2','n3','n24','n32'].includes(n.id)}));
  const known=sample.filter(n=>n.revealed),routes=[];
  for(const n of known)for(const id of n.links){const b=known.find(other=>other.id===id);if(b&&n.id<id)routes.push(chartRoad(n,b));}
  for(const [W,H] of panels){
    const cam=fitMapCamera(sample),cv={},size=clamp(Math.min(MAP_GRID.dx*W/cam.w*.72,MAP_GRID.dy*H/cam.h*.72,MAP_GRID.dy*H/cam.h-15),19,114);
    groundMap(cv,sample,routes,cam,W,H,size);
    const layout=groundPlan(W,H,'region/luoxia','luoxia',false,cv),inn=layout.sites.find(p=>p.id==='n3');
    assert(inn&&!groundWet(layout,inn.x,inn.y,size*.64));assert(layout.sites.every(p=>p.known||!p.id&&!p.kind));verify(layout);
  }
  Math.random=old;assert.equal(before,JSON.stringify([state,P]));assert(crossed>0);assert(styles.size>=18);
  console.log('PASS geographies',runs,'street & wild locations',seen.size,'crossings',crossed,'styles',styles.size);
});
