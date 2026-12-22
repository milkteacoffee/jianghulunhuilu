require('./game-harness.cjs')(function stays(){
  const eq=assert.equal;
  function fresh(){
    reset(false);seed(42);currentSlot=1;state.flags.openingDone=true;watchSlot(1,slotStamp(1));uiPrefs.motion=false;P.gold=90;P.hp=22;P.mp=1;state.energy=2;
  }
  function visit(town){
    const inn=TOWN_MAPS[town].spots.find(s=>s.type==='inn');assert(inn,town);
    state.currentId=town;state.layer=getNode(town).layer||'mortal';state.immortalUnlocked=state.layer==='immortal';state.town={id:town,sub:null};state.place={town,spot:inn.id};state.screen='interior';assert(atGuestHouse());
  }
  function card(k){roomMeet(k);return node('#roomAct').onclick;}
  let towns=0;
  for(const town of Object.keys(TOWN_MAPS)){
    fresh();visit(town);const bill=innPrice(),d=state.day;const old=card('room');old();eq(state.day,d);eq(P.gold,90);assert(!hasRoom());
    const sign=card('counter');sign();sign();assert(hasRoom());eq(P.gold,90);eq(state.day,d);
    const go=card('room');node('#roomBack').onclick();eq(state.day,d);eq(P.gold,90);
    state.screen='town';assert(!hasRoom());visit(town);assert(hasRoom());assert(keepLife());assert(loadGame(1));assert(hasRoom());go();eq(state.day,d);
    const stay=card('room');stay();stay();eq(state.day,d+1);eq(state.shichen,3);eq(P.gold,90-bill);assert(!hasRoom());eq(P.hp,getStats().maxHp);eq(P.mp,getStats().maxMp);eq(state.energy,getMaxEnergy());
    assert(loadGame(1));eq(P.gold,90-bill);eq(state.day,d+1);eq(state.screen,'interior');assert(!hasRoom());towns++;
  }
  console.log('PASS inns: registration, cancellation, reentry, save/load, double clicks',towns);
  fresh();visit('n1');card('counter')();visit('n3');assert(!hasRoom());visit('n1');assert(hasRoom());P.gold=0;eq(sleepUntilMorning('room',innPrice()),false);eq(state.day,1);assert(hasRoom());assert(sleepUntilMorning('meditate',0));eq(state.day,2);eq(P.gold,0);assert(!hasRoom());eq(P.hp,22+Math.floor(getStats().maxHp*.3));
  fresh();visit('n1');assert(keepLife());const real=localStorage.setItem;const refuse=()=>{throw Error('no space')};localStorage.setItem=refuse;card('counter')();assert(!hasRoom());localStorage.setItem=real;card('counter')();assert(hasRoom());const orig=slotStamp(1);localStorage.setItem=refuse;eq(sleepUntilMorning('room',innPrice()),false);eq(state.day,1);eq(P.gold,90);assert(hasRoom());eq(slotStamp(1),orig);localStorage.setItem=real;assert(sleepUntilMorning('room',innPrice()));eq(P.gold,75);
  fresh();for(let i=0;i<12;i++){state.shichen=i;let d=state.day;assert(sleepUntilMorning('meditate',0));eq(state.day,d+1);eq(state.shichen,3);}
  fresh();visit('n1');card('counter')();state.shichen=11;passTime(1);assert(!hasRoom());eq(P.gold,90);
  fresh();state.screen='map';restUntilNextDay();const direct=node('#restPaid').onclick;direct();direct();eq(P.gold,75);eq(state.day,2);
  fresh();state.currentId='n2';state.screen='local';state.localNode='n2';let attack=0;openEncounter=()=>{attack++};Math.random=()=>.1;assert(sleepUntilMorning('camp',0));eq(attack,1);eq(P.gold,90);eq(state.day,2);Math.random=()=>.8;assert(sleepUntilMorning('camp',0));eq(attack,1);
  fresh();state.screen='dungeon';state.dungeon={key:'temple',currentId:0,rooms:[]};dungeonRest();eq(state.day,2);eq(P.hp,22+Math.floor(getStats().maxHp*.25));eq(P.mp,1+Math.floor(getStats().maxMp*.3));
  fresh();P.age=9;P.ageDay=1;P.ageDays=59;const pt=P.points;assert(sleepUntilMorning('meditate',0));eq(P.age,10);eq(P.points,pt+1);
  fresh();P.age=getLifespan()-1;P.ageDays=(P.age-8)*30+29;P.ageDay=1;assert(sleepUntilMorning('meditate',0));eq(state.screen,'result');
  reset(true);assert(!sleepUntilMorning('direct',15));console.log('PASS rejected saves, expiry, zero funds, 12 hours, quick rest, campsite, dungeon, age, short-run isolation');

  function choose(i){
    eq((modalHTML.match(/id="watchPick\d+"/g)||[]).length,12);
    node('#watchPick'+i).onclick();return node('#watchConfirm').onclick;
  }
  function purse(){return [P.gold,P.hp,P.mp,state.energy,P.cultivation,P.insight,P.points,P.pages,P.fame,P.walkFraction];}
  function progress(){return JSON.stringify([P,state.day,state.shichen,state.energy,state.weather,state.npcs,state.flags,state.roam,state.bounties,state.rumors]);}
  for(const town of Object.keys(TOWN_MAPS)){
    fresh();visit(town);state.shichen=8;const fee=Math.ceil(innPrice()/4);P.gold=fee;
    card('counter')();card('room');assert(modalHTML.includes('择时安歇'));node('#roomChoose').onclick();
    const cancelled=choose(9);assert(node('#watchConfirm').textContent.includes('今日酉时'));node('#watchBack').onclick();cancelled();
    assert(hasRoom());eq(P.gold,fee);eq(state.shichen,8);node('#roomChoose').onclick();
    choose(10);assert(node('#watchConfirm').disabled);const take=choose(9);assert(!node('#watchConfirm').disabled);
    const st=getStats(),en=getMaxEnergy(),sky=state.weather;take();take();
    eq(P.gold,0);eq(state.day,1);eq(state.shichen,9);eq(state.weather,sky);assert(!hasRoom());
    eq(P.hp,22+Math.floor(st.maxHp/4));eq(P.mp,1+Math.floor(st.maxMp/4));eq(state.energy,2+Math.floor(en/4));
    const after=purse();assert(loadGame(1));assert.deepEqual(purse(),after);eq(state.shichen,9);assert(!hasRoom());
  }
  fresh();state.shichen=11;restUntilNextDay();assert(modalHTML.includes('直宿择时'));node('#restChoose').onclick();
  const midnight=choose(0);assert.match(node('#watchConfirm').textContent,/次日子时 · 1 时辰 · 付 4 两/);
  assert(!sleepUntilMorning('direct',0,0));assert(!sleepUntilMorning('direct',15,0));
  midnight();midnight();eq(state.day,2);eq(state.shichen,0);eq(P.gold,86);eq(state.energy,5);eq(state.roam.day,2);
  restUntilNextDay();node('#restChoose').onclick();choose(3)();eq(state.day,2);eq(state.shichen,3);eq(P.gold,74);
  fresh();state.shichen=0;restUntilNextDay();node('#restPaid').onclick();eq(state.day,2);eq(state.shichen,3);eq(P.gold,75);eq(state.energy,getMaxEnergy());
  fresh();visit('n1');card('counter')();state.shichen=11;card('room');node('#roomChoose').onclick();
  const overnight=choose(1),oldRoom=progress(),oldStamp=slotStamp(1);localStorage.setItem=refuse;overnight();localStorage.setItem=real;
  eq(progress(),oldRoom);eq(slotStamp(1),oldStamp);assert(hasRoom());overnight();eq(P.gold,82);eq(state.day,2);eq(state.shichen,1);assert(!hasRoom());
  console.log('PASS short stays, both tariffs, cancellation, midnight, save rollback and retry');

  fresh();assert.equal(window.waitForWatch,waitForWatch);const waitEntry=fieldAffairs().find(a=>a.id==='btnWait');
  assert(waitEntry&&waitEntry.run===waitForWatch);assert(waitEntry.run());assert.match(modalHTML,/今日戌时/);assert.match(modalHTML,/次日卯时/);
  const stop=choose(10);node('#watchBack').onclick();stop();eq(state.shichen,3);
  for(let from=0;from<12;from++)for(let to=0;to<12;to++){
    fresh();state.shichen=from;state.currentId='n2';P.fame=-40;P.walkFraction=857;
    const before=purse(),hits=attack,weather=state.weather;
    assert(waitForWatch());const go=choose(to),cross=to<=from;
    assert(node('#watchConfirm').textContent.includes((cross?'次日':'今日')+SHICHEN[to]+'时'));
    go();go();eq(state.day,cross?2:1);eq(state.shichen,to);eq(state.currentId,'n2');eq(attack,hits);
    assert.deepEqual(purse(),before);if(cross)eq(state.roam.day,2);else{eq(state.roam,null);eq(state.weather,weather);}
    const saved=JSON.parse(slotStamp(1));eq(saved.st.shichen,to);eq(saved.st.day,state.day);eq(saved.st.energy,2);
  }
  fresh();P.gold=0;state.energy=0;state.shichen=11;state.flags.innTicket={town:'n1',day:1};
  P.age=9;P.ageDays=59;P.ageDay=1;const points=P.points;settleGround();const foot={id:'n1',key:inkSceneryKey(),x:20,y:40,grid:1};
  trailStops.set(state,foot);assert(keepLife());const untouched=progress(),stamp=slotStamp(1);
  assert(waitForWatch());const later=choose(0);localStorage.setItem=refuse;later();localStorage.setItem=real;
  eq(progress(),untouched);eq(slotStamp(1),stamp);later();later();eq(state.day,2);eq(P.age,10);eq(P.points,points+1);assert(!state.flags.innTicket);
  eq(P.gold,0);eq(state.energy,0);assert.deepEqual(JSON.parse(slotStamp(1)).st.resume.trailStop,foot);
  assert(loadGame(1));eq(state.shichen,0);eq(state.day,2);assert.deepEqual(trailHere(),foot);
  assert(waitForWatch());choose(10)();eq(P.points,points+1);eq(state.day,2);
  const legacy=JSON.parse(slotStamp(1));delete legacy.st.shichen;delete legacy.calendar;
  const raw=JSON.stringify(legacy);storage.set(slotKey(1),raw);assert(loadGame(1));eq(state.shichen,3);
  assert(waitForWatch());const stale=choose(10);storage.set(slotKey(1),'another tab');stale();eq(state.shichen,3);eq(slotStamp(1),'another tab');assert(state.saveConflict);
  storage.set(slotKey(1),raw);assert(loadGame(1));stale();eq(state.shichen,3);assert(waitForWatch());choose(10)();eq(state.shichen,10);eq(storage.get(slotKey(1)+'_beforeChronicles'),raw);
  console.log('PASS 144 wait routes, no combat or rewards, footprint, ageing, old save and conflicts');

  fresh();for(const bad of [null,-1,12,1.5,'3',undefined,Infinity,NaN])assert(!sleepUntilMorning('wait',0,bad));
  assert(!sleepUntilMorning('camp',0,1));assert(!sleepUntilMorning('meditate',0,1));assert(!sleepUntilMorning('room',4,4));
  for(const screen of ['dungeon','interior','town','local','battle','event','exam','spire','night','result']){
    fresh();state.screen=screen;assert(!waitForWatch());assert(!sleepUntilMorning('wait',0,10));
  }
  for(const lock of ['trialOwner','battle','event','dungeon','ironRun','exam','spireRecap','spire']){
    fresh();assert(waitForWatch());const blocked=choose(10);(lock==='spire'?P:state)[lock]={};
    blocked();assert(!waitForWatch());assert(!sleepUntilMorning('wait',0,10));eq(state.shichen,3);eq(slotStamp(1),null);
  }
  fresh();fieldLens={pause:()=>false};assert(!waitForWatch());fieldLens=null;roadRun={world:state};assert(!waitForWatch());roadRun=null;
  assert(waitForWatch());const oldAction=choose(10);currentSlot=2;oldAction();eq(state.shichen,3);eq(slotStamp(2),null);
  reset(true);eq(waitForWatch(),false);eq(fieldAffairs().length,0);assert(!sleepUntilMorning('wait',0,10));
  console.log('PASS rejected forged selections, stale callbacks, travel, dungeon and independent runs');

  // 模拟既有跳过键与定时器，验收落到目标而非写死卯时；关动效时应立即返回。
  fresh();uiPrefs.motion=true;const create=document.createElement,timeout=setTimeout,timers=[];
  let cover,skip,keydown,finishes=0;
  document.createElement=tag=>{const el=create(tag);if(tag==='div'){
    cover=el;skip=create('button');el.querySelector=()=>skip;el.remove=noop;
    el.addEventListener=(type,fn)=>{if(type==='keydown')keydown=fn;};
  }return el;};
  setTimeout=(fn,ms)=>{timers.push({fn,ms});return timers.length;};
  function nextTick(){timers.sort((a,b)=>a.ms-b.ms);timers.shift().fn();}
  state.shichen=10;dawnShow('wait',8,1,()=>finishes++);
  assert.match(cover.innerHTML,/第 1 天 · 戌时/);assert.match(cover.className,/watch-day/);assert(!waitForWatch());
  nextTick();assert.match(cover.className,/watch-dusk/);nextTick();assert.match(cover.className,/watch-night/);
  skip.onclick();while(timers.length)nextTick();eq(dawnCurtain,null);eq(finishes,1);
  state.day=2;state.shichen=4;dawnShow('direct',11,1,()=>finishes++);assert.match(cover.innerHTML,/第 2 天 · 辰时/);
  keydown({key:'Escape',stopPropagation:noop,preventDefault:noop});while(timers.length)nextTick();eq(finishes,2);eq(dawnCurtain,null);
  document.createElement=create;setTimeout=timeout;uiPrefs.motion=false;dawnShow('wait',3,2,()=>finishes++);eq(finishes,3);eq(dawnCurtain,null);
  console.log('PASS day/dusk/night, target text, skip, Escape, reduced motion, finish once');
});
