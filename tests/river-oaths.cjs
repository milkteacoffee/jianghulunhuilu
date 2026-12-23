'use strict';
// node tests/river-oaths.cjs [game.html]
require('./game-harness.cjs')(function riverOaths(){
  const {ok,equal:eq,deepEqual:deep,match,notEqual:ne}=assert;
  const run=()=>state.ironRun, scene=()=>nightScene(run()), battle=()=>state.battle;
  const messages=b=>b.log.map(row=>row.text).join('\n');
  const pool=()=>JSON.stringify([Object.keys(SKILL_DB),EQUIP_DB.map(g=>g.id),RIVER_ECHO,IRON_FORMS]);
  const original=pool();
  function pick(key){
    const options=scene().opts, i=typeof key==='number'?key:options.findIndex(o=>o[3]===key),o=options[i];
    ok(o,scene().title+' missing '+key);ok(nightCanPay(o[5]?.cost),o[2]);
    const serial=run().serial;nightPick(i,serial,-1);
    const after=JSON.stringify([P,run(),battle()]);nightPick(i,serial,-1);
    eq(JSON.stringify([P,run(),battle()]),after,'stale action '+key);return o;
  }
  function walk(kind){
    const v=run().vault,at=v.types.indexOf(kind);ok(riverReach(v).includes(at));
    pick(scene().opts.findIndex(o=>o[4]===at));eq(v.phase,kind);
  }
  function resume(){
    ok(keepNight());eq(nightRecord().data.run.version,2);state.screen='start';resumeNight();drain();return battle();
  }
  function frozen(){
    const before=JSON.stringify(scene()),random=Math.random;
    Math.random=()=>{throw Error('view/ledger rerolled');};
    try{nightLedger(run());eq(JSON.stringify(scene()),before);if(run().vault)riverBoard(run().vault);}
    finally{Math.random=random;}
    resume();eq(state.screen,'night');eq(JSON.stringify(scene()),before);
  }
  function finish(){
    const b=battle();ok(b);b.enemies.forEach(e=>{e.alive=false;e.hp=0;});nightVictory(b);
    ok(!run().busy);ok(!battle());
  }
  function act(move){
    const b=battle(),turn=b.turn;
    if(SKILL_DB[move])executeSkill(move);else executeAction(move);drain();
    ok(b.ended||b.turn===turn+1,move);ok(!/异常|失误/.test(messages(b)));return b;
  }
  const outcomes=new Set(),titles=new Set();
  for(const origin of ['evidence','purse'])for(const rescue of ['ferry','bow'])for(const answer of ['light','shade']){
    reset(true);seed(51);run().step=0;match(scene().text,/听梆镇/);pick(0);
    const ink=origin==='evidence',ferry=rescue==='ferry',lit=answer==='light';
    const lamp=ink?'护名印':'剪契刀';
    for(let i=0;i<3;i++){
      eq(run().step,i*3+1);
      if(i===1){
        match(scene().text,ink?/小禾/:/七斤/);frozen();
        deep(run().vault.names.slice(1,3),ink?['晒簿台','洗墨坊']:['唱价台','赎身巷']);
        renderNight();match(stageEl.innerHTML,new RegExp('旧渡簿.*'+lamp));nightArts();match(modalHTML,new RegExp(lamp));
      }
      pick('gear');walk(i===1&&lit?'stage':RIVER_ROUTES[i].rooms[1]);
      if(i===1){
        const offer=scene().opts[2];match(offer[1],ink?/小禾|井水/:/铜锣|七斤/);frozen();
        if(offer[5].cost){const gold=P.gold;P.gold=19;const serial=run().serial;nightPick(2,serial);eq(run().serial,serial);eq(P.gold,19);P.gold=gold;}
        const gain=offer[5].gain,k=Object.keys(gain)[0],before=nightStockOf(k)[k];pick(2);eq(nightStockOf(k)[k],before+gain[k]);
      }else pick(0);
      walk('altar');pick(0);walk(RIVER_ROUTES[i].rooms[2]);pick(0);walk('boss');
      if(i===1)eq(scene().title,ink?'封名吏':'收契僧');
      pick(i&& !lit?'risk':'fight');const b=battle(),chief=b.enemies[0];
      if(i===1){
        eq(chief.key,ink?'shadow_puppet':'vajra_monk');eq(chief.intent.key,ink?'attack':'block');
        if(!lit)eq(b.enemies[1].key,ink?'rogue_monk':'lost_swordsman');
      }
      if(i===2){eq(chief.intent.key,ferry?'stun':'heavy');if(!lit)eq(b.enemies[1].stun,0);}
      finish();eq(P.artifacts.length,i+1);pick(0);pick('gift');eq(run().step,i*3+2);
      if(i===1){
        const id=ink?'stone':'flow';eq(scene().opts[3][4],id);frozen();pick(3);eq(scene().opts[0][4].id,id);frozen();pick(0);ok(ironHas(id));
      }else pick('supply');
      eq(run().step,i*3+3);const offers=scene().opts;
      if(i===0){
        match(offers[0][2],/心得.*45%.*护名印.*架招/);match(offers[1][2],/55.*剪契刀.*1 势/);
        const before=ink?P.insight:P.gold;pick(origin);eq(ink?P.insight:P.gold,before+(ink?2:55));
      }else if(i===1){
        match(scene().title,ink?/小禾/:/七斤/);match(offers[0][2],/30%.*无甲.*停招/);match(offers[1][2],/攻击.*3.*重击/);
        const o=offers[ferry?0:1],gain=o[5].gain,k=Object.keys(gain)[0],before=P[k],atk=P.atk;
        P.hp=1;pick(rescue);eq(P[k],before+gain[k]);eq(P.atk,atk+(ferry?0:3));eq(P.hp,ferry?1+Math.ceil(getStats().maxHp*.3):1);P.hp=getStats().maxHp;
      }else{
        match(scene().text,/大昭.*未来的雨.*云海堰.*失踪者/);match(offers[0][2],/金创药.*借势/);match(offers[1][2],/内力.*6.*停招/);
        const before=P.bag.potion;pick(answer);eq(P.bag.potion,before+(lit?1:0));
      }
      eq(run().choices.length,i+1);
    }
    deep(run().choices,[origin,rescue,answer]);eq(run().denWins,3);eq(run().seals,lit?0:2);
    const memory=nightLedger(run());match(memory,/第 3 夜.*第 6 夜.*第 9 夜/);match(memory,lit?/点灯/:/断名/);frozen();eq(nightLedger(run()),memory);
    for(let i=0;i<3;i++){
      eq(run().step,i+10);if(i===2){match(scene().text,ferry?/梅九说/:/弓尖/);match(scene().text,lit?/武学命中/:/叫什么/);}
      pick('tower');const b=battle(),e=b.enemies[0];
      if(i===0)eq(e.maxHp,Math.round((ink?51:93)*ironScale().hp));
      if(i===1){eq(e.def===0,ferry);eq(e.intent.key,ferry?'stun':'heavy');match(messages(b),ferry?/空铃/:/断索/);}
      if(i===2){eq(e.name,'白衣渡主');eq(e.stun,lit?0:1);}
      finish();if(i<2)pick('gift');
    }
    eq(run().wins,6);eq(run().cleared,3);eq(state.screen,'ironResult');eq(localStorage.getItem(NIGHT_KEY),null);
    const receipt=localStorage.getItem(META_KEY);ironSettlement();renderIronResult();eq(localStorage.getItem(META_KEY),receipt);
    outcomes.add(nightEnd(run()));titles.add(nightEndingTitle(run()));match(stageEl.innerHTML,new RegExp(lamp));
  }
  eq(outcomes.size,8);eq(titles.size,4);eq(pool(),original);
  console.log('PASS 8 full voyages: 3 dens, distinct markets and lessons, prices, serials, frozen drafts, previous perks, boss choices and endings');

  function duel(choices,n=12,kit=false){
    reset(true);Math.random=()=>.5;state.weather='sunny';Object.assign(P,{age:18,realmId:3,ironTrial:'jue'});
    P.activeSkills=['yanhui','doudao'];P.skills.yanhui=P.skills.doudao=1;
    if(kit){
      for(const slot of GEAR_SLOTS){const item=missingPieces(5).find(it=>it.slot===slot);ok(grantArtifact(item.id));ok(equipItem(item.id));}
      eq(northCount(),6);
    }else{const w=addWeaponInstance('w_wood');ok(equipItem(w.id,w.uid));}
    P.hp=getStats().maxHp;P.mp=getStats().maxMp;
    Object.assign(run(),{choices,step:n,act:4,cleared:n-10,denWins:3,wins:n-7});pick('tower');return battle();
  }
  let b=duel(['evidence','bow','light'],11),e=b.enemies[0];
  eq(e.intent.key,'heavy');executeAction('guard');ok(readNight().data.battle.enemyDue);ok(e.guardInk);
  b=resume();e=b.enemies[0];eq(b.turn,2);ok(e.tower.open);eq(e.intent.key,'stun');eq(enemyForecast(b,getStats()).order.length,0);
  match(bladeReplay(b.bladeRounds),/护名印.*架招.*反攻/);
  const pending=messages(b),hp=P.hp;b=resume();eq(messages(b),pending);act('guard');eq(P.hp,hp);eq(b.enemies[0].stun,0);eq(b.turn,3);
  eq((messages(b).match(/架招护住旧渡簿/g)||[]).length,1);
  b=duel(['purse','ferry','shade'],12,true);e=b.enemies[0];const loadout=JSON.stringify([P.weaponUid,P.artifacts,P.riverChords,P.activeSkills]);
  const cost=strikeProfile(getStats(),e,'yanhui').cost,mp=P.mp;
  ok(!b.lampSpent);eq(e.poise,e.poiseMax);act('yanhui');eq(b.breaks,1);eq(b.starTurn,1);eq(northCount(),6);
  eq(strikeProfile(getStats(),e,'yanhui').cost,cost+6);ok(P.mp>mp-cost);match(bladeReplay(b.bladeRounds),/断名.*剪契刀.*套装追加/);
  b=resume();eq(JSON.stringify([P.weaponUid,P.artifacts,P.riverChords,P.activeSkills]),loadout);ok(b.lampSpent);eq(northCount(),6);
  act('yanhui');eq((messages(b).match(/剪开卖身契/g)||[]).length,1);eq((messages(b).match(/首式减耗/g)||[]).length,1);
  b=duel(['evidence','ferry','light']);e=b.enemies[0];const base=strikeProfile(getStats(),e,'yanhui').mult;
  act('yanhui');ok(e.tower.lit);eq(e.tower.read,'');eq(strikeProfile(getStats(),e,'yanhui').mult,base*1.3);
  b=resume();ok(b.litSpent);act('yanhui');match(bladeReplay(b.bladeRounds),/点灯·借势/);eq(b.enemies[0].tower.read,'yanhui');
  console.log('PASS live guard/interrupt and counter, skill/poise, six-piece pursuit, first-cast discount and single-use light window across combat saves');

  reset(true);run().step=4;run().act=2;startRiver(run());run().choices=['evidence'];ok(!run().vault.market);frozen();
  pick('gear');walk('stage');eq(scene().opts.length,2);eq(scene().title,'灯架');
  b=duel(['evidence','bow','light']);delete b.enemies[0].tower;b=resume();act('yanhui');eq(b.enemies[0].tower.read,'');ok(!b.lampSpent);
  ok(!run().oaths);match(nightLedger(run()),/借弓断索/);ok(!nightLedger(run()).includes('残页 +2'));
  b=duel(['evidence','ferry','shade'],10);b.selectedUid=b.enemies[1].uid;act('guard');
  eq(b.enemies[0].stun,0);eq(b.enemies[1].stun,1);act('attack');match(bladeReplay(b.bladeRounds),/渡簿刀客 · 护名印停招/);
  b=duel(['purse','ferry','shade'],10);b.selectedUid=b.enemies[1].uid;const other=b.enemies[0].poise;
  act('yanhui');eq(b.enemies[0].poise,other);eq(b.breaks,1);ok(b.enemies[1].broken);
  b=duel(['purse','ferry','shade'],11);act('attack');match(bladeReplay(b.bladeRounds),/空铃停招/);
  reset(false);startBattle([cloneEnemy('shadow_ghost',1)],{source:'wild'});act('guard');ok(!battle().lampSpent);ok(!/护名印|剪契刀/.test(messages(battle())));eq(pool(),original);
  console.log('PASS existing v2 market, legacy tower, open combat and public databases remain independent');
});
