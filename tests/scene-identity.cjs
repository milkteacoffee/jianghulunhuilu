'use strict';
// Exercise the shipped outdoor boards, not the preview maps or the canvas painters.
require('./game-harness.cjs')(function(){
  seed(31);reset(false);currentSlot=1;P.realmId=REALMS.length-1;
  state.immortalUnlocked=state.flags.openingDone=true;
  const eq=assert.equal,same=assert.deepEqual,at=p=>[p.u,p.v];
  const ridge=['summit','half','grove','sunset','path','mouth','window'].map(s=>'ridge_'+s);
  const searchSites=['half','grove','mouth','path','summit'].map(s=>'ridge_'+s);
  const coldErrors=new Map(),failures=[],names=new Set(),searchIds=new Set(),maps=new Set();
  const layouts={entrances:new Set(),lookouts:new Set(),roads:new Set(),terrain:new Set()};
  // Fixed examples independent of the plans: entry, principal building, local landmark, water.
  const schools={
    shaolin:['n25',[24,36],'entrance','temple',[27,31],'舍利塔','stupa','pond'],
    wudang:['n26',[22,37],'dan','temple',[37,31],'紫霄台','temple','pond'],
    emei:['n28',[20,38],'nunnery','temple',[27,28],'金顶禅台','altar','stream'],
    huashan:['n27',[33,39],'entrance','pavilion',[30,32],'凌空剑台','swords','chasm'],
    gaibang:['n30',[21,35],'forest','blossom',[25,30],'杏雨林','blossom','stream'],
    kunlun:['n13',[30,39],'cliff','peak',[37,34],'昆仑冰阙','temple','ice'],
    tangmen:['n35',[40,41],'flat','brassWheel',[24,42],'天机台','brassWheel','chasm'],
    xuanyin:['n33',[27,40],'road','cave',[26,31],'玄月坛','pavilion','pond']
  };
  // Gate, a named plot, actual wall material, crossings and a stretch of street.
  const towns={
    n1:[[20,34],'smith',[37,32],'gardenWall',2,[15,34,28,34]],
    n3:[[20,34],'stable',[31,38],'stockFence',0,[12,34,45,34]],
    n9:[[20,33],'qin',[35,30],'gardenWall',2,[17,33,28,33]],
    n24:[[20,35],'yard',[38,36],'cityWall',2,[10,35,43,35]],
    n26:[[22,37],'hall',[27,30],'gardenWall',0,[14,37,38,37]],
    n31:[[20,34],'academy',[43,27],'cityWall',3,[11,34,48,34]],
    n38:[[20,32],'star',[43,37],'jadeRail',2,[16,32,43,32]],
    n45:[[20,39],'market',[40,41],'jadeRail',2,[16,39,42,39]],
    n47:[[20,32],'tower',[38,28],'jadeRail',2,[14,32,44,32]]
  };
  function build(id,weather){
    state.weather=weather;
    const town=!!TOWN_MAPS[id],spots=town?riverSeat(townCurrentSpots(),id):LOCAL_MAPS[id].spots;
    const m=tileWorld(spots,inkSceneryKey(),town,false);m.spots=spots;
    same(m.points.map(p=>p.id),spots.map(s=>s.id),m.key+' live spots');
    return m;
  }
  function plot(m,id,target){
    const p=m.points.find(o=>o.id===id);
    assert(p&&Math.hypot(p.foot.u-target[0],p.foot.v-target[1])<=2,
      `${m.key} ${id} expected near ${target}, got ${p&&at(p.foot)}`);
    return p;
  }
  function checkSchool(m,id){
    const [nodeId,start,spot,kind,target,name,figure,water]=schools[SECT_NODE[id]];
    eq(nodeId,id);same(at(m.start),start,m.key+' approach');eq(plot(m,spot,target).kind,kind,m.key+' '+spot);
    const p=m.lookouts.find(o=>o.name===name);
    assert(p&&m.actors.some(o=>o.view===p.view&&o.kind===figure&&o.foot===p),m.key+' '+name);
    eq(m.env.water,water,m.key);assert(m.floor.includes('water')&&m.floor.includes('stairs'),m.key+' water and elevation');
  }
  function checkTown(m,id,before){
    const [gate,spot,target,wall,bridges,[x,y,end]]=towns[id];
    same(at(m.start),gate,m.key+' gate');plot(m,spot,target);
    const walls=m.actors.filter(o=>o.group==='wall'&&o.kind===wall);
    assert(walls.length>=8&&walls.every(o=>m.solid[tileKey(m,o)]),m.key+' solid '+wall);
    eq(m.bridges.length,bridges,m.key+' crossings');
    for(const {v,a,b} of m.bridges)for(let u=a;u<=b;u++){
      const k=tileIndex(m,u,v);
      assert(['bridge','plank'].includes(m.floor[k])&&m.reachable[k],`${m.key} crossing ${u},${v}`);
    }
    for(let u=x;u<=end;u++){
      const k=tileIndex(m,u,y);
      if(!m.solid[k])assert(m.paved[k],`${m.key} street ${u},${y}`);
    }
    // Revealing a hidden entrance must not reshuffle the fixed buildings.
    for(const o of before.points)if(o.id!=='river_guest')same(at(plot(m,o.id,at(o.foot)).foot),at(o.foot),m.key+' moved '+o.id);
  }
  const landmark=p=>[p.id,p.name,p.kind,p.figure,p.u,p.v];
  function snapshot(m){
    return {start:at(m.start),points:m.points.map(o=>[o.id,o.kind,at(o),at(o.foot)]),
      lookouts:m.lookouts.map(landmark),foes:m.foes.map(o=>[at(o),at(o.foot)]),
      finds:fieldCaches(m).map(o=>[o.id,o.kind,at(o)]),bridges:m.bridges,
      floor:m.floor,levels:m.levels,solid:m.solid,roads:m.paved,reachable:m.reachable};
  }
  function check(n){
    const id=n.id,town=!!TOWN_MAPS[id],key=(town?'town/':'local/')+id;
    state.screen='map';state.currentId=id;state.layer=n.layer||'mortal';state.weather='sunny';settleGround();
    eq(inkSceneryKey(),key);maps.add(key);
    // A save may resolve a ridge before an outdoor board exists. Never let either
    // branch reuse the other's cached result, even when the first branch throws.
    countrySites.clear();let cold;
    try{cold=ridge.map(spot=>landmark(siteSource({town:id,parent:key,spot})));}
    catch(e){
      const reason=e.stack.split('\n').slice(0,2).join(' ');
      if(!coldErrors.has(reason))coldErrors.set(reason,[]);
      coldErrors.get(reason).push(key);
    }
    countrySites.clear();
    const before=town&&build(id,'sunny');
    if(town)for(const s of TOWN_MAPS[id].spots)if(s.hidden)state.flags['town_'+id+'_'+s.id]=true;
    countrySites.clear();
    const m=build(id,'sunny');
    same(m.lookouts.map(p=>p.id),ridge,key+' save keys');
    if(cold)same(m.lookouts.map(landmark),cold,key+' cold vs ordinary landmarks');
    for(const p of [...m.points,...m.lookouts]){
      const foot=p.foot||p;
      assert(tileAccess(m,foot)&&tilePath(m,m.start,foot),`${key} ${p.id} inaccessible at ${at(foot)}`);
    }
    for(const p of m.lookouts){assert(p.name&&!names.has(p.name),key+' duplicate landmark '+p.name);names.add(p.name);}
    layouts.entrances.add(JSON.stringify(m.points.map(o=>at(o.foot)).sort()));
    layouts.lookouts.add(JSON.stringify(m.lookouts.map(at).sort()));
    layouts.roads.add(m.paved.join(''));
    layouts.terrain.add(m.floor.map(f=>({water:1,stairs:2,bridge:3,plank:4,cliff:5})[f]||0).join(''));
    if(SECT_NODE[id])checkSchool(m,id);
    if(town)checkTown(m,id,before);
    const finds=fieldCaches(m);
    same(finds.map(p=>p.id),searchSites.map((_,i)=>key+'#'+i),key+' search IDs');
    finds.forEach((p,i)=>{
      same(at(p),at(m.lookouts.find(o=>o.id===searchSites[i])),p.id+' search position');searchIds.add(p.id);
    });
    const prior=snapshot(m);
    searchFoot(m,finds[0]);eq(P.fieldFinds[finds[0].id],1,key+' saved search');
    for(const weather of ['rain','snow']){
      countrySites.clear();const next=build(id,weather);
      same(snapshot(next),prior,key+' changed layout in '+weather);
      assert(searchFoot(next,fieldCaches(next)[0]).includes('已经搜过'),key+' repeated loot in '+weather);
    }
  }
  for(const n of state.nodes){n.hidden=false;n.revealed=true;}
  same(Object.keys(TOWN_MAPS).sort(),Object.keys(towns).sort());
  same(Object.values(SECT_NODE).sort(),Object.keys(schools).sort());
  for(const n of state.nodes){
    try{check(n);}catch(e){failures.push(`${n.id} ${e.message} ${e.stack.split('\n').find(s=>s.includes('at '))||''}`);}
  }
  assert(!failures.length,failures.join('\n'));
  eq(maps.size,50);eq(names.size,350);eq(searchIds.size,250);
  for(const [label,set] of Object.entries(layouts))eq(set.size,50,'distinct '+label+' layouts');
  const errors=Array.from(coldErrors,([reason,keys])=>`cold siteSource (${keys.length} maps): ${reason}\n${keys.join(', ')}`);
  assert(!errors.length,errors.join('\n'));
  console.log('PASS 50 outdoor maps, 350 cold landmarks, 8 schools, 9 towns, 250 search IDs and rain/snow rebuilds');
});
