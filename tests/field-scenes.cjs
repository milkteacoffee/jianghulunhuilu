'use strict';
// Use the same populated maps as the walk board, including active enemies, not the old terrain preview.
require('./game-harness.cjs')(function(){
  seed(31);reset(false);P.realmId=7;state.immortalUnlocked=state.flags.openingDone=true;
  const eq=assert.equal,blocked=[],counts={map:0,lane:0,room:0,targets:0};
  function walk(spots,key,town,room){
    const m=tileWorld(spots,key,town,room);counts[room?'room':state.screen==='town'?'lane':'map']++;
    assert(m.tile&&m.points.length===spots.length&&tileAccess(m,m.start),key);
    for(const o of [...m.points,...m.lookouts,...m.foes]){
      const target=o.foot||o;counts.targets++;
      if(!tileAccess(m,target)||!tilePath(m,m.start,target))blocked.push([key,o.name,target.u,target.v]);
      if(m.foes.includes(o))eq(Math.abs(target.u-o.u)+Math.abs(target.v-o.v),1,key+' adjacent enemy');
    }
  }
  function actions(){
    const ids=fieldAffairs().map(a=>a.id);eq(ids.length,new Set(ids).size);
    return ids;
  }
  for(const n of state.nodes){
    n.hidden=false;n.revealed=true;state.currentId=n.id;state.layer=n.layer||'mortal';state.screen='map';settleGround();
    const town=!!TOWN_MAPS[n.id],spots=town?riverSeat(townCurrentSpots(),n.id):LOCAL_MAPS[n.id].spots;
    const ids=actions();
    for(const id of ['codexBtn','lifeAgenda','spireGate','btnRest',town?'townBack':'localBack',town?'trailTown':'trailLocal'])assert(ids.includes(id),n.id+' '+id);
    eq(ids.includes('townExplore'),town);eq(ids.includes('btnHerb'),n.type==='valley'&&nodeAccess(n).ok);
    eq(ids.includes('btnEnter'),n.type==='dungeon'&&nodeAccess(n).ok);
    eq(ids.includes('btnSectJoin'),!!SECT_NODE[n.id]);eq(ids.includes('btnSectStable'),!!SECT_NODE[n.id]);
    walk(spots,inkSceneryKey(),town,false);
    if(town)for(const spot of TOWN_MAPS[n.id].spots)if(spot.scene){
      state.screen='town';state.town.sub=spot.scene;walk(spot.scene.spots,inkSceneryKey(),true,false);
      assert(!actions().includes('spireGate')&&actions().includes('townExplore'));
    }
  }
  state.screen='interior';assert.deepEqual(actions(),['codexBtn']);
  for(const [type,d] of Object.entries(INTERIOR_DEFS))walk(d.spots,'room/'+type,false,true);
  for(const sc of ['dungeon','event','battle','spire','exam']){state.screen=sc;eq(actions().length,0);}
  state.screen='map';state.trialOwner={};eq(actions().length,0);reset(true);eq(actions().length,0);
  eq(counts.map,50);assert(counts.lane>0&&counts.room>0&&counts.targets>=890);assert.deepEqual(blocked,[]);
  assert(!/stroll-point|foot-guide|view\.preview=preview/.test(html));
  console.log('PASS active tile maps, scene controls, adjacent interactions',JSON.stringify(counts));
});
