'use strict';
require('./game-harness.cjs')(function(){
  seed(72);reset(false);state.currentId='n1';state.visited.n1=true;state.flags.openingDone=true;settleGround();restoreCombat(P);watchSlot(1,slotStamp(1));
  const m=ridgeGround(quayLand({roomSites:[]})),point=m.lookouts[1];trailStop(m,point);
  const st=lifeCheckpoint();assert(st.trailStop&&st.trailStop.x===point.x);assert(saveGame(1,true));
  assert(loadGame(1));settleGround();const pos=trailRestore(m);assert(pos&&Math.abs(pos.x*m.w-point.x)<.001&&Math.abs(pos.y*m.h-point.y)<.001);
  const other=state.currentId;state.currentId='n2';settleGround();assert.equal(trailHere(),null);assert.equal(trailRestore(m),null);
  state.currentId=other;settleGround();const bad=districtPoint(m,3,m.rims[0].wall[3]+1);
  resumeLife({resume:{screen:'map',trailStop:{id:'n1',key:m.key,x:bad.x,y:bad.y}}});settleGround();assert.equal(trailRestore(m),null);
  resumeLife({resume:{screen:'map'}});settleGround();assert.equal(trailRestore(m),null);
  reset(true);assert.equal(trailHere(),null);console.log('PASS manual save/reload at pavilion, other map, invalid cliff, legacy and independent game');
});