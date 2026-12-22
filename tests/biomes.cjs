'use strict';
// Exercise the live outdoor boards, with all entrances revealed and all encounters eligible.
require('./game-harness.cjs')(function(){
  seed(73);reset(false);P.realmId=REALMS.length-1;
  state.immortalUnlocked=state.flags.openingDone=true;
  for(const n of state.nodes){
    n.hidden=false;n.revealed=true;
    if(n.reqSkill)P.skills[n.reqSkill]=1;
    if(n.reqAnySkill)P.skills[n.reqAnySkill[0]]=1;
    if(n.reqArt)P.arts[n.reqArt[0]]=n.reqArt[1];
    if(TOWN_MAPS[n.id])for(const sp of TOWN_MAPS[n.id].spots)if(sp.hidden)state.flags['town_'+n.id+'_'+sp.id]=true;
  }
  const eq=assert.equal,plants={n12:'reed',n13:'fir',n28:'azalea',n29:'palm',n32:'poplar',n47:'spiritTree'};
  const layouts=new Set(),visited=new Set(),failures=[];
  const distance=(a,b)=>Math.abs(a.u-b.u)+Math.abs(a.v-b.v);
  const bridge=f=>f==='bridge'||f==='plank';
  const pos=p=>[p.u,p.v];
  let routes=0,encounters=0,draws=0;
  function world(n,weather){
    state.screen='map';state.currentId=n.id;state.layer=n.layer||'mortal';state.weather=weather;settleGround();
    const town=!!TOWN_MAPS[n.id],spots=town?riverSeat(townCurrentSpots(),n.id):LOCAL_MAPS[n.id].spots;
    const m=tileWorld(spots,inkSceneryKey(),town,false);
    eq(m.key,(town?'town/':'local/')+n.id);assert(nodeAccess(n).ok,m.key+' locked');
    assert.deepEqual(m.points.map(p=>p.id).sort(),spots.map(p=>p.id).sort(),m.key+' missing entrance');
    return m;
  }
  function route(m,p){
    const to=p.foot||p,label=m.key+' to '+(p.name||p.id||pos(to));
    assert(tileAccess(m,to),label+' inaccessible');
    const path=tilePath(m,m.start,to);assert(path,label+' no route');
    let a=m.start;
    // The pathfinder compresses straight runs. Check every intervening square, not only turns.
    for(const point of path.points){
      const b=tileSnap(m,point),du=Math.sign(b.u-a.u),dv=Math.sign(b.v-a.v);
      assert(!du||!dv,label+' diagonal shortcut');
      for(let i=1;i<=distance(a,b);i++)eq(m.solid[tileIndex(m,a.u+i*du,a.v+i*dv)],0,label+' crossed obstacle');
      a=b;
    }
    eq(tileKey(m,a),tileKey(m,to),label+' wrong destination');routes++;
  }
  function checkFoes(m){
    const active=roadFoes(m,m.points);
    eq(m.foes.length,3,m.key+' spawn count');eq(active.length,3,m.key+' live enemies');
    eq(new Set(active.map(t=>t.uid)).size,3,m.key+' duplicate encounter');
    const cells=ps=>ps.map(p=>tileKey(m,p)).sort((a,b)=>a-b);
    assert.deepEqual(cells(active.map(t=>t.p)),cells(m.foes),m.key+' different live positions');
    layouts.add(m.foes.map(p=>pos(p).join(',')).sort().join(';'));
    for(const [i,t] of active.entries()){
      const p=t.p,k=tileKey(m,p),e=t.enemy,label=m.key+' '+e.key;
      assert(Object.hasOwn(E_T,e.key)&&REALMS[e.realm]&&e.hp>0,label+' invalid enemy');
      if(e.isBoss||E_T[e.key].isBoss)failures.push(label+' is a boss');
      assert(k>=0&&m.solid[k]&&m.floor[k]!=='water',label+' must occupy dry ground');
      for(const other of active.slice(0,i))assert(distance(p,other.p)>=7,label+' too close to '+other.enemy.key);
      assert(p.foot&&distance(p,p.foot)===1,label+' interaction must be one cardinal step away');
      route(m,p);encounters++;
    }
  }
  function crossing(m){
    // Accept either axis and either material, but not a disconnected pier or a dry road.
    const at=(u,v)=>m.floor[tileIndex(m,u,v)];
    for(let v=0;v<m.rows;v++)for(let u=0;u<m.cols;u++)if(bridge(at(u,v))){
      for(const [du,dv] of [[1,0],[0,1]]){
        if(bridge(at(u-du,v-dv)))continue;
        let x=u,y=v,len=0,left=false,right=false;
        while(bridge(at(x,y))){
          if(at(x-dv,y+du)==='water')left=true;
          if(at(x+dv,y-du)==='water')right=true;
          x+=du;y+=dv;len++;
        }
        if(len>=7&&left&&right&&tileAccess(m,tilePoint(m,u-du,v-dv))&&tileAccess(m,tilePoint(m,x,y)))return true;
      }
    }
    return false;
  }
  function terrain(m,id){
    const water=[],badWater=[];
    for(let k=0;k<m.floor.length;k++){
      const f=m.floor[k],u=k%m.cols,v=Math.floor(k/m.cols);
      if(f==='water')water.push({u,v});
      if((f==='water')!==(m.solid[k]===2))badWater.push('('+u+','+v+')');
      if(bridge(f)){
        for(const t of [k-1,k,k+1])assert(m.reachable[t]&&!m.solid[t],m.key+' blocked bridge or landing at '+u+','+v);
      }
      if(f==='stairs')for(const t of [k-m.cols,k+m.cols])assert(m.reachable[t],m.key+' blocked stair landing at '+u+','+v);
      if(!m.solid[k])for(const t of [k+1,k+m.cols])if(m.solid[t]===0)assert(Math.abs(m.levels[k]-m.levels[t])<=TILE_DROP,m.key+' jump at '+u+','+v);
    }
    if(badWater.length)failures.push(m.key+' water/solid mismatch: '+badWater.slice(0,5).join(' '));
    if(plants[id]&&!m.actors.some(o=>o.kind===plants[id]))failures.push(m.key+' missing '+plants[id]);
    if(id==='n12'&&!crossing(m))failures.push(m.key+' no traversable 7+ cell crossing');
    if(id==='n19'||id==='n48'){
      // A lake has a broad interior, unlike a canal, and is bounded inland, unlike a river or sea.
      const inland=water.every(({u,v})=>u>1&&u<m.cols-2&&v>1&&v<m.rows-2);
      const basin=water.some(({u,v})=>{
        let wet=0;
        for(let y=v-4;y<v+4;y++)for(let x=u-4;x<u+4;x++){
          const f=m.floor[tileIndex(m,x,y)];if(f==='water'||bridge(f))wet++;
        }
        return wet>=52;
      });
      if(!inland||!basin)failures.push(m.key+' no broad inland lake basin');
    }
    if(id==='n29'){
      // Four rays from the entry must meet the sea; isolated corner ponds do not count.
      const {u,v}=m.start;
      const sides=[p=>p.v===v&&p.u<u,p=>p.v===v&&p.u>u,p=>p.u===u&&p.v<v,p=>p.u===u&&p.v>v];
      if(!sides.every(side=>water.some(side))||water.length<m.floor.length/4)failures.push(m.key+' expected sea on all sides');
    }
  }
  function topology(m){
    return [m.cols,m.rows,m.solid.slice(),m.paved.slice(),m.levels.slice(),m.reachable.slice(),
      m.floor.map(f=>f==='water'||bridge(f)||f==='stairs'||f==='cliff'?f:''),pos(m.start),
      [...m.points,...m.lookouts,...m.foes].map(p=>[p.id,pos(p),pos(p.foot||p)])];
  }
  const random=Math.random,create=document.createElement;
  function canvas(){
    const gradient=()=>({addColorStop:noop});
    const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:12}),
      drawImage(){draws++;}},{get:(o,k)=>k in o?o[k]:noop});
    return {getContext:()=>ctx};
  }
  try{
    document.createElement=tag=>tag==='canvas'?canvas():create(tag);
    Math.random=()=>{throw Error(state.currentId+' terrain consumed gameplay RNG');};
    for(const n of state.nodes){
      const m=world(n,'sunny'),before=topology(m);
      visited.add(n.id);assert(tileAccess(m,m.start),m.key+' blocked start');
      for(const p of [...m.points,...m.lookouts])route(m,p);
      if(m.story)route(m,m.story);
      checkFoes(m);terrain(m,n.id);
      assert.deepEqual(tileCaches(m).map(p=>p.id),[0,1,2,3,4].map(i=>m.key+'#'+i),m.key+' lost a search spot');
      // Rebuild every map under snow; exercise both render passes on the distinct biome examples.
      for(const weather of ['sunny','snow']){
        const board=weather==='sunny'?m:world(n,weather);
        if(plants[n.id]||n.id==='n19'||n.id==='n48'){
          const sun=sceneSun(),prior=draws;
          tileBackdrop(board,board.snow||sun.id==='snow');
          for(const actor of board.actors)tileSprite(board,actor,sun);
          assert(board.back&&draws>prior,m.key+' no backdrop drawn');
        }
        assert.deepEqual(topology(board),before,m.key+' weather or drawing changed topology');
      }
    }
  }finally{Math.random=random;document.createElement=create;}
  eq(visited.size,50);eq(encounters,150);
  if(layouts.size<15)failures.push('expected at least 15 distinct spawn layouts, got '+layouts.size);

  // Use the actual road victory callback; replace only the battle itself in the VM.
  const ferry=getNode('n12'),m=world(ferry,'sunny'),active=roadFoes(m,m.points),target=active[1];
  const battle=startBattle,lens=fieldLens,day=state.day;
  try{
    fieldLens={pause:()=>true};
    startBattle=(enemies,opts)=>{eq(enemies[0].key,target.enemy.key);opts.afterWin();};
    roadDanger(target,fieldLens,(foot,arrive)=>{eq(tileKey(m,foot),tileKey(m,target.p.foot));arrive();},m);
    $('#roadFight').onclick();
  }finally{startBattle=battle;fieldLens=lens;}
  const cleared=world(ferry,'sunny');
  assert.deepEqual(roadFoes(cleared,cleared.points).map(t=>t.uid).sort(),active.filter(t=>t!==target).map(t=>t.uid).sort());
  assert(tileAccess(cleared,tileSnap(cleared,target.p)),'defeated foe still blocks the square');
  passTime(12-state.shichen);eq(state.day,day+1);
  const next=world(ferry,'sunny'),respawned=roadFoes(next,next.points);
  eq(respawned.length,3,'next day respawn');
  for(const t of respawned){assert(next.solid[tileKey(next,t.p)],'respawn must block its square');route(next,t.p);}

  // This stretch was a walkable road on the old n29 board. Test the shoreline and deeper
  // flooded cells without prescribing a tie-breaker or a particular distance metric.
  const island=world(getNode('n29'),'sunny'),land=[];
  island.floor.forEach((f,k)=>{
    const p=tilePoint(island,k%island.cols,Math.floor(k/island.cols));
    if(tileAccess(island,p))land.push(p);
  });
  let migrated=0;
  for(let u=11;u<=29;u++){
    const p=tilePoint(island,u,34);
    if(island.floor[tileKey(island,p)]!=='water')continue;
    const steps=q=>distance(p,q),radius=q=>Math.hypot(q.u-p.u,q.v-p.v);
    const old={grid:1,key:island.key,id:state.currentId,x:p.x,y:p.y},stop=tileStop(island,old);
    assert(stop&&tileAccess(island,stop),island.key+' flooded grid save at '+pos(p)+' stranded');
    assert([steps,radius].some(d=>d(stop)===Math.min(...land.map(d))),island.key+' must use nearest shore from '+pos(p));
    route(island,stop);migrated++;
    eq(tileKey(island,tileStop(island,{...old,x:stop.x,y:stop.y})),tileKey(island,stop),'dry save must stay put');
  }
  if(!migrated)failures.push(island.key+' no flooded road for migration');
  assert(!failures.length,failures.join('\n'));
  console.log('PASS live biomes, four-way routes, weather, daily encounters and flooded saves',JSON.stringify({maps:visited.size,routes,encounters,layouts:layouts.size,migrated}));
});
