'use strict';
const run=require('./game-harness.cjs');

run(function(){
  const {equal:eq,ok,deepEqual:same}=assert;
  const cues=[],original=audioEffect;
  audioEffect=(id,delay)=>{cues.push(id);original(id,delay);};
  const count=id=>cues.filter(v=>v===id).length;
  let now=100000;
  Date.now=()=>now;
  function fight(iron,n=2){
    reset(iron);state.weather='sunny';Math.random=()=>.5;
    combatSettings().clock='normal';P.hit=100;
    startBattle(Array.from({length:n},()=>cloneEnemy('wolf',1,{hp:4000,atk:6,spd:2,crit:0,poiseMax:800,isElite:true})),{source:iron?'night':'map'});
    return state.battle;
  }
  for(const iron of [false,true]){
    cues.length=0;
    let b=fight(iron);same(cues,['round']);
    b.deadlineTurn=b.turn;b.deadline=now+2001;
    ensureBattleClock(b);eq(count('tick2'),0);
    const deadline=b.deadline;
    now++;const before=JSON.stringify(b);
    for(let i=0;i<6;i++)ensureBattleClock(b);
    eq(JSON.stringify(b),before,'报时不进入战斗或暂存数据');
    openBattleSettings();updateBattleClock();node('#tacticDone').onclick();ensureBattleClock(b);
    eq(b.deadline,deadline);eq(count('tick2'),1,'暂停重开不重复');
    now+=1000;
    for(let i=0;i<6;i++)updateBattleClock();
    same(cues,['round','tick2','tick1']);
    now+=1000;updateBattleClock();updateBattleClock();drain();
    eq(b.turn,2);eq(count('guard'),1,'超时仍仅架招一次');eq(count('charge'),1);eq(count('block'),1);
    eq(count('round'),2);eq(count('tick1'),1);
    b.deadlineTurn=b.turn;b.deadline=now+1800;updateBattleClock();eq(count('tick2'),2);
    if(!iron){combatSettings().clock='off';now+=1000;updateBattleClock();eq(count('tick1'),1);}
    executeAction('attack');drain();eq(count('release'),1);eq(count('heavy'),1,'多个蓄势只报一次');eq(count('round'),2);
    executeAction('guard');drain();eq(count('counter'),1);eq(count('block'),2);

    b=fight(iron);cues.length=0;Math.random=()=>0;
    const hp=P.hp;resolveEnemyPhase(b);eq(P.hp,hp);same(cues,['dodge'],'多人被动闪避不叠响');
    b=fight(iron);cues.length=0;P.skills.ridge_step=1;combatData().move='ridge_step';
    executeAction('evade');drain();same(cues,['evade','round'],'身法不再补被动闪避声');
    b=fight(iron);cues.length=0;b.enemies[1].crit=100;
    resolveEnemyPhase(b);same(cues,['hitCrit'],'被暴击覆盖同时发生的普通受击');
    b=fight(iron);cues.length=0;b.defending=true;b.enemies[0].crit=100;
    resolveEnemyPhase(b);same(cues,['hitCrit']);
    b=fight(iron);cues.length=0;
    for(const e of b.enemies){
      applyDamageToEnemy(e,1,true);applyDamageToEnemy(e,1,true);
      Object.assign(e,{burnDmg:4,burnTurns:2,needles:2,needleTurns:3,needleDmg:3});
    }
    b.poison=3;b.poisonTurn=0;resolveRoundEnd(b);
    same(cues,['crit','poison','burn','needle']);eq(b.poison,2);eq(b.enemies[0].needleTurns,2);eq(b.enemies[1].burnTurns,1);
    b=fight(iron,1);cues.length=0;
    b.poison=3;b.poisonTurn=b.turn;resolveRoundEnd(b);eq(count('poison'),0,'新中毒不报毒发');
    const e=b.enemies[0];e.burnDmg=5;e.burnTurns=3;P.skills.poshan=1;P.activeSkills=['poshan'];
    strikeProfile(getStats(),e,'poshan');same(cues,[],'预览不响');
    executeSkill('poshan');drain();eq(count('detonate'),1);eq(count('burn'),0);eq(e.burnTurns,0);
    P.bag.antidote=1;executeAction('antidote');drain();eq(count('antidote'),1);eq(b.poison,0);
  }
  console.log('PASS 两模式：末两秒去重、时尽自守、蓄力、重击、闪避、暴击与毒火针伤');
});

