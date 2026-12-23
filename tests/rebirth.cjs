'use strict';
require('./game-harness.cjs')(function rebirth(){
  const eq=assert.equal,ok=assert.ok,meta=()=>JSON.parse(storage.get(META_KEY));
  const get=document.querySelector,write=localStorage.setItem,remove=localStorage.removeItem,draw=pickSamsaraChoices;
  // 从真实输出构建按钮，不直接用 state.choices 冒充已渲染的遗泽。
  let html='',buttons=[],slots;
  Object.defineProperty(stageEl,'innerHTML',{get:()=>html,set(value){
    html=value;buttons.forEach(b=>b.isConnected=false);buttons=[];
    for(const [,tag] of value.matchAll(/<button\b([^>]*)>/g)){
      const attrs=Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]));
      buttons.push({attrs,isConnected:true,disabled:/\bdisabled\b/.test(tag),focus:noop,getAttribute:k=>attrs[k]??null});
    }
  }});
  function matches(b,q){
    if(q.startsWith('#'))return b.attrs.id===q.slice(1);
    const m=q.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
    return !!m&&m[1] in b.attrs&&(!m[2]||b.attrs[m[1]]===m[2]);
  }
  const all=q=>buttons.filter(b=>matches(b,q)),one=q=>all(q)[0];
  stageEl.querySelectorAll=all;stageEl.querySelector=one;
  document.querySelector=q=>/^#(?:samsara|prep|quickNight|nightResume|nightRetry)/.test(q)?one(q)||null:get(q);
  render=function(){if(state.screen==='samsara')renderSamsara();else if(state.screen==='start')renderStart();else if(state.screen==='nightPending')renderNightPending();};
  const press=q=>{const b=one(q);ok(b&&!b.disabled&&b.onclick,'不能操作 '+q);b.onclick({detail:1});return b;};
  const ids=()=>all('[data-boon]').map(b=>b.attrs['data-boon']);
  const snapshot=()=>[1,2,3].map(i=>storage.get(slotKey(i)));
  function fixture(marks=0,boons=[]){
    reset(false);seed(73);newGameBuys=[];startStep='save';
    for(let i=1;i<=3;i++){P.givenName='留卷'+i;currentSlot=i;ok(saveGame(i));}
    slots=snapshot();storage.set(META_KEY,JSON.stringify({openWins:3,other:71,samsara:{marks,lives:0,boons}}));
    P=null;state=newState();renderStart();
  }
  function intact(){assert.deepEqual(snapshot(),slots);eq(meta().other,71);eq(meta().openWins,3);}
  function start(trial='jian'){
    press('#quickNight');const b=press('[data-trial="'+trial+'"]');
    if(state.screen==='start')press('#prepStart');eq(state.screen,'night');eq(P.ironTrial,trial);return b;
  }
  function lose(){state.day=4;P.totalKills=1;P.hp=0;defeat();eq(state.screen,'samsara');}
  function test(label,fn){
    try{fn();intact();console.log('PASS '+label);}
    finally{localStorage.setItem=write;localStorage.removeItem=remove;pickSamsaraChoices=draw;}
  }
  test('零印择劫直开，首次坐化无印无遗泽也可同难度再入',()=>{
    for(const trial of ['you','jian','jue']){
      fixture();press('#quickNight');ok(html.includes('零印'));const button=press('[data-trial="'+trial+'"]');
      eq(state.screen,'night');const old=storage.get(NIGHT_KEY);button.onclick();eq(storage.get(NIGHT_KEY),old);
      endIronLife();eq(state.screen,'samsara');eq(ids().length,0);ok(!one('#samsaraReroll'));ok(!one('#samsaraPrep'));
      ok(html.includes('主动坐化'));eq(meta().samsara.marks,0);press('#samsaraNext');
      eq(state.screen,'night');eq(P.ironTrial,trial);eq(P.reincarnation,2);eq(meta().ironDeaths,1);intact();
    }
  });
  test('合格身败显示三张有效卡，选择、取消、放弃，旧按钮不可重复结算',()=>{
    fixture();start('jue');lose();const ss=state.samsara;
    eq(new Set(ids()).size,3);assert.deepEqual(ids(),ss.choices);assert.deepEqual(ids(),meta().nightReceipt.choices);
    ok(ids().every(id=>typeof id==='string'&&samsaraBoon(id)));ok(html.includes('放弃本次遗泽'));ok(html.includes('game-icon lg'));
    const id=ids()[0],q='[data-boon="'+id+'"]';press(q);eq(ss.chosen,id);eq(one(q).attrs['aria-pressed'],'true');
    press(q);eq(ss.chosen,null);const balance=meta().samsara.marks;openSamsara();settleNight('death');
    const go=press('#samsaraNext');const saved=storage.get(NIGHT_KEY);go.onclick();eq(storage.get(NIGHT_KEY),saved);
    eq(P.ironTrial,'jue');eq(P.samsaraBoons.length,0);eq(meta().samsara.marks,balance);eq(meta().ironDeaths,1);
  });
  test('洗念先验证新组，拒写、空组、重复或仅调序不扣，成功只扣两印',()=>{
    fixture();start();lose();const before=ids();press('[data-boon]');const raw=storage.get(META_KEY);
    for(const bad of [[],null,['invalid'],[{id:'coin'},'coin','coin'],before.slice().reverse()]){
      pickSamsaraChoices=()=>bad;press('#samsaraReroll');eq(storage.get(META_KEY),raw);assert.deepEqual(ids(),before);
    }
    pickSamsaraChoices=draw;localStorage.setItem=(k,v)=>{if(k===META_KEY)throw Error('quota');write(k,v);};
    press('#samsaraReroll');eq(storage.get(META_KEY),raw);eq(state.samsara.chosen,before[0]);
    localStorage.setItem=write;const rr=press('#samsaraReroll');rr.onclick();eq(new Set(ids()).size,3);ok(ids().every(id=>!before.includes(id)));
    eq(meta().samsara.marks,0);eq(state.samsara.total,0);assert.deepEqual(meta().nightReceipt.choices,ids());
    eq(state.samsara.chosen,null);ok(one('#samsaraReroll').disabled);const id=ids()[0];press('[data-boon]');press('#samsaraNext');
    eq(P.samsaraBoons.join(),id);eq(P.ironTrial,'jian');eq(meta().samsara.lives,1);
  });
  test('旧对象/ID混存、已入账回执刷新、三道叠加、选择写失败及重试',()=>{
    fixture(0,[{id:'blood'},null,'invalid','blade',{id:'blade'}]);start('jue');
    eq(P.samsaraBoons.join(),'blood,blade,blade');eq(P.maxHp,newPlayer().maxHp+12);eq(P.atk,newPlayer().atk+5);
    localStorage.removeItem=k=>{if(k===NIGHT_KEY)throw Error('cleanup');remove(k);};
    P.totalKills=1;state.day=4;P.hp=0;defeat();eq(state.screen,'nightPending');const retry=one('#nightRetry');
    localStorage.removeItem=remove;const m=meta(),sum=m.samsara.marks;
    m.samsara.boons=[{id:'blood'},'blade',{id:'blade'},'INVALID'];delete m.samsara.openBoons;
    Object.assign(m.nightReceipt,{choices:[{id:'coin',name:'<bad>'},'coin',null,'bad','blood'],chosen:{id:'bad'}});
    storage.set(META_KEY,JSON.stringify(m,null,2));state=newState();P=null;resumeNight();
    eq(ids().join(),'coin,blood');ok(!html.includes('<bad>'));eq(state.samsara.chosen,null);eq(meta().ironDeaths,1);
    press('[data-boon="coin"]');localStorage.setItem=(k,v)=>{if(k===META_KEY)throw Error('quota');write(k,v);};
    press('#samsaraNext');eq(state.screen,'samsara');eq(meta().samsara.marks,sum);eq(state.samsara.chosen,'coin');
    localStorage.setItem=write;const go=press('#samsaraPrep');eq(startStep,'prepare');go.onclick();retry.onclick();
    eq(meta().samsara.boons.join(),'blade,blade,coin');ok(html.includes('绝命'));ok(html.includes('game-icon lg'));
    press('[data-prep="hp"]');eq(meta().samsara.marks,sum);press('#prepStart');eq(meta().samsara.marks,sum-2);
    eq(P.ironTrial,'jue');eq(P.samsaraBoons.join(),'blade,blade,coin');eq(P.maxHp,newPlayer().maxHp+25);eq(meta().ironDeaths,1);
  });
  test('无效回执和非数组候选不锁按钮，一印只列买得起的物品',()=>{
    fixture(1);press('#quickNight');press('[data-trial="you"]');eq(startStep,'prepare');
    eq(all('[data-prep]').length,2);ok(all('[data-prep]').every(b=>!b.disabled));press('#prepStart');lose();
    for(const choices of [null,{},[null,'unknown',{name:'invalid'}]]){
      Object.assign(state.samsara,{choices,chosen:'blade'});renderSamsara();eq(ids().length,0);ok(!one('#samsaraReroll'));ok(!one('#samsaraNext').disabled);
    }
    press('#samsaraNext');eq(state.screen,'night');eq(P.samsaraBoons.length,0);eq(meta().samsara.marks,2);
  });
  test('真实致命招、毒发、战后复盘及外部存档冲突',()=>{
    for(const poison of [true,false]){
      fixture();start();state.day=2;state.ironRun.step=2;
      const foe=cloneEnemy('bandit_chief',1,{name:'追魂客',atk:999,hp:800,maxHp:800});
      startBattle([foe],{source:'night'});const b=state.battle;P.hp=1;beginBladeRound(b,'架招',0);
      if(poison){b.poison=1;b.poisonTurn=0;resolveRoundEnd(b);}else{b.enemies[0].intent={name:'断水斩',key:'attack',mul:1};Math.random=()=>.8;resolveEnemyPhase(b);}
      ok(checkBattleEnd(b));eq(state.screen,'samsara');ok(html.includes('败因'));ok(html.includes('战后复盘'));
      ok(P.fallenAt.includes(poison?'毒伤':'追魂客 · 断水斩'));const paid=storage.get(META_KEY);storage.set(NIGHT_KEY,'另一页新局');
      press('#samsaraReroll');press('#samsaraNext');eq(state.screen,'samsara');eq(storage.get(NIGHT_KEY),'另一页新局');eq(storage.get(META_KEY),paid);intact();
    }
  });
});
