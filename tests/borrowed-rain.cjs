'use strict';
// The same new character is played through opposite vows, not granted both sets.
require('./game-harness.cjs')(function borrowedRain(){
  const {ok,equal:eq,match}=assert, card=id=>wbFind(wbCards(),id), book=()=>wbBook();
  const here=id=>{
    const n=getNode(id);n.revealed=true;n.hidden=false;state.visited[id]=true;state.currentId=id;
    state.layer=n.layer||'mortal';state.screen='map';revealAround(id);
  };
  const reload=()=>{ok(keepLife());ok(loadGame(currentSlot));eq(state.screen,'map');};
  const before=()=>JSON.stringify([P,book(),state.day,state.shichen]);
  function step(id,i=0){
    const c=card(id);ok(wbHere(c),id+' at '+state.currentId);
    const a=c.actions[i];ok(a&&!a.tried,id+' option '+i);wbPerform(id,i,a.label);
    if(a.pledge||card(id)?.done){const chosen=before();wbPerform(id,i,a.label);eq(before(),chosen,'duplicate '+id);}
  }
  function choose(id,i){
    const c=card(id),picked=c.actions[i].pledge,old=before();ok(picked);
    if(id!=='drum'){
      wbShow(c.tab,id);match(modalHTML,/class="wb-choices"/);
      eq((modalHTML.match(/data-wact=/g)||[]).length,2);
      ok(modalHTML.indexOf('data-wact="1"')<modalHTML.indexOf('data-wtrack'));
      for(const a of c.actions)ok(modalHTML.includes(a.label));
      eq(before(),old,'preview '+id);
    }
    const open=openModal;
    openModal=(h,cls)=>{open(h,cls);modalRoot.firstElementChild={setAttribute:noop};};
    pledgeChoose(c,i,false);match(modalHTML,/此生择一/);ok(modalHTML.includes(pledgeItem(picked.other).name));
    const stale=node('#sealAccept').onclick;node('#sealCancel').onclick();stale();eq(before(),old,'cancelled '+id);
    pledgeChoose(card(id),i,false);const yes=node('#sealAccept');yes.disabled=false;yes.onclick();const confirmed=before();yes.onclick();eq(before(),confirmed,'repeated '+id);
    openModal=open;eq(oathStatus(picked.other),'lost');eq(oathStatus(picked.reward),'bound');reload();eq(oathStatus(picked.reward),'bound');
  }
  function begin(){reset(false);seed(36);currentSlot=1;state.flags.openingDone=state.flags.childhoodDone=true;here('n1');}
  const outcomes=new Set();
  for(const d of [0,1])for(const r of [0,1])for(const s of [0,1]){
    begin();const skill=['echoWard','wakePaddle'][d],gear=['c_lamppath','c_namebook'][r],spell=['rainweave','furnacestar'][s];
    step('drum');here('n2');step('drum');here('n1');choose('drum',d);
    eq(card('echoGift').node,d?'n2':'n3');here(card('echoGift').node);
    step('echoGift',d);ok(!P.skills[skill]);reload();ok(card('echoGift').actions[d].tried);step('echoGift',1-d);eq(P.skills[skill],1);reload();
    if(d){P.learning=15;here('n1');step('calendar');ok(!card('manifest'));step('calendar',1);eq(P.totalKills,0);}
    else{state.clearedDungeons.temple=true;state.clearedDungeons.sword=true;}
    ok(card('manifest'));here('n12');choose('manifest',r);here(r?'n9':'n19');step('manifest');ok(P.artifacts.includes(gear));ok(equipItem(gear));reload();eq(P.accessory,gear);
    here('n12');match(oathScenery().name,r?/渡榜/:/归舟/);match(wbReaction(state.npcs.lu),r?/桥头/:/灯钩/);
    P.realmId=7;P.spirit=8;unlockImmortalLayer();choose('vow',s);here(card('vow').node);step('vow');here(card('vow').node);step('vow');here('n38');
    eq(card('vow').actions.length,0);ok(!P.skills[spell]);
    for(let i=0;i<2;i++){
      step('sail');let first=true;
      while(book().sky.run){const voyage=book().sky.run;here(card('sail').node);const deep=first;step('sail',deep?1:0);first=false;}
      here('n38');
    }
    ok(book().sky.stamps>=2);step('vow');eq(oathStatus(spell),'bound');reload();
    here('n45');const c=card('arts');eq(c.actions.length,1);eq(c.actions[0].wu,spell);const old=book().sky.stamps,sp=P.spirit;
    step('arts');eq(P.skills[spell],1);eq(book().sky.stamps,old-1);eq(P.spirit,sp-2);reload();
    for(const chosen of [skill,gear,spell])eq(oathStatus(chosen),'earned');
    const v=before();wbShow('story','promises');eq((modalHTML.match(/此生无缘/g)||[]).length,3);eq(before(),v);
    const e=cloneEnemy('blood_hand',1);const b={isBoss:true,source:'dungeon',dungeonKey:'blood',enemies:[e],log:[]};
    const original=[e.atk,e.def];state.battle=b;oathBattle(b);eq(e.atk<original[0],!r);eq(e.def<original[1],!!r);state.battle=null;
    showVictory(true,true);ok(state.victoryMsg.includes(pledgeSummary(book())));outcomes.add(oathEnding(book(),true));
  }
  eq(outcomes.size,8,'all combinations reflected in the actual homecoming');
  begin();P.learning=15;step('calendar',1);here('n12');const failed=keepLife;keepLife=()=>false;const snap=before();step('manifest',1);eq(before(),snap);keepLife=failed;
  state.clearedDungeons.blood=true;eq(oathStatus('c_lamppath'),'lost');eq(oathStatus('c_namebook'),'lost');eq(card('manifest').status,'错过');
  begin();showVictory(false);match(state.victoryMsg,/台中暗格/);
  begin();state.flags.hasHeartCore=true;showVictory(false);match(state.victoryMsg,/岁欠/);ok(!state.victoryMsg.includes('暗格'));
  begin();eq(oathStatus('c_namebook'),'waiting');reset(true);ok(!wbBook());ok(!wbCards().length);
  console.log('PASS all 8 lives: apprenticeship, study alternative, choice/cancel, rescue, vows, navigation, spells, reloading, endings and save rollback');
});
