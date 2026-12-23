require('./game-harness.cjs')(function clearerLifeAndInn(){
  const eq=assert.equal,ok=assert.ok;
  function fresh(){
    reset(false);seed(42);currentSlot=1;state.flags.openingDone=true;watchSlot(1,slotStamp(1));uiPrefs.motion=false;
    P.gold=90;P.hp=22;P.mp=1;state.energy=2;
  }
  function visit(town){
    const inn=TOWN_MAPS[town].spots.find(s=>s.type==='inn');ok(inn,town);
    state.currentId=town;state.layer=getNode(town).layer||'mortal';state.immortalUnlocked=state.layer==='immortal';
    state.town={id:town,sub:null};state.place={town,spot:inn.id};state.screen='interior';ok(atGuestHouse());
  }
  function register(){roomMeet('counter');node('#roomAct').onclick();ok(hasRoom());}
  function realmReady(gold){
    fresh();state.screen='map';P.realmId=1;P.cultivation=1100;P.insight=8;P.gold=gold;checkBreakthrough();
    const max=getStats(),energy=getMaxEnergy();P.hp=1;P.mp=0;state.energy=0;
    doBreakthrough();ok(state.event&&state.event.ev.realmTarget===2);
    return {max,energy,event:state.event.ev};
  }

  fresh();P.cultivation=420;P.insight=5;P.gold=30;doBreakthrough();renderEvent();
  ok(stageEl.innerHTML.includes('焚香护脉')&&stageEl.innerHTML.includes('付 30 两')&&!stageEl.innerHTML.includes('class="sub"'));
  Math.random=()=>.8;chooseEventOption(0);eq(P.insight,3);eq(P.hp,12);eq(P.gold,30);
  ok(state.event.result.includes('立即再试'));finishEvent();doBreakthrough();chooseEventOption(1);chooseEventOption(1);
  eq(P.realmId,1);eq(P.gold,0);eq(P.cultivation,0);eq(P.insight,0);eq(state.day,1);eq(state.shichen,3);

  let trial=realmReady(60);const threshold=REALMS[2];
  ok(trial.event.text.includes('成功扣除')&&trial.event.text.includes('修为 1100')&&trial.event.text.includes('心得 8'));
  ok(trial.event.text.includes('气血上限 +'+(threshold.hp-REALMS[1].hp+4*breakthroughRoots(threshold))));
  ok(trial.event.options[0].label.includes('80%')&&trial.event.options[0].label.includes('心得 −2')&&trial.event.options[0].label.includes('气血 −10'));
  ok(trial.event.options[1].label.includes('付 60 两')&&trial.event.options[1].label.includes('付后余 0 两'));
  Math.random=()=>.99;const fail=trial.event.options[0].fn();
  eq(P.cultivation,1100);eq(P.insight,6);eq(P.hp,1);eq(P.realmId,1);eq(P.gold,60);
  ok(!fail.text.includes('待他日')&&fail.text.includes('心得 −2')&&fail.text.includes('气血 −0')===false&&fail.text.includes('气血未减'));
  ok(fail.text.includes('再得 2 点心得即可再试'));

  trial=realmReady(59);ok(trial.event.options[1].label.includes('尚差 1 两'));
  const oldStats=getStats(),oldEnergy=getMaxEnergy(),noSilver=trial.event.options[1].fn();
  eq(P.gold,59);eq(P.realmId,1);ok(noSilver.text.includes('尚差 1 两')&&noSilver.text.includes('未作扣除'));
  P.gold=60;trial.event.options[1].fn();eq(P.gold,0);eq(P.realmId,2);eq(P.insight,0);eq(P.cultivation,0);
  ok(getStats().maxHp>oldStats.maxHp&&getStats().maxMp>oldStats.maxMp&&getMaxEnergy()>oldEnergy);
  eq(P.hp,getStats().maxHp);eq(P.mp,getStats().maxMp);eq(state.energy,getMaxEnergy());
  console.log('PASS breakthrough costs, actual failure loss, no false future claim, guaranteed paid success and restoration');

  for(const hour of [1,2]){
    fresh();visit('n1');state.shichen=hour;register();
    ok(modalHTML.includes('roomDawn')&&modalHTML.includes('今日卯时')&&modalHTML.includes('次日卯时'));
    const shortHours=3-hour,shortFee=Math.ceil(innPrice()*Math.min(4,shortHours)/4);
    ok(modalHTML.includes(shortHours+' 时辰')&&modalHTML.includes(shortFee+' 两'));
    const before=[P.gold,P.hp,P.mp,state.energy,state.day],paidNow=node('#roomDawn').onclick;
    paidNow();paidNow();
    eq(state.day,1);eq(state.shichen,3);eq(P.gold,before[0]-shortFee);ok(!hasRoom());
    const stats=getStats(),maxEnergy=getMaxEnergy(),portion=Math.min(4,shortHours)/4;
    eq(P.hp,Math.min(stats.maxHp,before[1]+Math.floor(stats.maxHp*portion)));
    eq(P.mp,Math.min(stats.maxMp,before[2]+Math.floor(stats.maxMp*portion)));
    eq(state.energy,Math.min(maxEnergy,before[3]+Math.floor(maxEnergy*portion)));
  }
  fresh();visit('n1');state.shichen=1;register();
  ok(modalHTML.includes('次日卯时')&&modalHTML.includes('14 时辰')&&modalHTML.includes('付 15 两'));
  node('#roomAct').onclick();eq(state.day,2);eq(state.shichen,3);eq(P.gold,75);ok(!hasRoom());

  fresh();state.shichen=2;restUntilNextDay();
  ok(modalHTML.includes('restDawn')&&modalHTML.includes('今日卯时')&&modalHTML.includes('1 时辰')&&modalHTML.includes('付 4 两'));
  const beforeGold=P.gold;node('#restDawn').onclick();eq(state.day,1);eq(state.shichen,3);eq(P.gold,beforeGold-4);
  fresh();visit('n1');state.shichen=2;register();node('#roomChoose').onclick();
  ok(modalHTML.includes('凭牌安歇 · 择时')&&modalHTML.includes('第 1 天 · 现在寅时'));
  node('#watchPick3').onclick();ok(node('#watchConfirm').textContent.includes('今日卯时 · 1 时辰 · 付 4 两'));
  node('#watchConfirm').onclick();eq(state.day,1);eq(state.shichen,3);eq(P.gold,86);
  console.log('PASS counter-to-room fast path, both dawn choices, exact duration, rounded tariff, recovery and selectable stays');

  fresh();showLifePlan(10);
  ok(modalHTML.includes('就地问学 · 学识 0')&&modalHTML.includes('预计学识 +6 · 心得 +3 · 书艺 +1'));
  ok(modalHTML.includes('本次 10 日 · 预计结束 · 第 11 天卯时'));
  runLifePlan('study',10);eq(state.day,11);eq(P.practice.study,10);eq(P.learning,6);eq(P.insight,3);eq(P.arts.shu,1);
  fresh();P.learning=14;showLifePlan(3);ok(modalHTML.includes('满 15 可著述')&&modalHTML.includes('年满十岁且无师门可赴贡院考文举'));
  fresh();P.age=17;P.ageDay=state.day;P.ageDays=(P.age-8)*30+28;showLifePlan(3);
  ok(modalHTML.includes('满 18 岁先停 · 第 '+(state.day+2)+' 天卯时（先排 2 日，余 1 日可续）'));
  fresh();P.age=getLifespan()-1;P.ageDay=state.day;P.ageDays=(P.age-8)*30+29;showLifePlan(3);ok(modalHTML.includes('可能耗尽余寿'));
  console.log('PASS truthful study forecast, real progression, school/exam guidance, age stop and lifespan warning');
});
