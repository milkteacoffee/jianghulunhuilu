'use strict';
require('./game-harness.cjs')(function(){
  // The shared logic harness stubs these two renderers. Restore them inside the same VM.
  function renderer(name){
    const at=html.indexOf('function '+name+'('),end=html.indexOf('\n}',at)+2;
    assert.ok(at>=0&&end>at,'missing '+name);
    return eval('('+html.slice(at,end)+')');
  }
  renderBattleDOM=renderer('renderBattleDOM');
  updateBattleUI=renderer('updateBattleUI');
  const grid=node('#actionGrid'),grip=node('#battleGripButton'),gripState=node('#battleGripState');
  function opponent(){return cloneEnemy('wolf',1,{hp:100000,atk:1,spd:2,def:5,poise:50,poiseMax:50});}
  const active=SKILL_KEYS.filter(id=>SKILL_DB[id].cat==='active');
  const moves=SKILL_KEYS.filter(id=>skillFamily(id)==='move');
  for(const iron of [false,true]){
    reset(iron);currentSlot=1;seed(43);state.weather='sunny';
    const weapon=addWeaponInstance('w_wood');weapon.plus=6;assert.ok(equipItem(weapon.id,weapon.uid));
    for(const id of SKILL_KEYS)P.skills[id]=1;
    P.activeSkills=['poshan','yanhui','douquan','douzhen'];combatData().move='ridge_step';
    combatSettings().clock='normal';Object.assign(P.bag,{antidote:3,bigPotion:1,manaPotion:1,potion:4});
    P.hp=getStats().maxHp;P.mp=getStats().maxMp;
    if(iron)state.ironRun.busy=true;
    startBattle([opponent(),opponent()],{source:iron?'night':'wild'});
    const battle=state.battle;battle.poison=2;updateBattleUI();
    const deadline=battle.deadline,bag=JSON.stringify(P.bag),uid=P.weaponUid;
    assert.ok(battle.sheathed,'mismatching active moves start unarmed');
    assert.match(grip.innerHTML,/拔兵/);assert.match(gripState.innerHTML,/手中 空手/);
    for(const id of ['battleGripButton','battleLog','battleClock','tacticBtn','actionGrid'])
      assert.match(stageEl.innerHTML,new RegExp('id="'+id+'"'));
    for(const icon of ['stat_atk','stat_def','skill_ridge_step','item_potion','item_manaPotion','item_bigPotion','item_antidote','stat_spd'])
      assert.ok(grid.innerHTML.includes('data-icon="'+icon+'"'),'missing combat image '+icon);
    assert.match(grid.innerHTML,/气血已满/);assert.match(grid.innerHTML,/内力已满/);
    assert.equal((grid.innerHTML.match(/<button/g)||[]).length,12,'all controls fit the expected grouped action grid');
    assert.match(grid.innerHTML,/aria-keyshortcuts="A"/);assert.match(grid.innerHTML,/aria-keyshortcuts="G"/);

    grip.onclick();
    assert.equal(battle.sheathed,false);assert.match(grip.innerHTML,/收兵/);
    assert.match(gripState.innerHTML,/手中 剑/);
    assert.ok(gripState.innerHTML.includes('兵器攻 +'+(EQUIP_BY_ID[weapon.id].atk+smithBonus(6))));
    assert.ok(grid.innerHTML.includes('data-icon="equip_w_wood"'));
    assert.equal(battle.turn,1);assert.equal(battle.deadline,deadline);
    assert.equal(P.weaponUid,uid);assert.equal(JSON.stringify(P.bag),bag);
    if(iron)assert.equal(readNight().data.battle.sheathed,false);
    for(const flag of ['busy','paused','ended']){
      battle[flag]=true;grip.onclick();assert.equal(battle.sheathed,false,'grip stays locked: '+flag);battle[flag]=false;
    }

    for(let offset=0;offset<active.length;offset+=4){
      P.activeSkills=active.slice(offset,offset+4);
      combatData().move=moves[(offset/4)%moves.length];updateBattleUI();
      assert.ok(!grid.innerHTML.includes('undefined'));
      assert.ok(grid.innerHTML.includes('data-icon="skill_'+combatData().move+'"'));
      for(let slot=0;slot<P.activeSkills.length;slot++){
        const id=P.activeSkills[slot],profile=strikeProfile(getStats(),battle.enemies[0],id);
        const button=grid.innerHTML.split('data-skill="'+id+'"')[1].split('</button>')[0];
        assert.ok(button.includes('data-icon="skill_'+id+'"'),'missing move art '+id);
        assert.ok(button.includes('<kbd>'+(slot+1)+'</kbd>'),'missing original hotkey '+id);
        assert.ok(button.includes('气'+profile.cost),'missing MP cost '+id);
        assert.ok(button.includes(SKILL_DB[id].name),'missing move name '+id);
      }
    }
    P.mp=0;battle.evadeReady=battle.turn+2;updateBattleUI();
    assert.match(grid.innerHTML,/内力不足/);assert.match(grid.innerHTML,/待2轮/);
    assert.match(grid.innerHTML,/冷却剩 2 回合/);

    P.activeSkills=['poshan'];updateBattleUI();
    const priorTurn=battle.turn;
    battle.paused=false;battle.deadline=Date.now()+battleClockMs(battle);battle.deadlineTurn=priorTurn;
    openBattleSettings();assert.equal(battle.paused,true);
    assert.match(modalHTML,/id="switchGrip"/,'secondary grip action remains available in tactics');
    node('#switchGrip').onclick();assert.equal(battle.sheathed,true);
    assert.equal(battle.turn,priorTurn,'grip change is not an action');
    assert.ok(battle.remaining>0,'grip change preserves paused decision time');
    assert.match(modalHTML,/身上/);assert.match(modalHTML,/手中/);
    node('#tacticDone').onclick();assert.equal(battle.paused,false);
    assert.equal(battle.turn,priorTurn);assert.ok(battle.deadline>0);

    // An overdue click must resolve the original guard, not switch weapons or buy more time.
    battle.deadline=Date.now()-1;grip.onclick();
    assert.ok(battle.sheathed);assert.equal(battle.bladeRounds.at(-1).action,'架招');
    drain();assert.equal(battle.turn,priorTurn+1);
    assert.equal(battle.log.filter(row=>row.text.includes('时限已至')).length,1);

    const hotkey=key=>{
      const event={key,target:grid,preventDefault(){this.defaultPrevented=true;}};
      keys.forEach(fn=>fn(event));assert.ok(event.defaultPrevented,key);
    };
    const previous=battle.selectedUid;hotkey('Q');assert.notEqual(battle.selectedUid,previous);
    P.activeSkills=['poshan','yanhui','douquan','douzhen'];
    for(const [key,expected] of [['2','yanhui'],['1','poshan'],['3','douquan'],['4','douzhen'],['G','架招'],['A','出拳']]){
      P.hp=getStats().maxHp;P.mp=getStats().maxMp;const turn=battle.turn;
      hotkey(key);drain();assert.equal(battle.turn,turn+1,'one turn for '+key);
      assert.equal(battle.bladeRounds.at(-1).action,SKILL_DB[expected]?.name||expected);
      if(key==='2')assert.equal(battle.sheathed,false,'sword auto-draw');
      if(key==='1')assert.equal(battle.sheathed,true,'fist auto-sheathe');
    }
    for(const id of [null,'w_hand']){
      reset(iron);currentSlot=1;seed(43);
      if(id){const gear=addWeaponInstance(id);assert.ok(equipItem(id,gear.uid));}
      if(iron)state.ironRun.busy=true;
      startBattle([opponent()],{source:iron?'night':'wild',canFlee:false});
      assert.ok(!stageEl.innerHTML.includes('id="battleGripButton"'),'no switch for fists or bare hands');
      assert.ok(!grid.innerHTML.includes('data-act="flee"'));assert.ok(!grid.innerHTML.includes('data-act="evade"'));
      assert.ok(gripState.innerHTML.includes(id?'手中 拳套':'未佩兵器'));
    }
  }
  const css=html.slice(html.indexOf('/* 战中招盘'),html.indexOf('#modalRoot .modal.life-modal{max-width:'));
  assert.ok(css.includes('#stage .battle-panel #battleGripButton'));
  assert.ok(css.includes('#stage .battle-panel #actionGrid .skill'));
  for(const rule of css.split('\n').map(l=>l.trim()).filter(l=>l.includes('{')&&!l.startsWith('@'))){
    assert.ok(rule.startsWith('#stage .battle-panel')||rule.startsWith('#modalRoot .tactic-modal'),rule);
  }
  console.log('PASS battle UI: two modes, '+active.length+' active arts, '+moves.length+' evade arts, grip, timeout, hotkeys, medicines, tactical return and scoped styling');
});
