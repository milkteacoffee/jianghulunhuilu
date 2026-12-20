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
});
