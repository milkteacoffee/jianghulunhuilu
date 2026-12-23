'use strict';
require('./game-harness.cjs')(function companionSuite(){
  const eq=assert.equal,ok=assert.ok,has=s=>ok(modalHTML.includes(s),'missing '+s);
  let controls=[],renders=0;
  function clear(){for(const x of controls)x.isConnected=false;controls=[];modalHTML='';}
  closeModal=clear;
  openModal=(h,c)=>{
    clear();modalHTML=h;modalClass=c;
    for(const match of h.matchAll(/<button\b([^>]*)>/g)){
      const attrs=match[1],id=attrs.match(/id="([^"]+)"/)?.[1];
      let el=id?node('#'+id):{};
      Object.assign(el,{attrs,isConnected:true,disabled:/\bdisabled\b/.test(attrs),onclick:null});controls.push(el);
    }
  };
  modalRoot.querySelectorAll=selector=>controls.filter(el=>el.attrs.includes(selector.slice(1,-1)+'='));
  const click=id=>{const b=node('#'+id);ok(b.isConnected&&!b.disabled&&b.onclick,id);b.onclick();};
  const pick=(attr,i)=>modalRoot.querySelectorAll('['+attr+']')[i].onclick;
  const parry=i=>pick('data-parry',i)();
  function setup(favor=16,id='yan'){
    clear();reset(false);currentSlot=1;state.flags.openingDone=true;state.currentId='n3';state.visited.n3=true;P.gold=130;
    return Object.assign(state.npcs[id],{met:true,node:'n3',favor,recruited:favor>=60});
  }
  const values=a=>JSON.stringify([P.gold,P.cultivation,P.hp,P.pages,P.insight,state.day,state.shichen,a.favor,a.lastDay,a.recruited]);
  let a=setup(),before=values(a);
  openNpcPanel(a);const stale=node('#npcSpar').onclick;
  state.currentId='n1';stale();npcSpar(a);wbGift(a);eq(values(a),before);
  wbShow('friend','friend_yan');has('情义 16/100');has('25 托付心事');has('30 请教');has('60 结伴');has('今日落脚：枫林驿站');click('wbVisit');
  has('传书清谈');has('需当面切磋');has('传书请教');ok(node('#npcGift').disabled&&node('#npcSpar').disabled&&node('#npcTeach').disabled);
  eq(values(a),before);ok(lineRoster(a).includes('情义 16/100'));
  click('npcTalk');eq(a.favor,24);eq(a.lastDay,state.day);eq(state.event.ev.title,'传书 · 燕无归');chooseEventOption(0);finishEvent();eq(state.screen,'map');
  a=setup(30);state.currentId='n1';openNpcPanel(a);const old=P.pages+P.insight;click('npcTeach');eq(P.gold,120);eq(a.favor,36);ok(P.pages+P.insight>old);has('传书请教');
  a=setup(70);state.currentId='n1';delete P.skills[a.teach];openNpcPanel(a);click('npcTeachSkill');eq(P.skills[a.teach],1);eq(P.gold,115);
  a=setup(0);before=values(a);triggerNpcMeet(a);const meet=state.event;chooseEventOption(2);has('初次试招');has('刀背高举');eq(values(a),before);
  const unused=pick('data-parry',0);closeModal();unused();eq(values(a),before);eq(state.event,meet);eq(meet.result,null);
  chooseEventOption(2);const quick=node('#npcQuick').onclick,first=pick('data-parry',0);first();first();quick();has('重劲落空');has('直刺');eq(values(a),before);
  const last=pick('data-parry',1),hp=P.hp,exp=P.cultivation;last();last();quick();ok(meet.result.includes('拆解 2/2'));eq(P.hp,hp);eq(P.cultivation,exp+14);eq(a.favor,18);eq(state.shichen,3);eq(state.battle,null);
  chooseEventOption(2);finishEvent();openNpcPanel(a);has('今日已叙');ok(node('#npcSpar').disabled);ok(wbMemory(a).sparred);ok(keepLife());ok(loadGame(1));a=state.npcs.yan;ok(wbMemory(a).sparred);eq(a.lastDay,state.day);eq(a.favor,18);
  state.day++;a.node=state.currentId;openNpcPanel(a);click('npcSpar');has('再试身手');parry(1);has('震开你的手臂');has('蓄势');parry(0);has('拆解 0/2');has('气血 -');ok(P.hp<hp&&P.hp>=1);eq(a.favor,28);eq(state.shichen,5);eq(P.cultivation,exp+30);
  a=setup(50);openNpcPanel(a);click('npcSpar');const skip=node('#npcQuick').onclick,late=pick('data-parry',1);P.hp=1;Math.random=()=>0;skip();skip();late();ok(P.hp>=1);eq(a.favor,60);eq(a.lastDay,state.day);ok(a.recruited&&!a.active);has('已结伴');eq(state.shichen,5);
  seed(17);openNpcPanel(a);click('npcToggle');ok(a.active);eq(a.lastDay,state.day);eq(a.favor,60);
  a=setup();openNpcPanel(a);click('npcSpar');parry(0);const closeOut=pick('data-parry',1);state.currentId='n1';before=values(a);closeOut();eq(values(a),before);
  a=setup();openNpcPanel(a);click('npcSpar');const interrupt=pick('data-parry',0);openEvent({title:'剧情',options:[]});const story=state.event;before=values(a);interrupt();triggerNpcMeet(a);openNpcPanel(a);ok(node('#npcTalk').disabled&&node('#npcSpar').disabled);eq(state.event,story);eq(values(a),before);
  for(const flag of ['battle','dungeon','trialOwner']){a=setup();state[flag]={};openNpcPanel(a);ok(node('#npcSpar').disabled);}
  a=setup(50);openNpcPanel(a);click('npcGift');has('data-icon=');has('桂花酿');has('松烟墨');has('茶饼');has('情义 +26');const give=pick('data-wgift',0);give();give();eq(P.gold,110);eq(a.favor,76);eq(state.shichen,4);ok(a.recruited);eq(wbMemory(a).gifts,1);has('还记得我爱桂花酿');has('情义 +26');has('已结伴');
  state.day++;wbGift(a);has('连赠 · 情义 +19');pick('data-wgift',0)();eq(a.favor,95);eq(P.gold,90);has('连赠同物');
  a=setup();wbGift(a);const gift=pick('data-wgift',1);state.currentId='n1';before=values(a);gift();eq(values(a),before);
  a=setup();P.gold=19;wbGift(a);has('尚缺 1 两');before=values(a);pick('data-wgift',2)();eq(values(a),before);
  for(const id of Object.keys(NPCS_DEF)){a=setup(16,id);wbGift(a);has(WB_FRIENDS[id][0]);eq(modalRoot.querySelectorAll('[data-wgift]').length,3);npcSpar(a);has(NPC_OPENING[id][1]);}
  a=setup(85,'lu');a.lastDay=state.day;openNpcPanel(a);has('共商桥事');ok(!modalHTML.includes('id="npcBond"'));state.flags.beam='众名';openNpcPanel(a);has('闻其旧事');click('npcBond');ok(state.event.ev.title.includes('羁绊'));chooseEventOption(0);finishEvent();ok(a.bondDone);
  a=setup();state.shichen=11;openNpcPanel(a);click('npcSpar');parry(0);parry(1);eq(state.day,2);eq(a.lastDay,2);eq(state.shichen,1);eq(a.favor,26);ok(!state.event);
  render=()=>{renders++;};click('npcContinue');eq(renders,1);
  reset(true);a=Object.assign(state.npcs.yan,{met:true,node:state.currentId});before=values(a);openNpcPanel(a);npcSpar(a);wbGift(a);triggerNpcMeet(a);eq(values(a),before);eq(state.screen,'night');
  console.log('PASS companion: distant contact, goals, meet & daily spar, cancellation, reactions, one-time payout, reload, gift cards, recruitment, story safety, rollover and iron isolation');
});
