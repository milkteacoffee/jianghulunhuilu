'use strict';
// node tests/legacy-content.cjs — 只读正式版，所有存档都在 harness 的内存中。
const path=require('node:path');
if(process.argv[2]&&path.resolve(process.argv[2])!==path.join(__dirname,'..','江湖轮回录·玄机卷.html'))throw Error('请使用正式版运行旧档回归');
require('./game-harness.cjs')(function legacyContent(){
  const {ok,equal:eq,deepEqual:deep}=assert;
  const copy=x=>JSON.parse(JSON.stringify(x));
  const write=(key,data)=>localStorage.setItem(key,JSON.stringify(data));
  function idempotent(d){const twice=copy(d);migrateContentIds(twice);deep(copy(twice),copy(d),'重复迁移不应再改变存档');}
  seed(69);

  // 独立锁定正式版的对应关系，避免用待测函数本身生成预期结果。
  const skills={
    rulai:'palm_summit',dugu:'wind_blades',bingzhen:'dart_ice',xianglong:'thunder_knock',dagou:'gauge_sweep',
    liumai:'scale_dart',yiyang:'shuttle_needle',liuyang:'palm_glare',zhemei:'palm_weave',bixie:'well_square',
    xixing:'night_watch',hama:'kiln_palm',tanzhi:'seed_dart',luoying:'brine_palm',anran:'glaze_palm',
    kongming:'pestle_fist',huoyan:'palm_ember',jinshe:'prism_edge',huagong:'ice_chisel',beiming:'relay_breath',
    lingbo:'ridge_step',douzhuan:'step_shift',yijin:'breath_temper',kuihua:'bell_step',yunv:'herb_step',
    longxiang:'breath_force',shenzhao:'wheel_breath',taixuan:'measure_sky',jiuyinzhen:'measure_land',
    jiuyangzhen:'season_cycle',qiankun:'cellar_breath',zixia:'dew_breath',jiuyang:'breath_dawn',wanjian:'furrow_blades'
  };
  const gear={
    w_yitian:'w_clepsydra',w_xuantie:'w_iron_saber',w_tulong:'w_trench',w_dagou:'w_caravan',w_xuantiejian:'w_beam',
    w_jinshe:'w_cog',w_zhenwu:'w_peak',w_junzi:'w_greenstone',w_shunv:'w_pale_edge',a_wucan:'a_camel_felt',
    a_tiancan:'a_woven_plate',c_shenghuo:'c_kiln',c_yuxiao:'c_pitch_pipe',c_jinlun:'c_astrolabe',c_lingpai:'c_iron_seal'
  };
  const foes={
    sweeper_shen:'foe_lamp_spirit',feng_buping:'foe_kite_flyer',yue_buqun:'foe_wind_machine',
    taohua_servant:'foe_salt_hand',taohua_disciple:'foe_salt_apprentice',mei_chaofeng:'foe_salt_crab',
    huang_yaoshi:'foe_brine_keeper',dongfang_bubai:'foe_water_cutter',ouyang_feng:'foe_glaze_captain',
    hong_qigong:'foe_market_broker',wang_chongyang:'foe_treadwheel',xie_xun:'foe_camel_courier',
    ding_chunqiu:'foe_snow_surveyor',jinlun_fawang:'foe_spring_mouse'
  };
  const flags={jyZhongnanRevealed:'routeN33Revealed',jyGuangmingRevealed:'routeN34Revealed',
    jyHeimuRevealed:'routeN35Revealed',jyWuliangRevealed:'routeN36Revealed',jyHuashanDuelDone:'routeN27DuelDone'};
  eq(Object.keys(legacyContentIds).length,69);
  deep(legacyContentIds,{...skills,...gear,...foes,...flags,taohua:'den_salt_mirror'});
  for(const id of Object.values(foes))ok(E_T[id],id);

  const marks={beiming:'归墟功',lingbo:'踏波步',douzhuan:'移星步',yijin:'易骨经',kuihua:'照影宝典',yunv:'素心经',
    longxiang:'须弥力',shenzhao:'返照经',taixuan:'玄石经',jiuyinzhen:'太阴真解',jiuyangzhen:'纯阳神功',qiankun:'挪移心法',
    wangqing:'太上忘情篇',bingxin:'冰心诀'};
  const apt={bone:13,wu:11,fu:8,xin:10,mai:12,shen:16};
  const prose='dugu / taohua / 血魔密令 / 须弥力 / w_yitian';
  const spells={rainweave:3,furnacestar:2};
  const levels={...spells,wangqing:2,bingxin:1},fragments={},expectedLevels={...levels},expectedFragments={};
  Object.entries(skills).forEach(([old,id],i)=>{
    levels[old]=expectedLevels[id]=1+i%5;fragments[old]=expectedFragments[id]=i+2;
  });
  function oldLife(v){
    const hero={...(v===1?{level:40,exp:0}:{realmId:6}),givenName:'血魔密令',age:19,apt,aptMarks:Object.values(marks),
      chronicles:[{day:5,age:19,title:'dugu',text:prose}],clues:['血魔密令','血魔心核','血符残纹','暗红旗号',prose],
      skills:levels,fragments,activeSkills:['dugu','wanjian','rainweave','furnacestar'],sect:'huashan',
      sectHistory:[{id:'gaibang',name:'须弥力'}],sectScrolls:{gaibang:{path:[1]}},
      combat:{version:1,main:'beiming',sub:'yijin',move:'lingbo',fusion:{dugu:'dagou'},practice:{dugu:4},
        sets:[{active:['anran','dagou'],main:'taixuan',sub:'qiankun',move:'douzhuan',bladeId:'w_tulong',bladeUid:7}]},
      weapon:'w_yitian',weaponUid:4,weaponPlus:6,armor:{id:'a_tiancan'},accessory:'c_yuxiao',
      armory:[{id:'w_tulong',uid:7,plus:3}],artifacts:['w_chengying'],gearHistory:Object.keys(gear),
      bagEquip:Object.keys(gear).filter(id=>!['w_yitian','w_tulong','a_tiancan','c_yuxiao'].includes(id)),
      shopStock:{artifact:{id:'w_jinshe',offers:{5:'w_tulong'}},n1_gear:{ids:['c_jinlun','w_shunv']}},
      spireClaims:{5:'skill:dugu',10:'gear:w_yitian',15:'frag_skill_beiming'}};
    const dungeon={key:'taohua',currentId:'r2',rooms:[{id:'r2',type:'boss',enemies:[{key:'huang_yaoshi',hp:73}]}]};
    const st={day:8,currentId:'n29',nodes:[{id:'n29',revealed:true,dungeon:'taohua',reqAnySkill:['dugu','wanjian']}],
      npcs:{sweeper:{favor:79,met:true,recruited:true,active:true},wine:{favor:36},fairy:{favor:61,teach:'zixia'}},
      bounties:Object.keys(foes).map(target=>({target,title:prose})),clearedDungeons:{taohua:true},
      flags:{moonClears:{taohua:true},jy_taohua:true,sectStory_huashan:true,sectImmortal_gaibang_7:true}};
    for(const k of Object.keys(flags))st.flags[k]=true;
    if(v===1)st.flags.expeditions={taohua:dungeon};else st.resume={screen:'dungeon',dungeon};
    return {v,updatedAt:123,...(v===2?{calendar:3}:{}),P:hero,st};
  }
  for(const v of [1,2]){
    reset(false);
    const raw=JSON.stringify(oldLife(v));
    if(v===1){storage.set(LEGACY_SAVE_KEY,raw);migrateLegacySave();}else storage.set(slotKey(v),raw);
    const d=readSaveSlot(v);ok(d);idempotent(d);eq(saveSummary(d).loc,'盐镜屿');
    eq(d.st.nodes[0].dungeon,'den_salt_mirror');deep(d.st.nodes[0].reqAnySkill,['wind_blades','furrow_blades']);
    eq(d.st.npcs.fairy.teach,'dew_breath');ok(loadGame(v));eq(slotStamp(v),raw,'读档不覆盖原文');
    eq(P.realmId,6);deep({...P.skills},expectedLevels);deep({...P.fragments},expectedFragments);
    deep(P.activeSkills,['wind_blades','furrow_blades','rainweave','furnacestar']);
    const c=P.combat;deep([c.main,c.sub,c.move],['relay_breath','breath_temper','ridge_step']);
    deep(c.fusion,{wind_blades:'gauge_sweep'});deep(c.practice,{wind_blades:4});
    deep(c.sets[0],{active:['glaze_palm','gauge_sweep'],main:'measure_sky',sub:'cellar_breath',move:'step_shift',bladeId:'w_trench',bladeUid:7});
    deep(setBlade(c.sets[0]),{id:'w_trench',uid:7,plus:3});
    deep([P.weapon,P.weaponUid,P.weaponPlus,P.armor,P.accessory],['w_clepsydra',4,6,'a_woven_plate','c_pitch_pipe']);
    const owned=[P.weapon,P.armor,P.accessory,...P.bagEquip,...P.armory.map(g=>g.id)].sort();
    deep(owned,[...Object.values(gear),'w_chengying'].sort());deep(P.gearHistory.slice().sort(),owned);
    deep(P.shopStock,{artifact:{id:'w_cog',offers:{5:'w_trench'}},n1_gear:{ids:['c_astrolabe','w_pale_edge']}});
    deep(P.spireClaims,{5:'skill:wind_blades',10:'gear:w_clepsydra',15:'frag_skill_relay_breath'});
    deep(P.clues,['秤台通牒','借雨契','渡票残印','暗红旗号',prose]);ok(!isDungeonLocked('blood'));
    eq(lifeName(),'血魔密令');deep(P.chronicles,[{day:5,age:19,title:'dugu',text:prose}]);
    eq(P.sect,'huashan');deep(P.sectHistory,[{id:'gaibang',name:'须弥力'}]);deep(P.sectScrolls.gaibang.path,[1]);
    deep(P.aptMarks,Object.keys(marks).map(k=>SKILL_DB[skills[k]||k].name));deep(P.apt,apt);
    deep(P.oathLegacy,Object.keys(spells));for(const id of P.oathLegacy){eq(oathStatus(id),'earned');ok(!oathClaim(id));}
    deep(['sweeper','wine','fairy'].map(k=>state.npcs[k].favor),[79,36,61]);deep(P.partyOrder,['sweeper']);
    deep(state.bounties.map(b=>b.target),Object.values(foes));ok(state.bounties.every(b=>b.title===prose));
    const f=state.flags;for(const [old,id] of Object.entries(flags)){eq(f[id],true);ok(!(old in f));}
    ok(f.jy_taohua&&f.sectStory_huashan&&f.sectImmortal_gaibang_7);
    eq(state.currentId,'n29');eq(getNode('n29').dungeon,'den_salt_mirror');ok(getNode('n29').revealed);
    deep({...state.clearedDungeons},{den_salt_mirror:true});ok(moonCleared(DUNGEONS.den_salt_mirror));
    if(v===1){eq(state.screen,'map');deep(Object.keys(f.expeditions),['den_salt_mirror']);enterDungeon('den_salt_mirror');}
    eq(state.screen,'dungeon');eq(state.dungeon.key,'den_salt_mirror');eq(state.dungeon.currentId,'r2');
    deep(state.dungeon.rooms[0].enemies,[{key:'foe_brine_keeper',hp:73}]);
    ok(saveGame(v));const saved=JSON.parse(slotStamp(v));eq(saved.v,2);idempotent(saved);
    if(v===1){migrateLegacySave();eq(storage.get(LEGACY_SAVE_KEY),raw);eq(storage.get(slotKey(1)+'_beforeChronicles'),raw);}
    ok(loadGame(v));ok(saveGame(v));const again=JSON.parse(slotStamp(v));deep(again.P,saved.P);deep(again.st,saved.st);
    for(const id of Object.keys(spells)){ok(advanceSkill(id));eq(P.skills[id],spells[id]+1);}
    console.log('PASS open v'+v+': 69 IDs, gear instances, roots, prose, allies, spells, n29 and stable re-save');
  }

  // 半迁移旧卷：同名键保留现值，不合计等级、残页或奖励；旧图鉴/仙法残页不补发实物或仙法。
  reset(false);
  const legends=Object.keys(LEGEND_EVENTS);eq(legends.length,12);
  const mixed={v:2,P:{realmId:6,skills:{dugu:4,wind_blades:2},activeSkills:['dugu','wind_blades'],
    fragments:{wind_blades:3,dugu:7,rainweave:30,furnacestar:30},gearHistory:['w_yitian','w_clepsydra'],
    spire:{won:4,level:6,hp:50,mp:12,risk:1,bag:{},draw:[],boons:{},route:{foe:'yue_buqun',extra:'feng_buping',sky:'rain'}}},
    st:{resume:{screen:'spire'},flags:{jyHuashanDuelDone:true,routeN27DuelDone:false}}};
  for(const n of legends)mixed.st.flags['legend_'+n]=true;
  write(slotKey(1),mixed);ok(loadGame(1));eq(state.screen,'spire');eq(P.spire.route.foe,'foe_wind_machine');eq(P.spire.route.extra,'foe_kite_flyer');
  deep({...P.skills},{wind_blades:2});deep(P.activeSkills,['wind_blades']);deep(P.oathLegacy,[]);
  deep({...P.fragments},{wind_blades:3,rainweave:30,furnacestar:30});deep(P.gearHistory,['w_clepsydra']);deep(P.armory,[]);
  eq(state.flags.routeN27DuelDone,false);delete mixed.P.spire;delete mixed.st.resume;
  write(slotKey(1),mixed);ok(loadGame(1));
  for(const n of legends){
    state.currentId=n;ok(state.flags['legend_'+n]);ok(maybeLegendEvent(getNode(n)),n);
    eq(state.event.ev.id,LEGEND_EVENTS[n]);chooseEventOption(0);finishEvent();ok(regionalDone(LEGEND_EVENTS[n]));
  }
  ok(saveGame(1));ok(loadGame(1));for(const n of legends)ok(!maybeLegendEvent(getNode(n)),n);
  console.log('PASS mixed keys, tower resume, 12 legacy legend flags allow new tales exactly once');

  // 正常断点的外层为 v1，run.version 为 2。外层 v2 只用于备装或结算在途记录。
  function resume(screen){P=null;state=newState();resumeNight();eq(state.screen,screen);eq(state.ironRun.version,2);return state.ironRun;}
  function checkpoint(screen){
    ok(keepNight());const raw=storage.get(NIGHT_KEY),saved=readNight();ok(saved);eq(saved.data.v,1);eq(saved.stamp,raw);
    idempotent(saved.data);const r=resume(screen);eq(storage.get(NIGHT_KEY),raw);eq(state.nightStamp,raw);return r;
  }
  const spoils={dungeonKey:'taohua',equips:[{id:'w_tulong',uid:9}],skills:[{id:'wanjian',lv:2}],fragments:[{id:'beiming',n:3}]};
  const converted={dungeonKey:'den_salt_mirror',equips:[{id:'w_trench',uid:9}],skills:[{id:'furrow_blades',lv:2}],fragments:[{id:'relay_breath',n:3}]};
  reset(true);state.ironRun.step=1;startRiver(state.ironRun);
  Object.assign(state.ironRun.vault,{books:['dagou','wanjian'],loot:[{id:'w_tulong'},{id:'a_wucan'},{id:'c_yuxiao'}],sunken:['w_xuantie','c_lingpai'],spoils});
  Object.assign(P,{weapon:'w_yitian',weaponUid:4,weaponPlus:2,skills:{dugu:2},activeSkills:['dugu']});
  let r=checkpoint('night');eq(P.weapon,'w_clepsydra');eq(P.weaponPlus,2);deep(P.activeSkills,['wind_blades']);
  deep(r.vault.books,['gauge_sweep','furrow_blades']);deep(r.vault.sunken,['w_iron_saber','c_iron_seal']);deep(r.vault.spoils,converted);
  const chest=nightScene(r).opts;deep(chest.map(o=>o[4]),['w_trench','a_camel_felt','c_pitch_pipe']);
  r=checkpoint('night');deep(nightScene(r).opts,chest);const serial=r.serial;nightPick(0,serial);nightPick(0,serial);
  eq(r.vault.phase,'walk');deep(P.armory.map(g=>g.id),['w_trench']);

  reset(true);state.ironRun.draft={title:'顿悟',text:prose,spoils,opts:[
    ['剑','旧谱',prose,'form',{id:'flow',skill:'dugu',name:'旧谱',text:prose},{model:'skill_dugu'}],
    ['书','残页',prose,'skill','beiming',{model:'frag_skill_beiming'}],['刃','旧刃',prose,'gear','w_yitian',{model:'equip_w_yitian'}]]};
  r=checkpoint('night');deep(r.draft.spoils,converted);eq(r.draft.text,prose);
  const opts=nightScene(r).opts;deep(opts.map(o=>o[5].model),['skill_wind_blades','frag_skill_relay_breath','equip_w_clepsydra']);
  deep([opts[0][4].skill,opts[1][4],opts[2][4]],['wind_blades','relay_breath','w_clepsydra']);
  const turn=r.serial;nightPick(0,turn);nightPick(0,turn);eq(P.skills.wind_blades,1);deep(r.forms,['flow']);eq(r.step,3);
  console.log('PASS night run v2: frozen chest, books, draft, models and spoils, no duplicate pick');

  reset(true);state.ironRun.step=4;state.ironRun.busy=true;P.hit=200;P.spd=100;
  startBattle([cloneEnemy('foe_lamp_spirit',1,{hp:5000,atk:1,def:0,spd:1})],{source:'night',canFlee:false});
  const fight=state.battle;fight.enemies[0].key='sweeper_shen';fight.enemies[0].hp=777;
  Object.assign(fight,{turn:4,dungeonKey:'taohua',bg:'taohua',scenery:'taohua',usedSkills:{dagou:true},rewardData:spoils});
  Object.assign(P,{skills:{dugu:2,dagou:1},activeSkills:['dugu','dagou']});
  r=checkpoint('battle');const b=state.battle;ok(r.busy);eq(b.turn,4);eq(b.nightStep,4);eq(b.selectedUid,fight.selectedUid);
  eq(b.enemies[0].key,'foe_lamp_spirit');eq(b.enemies[0].hp,777);deep({...b.usedSkills},{gauge_sweep:true});
  deep([b.dungeonKey,b.bg,b.scenery],Array(3).fill('den_salt_mirror'));deep(b.rewardData,converted);
  executeSkill('wind_blades');drain();ok(b.usedSkills.wind_blades);ok(b.enemies[0].hp<777);eq(b.turn,5);
  checkpoint('battle');eq(state.battle.turn,5);eq(state.battle.enemies[0].hp,b.enemies[0].hp);
  console.log('PASS night run v2: migrated enemy, targeting, used skills, next turn and re-save');

  reset(true);P.gold+=100;P.atk+=3;P.skills={beiming:2};P.aptMarks=['归墟功'];P.weapon='w_jinshe';
  const run=newNight();run.ledgerId='legacy-run';const frozen={v:2,hero:P,run,day:1,shichen:3,weather:'sunny',battle:null};
  write(META_KEY,{samsara:{marks:7,lives:0,boons:[]}});write(NIGHT_KEY,{...frozen,prep:{buys:['atk','gold'],cost:3}});
  const prep=storage.get(NIGHT_KEY);P=null;state=newState();resumeNight();ok(state.preparing.unpaid);eq(startStep,'prepare');
  deep(newGameBuys,['atk','gold']);eq(readMeta().samsara.marks,7);eq(state.preparing.data.hero.weapon,'w_cog');
  beginNight();eq(state.screen,'night');eq(readMeta().nightStart,run.ledgerId);eq(readMeta().samsara.marks,4);
  eq(storage.get(NIGHT_KEY),prep);resume('night');eq(readMeta().samsara.marks,4);eq(P.gold,160);eq(P.atk,15);
  eq(P.skills.relay_breath,2);deep(P.aptMarks,['驿骑传息']);eq(P.weapon,'w_cog');
  run.step=12;write(NIGHT_KEY,{...frozen,ending:'win'});const ending=storage.get(NIGHT_KEY);
  resume('ironResult');const paid=readMeta();eq(paid.nightEnd,run.ledgerId);eq(paid.samsara.lives,1);eq(paid.ironWins,1);
  ok(state.ironResult.gain>0);eq(paid.samsara.marks,4+state.ironResult.gain);ok(!storage.has(NIGHT_KEY));
  storage.set(NIGHT_KEY,ending);ok(nightRecord().paid);resume('ironResult');deep(readMeta(),paid);ok(!storage.has(NIGHT_KEY));
  console.log('PASS night envelope v2: frozen prep and settlement replay debit and credit only once');
});
