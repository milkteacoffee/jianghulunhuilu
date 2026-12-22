'use strict';
require('./game-harness.cjs')(function(){
  const {ok,equal:eq}=assert;
  let failed=0;
  function test(name,fn){
    try{reset(false);currentSlot=1;seed(43);fn();console.log('PASS '+name);}
    catch(err){failed++;console.error('FAIL '+name,err.stack.slice(0,900));}
  }
  function enemy(key,speed,boss){
    return cloneEnemy(key,1,{name:key+'-'+speed,hp:10000,maxHp:10000,atk:24,def:0,
      spd:speed,eva:0,poise:1000,poiseMax:1000,isBoss:!!boss,isElite:false});
  }
  function watchEnemyActions(){
    const prior=incomingDamage,counts=new Map(),order=[];
    incomingDamage=function(raw,stats,battle){
      const actor=battle.enemies.find(e=>e.lastActedTurn===battle.turn&&counts.get(e.uid)!==battle.turn);
      if(actor){counts.set(actor.uid,battle.turn);order.push(actor.key);}
      return prior(raw,stats,battle);
    };
    return {counts,order,restore(){incomingDamage=prior;}};
  }

  test('速度提高实际步行速度并缩短路程时间',()=>{
    state.weather='sunny';
    const base=fieldPace('walk','sunny',0),distance=520;
    const baseTime=strideTime(distance,base.speed);
    P.spd+=12;
    const swift=fieldPace('walk','sunny',0),swiftTime=strideTime(distance,swift.speed);
    ok(swift.speed>base.speed,'速度属性应提高实走速度');
    ok(swiftTime<baseTime,'同一路程应走得更快');
    ok(swift.rate<base.rate,'速度提升应减少每段路程的耗时');
  });

  test('慢首领、快首领与混战敌人各行动一次',()=>{
    for(const speed of [6,13]){
      reset(false);currentSlot=1;seed(43);state.weather='sunny';P.spd=8;
      const boss=enemy('wolf',speed,true),watch=watchEnemyActions();
      try{
        startBattle([boss],{source:'wild',isBoss:true});
        const battle=state.battle,activeBoss=battle.enemies[0];
        executeAction('attack');drain();
        eq(watch.counts.get(activeBoss.uid),1,'首领 '+speed+' 速仅行动一次');
        eq(activeBoss.lastActedTurn,1);eq(battle.turn,2);
      }finally{watch.restore();}
    }
    reset(false);currentSlot=1;seed(43);state.weather='sunny';P.spd=8;
    const slow=enemy('wolf',6,false),fast=enemy('hawk',13,false),watch=watchEnemyActions();
    try{
      startBattle([slow,fast],{source:'wild'});
      const battle=state.battle,[activeSlow,activeFast]=battle.enemies;
      executeAction('attack');drain();
      eq(watch.counts.get(activeFast.uid),1,'快敌先手一次');
      eq(watch.counts.get(activeSlow.uid),1,'慢敌后手一次');
      eq(watch.order.join(','),'hawk,wolf','快敌应在慢敌之前行动');
      eq(state.battle.turn,2);
    }finally{watch.restore();}
  });

  test('快招先手增伤用于实际命中',()=>{
    state.weather='sunny';P.spd=8;P.crit=0;P.hit=100;
    P.skills.feidao=1;P.activeSkills=['feidao'];
    const definition=enemy('wolf',14,false);
    startBattle([definition],{source:'wild'});
    const target=state.battle.enemies[0],stats=getStats(),opening=strikeProfile(stats,target,'feidao');
    eq(enemyTempo(target),14);eq(opening.initiative,stats.spd+SKILL_DB.feidao.firstSpeed);
    ok(opening.first,'快招应赶上敌方出手');eq(opening.opening,SKILL_DB.feidao.firstStrike);
    const boosted=opening.mult;
    target.lastActedTurn=state.battle.turn;
    const alreadyActed=strikeProfile(stats,target,'feidao');
    eq(alreadyActed.opening,0);ok(alreadyActed.mult<boosted,'敌人已出手后不应再给先手增伤');
    delete target.lastActedTurn;
    Math.random=()=>0.5;
    const expected=strikeRoll(opening,stats,false).dmg,b=state.battle,before=target.hp;
    executeSkill('feidao');drain();
    eq(before-target.hp,expected,'实际伤害应含快招首击加成');
    eq(b.damage,expected);eq(target.lastActedTurn,1);
  });

  test('架招减伤并反击蓄势重击',()=>{
    state.weather='sunny';P.spd=8;
    const definition=enemy('wolf',6,true);
    startBattle([definition],{source:'wild',isBoss:true});
    const target=state.battle.enemies[0];target.intent={key:'heavy',name:'测试重击',mul:1.5};
    let observed=null;const prior=incomingDamage;
    incomingDamage=function(raw,stats,battle){
      const hp=P.hp,value=prior(raw,stats,battle);
      observed={raw,stats,hp,value,defending:battle.defending};return value;
    };
    try{executeAction('guard');drain();}
    finally{incomingDamage=prior;}
    ok(observed&&observed.defending,'重击结算时应处于架招');
    eq(observed.value,Math.min(observed.hp,Math.max(1,Math.round(observed.raw*(1-observed.stats.dmgReduce)*0.5))));
    ok(target.hp<target.maxHp,'架住重击应反击敌人');
    eq(target.lastActedTurn,1);eq(state.battle.turn,2);
  });

  test('渡灯保存待结算敌回合并读卷续战一次',()=>{
    reset(true);currentSlot=1;seed(43);state.weather='sunny';
    state.screen='night';state.ironRun=newNight();state.ironRun.step=2;state.ironRun.busy=true;
    P.ironTrial='you';P.spd=8;
    const watch=watchEnemyActions(),target=enemy('wolf',6,false);
    try{
      startBattle([target],{source:'night'});
      executeAction('guard');
      const saved=readNight();
      ok(saved&&saved.data.battle,'应留存进行中的渡灯战斗');
      ok(saved.data.battle.enemyDue,'应保存尚未结算的敌方回合');
      eq(saved.data.battle.turn,1);
      eq(saved.data.battle.enemies[0].lastActedTurn,undefined);
      state.screen='start';resumeNight();
      eq(state.screen,'battle');eq(state.battle.turn,2);
      const resumed=state.battle.enemies[0];eq(resumed.lastActedTurn,1);
      eq(watch.counts.get(resumed.uid),1,'续战只结算一次保存的敌方行动');
      drain();eq(state.battle.turn,2);eq(watch.counts.get(resumed.uid),1,'旧计时回调不能重复结算');
    }finally{watch.restore();}
  });

  test('六项根基与战斗属性按数据键完整展示',()=>{
    state.screen='map';
    const stats=getStats(),panel=rootPanel(stats),shown=new Map();
    for(const card of panel.matchAll(/<div class="attr-card[^>]*>([\s\S]*?)(?=<div class="attr-card|$)/g)){
      const body=card[1],icon=body.match(/data-icon="(apt|stat)_(\w+)"/),value=body.match(/class="attr-val">\s*([^<]+)/);
      if(!icon||!value)continue;
      const id=icon[1]+'_'+icon[2];ok(!shown.has(id),'重复属性卡 '+id);shown.set(id,value[1].trim());
    }
    const roots=['bone','mai','shen','wu','xin','fu'];
    const combat=['maxHp','maxMp','atk','def','spd','critRate'];
    for(const key of roots)eq(shown.get('apt_'+key),String(P.apt[key]),'根基 '+key);
    for(const key of combat){
      const value=key==='critRate'?stats.critRate+'%':String(stats[key]);
      eq(shown.get('stat_'+key),value,'战斗属性 '+key);
    }
    eq(Array.from(shown.keys()).filter(k=>k.startsWith('apt_')).length,6);
    eq(Array.from(shown.keys()).filter(k=>k.startsWith('stat_')).length,6);
    eq(Number(panel.match(/data-rate="hitRate"[\s\S]*?<b>基础命中 ([0-9.]+)%/)?.[1]),stats.hitRate);
    eq(Number(panel.match(/data-rate="dodge"[\s\S]*?<b>基础闪避 ([0-9.]+)%/)?.[1]),stats.dodge);
  });

  if(failed)throw Error(failed+' initiative regressions failed');
  console.log('PASS initiative regression suite');
});
