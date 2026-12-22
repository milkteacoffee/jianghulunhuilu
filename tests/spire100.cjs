'use strict';
// node tests/spire100.cjs <临时 HTML 副本>
require('./game-harness.cjs')(function () {
  const eq=assert.equal,ok=assert.ok;
  function test(name,fn){reset(false);currentSlot=1;seed(10);fn();console.log('PASS',name);}
  function denyWrites(fn){
    const put=localStorage.setItem;
    localStorage.setItem=function(k,v){if(k===slotKey(1))throw Error('mock quota');put(k,v);};
    try{fn();}finally{localStorage.setItem=put;}
  }
  function runAt(won,level=0){
    P.realmId=level;enterSpire();eq(state.screen,'spire');
    const r=P.spire;r.won=won;spireRoute(r);r.draw=[];r.relief=false;
    return r;
  }
  function fightToEnd(){
    const b=state.battle;ok(b);
    for(let i=0;i<65&&state.battle;i++){
      const e=b.enemies[0],guard=e.sign&&(e.intent.key==='heavy'||e.intent.key==='drain'||e.sign.kind==='mirror'&&e.sign.last);
      executeAction(guard?'guard':'attack');drain();
    }
    ok(!state.battle,'battle did not finish');return b;
  }
  test('十段百层、守将/大首领、主副影数值与偏机',()=>{
    const r=runAt(0);eq(SPIRE_RINGS.length,10);
    for(let level of [0,5,9])for(let f=1;f<=100;f++){
      r.won=f-1;P.realmId=r.level=level;r.boons={};spireRoute(r);
      const a=spireEnemy(r,false,false),b=spireEnemy(r,true,false),c=spireEnemy(r,true,true);
      for(let e of [a,b,c])for(let k of ['hp','atk','spd','poise'])ok(Number.isSafeInteger(e[k])&&e[k]>0,k+' @ '+f);
      eq(a.isBoss,f%5===0);eq(a.isSpireChief,f%10===0);eq(c.isBoss,false);eq(b.key,a.key);
      eq(spireRing(r),Math.floor((f-1)/10));eq(spireLock(r),spireRing(r));
      const key=SPIRE_RINGS[spireRing(r)][5];r.boons[key]=spireBoon(key)[3];eq(spireLock(r),-1);
      if(spireRing(r)!==6){const free=spireEnemy(r,false,false);ok(['hp','atk','def','crit','spd','poise'].some(k=>free[k]<a[k]),'偏机未解 '+f);}
    }
    r.won=100;spireRoute(r);eq(r.end,'summit');eq(spireEnemy(r,false,false),null);spireFight(false);ok(!state.battle);
    eq(spireSeals(100).at(-1)[0],100);eq(spireSeals(101).at(-1)[0],100);eq(spireSeals(105).at(-1)[0],105);
    for(let n of [-1,1.1,1001,Infinity,'110',null])eq(spireHeight(n),0);
  });
  test('四相实战预告与伤害反制，双影不重复套相',()=>{
    for(let [i,kind] of ['bell','mirror','blood','stars'].entries()){
      reset(false);const r=runAt(i*5+4);renderSpire();const tip=spireForecast(r);
      ok(stageEl.innerHTML.includes(tip));ok(tip.includes(BOSS_SIGNS[kind][0]));
      const expected=spireEnemy(r,true,false);spireFight(true);
      const b=state.battle,e=b.enemies[0];eq(e.sign.kind,kind);ok(!b.enemies[1].sign);
      eq(e.hp,expected.hp);eq(e.atk,expected.atk);eq(e.spd,expected.spd);ok(b.log.some(l=>l.text.includes(tip)));
      if(kind==='bell'){ok(bossRatio(e,b,'basic')<1);b.turn=3;planIntents(b);eq(e.intent.key,'heavy');bossTurnEnd(e,b);ok(bossOpen(e,b));}
      if(kind==='mirror'){e.sign.last='basic';ok(bossRatio(e,b,'basic')<bossRatio(e,b,'other'));}
      if(kind==='blood'){b.turn=2;planIntents(b);eq(e.intent.key,'drain');e.hp-=10;const n=e.hp;b.defending=true;bossDrain(e,b,10);eq(e.hp,n);ok(bossOpen(e,b));}
      if(kind==='stars'){b.turn=3;e.sign.stars=4;planIntents(b);ok(e.intent.mul>2);b.evading=true;bossTurnEnd(e,b);eq(e.sign.stars,0);ok(bossOpen(e,b));}
      finishSpireFight(b,false,'yield');eq(state.screen,'map');eq(spireBest(),i*5+4);eq(P.spirit,0);
    }
  });
  test('连灯定式、满灯阵式、层间留卷及失败重试',()=>{
    for(const [a,b] of SPIRE_PATHS){
      reset(false);const r=runAt(4);r.boons={[a]:2,[b]:1};r.draw=[b];ok(spireCheckpoint());
      const before=slotStamp(1);denyWrites(()=>spireBless(0));eq(slotStamp(1),before);eq(P.spire.boons[b],1);ok(state.spireUnsaved);
      spireBless(0);eq(P.spire.path,a);ok(loadGame(1));eq(P.spire.path,a);ok(spirePower(a)>2);ok(spirePower(b)>2);
      leaveSpire(false);eq(spirePower(a),0);
    }
    for(let i=0;i<3;i++){
      reset(false);const r=runAt(66);for(const [key,,,cap] of SPIRE_BOONS)r.boons[key]=cap;r.path='edge';
      r.hp=10;r.mp=0;spireRoute(r);eq(r.draw.length,0);eq(spireRelief(r).length,3);ok(spireCheckpoint());ok(loadGame(1));
      spireFight(false);eq(state.screen,'spire');renderSpire();ok(stageEl.innerHTML.includes('qlBless2'));
      const expected=spireRelief(P.spire)[i][0],stats=getStats(),foe=spireEnemy(P.spire,false,false),spur=spirePower('spur');
      spireBless(i);ok(loadGame(1));eq(P.spire.plan,expected);eq(spireRelief(P.spire).length,0);
      if(i===0){eq(getStats().atk,stats.atk+12);ok(spireEnemy(P.spire,false,false).def<foe.def);}
      if(i===1){ok(P.spire.hp>10&&P.spire.mp>0);ok(getStats().dmgReduce>stats.dmgReduce);}
      if(i===2)eq(spirePower('spur'),spur+3);
      spireFight(false);ok(state.trialOwner);finishSpireFight(state.battle,true);eq(P.spire.plan,undefined);eq(P.spire.won,67);
    }
  });
  test('真实百层战斗、原身无损、留卷读取、首通与灯契互相独立',()=>{
    P.atk=25;P.def=12;P.hit=9;P.maxHp=210;
    const orig=[P.hp,P.mp,JSON.stringify(P.bag),P.realmId,state.currentId];
    openSpire();ok(modalHTML.includes('千机塔'));ok(modalHTML.includes('data-spire-fx="1"'));
    $('#spireStart').onclick();let sum=0;
    for(let floor=1;floor<=100;floor++){
      if(floor%10===0)ok(loadGame(1));const r=P.spire;eq(r.won,floor-1);renderSpire();ok(stageEl.innerHTML.includes('data-spire-fx="'+floor+'"'));
      if(r.draw.length||r.relief){
        const j=['edge','rain','spur','shell','wind','moon','breath','ember'].map(k=>r.draw.indexOf(k)).find(i=>i>=0);
        spireBless(j==null?(r.hp<getStats().maxHp*.7?1:0):j);
      }
      eq(P.spirit,0);spireFight(false);const b=fightToEnd();sum+=b.turn;
      if(floor%10===0&&floor<100){eq(P.spire.hp,getStats().maxHp);eq(P.spire.mp,getStats().maxMp);}
      if(floor===100)finishSpireFight(b,true);
    }
    eq(state.screen,'map');ok(!P.spire);eq(spireBest(),100);eq(P.spirit,3);ok(P.spireSky);ok(!state.immortalUnlocked);
    eq([P.hp,P.mp,JSON.stringify(P.bag),P.realmId,state.currentId].join('|'),orig.join('|'));ok(modalHTML.includes('仙缘 +3'));ok(sum>=100);
    ok(loadGame(1));eq(P.spirit,3);ok(spireSkyAction());eq(state.immortalUnlocked,false);
    const ore=P.ore,pages=P.pages;denyWrites(()=>ok(spireRedeem(100,'supplies')));eq(P.ore,ore);ok(!spireClaimed(100));
    eq(spireRedeem(100,'supplies'),'');ok(loadGame(1));eq(P.ore,ore+54);eq(P.pages,pages+17);ok(spireClaimed(100));ok(spireRedeem(100,'supplies'));
    runAt(99);spireFight(false);finishSpireFight(state.battle,true);ok(loadGame(1));eq(P.spirit,3);ok(spireClaimed(100));
  });
  test('百层战中断卷、结算写失败、重新留卷、重试不重发',()=>{
    runAt(99);spireFight(false);ok(!canKeepLife());ok(!loadGame(1));eq(readSaveSlot(1).P.spire.end,'interrupted');
    // 模拟进程被关后从卷首恢复，不从试炼中强行读卷。
    state=newState();P=newPlayer();ok(loadGame(1));eq(P.spire.won,99);eq(P.spire.end,'interrupted');spireFight(false);ok(!state.battle);
    leaveSpire(false);eq(spireBest(),99);eq(P.spirit,0);ok(!spireClaimed(100));ok(spireSkyAction());
    runAt(99,5);spireFight(false);const b=state.battle,old=slotStamp(1);
    denyWrites(()=>finishSpireFight(b,true));eq(slotStamp(1),old);eq(P.spire.end,'summit');eq(P.spirit,0);eq(spireBest(),99);ok(!P.spireSky);
    renderSpire();ok(!stageEl.innerHTML.includes('101 层'));ok(!stageEl.innerHTML.includes('id="spireOne"'));
    ok(spireCheckpoint());ok(loadGame(1));eq(P.spire.end,'summit');eq(P.spirit,0);leaveSpire(false);leaveSpire(false);ok(loadGame(1));
    eq(P.spirit,3);eq(spireBest(),100);ok(P.spireSky);ok(!state.immortalUnlocked);
    const here=state.currentId;denyWrites(()=>ok(spireSkyAction()));ok(!state.immortalUnlocked);ok(getNode('n37').hidden);ok(!getNode('n38').revealed);
    openSpire();$('#spireSky').onclick();$('#sealCancel').onclick();ok(!state.immortalUnlocked);
    $('#spireSky').onclick();$('#sealAccept').onclick();ok(loadGame(1));ok(state.immortalUnlocked);eq(state.currentId,here);eq(state.layer,'mortal');
    eq(P.realmId,5);eq(P.spirit,3);ok(!state.clearedDungeons.immortal);ok(!isDungeonLocked('immortal'));ok(spireSkyAction());
    state.currentId='n37';eq(boundaryPlan(getNode('n38'),'gate').layer,'immortal');switchMapLayer('immortal','n38');eq(state.currentId,'n38');
    eq(boundaryPlan(getNode('n37'),'gate').layer,'mortal');switchMapLayer('mortal','n37');eq(state.currentId,'n37');
  });
  test('高层旧成绩、未兑契和已兑档均保留；在途旧卷只能结算',()=>{
    P.spireBest=137;P.spireClaims={2:'skill:huifeng',110:'supplies'};ok(saveGame(1));ok(loadGame(1));eq(spireBest(),137);ok(spireClaimed(110));
    eq(spireReady(137).at(-1)[0],135);ok(spireRedeem(110,'supplies'));eq(spireRedeem(135,'supplies'),'');
    openSpire();ok(modalHTML.includes('补领'));eq(spireSkyAction(),'');ok(spireSkyAction());ok(loadGame(1));eq(P.spirit,3);eq(P.spireClaims[2],'skill:huifeng');
    const r=runAt(44);r.won=1000;r.risk=404;r.relief=true;ok(spireCheckpoint());ok(loadGame(1));eq(P.spire.end,'summit');eq(P.spire.won,1000);eq(P.spire.risk,404);
    spireFight(true);ok(!state.battle);leaveSpire(false);ok(loadGame(1));eq(spireBest(),1000);eq(P.spirit,3);ok(spireClaimed(135));ok(spireClaimed(110));
    eq(spireRedeem(1000,'supplies'),'');ok(loadGame(1));ok(spireClaimed(1000));
  });
  test('战败、互斥与入塔失败均不越权写卷',()=>{
    const energy=state.energy;denyWrites(enterSpire);eq(state.screen,'map');eq(state.energy,energy);ok(!P.spire);
    const r=runAt(99);r.hp=1;spireFight(false);const b=state.battle;eq(spireGateOK(),false);eq(spireBetween(),false);ok(spireRedeem(2,'supplies'));
    finishSpireFight(b,false);eq(P.spirit,0);eq(spireBest(),99);ok(!P.spireSky);
    reset(true);P.spireBest=100;enterSpire();ok(!P.spire);eq(state.screen,'night');ok(spireSkyAction());ok(spireRedeem(2,'supplies'));eq(P.spirit,0);
  });
  test('塔门、结算、层间与灯市在窄屏保留明确退出',()=>{
    reset(false);
    openSpire();
    ok(modalHTML.includes('id="spireBack"'));
    ok(modalHTML.includes('回到地图'));
    ok(modalHTML.includes('id="spireMarket"'));
    spireMarket();
    ok(modalHTML.includes('千机塔 · 灯市'));
    ok(modalHTML.includes('id="spireMarketGate"'));
    ok(modalHTML.includes('返回塔门'));
    ok(modalHTML.includes('id="spireMarketMap"'));
    ok(modalHTML.includes('回到地图'));
    eq(modalClass,'ql-sheet ql-stall');
    spireResult('结算离塔','结算说明',0,[],1);
    ok(modalHTML.includes('id="spireBack"'));
    ok(modalHTML.includes('回到地图'));
    runAt(0);renderSpire();
    ok(stageEl.innerHTML.includes('id="spireStop"'));
    ok(stageEl.innerHTML.includes('收功离塔'));
  });
});
