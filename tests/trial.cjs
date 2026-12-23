'use strict';
require('./game-harness.cjs')(function(){
  const {ok,equal:eq,match,doesNotMatch:not}=assert;
  let cases=0,comparisons=0;
  function setup(iron=false,keys=['guardian_kingkong'],dungeonKey){
    reset(iron);seed(12);currentSlot=1;state.weather='sunny';
    startBattle(keys.map(k=>cloneEnemy(k,1,{hp:1200,poiseMax:200})),{source:iron?'night':'dungeon',dungeonKey});
    return state.battle;
  }
  function test(label,fn){fn();cases++;console.log('PASS',label);}
  function plan(){return enemyForecast(state.battle,getStats());}
  function render(){return enemyChipsHTML(state.battle,getStats());}
  function text(){return render().replace(/<[^>]*>/g,' ');}
  function turn(b,n){b.turn=n;planIntents(b);return plan().rows[0];}
  // Compare actual per-hit resolution at both roll bounds; the preview must not even ask for RNG.
  function compare(b,expected){
    const e=b.enemies[0],before=JSON.stringify([P,b]),rng=Math.random;
    Math.random=()=>{throw Error('preview drew randomness')};
    const p=plan(),r=p.rows[0];
    eq(r.it.name,expected);ok(r.normal);ok(intentHint(e).includes(r.label));eq(render(),render());
    eq(JSON.stringify([P,b]),before,'preview changed combat');
    for(const roll of [0,1-Number.EPSILON])for(const crit of r.crit?[false,true]:[e.crit>=100]){
      const id=roll?'hi':'lo',v=crit&&r.crit?r.crit:r.normal,copy=JSON.parse(JSON.stringify(b));
      if(!copy.busy)copy.defending=copy.evading=false;
      const hp=P.hp,old=state.battle;state.battle=copy;
      const values=[.999,roll,crit?0:.999];Math.random=()=>values.shift()??.6;
      try{resolveEnemyPhase(copy);eq(hp-P.hp,v[id],expected+' '+id+' crit='+crit);comparisons++;}
      finally{state.battle=old;P.hp=hp;}
    }
    Math.random=rng;
    return r;
  }
  test('两模式：固守会攻击，气血不足标致命；无随机、无战斗写入',()=>{
    for(const iron of [true,false]){
      const b=setup(iron,['stone_golem']);
      compare(b,'固守');match(text(),/固守仍攻\s+约\d+/);
      P.hp=4;compare(b,'固守');match(text(),/命中可致命/);
      if(iron)ok(!b.march);
    }
  });
  test('金钟、换相、震钟、回息；保存的本轮意图优先于新相态',()=>{
    const b=setup(false,['guardian_kingkong'],'temple'),e=b.enemies[0];
    const cold=compare(b,'金钟');match(text(),/金钟仍攻/);
    e.sign.split=b.turn;eq(compare(b,'金钟').normal.hi,cold.normal.hi);match(text(),/换相/);
    turn(b,2);ok(compare(b,'金钟').normal.hi>cold.normal.hi);match(text(),/二阶段/);
    turn(b,3);compare(b,'震钟');e.sign.open=4;turn(b,4);compare(b,'回息');match(text(),/回息仍攻/);
  });
  test('普通首领半血重击、毒、噬血、穿甲、悬星及回潮分支',()=>{
    const b=setup(true,['guardian_kingkong']);turn(b,3);compare(b,'蓄势重击');
    b.enemies[0].hp=Math.floor(b.enemies[0].maxHp/2);turn(b,4);compare(b,'狂怒重击');
    for(const [key,n,name] of [['wolf',2,'噬血'],['shadow_puppet',2,'穿甲'],['stone_golem',2,'进攻']]){
      const battle=setup(true,[key]);turn(battle,n);compare(battle,name);
    }
    const blood=setup(false,['guardian_kingkong'],'blood');turn(blood,2);compare(blood,'回潮');
    match(intentHint(blood.enemies[0]),/9%/);blood.enemies[0].needles=1;match(intentHint(blood.enemies[0]),/吸血受阻/);
    turn(blood,3);compare(blood,'赤雾');blood.poisonWard=4;match(intentHint(blood.enemies[0]),/已护毒/);
    const star=setup(false,['guardian_kingkong'],'immortal');star.enemies[0].sign.stars=4;
    turn(star,2);compare(star,'悬星4');turn(star,3);compare(star,'星落4');
  });
  test('照影同招分支只作条件警示，触发后取反击倍率及气血下限',()=>{
    const b=setup(false,['sword_guard'],'sword'),e=b.enemies[0];
    e.spd=1;e.sign.last='basic';e.atk=2;turn(b,2);
    const r=compare(b,'照影');ok(r.repeat.lo>r.normal.hi);match(intentHint(e),/再用普攻/);
    b.busy=true;e.sign.echo=2;const reflected=compare(b,'照影');
    eq(reflected.normal.lo,r.repeat.lo);eq(reflected.normal.hi,r.repeat.hi);
    e.atk=40;compare(b,'照影');
  });
  test('护甲、天气、阵法、扫云僧、仙域、低血减伤、长兵架招与身法',()=>{
    const b=setup(false,['shadow_puppet']);P.def=45;P.skills.guixi=1;P.combat.main='guixi';
    b.enemies[0].atk=48;b.enemies[0].crit=14;b.march.guard=20;
    b.allies=[state.npcs.sweeper];state.npcs.sweeper.recruited=true;
    state.weather='snow';turn(b,2);const base=compare(b,'穿甲');
    state.weather='bloodmoon';state.shichen=0;state.layer='immortal';const sky=compare(b,'穿甲');ok(sky.normal.hi>base.normal.hi);
    P.hp=40;const low=compare(b,'穿甲');ok(low.normal.hi<sky.normal.hi);
    P.hp=130;b.defending=b.evading=true;eq(compare(b,'穿甲').normal.hi,sky.normal.hi,'不可沿用上一轮防护');
    b.busy=true;match(text(),/身法避开/);eq(plan().rows[0].normal,undefined);
    b.evading=false;P.weapon='w_oak';b.sheathed=false;const staff=compare(b,'穿甲');
    b.sheathed=true;ok(compare(b,'穿甲').normal.hi>staff.normal.hi);
  });
  test('多敌按速度与站位稳定排序，平速我先，伙伴只按条件提示；不动者不计入行动序列',()=>{
    const b=setup(false,['wolf','evil_monk','hawk']),[slow,a,c]=b.enemies;
    const spd=combatTempo(getStats());slow.spd=spd;a.spd=spd+7;c.spd=spd+5;b.allies=[state.npcs.lu];
    const order=()=>forecastOrderText(plan(),b);
    eq(plan().order.map(r=>r.e.uid).join(),[a,c,slow].map(e=>e.uid).join());
    match(order(),/敌先：敌2.*敌3.*你.*伙伴（触发时）.*敌1/);
    match(text(),/普攻顺序\s+敌2.*敌3.*你.*伙伴按需.*敌1/);
    b.busy=true;a.lastActedTurn=b.turn;c.stun=1;eq(plan().order.length,1);
    match(text(),/本轮已行动/);match(text(),/眩晕 · 本轮不动/);not(intentHint(c),/伤|先手/);
    slow.alive=false;eq(plan().order.length,0);not(text(),/约\d|我先|敌先/);
    b.busy=false;b.turn++;planIntents(b);eq(plan().rows[1].kind,'stun');match(text(),/眩晕 · 本轮不动/);
    eq(b.enemies[0],slow);eq(b.enemies[1],a);
  });
  test('两种尺寸的敌牌结构：名称转义、选中态、同名敌编号、存活过滤、额外状态',()=>{
    for(const [w,h] of [[844,390],[1280,720]]){
      innerWidth=w;innerHeight=h;
      const b=setup(false,['wolf','wolf','wolf']);b.selectedUid=b.enemies[1].uid;
      Object.assign(b.enemies[1],{name:'<异"客>',burnTurns:2,scars:1,needles:2,debuffDefDownTurns:3});
      const markup=render();eq((markup.match(/class="echip /g)||[]).length,3);eq((markup.match(/aria-pressed="true"/g)||[]).length,1);
      match(markup,/敌2 · &lt;异&quot;客&gt;/);match(markup,/针2 痕1 灼2 降防3/);not(markup,/NaN|undefined|<异/);
    }
  });
  console.log('PASS '+cases+' enemy preview groups, '+comparisons+' actual hit comparisons');
});
