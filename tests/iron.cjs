'use strict';
// Isolated VM: real night scenes, pickups, saves and fight entry. Resolve defeated foes at the victory boundary.
require('./game-harness.cjs')(function ironRoutes(){
  const {ok,equal:eq,match,deepEqual:deep}=assert;
  const run=()=>state.ironRun, scene=()=>nightScene(run()), opts=()=>scene().opts;
  function pick(key){
    const i=typeof key==='number'?key:opts().findIndex(o=>o[3]===key);
    ok(i>=0&&opts()[i],scene().title+' missing '+key);const o=opts()[i];
    ok(nightCanPay(o[5]?.cost),o[1]+' '+o[2]);nightPick(i,run().serial,-1);return o;
  }
  function walk(kind){
    const v=run().vault;eq(v.phase,'walk');const n=v.types.indexOf(kind);ok(riverReach(v).includes(n),kind);
    pick(opts().findIndex(o=>o[4]===n));eq(v.phase,kind);
  }
  function enter(act=0,n=90){
    reset(true);seed(n);run().step=0;pick(0);
    if(act){run().step=act*3+1;run().act=act+1;startRiver(run());}
    renderNight();match(stageEl.innerHTML,/data-icon="equip_/);pick('gear');
  }
  function win(source){
    const b=state.battle;ok(b);eq(b.source,source);eq(b.canFlee,false);
    b.enemies.forEach(e=>{e.hp=0;e.alive=false;});nightVictory(b);eq(state.screen,'night');ok(!run().busy);
  }
  function reload(){
    const screen=state.screen,previous=screen==='night'?JSON.stringify(scene()):state.battle.source;
    ok(keepNight());ok(nightRecord().data);state.screen='start';resumeNight();eq(state.screen,screen);
    eq(screen==='night'?JSON.stringify(scene()):state.battle.source,previous);
  }
  function reject(i){
    const before=JSON.stringify([P,run()]);ok(!nightCanPay(opts()[i][5].cost));match(nightCard(opts()[i],i),/ disabled/);
    nightPick(i,run().serial);eq(JSON.stringify([P,run()]),before);ok(!state.battle);
  }
  enter();walk('wreck');let fee=opts()[0][5].cost.hp;P.hp=fee;reject(0);P.hp=fee+1;
  const chest=run().vault.sunken.slice(),serial=run().serial;pick('dive');eq(P.hp,1);
  nightPick(0,serial);eq(run().vault.phase,'chest');eq(P.hp,1);reload();eq(P.hp,1);
  deep(opts().map(o=>o[4]),chest);ok(opts().every(o=>EQUIP_BY_ID[o[4]].rank==='精'));
  pick('gear');walk('altar');const extra=run().vault.extra;eq(opts().length,4);P.pages=0;reject(3);
  P.pages=1;pick(3);eq(riverRank(extra),1);eq(P.pages,0);walk('raft');pick('supply');ok(P.hp>1);
  console.log('PASS locked cost, nonlethal dive, frozen chest, stale click, paid inscription and safe rest');

  for(let a=0;a<3;a++)for(const kind of RIVER_ROUTES[a].rooms.slice(0,2)){
    enter(a);const v=run().vault;match(riverBoard(v),/data-room="1"/);
    const snapshot=JSON.stringify(scene()),random=Math.random;Math.random=()=>{throw Error('route redrew RNG');};
    eq(JSON.stringify(scene()),snapshot);riverBoard(v);Math.random=random;walk(kind);reload();
    ok(opts().some(o=>!o[5]?.cost));const idx=opts().findIndex(o=>o[5]?.cost&&o[3]!=='dive');
    if(idx>=0){const k=Object.keys(opts()[idx][5].cost)[0],amount=opts()[idx][5].cost[k];nightStockOf(k)[k]=amount-1;reject(idx);nightStockOf(k)[k]=amount;
      const chosen=pick(idx);eq(nightStockOf(k)[k],0);if(chosen[3]==='skill')ok(P.skills[chosen[4]]);else eq(P.bag.bigPotion,1);
    }else{const o=pick(kind==='wreck'?1:0);if(o[3]==='skill')ok(P.skills[o[4]]);else ok(P.ore>=2);}
    walk('altar');renderNight();match(stageEl.innerHTML,/data-icon="sigil_/);pick(0);
    walk(RIVER_ROUTES[a].rooms[2]);pick(0);walk('boss');ok(!opts().some(o=>o[3]==='bond'));
    pick('fight');eq(state.battle.enemies.length,1);win('night');eq(P.artifacts.length,1);eq(run().seals,0);
  }
  console.log('PASS six first forks, three themed havens, priced lessons and crafting, safe-path artifact');

  for(const route of ['fight','risk','bond']){
    enter();walk('bridge');renderNight();match(stageEl.innerHTML,/data-icon="skill_/);pick(0);walk('altar');pick(0);
    walk('guard');pick('challenge');win('riverGuard');reload();pick('gear');eq(P.artifacts.length,1);walk('boss');
    if(route==='bond'){P.pages=0;reject(2);P.pages=1;}
    const potion=P.bag.potion;pick(route);eq(state.battle.enemies.length,route==='risk'?2:1);
    if(route==='bond'){eq(P.pages,0);eq(P.bag.potion,potion-1);reload();ok(run().vault.bond);eq(P.bag.potion,potion-1);}
    win(route==='risk'?'nightRisk':'night');eq(P.artifacts.length,route==='bond'?2:1);eq(run().seals,route==='risk'?1:0);
    eq(run().guards,1);eq(run().wins,1);eq(run().vault.phase,'clear');reload();
  }
  enter();const old=run().vault;delete old.route;old.types=['chest','manual','well','altar','guard','shrine','boss'];
  walk('manual');pick('skill');walk('altar');pick(0);walk('guard');pick('challenge');win('riverGuard');pick('gear');walk('boss');reload();
  pick('risk');win('nightRisk');eq(P.artifacts.length,2);
  console.log('PASS guard prepayment, mutually exclusive seal/contract, combat resume without repayment, legacy double reward');

  for(let i=0;i<3;i++)for(let draw=0;draw<5;draw++){
    reset(true);seed(42+i);run().step=2+3*i;run().act=i+1;run().stops[i]=draw;
    const random=Math.random;Math.random=()=>{throw Error('stop redraw RNG');};const snap=JSON.stringify(scene());eq(JSON.stringify(scene()),snap);Math.random=random;reload();
    if(i===0){const expected=pick('study')[4];eq(run().draft.opts[0][4].id,expected);reload();pick(0);ok(ironHas(expected));}
    if(i===1){P.gold=0;P.insight=0;reject(0);reject(1);pick('supply');ok(P.gold>0);}
    if(i===2){P.pages=2;P.ore=4;const stat=draw%2?'def':'atk',before=P[stat];pick('temper');eq(P[stat]-before,draw%2?1:2);}
    eq(run().step,3+3*i);eq(run().choices.length,0);
  }
  console.log('PASS 15 stop draws, guaranteed insight, resource checks, no pollution of story choices');

  // Twelve nights with no prep or resource injection; leave the final encounter running.
  reset(true);seed(6);run().step=0;pick(0);
  for(let a=0;a<3;a++){
    eq(run().step,a*3+1);pick('gear');walk(RIVER_ROUTES[a].rooms[1]);pick(0);walk('altar');pick(0);
    walk(RIVER_ROUTES[a].rooms[2]);pick(0);walk('boss');pick('fight');win('night');pick(0);pick('gift');
    eq(run().step,a*3+2);pick('supply');eq(run().step,a*3+3);pick(0);
  }
  deep(run().choices,['evidence','ferry','light']);eq(run().denWins,3);eq(run().wins,3);
  for(let floor=1;floor<=3;floor++){
    eq(run().step,floor+9);pick('tower');if(floor<3){win('night');pick('gift');}
  }
  eq(run().step,12);eq(run().cleared,2);eq(state.battle.nightStep,12);eq(state.battle.enemies[0].name,'白衣渡主');
  console.log('PASS twelve-night progression, three story flags, all three dens and untouched final encounter');
});
