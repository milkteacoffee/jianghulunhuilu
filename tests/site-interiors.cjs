'use strict';
// Test actual tile doors, sources, obstacles and save/restore, without any user storage.
require('./game-harness.cjs')(function(){
  seed(329);uiPrefs.motion=false;state.flags.openingDone=true;state.immortalUnlocked=true;P.realmId=REALMS.length-1;
  P.arts.qi=4;['taxue','ridge_step','wind_blades','measure_sky','measure_land'].forEach(id=>P.skills[id]=1);state.clearedDungeons={one:true,two:true};
  const eq=assert.equal,seen=new Set(),kinds=new Set();let maps=0,lanes=0,hills=0,targets=0,locked=0,saves=0;
  function go(id){state.screen='map';state.currentId=id;state.layer=getNode(id).layer||'mortal';state.visited[id]=true;settleGround();}
  function resources(){return [P.gold,P.hp,P.mp,P.insight,P.pages,state.energy,state.day,state.shichen,P.walkFraction].join(':');}
  function inspect(m){assert(m.indoor&&tileAccess(m,m.start));for(const o of m.points){assert(tileAccess(m,o)&&tilePath(m,m.start,o.foot),m.key+' '+o.name);targets++;}}
  function walk(lane){
    const id=state.currentId,t=!!TOWN_MAPS[id],key=inkSceneryKey(),spots=t?townCurrentSpots():LOCAL_MAPS[id].spots;
    const m=tileWorld(spots,key,t,lane);
    if(lane){lanes++;inspect(m);}else maps++;
    for(const sp of spots.concat(m.lookouts)){
      if(['gate','leave','back'].includes(sp.act||sp.type))continue;
      const hill=sp.act==='lookout',o=hill?sp:m.points.find(a=>a.id===sp.id).foot;
      assert(tileAccess(m,o)&&tilePath(m,m.start,o),key+' '+sp.id);
      if(hill){hills++;trailStop(m,o);}else{trailStops.delete(state);sceneFootprints.set(t?(lane?state.town.lane:state.town):state,sp.id);}
      const before=resources(),enter=()=>hill?openPlace(id,sp):t?townSpotAct(sp):localSpotAct(sp);
      assert(enter(),key+' '+sp.name+' '+siteLock(sp));eq(resources(),before);
      if(sp.scene){eq(state.screen,'town');eq(state.town.sub,sp.scene);walk(true);townBackOne();settleGround();eq(inkSceneryKey(),key);eq(sceneFootprints.get(state.town),sp.id);continue;}
      eq(state.screen,'interior');eq(interiorSpot().name,sp.name);eq(sceneInscription().name,sp.name);
      const def=roomDefinition(interiorSpot()),room=tileWorld(def.spots,inkSceneryKey(),false,true);
      assert(!seen.has(room.key),room.key);seen.add(room.key);kinds.add(room.site);inspect(room);
      eq(def.spots.filter(s=>s.act==='exit').length,1);eq(def.spots[room.entry].act,'exit');assert(def.spots.length>=3);
      if(id==='n1'||id==='n4'||lane||id==='n45'||id==='n5'){
        const dest=tilePoint(room,5,5);trailStop(room,dest);assert(keepLife()&&loadGame(1),room.key);saves++;
        eq(inkSceneryKey(),room.key);eq(trailHere().x,dest.x);eq(trailHere().y,dest.y);assert(trailRestore(room));eq(interiorSpot().name,sp.name);
      }
      exitInterior();settleGround();eq(inkSceneryKey(),key);eq(resources(),before);
      if(hill){eq(trailHere().x,o.x);eq(trailHere().y,o.y);}else eq(sceneFootprints.get(t?(lane?state.town.lane:state.town):state),sp.id);
    }
  }
  for(const id of state.nodes.map(n=>n.id)){
    go(id);if(TOWN_MAPS[id])for(const sp of TOWN_MAPS[id].spots.filter(s=>s.hidden)){assert(!townSpotAct(sp));eq(state.screen,'map');locked++;state.flags['town_'+id+'_'+sp.id]=true;}
    walk(false);
  }
  eq(maps,50);eq(lanes,12);eq(hills,350);eq(locked,3);assert(kinds.size>=20);
  go('n31');townSpotAct(TOWN_MAPS.n31.spots.find(x=>x.id==='academy'));townSpotAct(state.town.sub.spots[0]);P.gold=99;const prev=P.learning;
  visitFixture(interiorSpot(),'use');eq(P.gold,91);eq(P.learning,prev+2);eq(state.screen,'interior');exitInterior();townBackOne();settleGround();
  go('n6');localSpotAct(LOCAL_MAPS.n6.spots[0]);const potion=P.bag.potion||0;visitFixture(interiorSpot(),'use');visitFixture(interiorSpot(),'use');eq(P.bag.potion,potion+1);exitInterior();
  go('n2');localSpotAct(LOCAL_MAPS.n2.spots[0]);const energy=state.energy;visitFixture(interiorSpot(),'use');eq(state.energy,energy-1);
  go('n5');const den=LOCAL_MAPS.n5.spots[0];getNode('n5').reqRealm=99;assert(!localSpotAct(den));eq(state.screen,'map');delete getNode('n5').reqRealm;
  assert(localSpotAct(den));visitFixture(interiorSpot(),'use');eq(state.screen,'dungeon');assert(keepLife()&&loadGame(1));leaveDungeon();eq(state.screen,'interior');exitInterior();eq(state.currentId,'n5');
  go('n1');state.place={town:'n1',spot:'inn'};state.screen='interior';assert(keepLife()&&loadGame(1));assert(atGuestHouse());state.place.spot='missing';assert(keepLife()&&loadGame(1));settleGround();eq(state.screen,'map');eq(state.place,null);
  reset(true);assert(!openPlace('n1',TOWN_MAPS.n1.spots[1]));eq(state.screen,'night');
  console.log('PASS doors',{maps,lanes,hills,rooms:seen.size,styles:kinds.size,targets,saves,locked});
});
