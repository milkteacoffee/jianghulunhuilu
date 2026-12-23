'use strict';
require('./game-harness.cjs')(function storyRegression(){
  const eq=assert.equal, ok=assert.ok, match=assert.match;
  seed(268);currentSlot=1;
  const drum=()=>wbFind(wbCards(),'drum');
  const clock=()=>JSON.stringify([state.currentId,state.day,state.shichen,state.weather]);
  const snapshot=()=>JSON.stringify([P,wbBook(),clock()]);
  function arrive(id){state.currentId=id;state.visited[id]=true;revealAround(id);}
  function begin(){reset(false);fieldLens=null;state.flags.openingDone=state.flags.childhoodDone=true;arrive('n1');}
  function cycle(){ok(saveGame(1,true));ok(loadGame(1));eq(state.screen,'map');}
  function act(i,field=false){wbPerform('drum',i,drum().actions[i].label,field);}
  const show=openModal;let buttons=[];
  openModal=(h,c)=>{
    show(h,c);buttons.forEach(b=>b.isConnected=false);modalRoot.firstElementChild={setAttribute:noop};
    buttons=Array.from(h.matchAll(/<button[^>]+data-(road-act|wact)="(\d+)"[^>]*>/g),m=>({
      dataset:{roadAct:m[2],wact:m[2]},isConnected:true,disabled:m[0].includes('disabled'),html:m[0],kind:m[1]
    }));
  };
  modalRoot.querySelectorAll=sel=>buttons.filter(b=>sel==='[data-'+b.kind+']');
  function press(phrase){const btn=buttons.find(b=>b.html.includes(phrase));ok(btn&&!btn.disabled,phrase);btn.onclick();return btn;}
  for(const field of [true,false]){
    begin();act(1);eq(drum().node,'n3');const before=snapshot();act(2);eq(snapshot(),before);
    arrive('n3');cycle();const start=clock(),gold=P.gold,insight=P.insight;
    function open(){if(field){fieldLens={pause:()=>true};drumDialog(fieldChapter(),fieldLens);}else wbShow('story','drum');}
    open();eq(buttons.length,4);match(modalHTML,/最轻/);match(modalHTML,/1 时辰/);
    const order=buttons.map(b=>b.dataset.roadAct).join();
    eq(new Set(modalHTML.match(/M6 \d+Q54 -?\d+ 102 \d+/g)).size,4);
    for(const [name,proof] of [['红布结',/磨石/],['青藤结',/桐油/],['草绳结',/沙袋/]]){
      const old=press(name);match(modalHTML,proof);eq(clock(),start);eq(drum().node,'n3');ok(!drum().q.found);
      eq(P.gold,gold);eq(P.insight,insight);eq(P.fame,0);eq(wbBook().track,'drum');
      const snap=snapshot();old.onclick();act(+old.dataset.roadAct,field);eq(snapshot(),snap);
      cycle();open();eq(buttons.map(b=>b.dataset.roadAct).join(),order);match(modalHTML,proof);
      ok(buttons.some(b=>b.html.includes(name)&&b.disabled));
    }
    const slot=state.shichen;press('担梢齐肩');eq(state.shichen,slot+1);ok(drum().q.found);eq(drum().node,'n1');match(modalHTML,/半张船票/);
    cycle();arrive('n1');act(field?0:1,field);eq(P.gold,gold+6);eq(P.insight,insight+(field?1:2));eq(P.fame,field?1:0);cycle();
    const duty=drumShift();match(duty.name,field?/百家梆.*骆娘/:/水下声/);eq(drum().story,duty.line);
    const saved=snapshot();wbShow('story','drum');ok(modalHTML.includes(duty.line));eq(snapshot(),saved);
    arrive('n3');eq(drumShift(),null);arrive('n1');state.day++;if(field)match(drumShift().name,/卖梨婆婆/);
    state.flags.bloodTrueDone=true;match(drumShift().line,/罗家姑娘/);
  }
  begin();wbBook().history.drum={route:'porters'};arrive('n3');cycle();eq(drum().actions.length,4);
  const save=keepLife;keepLife=()=>false;const back=snapshot();act(2,true);eq(snapshot(),back);act(0,true);eq(snapshot(),back);keepLife=save;
  begin();state.clearedDungeons.temple=true;ok(!drum());eq(drumShift(),null);
  const cases=[[null,'空手'],['w_hand','拳套'],['w_oak','长兵'],['w_wood','剑鞘'],['w_willow','刀背'],['w_dart','暗器']];
  for(const [weapon,action] of cases)for(const weather of Object.keys(WEATHER_DB))for(const h of [1,3,6,9,11]){
    begin();P.age=8;applyAmbition('xia');P.weapon=weapon;state.weather=weather;state.day=2;state.shichen=h;
    const here=clock(),sky=getWeather(),kit=weapon?EQUIP_BY_ID[weapon].name:'空手';maybeStoryEvent();
    const ev=state.event.ev;match(ev.title,/青衫叩门/);ok(ev.text.includes(shichenName()));ok(ev.text.includes(sky.name));ok(ev.text.includes(kit));
    match(eventVignette(ev),/青衫客/);chooseEventOption(0);eq(ambitionTales(),0);eq(P.fame,5);eq(P.cultivation,0);
    const scene=state.event.ev;ok(scene.options.length>=2);chooseEventOption(0);ok(state.event.result.includes(action));
    if(weather==='sunny'&&h===1&&!weapon)ok(!/天亮|雨|提剑|拔剑|剑柄/.test(ev.text+scene.text+state.event.result));
    chooseEventOption(0);eq(ambitionTales(),1);eq(P.cultivation,40);eq(P.insight,3);eq(P.fame,9);eq(P.weapon,weapon);eq(P.totalKills,0);
    finishEvent();eq(clock(),here);eq(state.screen,'map');eq(state.flags.courierWay,'wheel');
  }
  for(const [route,way] of [[[0,1],'cord'],[[0,2],'seal'],[[1],'seal']]){
    begin();applyAmbition('xia');state.day=2;const gold=P.gold;maybeStoryEvent();route.forEach(i=>chooseEventOption(i));
    eq(state.flags.courierWay,way);eq(P.gold,gold+(way==='seal'?30:0));eq(P.insight,way==='seal'?4:3);finishEvent();cycle();eq(state.flags.courierWay,way);eq(ambitionTales(),1);
  }
  for(const id of ['n7','n5','n8','n10','n1'])for(const choice of [0,1]){
    begin();arrive(id);const site=getNode(id).dungeon||'temple';state.clearedDungeons[site]=true;const here=clock();maybeStoryEvent();
    const ev=state.event.ev;match(ev.title,/血月将满/);ok(ev.text.includes(nodeName(id)));ok(!/镇中|老槐|说书人|剑柄/.test(ev.text));
    if(id==='n7')match(ev.text,/荒寺残殿.*残钟/);chooseEventOption(choice);finishEvent();eq(clock(),here);eq(wbBook().history.sign,choice?'焚符':'拓符');
    eq(P.clues.includes('血符残纹'),!choice);state.clearedDungeons[site==='sword'?'temple':'sword']=true;maybeStoryEvent();match(state.event.ev.text,/水影/);
    chooseEventOption(choice);finishEvent();eq(clock(),here);eq(wbBook().history.ask,choice?'问名':'记向');
  }
  reset(true);ok(!drumShift());ok(!maybeAmbitionStory());ok(!state.flags.waybook);
  console.log('PASS story: 4 loads, field/book retries and saves, watch shifts, 180 weather/weapon/time cases, pursuit branches, blood signs and iron isolation');
});
