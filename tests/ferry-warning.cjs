'use strict';
// node tests/ferry-warning.cjs [game.html]
require('./game-harness.cjs')(function ferryWarning(){
  const {ok,equal:eq,deepEqual:deep,match,doesNotMatch:absent}=assert;
  const click=(id,detail=1)=>node('#'+id).onclick({detail});
  const position=()=>[state.day,state.shichen,state.energy,state.layer,state.currentId,state.localNode];
  const snapshot=()=>JSON.stringify([position(),currentSlot,state.place,state.dungeon,
    state.flags.expeditions,state.flags.waybook,state.clearedDungeons,P.artifacts]);
  const manifest=()=>wbFind(wbCards(),'manifest');
  const relics=['c_lamppath','c_namebook'];

  // The harness reuses nodes by id. Model a fresh modal box and controls, not the prompt logic.
  const show=openModal;
  openModal=(html,cls)=>{
    show(html,cls);modalRoot.firstElementChild={setAttribute:noop};
    for(const id of ['sealAccept','sealCancel','sealClose'])Object.assign(node('#'+id),{onclick:null,disabled:false});
    Object.assign(node('#sealError'),{hidden:true,textContent:''});
  };
  closeModal=()=>{modalRoot.firstElementChild=null;modalHTML=modalClass='';};
  modalRoot.classList.contains=k=>k==='show'&&!!modalRoot.firstElementChild;

  function begin(id='n11'){
    closeModal();seed(31);reset(false);currentSlot=1;watchSlot(1,slotStamp(1));
    P.realmId=4;state.flags.openingDone=state.flags.childhoodDone=true;
    state.clearedDungeons.temple=state.clearedDungeons.sword=true;
    state.currentId=id;state.visited[id]=true;revealAround(id);settleGround();
    wbBook().track='thread';state.shichen=10;
  }
  function enter(){
    const door=wayDoor(getNode(state.currentId));ok(localSpotAct(door));eq(interiorSpot(),door);
    visitFixture(door,'use');eq(state.screen,'dungeon');return state.dungeon;
  }
  function roomButton(id){
    node('#'+id).onclick=null;renderDungeon();renderSceneActions();
    ok(node('#sceneActions').innerHTML.includes('id="'+id+'"'),id);
    eq(typeof node('#'+id).onclick,'function',id);
  }
  function approach(){
    const d=enter(),cur=d.rooms.find(r=>r.type==='boss'),prev=findRoom(d.rooms,cur.links[0]);
    // Skip earlier encounters, but pay for the last step and let renderDungeon create the enemies.
    prev.seen=prev.visited=prev.cleared=cur.seen=true;d.currentId=prev.id;
    const energy=state.energy;dungeonMove(cur.id);eq(d.currentId,cur.id);ok(cur.visited&&!cur.cleared);
    eq(state.energy,energy-1);eq(state.shichen,11);roomButton('dBoss');return {d,cur};
  }
  function warn(){
    const before=snapshot();click('dBoss');eq(snapshot(),before);eq(state.screen,'dungeon');ok(!state.battle);
    eq(modalClass,'seal-modal');match(modalHTML,/落雁渡.*掌秤官/);
    match(modalHTML,/未.*立约.*胜后.*千户灯.*青简鱼符.*错过.*逆水的船.*保留/);
    match(modalHTML,/id="sealClose"/);match(modalHTML,/id="sealCancel">先去渡口/);
    match(modalHTML,/id="sealAccept">仍要挑战/);deep(relics.map(oathStatus),['waiting','waiting']);
  }
  function fight(id='dBoss'){
    const d=state.dungeon,cur=findRoom(d.rooms,d.currentId),before=snapshot(),token=battleToken;
    click(id);eq(modalHTML,'');eq(state.screen,'battle');const b=state.battle;
    eq(battleToken,token+1);eq(b.source,'dungeon');eq(b.dungeonKey,d.key);ok(b.isBoss&&!b.canFlee);
    eq(b.enemies[0].key,DUNGEONS[d.key].boss);deep(b.enemies.map(e=>e.key),cur.enemies.map(e=>e.key));
    eq(state.dungeon,d);eq(d.currentId,cur.id);ok(!cur.cleared);
    if(id==='sealAccept'){
      click('sealAccept');click('sealAccept',2);click('sealCancel');
      eq(state.battle,b);eq(battleToken,token+1);
    }
    eq(snapshot(),before);return b;
  }
  function win(b){
    const cur=findRoom(state.dungeon.rooms,state.dungeon.currentId);
    b.enemies.forEach(e=>{e.hp=0;e.alive=false;});winBattle(b);drain();
    eq(state.screen,'reward');ok(state.rewardData.firstClear&&state.clearedDungeons.blood);
    renderReward();click('rewardNext');ok(cur.cleared);eq(state.screen,'victory');
  }

  begin();const {d,cur}=approach(),at=position(),progress=JSON.stringify(d),before=snapshot();
  warn();const oldYes=node('#sealAccept').onclick;click('sealClose');
  eq(modalHTML,'');eq(snapshot(),before);eq(state.screen,'dungeon');eq(state.dungeon,d);ok(!state.battle);
  warn();oldYes({detail:1});eq(snapshot(),before);ok(!state.battle);
  const cancelled=node('#sealAccept').onclick;click('sealCancel');cancelled({detail:1});
  eq(modalHTML,'');eq(state.screen,'interior');eq(siteDungeon(interiorSpot()),'blood');
  ok(!state.dungeon&&!state.battle);deep(position(),at);eq(JSON.stringify(state.flags.expeditions.blood),progress);
  eq(wbBook().track,'manifest');ok(wbBook().pathPinned);ok(!wbBook().history.plan&&!wbBook().history.rescue);
  renderSceneActions();click('interiorBack');eq(state.screen,'map');eq(groundScreen(),'local');
  eq(sceneFootprints.get(state),wayDoor(getNode('n11')).id);renderSceneActions();
  const tracked=wbTracked(wbCards());eq(tracked.id,'manifest');eq(tracked.node,'n12');eq(pathGuide(tracked).step.id,'n12');
  match(node('#mapGoalBtn').innerHTML,/落雁渡/);click('mapGoalBtn');match(modalHTML,/逆水的船.*id="wbGo"[^>]*>[^<]*落雁渡/);
  click('wbGo');match(modalHTML,/落雁渡 · 行笺/);closeModal();deep(position(),at);
  ok(keepLife());ok(loadGame(1));eq(wbTracked(wbCards()).id,'manifest');ok(wbBook().pathPinned);
  const resumed=enter();deep(position(),at);eq(resumed.currentId,cur.id);eq(JSON.stringify(resumed),progress);
  ok(!state.flags.expeditions.blood);roomButton('dBoss');warn();
  console.log('PASS ferry warning: close in place, withdraw, track the real exit, save and resume the same boss room');

  click('sealAccept',2);ok(!state.battle);eq(state.screen,'dungeon');
  const boss=fight('sealAccept');deep(position(),at);deep(relics.map(oathStatus),['waiting','waiting']);
  ok(!state.clearedDungeons.blood);win(boss);deep(relics.map(oathStatus),['lost','lost']);
  eq(manifest().status,'错过');ok(!relics.some(id=>P.artifacts.includes(id)));
  renderVictory();click('continueJourney');settleGround();state.shichen=10;approach();fight();
  console.log('PASS one confirmed battle, loss only on victory and no warning on a rematch');

  for(const [i,plan] of ['灯','册'].entries()){
    begin();wbBook().history.plan=plan;approach();const bound=fight();
    absent(bound.log.map(row=>row.text).join(' '),/【千户灯】|【青简】/);win(bound);
    eq(oathStatus(relics[i]),'bound');eq(oathStatus(relics[1-i]),'lost');ok(!P.artifacts.includes(relics[i]));
    eq(manifest().status,'待践约');eq(manifest().node,i?'n9':'n19');
    for(const legacy of [false,true]){
      begin();const h=wbBook().history;h.rescue=plan;if(!legacy)h.plan=plan;
      ok(keepLife());ok(loadGame(1));ok(manifest().done);eq(oathStatus(relics[i]),'earned');
      approach();const b=fight();match(b.log.map(row=>row.text).join(' '),i?/【青简】/:/【千户灯】/);
    }
  }
  console.log('PASS both pledged but unpaid paths, settled paths and rescue-only saves');

  const changes={
    day:()=>state.day++,hour:()=>state.shichen--,slot:()=>currentSlot++,
    place:()=>state.currentId='n12',layer:()=>state.layer='immortal',
    room:({d})=>d.currentId=d.rooms[0].id,id:({cur})=>cur.id='moved',
    replacement:({d,cur})=>d.rooms[d.rooms.indexOf(cur)]={...cur},
    dungeon:({d})=>state.dungeon={...d},cleared:({cur})=>cur.cleared=true,
    pledged:()=>wbBook().history.plan='灯',settled:()=>state.clearedDungeons.blood=true
  };
  for(const [name,change] of Object.entries(changes)){
    begin();const room=approach();warn();change(room);const changed=snapshot();
    click('sealAccept');ok(!state.battle,name);eq(state.screen,'dungeon',name);eq(snapshot(),changed,name);
    eq(node('#sealError').hidden,false,name);match(node('#sealError').textContent,/位置已变/,name);
    click('sealCancel');eq(modalHTML,'');eq(state.screen,'dungeon',name);eq(snapshot(),changed,name);ok(!state.battle,name);
  }
  console.log('PASS stale confirmation and return cannot fight, withdraw or repin:',Object.keys(changes).join(', '));

  begin('n8');approach();eq(fight().dungeonKey,'bandit');
  begin();const den=enter(),elite=den.rooms.find(r=>r.type==='elite');den.currentId=elite.id;
  roomButton('dFight');click('dFight');eq(state.screen,'battle');ok(!state.battle.isBoss);eq(modalHTML,'');
  begin();approach();warn();const stale=node('#sealAccept').onclick;
  reset(true);closeModal();node('#sceneActions').innerHTML='';renderSceneActions();
  absent(node('#sceneActions').innerHTML,/dBoss/);ok(isDungeonLocked('blood'));enterDungeon('blood');
  stale({detail:1});click('dBoss');eq(state.screen,'night');ok(!state.battle&&!state.dungeon&&!state.flags.waybook);eq(modalHTML,'');
  console.log('PASS unrelated boss, ordinary Borrowed Rain fight and iron mode stay independent');
});
