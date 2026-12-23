'use strict';
require('./game-harness.cjs')(function () {
  const {ok, equal:eq, match} = assert;
  function test(name, fn) {
    fn();
    console.log('PASS ' + name);
  }
  function hero(weapon, skills, trial='you') {
    reset(true); seed(43);
    Object.assign(P, {age:18, realmId:3, ironTrial:trial});
    state.weather='sunny';
    for (const id of skills) P.skills[id]=1;
    P.activeSkills=skills.slice();
    if (weapon) {
      const g=addWeaponInstance(weapon);
      ok(equipItem(g.id, g.uid));
    }
    P.hp=getStats().maxHp; P.mp=getStats().maxMp;
    combatSettings().brief=true;
    Math.random=()=>.5; // 中间掷点，分离出招选择和命中/暴击运气
  }
  function floor(n, weapon='w_willow', skills=['doudao'], trial='you') {
    hero(weapon,skills,trial);
    const r=state.ironRun;
    Object.assign(r,{step:n+9, act:4, wins:n+2, denWins:3, cleared:n-1});
    const text=nightScene(r).text;
    match(text,/直伤减半.*普攻.*架招/);
    if(n>1)match(text,/打断重击.*身法.*下轮直伤 \+30%/);
    nightFight(r,'tower');
    const b=state.battle;
    match(b.log.at(-1).text,/识招.*直伤减半/);
    return b;
  }
  function act(id) {
    const b=state.battle, t=b.turn;
    if(SKILL_DB[id]) executeSkill(id); else executeAction(id);
    drain();
    ok(b.ended || b.turn===t+1, '行动未推进 '+id);
    ok(!b.log.some(row=>/异常|失误/.test(row.text)));
  }
  const profile=(e,id)=>strikeProfile(getStats(),e,id);
  function resume() {
    ok(keepNight()); state.screen='start'; resumeNight(); drain();
    eq(state.screen,'battle');
    return state.battle;
  }

  test('开放首领、前九夜、伏兵及守库均无劫塔效果',()=>{
    for(const [mode,step,source] of [['open',12,'dungeon'],['iron',1,'night'],['iron',7,'night'],['iron',9,'night'],['iron',10,'nightRisk'],['iron',12,'riverGuard']]) {
      hero('w_wood',['yanhui']); P.mode=mode;
      Object.assign(state.ironRun,{step,busy:true});
      if(step<10)ok(!nightScene(state.ironRun).text.includes('直伤减半'));
      const enemy=cloneEnemy('shadow_ghost',1,{name:'白衣渡主',hp:1500,atk:5,isBoss:true});
      startBattle([enemy],{source,dungeonKey:'sword'});
      const b=state.battle,e=b.enemies[0];
      act('yanhui');act('yanhui');
      eq(e.tower,undefined);ok(!b.log.some(x=>/识招|识破|借势/.test(x.text)));
      if(mode==='open')eq(e.sign.kind,'mirror');
    }
  });
  test('双守门人分别记招，换敌不减伤；群攻对各目标独立判定',()=>{
    let b=floor(1),[a,c]=b.enemies;
    act('doudao');
    match(b.log.at(-1).text,/守灯人.*照野刀.*直伤减半/);
    eq(a.tower.read,'doudao');eq(c.tower.read,'');
    b.selectedUid=c.uid;act('doudao');
    eq(a.tower.read,'');ok(!b.log.some(x=>x.text.includes('【识破】')));
    b=floor(1,'w_spear',['hengsao']);[a,c]=b.enemies;
    act('hengsao');
    match(b.log.at(-1).text,/两人.*横扫千军/);
    eq(a.tower.read,'hengsao');eq(c.tower.read,'hengsao');
    act('hengsao');
    eq(b.log.filter(x=>x.text.includes('【识破】')).length,2);
  });
  test('预告在先，预估与实伤一致；重复不削破势、灼伤，不影响同门换招',()=>{
    const b=floor(3,'w_willow',['doudao','liehuo']),e=b.enemies[0];
    const first=profile(e,'doudao'),other=profile(e,'liehuo');
    act('doudao');
    match(b.log.at(-1).text,/照野刀.*直伤减半.*普攻/);
    const before=JSON.stringify([e.tower,b.log]),hp=e.hp,poise=e.poise,burn=e.burnDmg;
    const repeat=profile(e,'doudao');
    eq(repeat.mult,first.mult/2);eq(profile(e,'liehuo').mult,other.mult);
    eq(repeat.poise,first.poise);eq(repeat.cost,first.cost);
    eq(JSON.stringify([e.tower,b.log]),before);
    act('doudao');
    eq(hp-e.hp,repeat.estimate+burn);eq(poise-e.poise,first.poise);
    eq(e.burnDmg,burn);eq(e.burnTurns,2);
    match(bladeReplay(b.bladeRounds),/识破.*破势与附效照常/);
    match(b.log.at(-1).text,/照野刀.*直伤减半.*重击.*\+30%/);
    act('liehuo');eq(e.tower.read,'liehuo');
    eq(b.log.filter(x=>x.text.includes('【识破】')).length,1);
  });
  test('多段只记一次，落空不记；普攻、架招均可零耗解招',()=>{
    const b=floor(3,'w_wood',['yanhui']),e=b.enemies[0];
    const first=profile(e,'yanhui');act('yanhui');
    eq(e.maxHp-e.hp,first.estimate*2);
    const hp=e.hp,second=profile(e,'yanhui');act('yanhui');
    eq(hp-e.hp,second.estimate*2);
    eq(b.log.filter(x=>x.text.includes('【识破】')).length,1);
    for (const action of ['attack','guard']) {
      const t=floor(3).enemies[0];act('doudao');P.mp=0;act(action);
      eq(t.tower.read,'');ok(P.mp>=0);
    }
    const t=floor(3).enemies[0];Math.random=()=>.999;act('doudao');
    eq(t.hp,t.maxHp);eq(t.tower.read,'');
  });
  test('悬铃客：先破势得一轮借势，后手破势不能补领',()=>{
    for(const fast of [true,false]) {
      const b=floor(2),e=b.enemies[0];
      act('doudao');act('doudao');
      eq(e.intent.key,'heavy');match(b.log.at(-1).text,/重击.*直伤 \+30%/);
      e.spd=fast?5:40;
      eq(profile(e).first,fast);ok(profile(e).poise>=e.poise);
      const hp=P.hp;act('attack');
      eq(P.hp===hp,fast);ok(e.broken);eq(e.tower.open,fast);
      if(fast)match(b.log.at(-1).text,/借势.*本轮直伤 \+30%/);
      else match(b.log.at(-1).text,/失守/);
      act('guard');eq(e.tower.open,false);
    }
  });
  test('白衣渡主：架招和身法都能借势，奖励只持续一轮，覆盖普攻和武学',()=>{
    for(const response of ['guard','evade']) {
      const b=floor(3),e=b.enemies[0];
      if(response==='evade'){P.skills.taxue=1;combatData().move='taxue';}
      act('guard');act('guard');eq(e.intent.key,'heavy');
      const plain=profile(e),skill=profile(e,'doudao');
      match(b.log.at(-1).text,/重击.*\+30%/);
      act(response);eq(e.tower.open,true);
      eq(profile(e).mult,plain.mult*1.3);eq(profile(e,'doudao').mult,skill.mult*1.3);
      const hp=e.hp,boosted=profile(e);act('attack');eq(hp-e.hp,boosted.estimate);
      eq(e.tower.open,false);match(bladeReplay(b.bladeRounds),/借势.*乘隙还击/);
    }
  });
  test('暂存兼容：识招待选、重击待结算、借势待选和旧存档无字段',()=>{
    let b=floor(3);act('doudao');const cue=b.log.at(-1).text;
    const estimate=profile(b.enemies[0],'doudao').estimate;
    b=resume();eq(b.log.at(-1).text,cue);eq(profile(b.enemies[0],'doudao').estimate,estimate);
    act('doudao');eq(b.enemies[0].intent.key,'heavy');
    executeAction('guard');ok(readNight().data.battle.enemyDue);
    b=resume();eq(b.turn,4);ok(b.enemies[0].tower.open);
    const hp=P.hp;b=resume();eq(P.hp,hp);eq(b.turn,4);ok(b.enemies[0].tower.open);
    eq(b.log.filter(x=>x.text.includes('本轮直伤 +30%')).length,1);
    act('attack');ok(!b.enemies[0].tower.open);
    b=floor(3);delete b.enemies[0].tower;b.log=[];
    b=resume();act('doudao');eq(b.enemies[0].tower.read,'');
    match(b.log.at(-1).text,/识招.*直伤减半/);
    act('doudao');eq(b.enemies[0].tower.read,'doudao');
  });
  test('实战：五流派单武学及无装备零气开局可胜，绝命换招优于照野刀连按',()=>{
    function duel(weapon,skill,trial,spam) {
      const b=floor(3,weapon,skill?[skill]:[],trial),e=b.enemies[0];
      if(!skill)P.mp=0;
      for(let i=0;state.battle&&i<24;i++) {
        if(!spam&&e.intent.key==='heavy')act('guard');
        else if(skill&&P.mp>=profile(e,skill).cost&&(spam||!e.tower.read))act(skill);
        else act('attack');
      }
      ok(!state.battle);return {win:state.screen==='ironResult',taken:b.taken,turns:b.turn};
    }
    for(const [weapon,skill] of [[null,null],[null,'poshan'],['w_wood','yanhui'],['w_willow','doudao'],['w_spear','hengsao'],['w_sleeve','douzhen']]) {
      ok(duel(weapon,skill,'you',false).win,'游侠 '+skill);
    }
    const spam=duel('w_willow','doudao','jue',true),mix=duel('w_willow','doudao','jue',false);
    ok(mix.win);ok(mix.taken<spam.taken);
    console.log('绝命固定掷点', {spam,mix});
  });
});
