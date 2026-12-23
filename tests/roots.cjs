'use strict';
require('./game-harness.cjs')(function(){
  const {ok,equal:eq,deepEqual:same}=assert;
  const base={bone:5,mai:5,shen:5,wu:5,xin:5,fu:5}, sword={...base,wu:8,shen:6};
  seed(43);reset(false);state.flags.openingDone=true;
  same(birthRoots(null),base);same(birthRoots('sword'),sword);
  const legacy={talent:'sword',aptMarks:null};
  restoreRoots(legacy,{wu:NaN,shen:'8',fu:Infinity});
  same(legacy.apt,sword);same(legacy.aptMarks,[]);
  startNewGameWithTalent(TALENTS.find(t=>t.id==='sword'),1,'open');
  same(P.apt,sword);ok(learnSkill('measure_sky'));
  P.ageDay=state.day;state.day+=60;tickAge();
  function reload(expected){
    P.apt={};P.points=0;
    ok(loadGame(1));same(P.apt,expected);eq(P.points,1);eq(P.aptAgeMark,10);
    same(P.aptMarks,[SKILL_DB.measure_sky.name]);ok(P.aptTalentApplied);
  }
  ok(keepLife());reload({...sword,wu:9});
  // 从真实留卷构造缺项与无根基的旧卷，再留卷回读，不能重发禀赋、淬炼或年岁点。
  const old=JSON.parse(slotStamp(1));old.v=1;delete old.P.aptTalentApplied;
  for(const [saved,expected] of [[{wu:12,fu:0,bone:-1,mai:null},{...sword,wu:12,fu:0}],[undefined,sword]]){
    old.P.apt=saved;storage.set(slotKey(1),JSON.stringify(old));reload(expected);
    ok(keepLife());reload(expected);
  }

  reset(false);
  const stats={...getStats(),dmgReduce:.125,hitRate:94.5,dodge:3.6};
  const panel=rootPanel(stats),roots={},combat={},labels=new Set();
  ok(!html.includes('combatHint'),'已移除旧的共用战斗提示');
  // 按卡片的属性标识读取实际显示的名称和数值，不按位置配对。
  for(const [,kind,key,name,value] of panel.matchAll(/data-icon="(apt|stat)_(\w+)".*?\battr-name\b[^>]*>\s*([^<]+).*?\battr-val\b[^>]*>\s*([^<]+)/gs)){
    const label=name.trim();ok(!labels.has(label),'属性重名：'+label);labels.add(label);
    if(kind==='apt'){roots[key]=label;eq(value.trim(),String(P.apt[key]));}
    else combat[key]=value.trim();
  }
  same(roots,{bone:'根骨',mai:'经脉',shen:'灵巧',wu:'悟性',xin:'心性',fu:'福缘'});
  same(Object.keys(combat),['maxHp','maxMp','atk','def','spd','critRate']);
  for(const k of ['maxHp','maxMp','atk','def','spd'])eq(combat[k],String(stats[k]),k);
  eq(combat.critRate,stats.critRate+'%');ok(labels.has('速度')&&!labels.has('攻速')&&!labels.has('暴伤'));
  for(const part of ['回气 '+stats.regenMp,'基础命中 94.5%','基础闪避 3.6%','减伤 12.5%','连击 '+stats.combo+'%','通常伤害的 '+stats.critDmg+'%'])ok(panel.includes(part),part);
  const canAdd=view=>(view.match(/<button\b[^>]*\bdata-apt=[^>]*>/g)||[]).some(tag=>!tag.includes('disabled'));
  function refuse(action){const before=JSON.stringify(P);eq(action(),false);eq(JSON.stringify(P),before);}
  ok(!canAdd(panel));refuse(()=>cultivateRoot('bone',1));
  P.points=4;ok(canAdd(rootPanel(stats)));
  for(const k of ['spd','unknown','constructor','__proto__'])refuse(()=>cultivateRoot(k,1));
  for(const n of [-1,0,2,'1'])refuse(()=>cultivateRoot('bone',n));
  const hp=P.hp;ok(cultivateRoot('bone',3));eq(P.hp,hp+9);eq(P.points,1);
  refuse(()=>cultivateRoot('shen',3));ok(cultivateRoot('shen',1));eq(P.points,0);
  same(P.apt,{...base,bone:8,shen:6});

  // 两组根基分别取较低项；交错达标可发现御剑、参悟误用对方收益。
  for(const [realm,mai,shen,wu,xin,discount,bonus,iron=false] of [
    [6,10,10,10,10,0,0], [7,10,6,7,7,0,1], [7,6,10,10,10,0,2],
    [7,7,7,10,6,1,0], [7,10,9,9,10,1,1], [7,10,10,6,10,2,0],
    [7,15,15,15,15,2,2], [7,10,10,10,10,0,0,true]
  ]){
    reset(iron);P.realmId=realm;Object.assign(P.apt,{mai,shen,wu,xin});
    eq(rootHarmony('mai','shen'),discount);eq(swordFare(851),10-discount);
    eq(rootHarmony('wu','xin'),bonus);
    if(iron){P.points=3;ok(!canAdd(rootPanel(getStats())));refuse(()=>cultivateRoot('wu',1));ok(!keepLife());}
    // 升重而非初学，避免随机仙法的首次淬炼改变悟性。
    for(const id of IMMORTAL_SKILLS)P.skills[id]=1;
    const insight=nextRealmObj().needInsight-1;
    P.immortalPages=IMMORTAL_FRAG_COST+1;P.insight=insight;P.cultivation=nextRealmObj().needQi;
    ok(!checkBreakthrough());
    if(realm<7){refuse(learnImmortalFragment);continue;}
    ok(learnImmortalFragment());eq(P.immortalPages,1);eq(P.insight,insight+bonus);
    eq(state.breakthroughReady,bonus>0);
    eq(IMMORTAL_SKILLS.reduce((sum,id)=>sum+P.skills[id],0),IMMORTAL_SKILLS.length+1);
    refuse(learnImmortalFragment);
    P.immortalPages=IMMORTAL_FRAG_COST;for(const id of IMMORTAL_SKILLS)P.skills[id]=5;
    refuse(learnImmortalFragment);
  }
  reset(false);P.points=3;
  const oldFu=P.apt.fu;refuse(()=>cultivateRoot('fu',1));eq(P.apt.fu,oldFu);
  const beforeStats=getStats();ok(cultivateRoot('wu',3));
  const afterStats=getStats();eq(afterStats.hitRate-beforeStats.hitRate,1.5);
  eq(Number((afterStats.skillBoost-beforeStats.skillBoost).toFixed(4)),.012);
  reset(false);P.points=3;const prior=getStats();ok(cultivateRoot('xin',3));
  const steadier=getStats();eq(steadier.maxMp-prior.maxMp,6);eq(Number((steadier.dmgReduce-prior.dmgReduce).toFixed(3)),.009);
  eq(steadier.critRate-prior.critRate,2);eq(steadier.hitRate,prior.hitRate);
  P.apt.fu=5;P.goodwill=0;const odds0=salvageOdds(false);
  for(let i=0;i<4;i++)addGoodwill();eq(P.apt.fu,5);eq(kindnessBenefit(),1);
  const odds1=salvageOdds(false);eq(Number((odds1.pages-odds0.pages).toFixed(2)),.01);
  for(let i=0;i<20;i++)addGoodwill();eq(P.goodwill,12);eq(kindnessBenefit(),3);
  const maxOdds=salvageOdds(true);ok(maxOdds.pages<=.67);ok(maxOdds.gear<=.47);
  reset(true);const oldIron=P.apt.fu;eq(addGoodwill(),'');eq(P.apt.fu,oldIron);eq(kindnessBenefit(),0);eq(P.goodwill,0);
  console.log('PASS 根基新旧卷、悟性和心性分工、命中与闪避培养、善行与际遇分离、御剑仙法与一命隔离');
});