run(function(){
  const {equal:eq,ok}=assert;
  let time=0,starts=0;
  function unit(){return {connect(out){this.out=out;},disconnect(){this.out=null;}};}
  function param(){
    const calls=[];
    function set(value,at){this.value=value;calls.push([value,at]);}
    return {calls,cancelScheduledValues:noop,setValueAtTime:set,setTargetAtTime:set,linearRampToValueAtTime:set,exponentialRampToValueAtTime:set};
  }
  window.atob=()=>'';
  window.AudioContext=class {
    constructor(){this.state='running';this.destination=unit();this.sampleRate=8000;}
    get currentTime(){return time;}
    resume(){} suspend(){}
    createGain(){return {...unit(),gain:param()};}
    createOscillator(){return {...unit(),frequency:param(),start(){starts++;},stop:noop};}
    createBufferSource(){return this.createOscillator();}
    createBuffer(ch,n){return {getChannelData:()=>new Float32Array(n)};}
    createBiquadFilter(){return {...unit(),frequency:param()};}
    decodeAudioData(bytes,ready){ready({duration:30,length:100,numberOfChannels:2});}
  };
  state.screen='start';document.hidden=false;audioPrefs.weather=0;audioUnlock();
  const b=audioBus,events=b.music.gain.calls;
  eq(events[0][0],0);eq(events[1][0],audioPrefs.music);ok(events[1][1]>0&&events[1][1]<.3);
  audioSync();audioSync();eq(events.length,2,'同曲同步不中断淡入');
  time=.03;audioPrefs.music=.24;audioSync();eq(b.music.gain.value,.24);
  const first=starts;Math.random=()=>assert.fail('音效不可使用玩法随机数');
  for(const id of Object.keys(BATTLE_TONES)){
    const n=starts;audioEffect(id);ok(starts>n,id);
    for(const source of b.fx){let dest=source.out;while(dest&&dest!==b.effects)dest=dest.out;ok(dest,id+' 应走动作分控');}
    audioStopNodes(b.fx);
  }
  ok(starts>first);
  for(const k of ['effects','master','mute']){
    const v=audioPrefs[k];audioPrefs[k]=k==='mute'?true:0;audioSync();
    const n=starts;audioEffect('hitCrit');audioEffect('tick1');eq(starts,n,k);audioPrefs[k]=v;audioSync();
  }
  audioEffect('detonate');ok(b.fx.length);audioWindowBlur();eq(b.fx.length,0);
  const n=starts;audioEffect('poison');audioEffect('round');eq(starts,n);audioStopAll();
  Math.random=()=>.5;
  console.log('PASS 短淡入与同曲同步、动作分控、静音、失焦清理及随机数隔离');
});

run(function(){
  const {equal:eq,ok}=assert;
  // 给媒体回退一个最小图形总线，避免把验证绑到设备上是否有 Web Audio。
  function unit(){return {connect(out){this.out=out;},disconnect(){this.out=null;}};}
  function param(){function set(v){this.value=v;}return {value:1,setTargetAtTime:set,cancelScheduledValues:noop};}
  window.AudioContext=class {
    constructor(){this.state='running';this.destination=unit();}
    get currentTime(){return 0;}
    resume(){} suspend(){}
    createGain(){return {...unit(),gain:param()};}
  };
  // 定时器取消故意留空，模拟旧回调已入队的情况。
  window.Audio=class {
    play(){this.paused=false;this.onplaying();return {then(fn){fn();return {catch:noop};}};}
    pause(){this.paused=true;}
  };
  state.screen='start';document.hidden=false;audioWindowFocus();audioPageShow();audioUnlock();
  const old=audioBus.musicEl,full=audioPrefs.music*audioPrefs.master;
  ok(old.volume>0&&old.volume<full);eq(queue.length,1,'playing 和 play 成功只启动一次淡入');
  state.screen='battle';audioSync();const next=audioBus.musicEl,vol=next.volume;
  ok(old.paused&&old.muted);ok(next!==old);queue.shift()();eq(next.volume,vol,'旧淡入不能操作新曲');
  audioPrefs.master=.35;audioSync();drain();eq(next.volume,audioPrefs.music*.35);
  audioWindowBlur();audioWindowFocus();eq(audioBus.musicEl,next);ok(next.volume<audioPrefs.music*.35);
  audioWindowBlur();drain();ok(next.paused&&next.muted);eq(queue.length,0);
  console.log('PASS 媒体降级淡入、快速换曲与失焦后旧回调失效');
});
