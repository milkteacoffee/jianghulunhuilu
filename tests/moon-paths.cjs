'use strict';
require('./game-harness.cjs')(function(){
  seed(317);currentSlot=1;uiPrefs.motion=false;
  const eq=assert.equal,entries={n32:[10,11],n19:[11,0],n14:[0],n23:[1,2]};
  let hours=0,saves=0;
  function prepare(id){
    reset(false);state.flags.openingDone=true;P.realmId=8;P.age=18;P.skills.ridge_step=1;
    state.currentId=id;state.visited[id]=true;const n=getNode(id);n.hidden=false;n.revealed=true;settleGround();
    state.flags.ageTen=state.flags.ageAdult=state.flags.ageFourteen=true;
    watchSlot(1,slotStamp(1));state.shichen=6;
  }
  for(const [id,open] of Object.entries(entries)){
    prepare(id);const d=moonAt(id),src=LOCAL_MAPS[id],sp=src.spots.find(o=>o.id===d.spot);
    assert(d&&sp&&d.warden&&d.desc&&d.hint);eq(sp.name,d.where);eq(moonAt(id,'leave'),null);
    const m=tileWorld(src.spots,inkSceneryKey(),false,false),point=m.points.find(o=>o.id===d.spot);
    assert(tilePath(m,m.start,point.foot));
    for(let i=0;i<12;i++){
      state.shichen=i;eq(moonOpen(d),open.includes(i));hours++;
      sceneFootprints.delete(state);enterDungeon(d.key);eq(state.screen,'map','cannot enter remotely');
      sceneFootprints.set(state,d.spot);
      if(!moonOpen(d)){
        enterDungeon(d.key);eq(state.screen,'map');assert(!state.dungeon);
        assert(localSpotAct(sp));eq(state.screen,'interior');exitInterior();eq(state.screen,'map');
      }
    }
    state.shichen=6;assert(sleepUntilMorning('wait',0,open[0]));eq(state.shichen,open[0]);
    sceneFootprints.set(state,d.spot);assert(localSpotAct(sp));assert(modalHTML.includes('踏入夜境'));
    node('#moonOrdinary').onclick();eq(state.screen,'interior');exitInterior();
    sceneFootprints.set(state,d.spot);assert(localSpotAct(sp));node('#moonEnter').onclick();eq(state.screen,'dungeon');
    const rooms=state.dungeon.rooms;eq(state.dungeon.key,d.key);
    const guardian=makeRoomEnemies(d,rooms.find(r=>r.type==='boss'))[0];eq(guardian.name,d.warden);assert(guardian.isBoss);
    const step=rooms.find(o=>o.type!=='entrance');state.dungeon.currentId=step.id;step.visited=true;
    passTime(4);assert(!moonOpen(d));assert(keepLife()&&loadGame(1));saves++;eq(state.screen,'dungeon');
    eq(state.dungeon.currentId,step.id);leaveDungeon();eq(groundScreen(),'local');eq(sceneFootprints.get(state),sp.id);
    enterDungeon(d.key);eq(state.screen,'map');assert(keepLife()&&loadGame(1));saves++;settleGround();
    assert(sleepUntilMorning('wait',0,open[0]));sceneFootprints.set(state,sp.id);assert(localSpotAct(sp));
    assert(modalHTML.includes('沿旧路续探'));node('#moonEnter').onclick();eq(state.dungeon.currentId,step.id);
    moonReturn(d);eq(state.currentId,id);eq(sceneFootprints.get(state),sp.id);
    assert(!Object.keys(state.clearedDungeons).length);state.flags.moonClears={[d.key]:true};
    assert(dungeonPassed(d.key)&&isDungeonLocked('blood'));eq(!!state.clearedDungeons[d.key],false);
    assert(keepLife()&&loadGame(1));saves++;assert(dungeonPassed(d.key));
  }
  reset(true);for(const [id,d] of Object.entries(MOON_PATHS)){
    state.currentId=id;state.shichen=d.hours[0];assert(isDungeonLocked(d.key));enterDungeon(d.key);eq(state.screen,'night');
  }
  console.log('PASS moon paths: physical entry, time windows, daybreak, return, resume, independent rewards and iron isolation',{hours,saves});
});
