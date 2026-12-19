// Isolated storage only: the armillary is never a destructive action.
require('./game-harness.cjs')(function orbitEntry(){
  const eq=assert.equal,ok=assert.ok;
  const snap=()=>JSON.stringify([...storage]);
  function title(){state=newState();P=newPlayer();startStep='save';state.screen='start';}
  function openWith(slots){
    reset(false); state.flags.openingDone=true;
    for(const i of slots){P.givenName=['松风','听雨','玉山'][i-1];ok(saveGame(i));}
    localStorage.setItem(NIGHT_KEY,'independent');title();
    return orbitInventory().ready;
  }
  openWith([]);let before=snap();orbitOpen([]);eq(startStep,'talent');eq(newGameSlot,1);eq(state.chosenSlot.stamp,null);eq(snap(),before);
  localStorage.setItem(slotKey(1),'newer');startNewGameWithTalent(TALENTS[0],1,'open');eq(state.screen,'start');eq(slotStamp(1),'newer');
  for(const n of [1,2,3]){
    const available=openWith([n]);before=snap();orbitOpen(available);eq(state.screen,'map');eq(P.givenName,['松风','听雨','玉山'][n-1]);eq(currentSlot,n);eq(snap(),before);
  }
  const multiple=openWith([1,3]);before=snap();orbitOpen(multiple);eq(state.screen,'start');ok(modalHTML.includes('松风'));ok(modalHTML.includes('玉山'));ok(!modalHTML.includes('data-del'));eq(snap(),before);
  node('#orbitCancel').onclick();eq(snap(),before);eq(state.screen,'start');
  localStorage.removeItem(slotKey(1));before=snap();orbitResume(multiple[0]);eq(state.screen,'start');eq(snap(),before);
  title();orbitResume(multiple[1]);eq(currentSlot,3);eq(P.givenName,'玉山');eq(localStorage.getItem(NIGHT_KEY),'independent');
  openWith([]);localStorage.setItem(slotKey(1),'damaged');before=snap();orbitOpen([]);eq(startStep,'talent');eq(newGameSlot,2);eq(snap(),before);
  title();for(const n of [2,3])localStorage.setItem(slotKey(n),'invalid');before=snap();orbitOpen([]);eq(startStep,'save');eq(snap(),before);
  const read=localStorage.getItem;localStorage.getItem=()=>{throw Error('denied')};orbitOpen();eq(startStep,'save');localStorage.getItem=read;
  const a=orbitPilot;uiPrefs.motion=true;Object.assign(a,{hot:true,x:.8,y:-.6});orbitDrive(0,false);orbitDrive(.2,false);ok(a.energy>0&&a.tx>0&&a.ty<0);orbitRelease();orbitDrive(.3,true);eq(a.energy,0);eq(a.tx,0);eq(a.ty,0);
  console.log('PASS: empty, single × 3, menu/cancel, stale, damaged, denied, night isolation, hover and still');
});
