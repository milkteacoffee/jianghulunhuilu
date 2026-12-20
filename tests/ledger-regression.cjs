// Run from project root: node tests/ledger-regression.cjs [game.html]
// New VM per tab / refresh. Only the in-memory Storage object is shared.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const file=process.argv[2]||require('node:path').join(__dirname,'..','江湖轮回录·玄机卷.html');
const html=fs.readFileSync(file,'utf8').replace(/\r/g,'');
const code=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const cut=code.lastIndexOf('migrateLegacySave();');
assert(cut>0,'game startup marker');
const game=new vm.Script(code.slice(0,cut)+`
  function press(key,value){
    const parent=key==='temper'||key==='smelt'?modalRoot:stageEl;
    const el=value==null?$('#'+key):Array.from(parent.querySelectorAll('[data-'+key+']')).find(x=>x.dataset[key]===String(value));
    if(!el||!el.onclick)throw Error('Missing action: '+key+' '+value);
    el.onclick({detail:1});
  }
  window.run=source=>eval(source);
  initGame();
})();`,{filename:file});
const eq=assert.equal;
function memory(){
  const data=new Map();
  let block;
  function check(op,k){if(block===op+':'+k)throw Error('injected '+op);}
  return {
    deny(op,k){block=op+':'+k;},allow(){block=null;},
    getItem(k){check('read',k);return data.get(k)??null;},
    setItem(k,v){check('write',k);data.set(k,String(v));check('afterWrite',k);},
    removeItem(k){check('remove',k);data.delete(k);check('afterRemove',k);}
  };
}

function tab(localStorage){
  // Inlined minimal DOM/canvas adapter; timers never run or access the host.
  function makeEl() {
    const store = {};
    return {
      innerHTML: '', textContent: '', className: '', id: '', disabled: false,
      style: new Proxy({}, { get: (_, k) => k === 'setProperty' ? () => {} : '', set: () => true }),
      classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } },
      appendChild(){}, removeChild(){}, insertBefore(){}, remove(){},
      addEventListener(){}, removeEventListener(){},
      setAttribute(k,v){ store[k]=v; }, getAttribute(k){ return store[k] === undefined ? null : store[k]; },
      querySelector(){ return makeEl(); }, querySelectorAll(){ return []; },
      getBoundingClientRect(){ return { width: 960, height: 420, left: 0, top: 0 }; },
      getContext(){ return ctx; }, focus(){}, blur(){}, click(){},
      offsetHeight: 0, offsetWidth: 0, clientWidth: 960, clientHeight: 420,
      width: 960, height: 420, dataset: {}, children: [], firstChild: null
    };
  }
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k === 'canvas') return { width: 960, height: 420 };
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop(){} });
      if (k === 'getImageData') return () => ({ data: [] });
      return () => undefined;
    },
    set() { return true; }
  });
  const document = {
    querySelector(){ return makeEl(); }, querySelectorAll(){ return []; },
    getElementById(){ return makeEl(); }, createElement(){ return makeEl(); },
    addEventListener(){}, removeEventListener(){},
    body: makeEl(), documentElement: makeEl(), head: makeEl(), scripts: [], readyState: 'complete'
  };
  const sandbox = {
    console, document, localStorage, navigator: { userAgent: 'node' },
    performance: { now: () => Date.now() },
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
    setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    ResizeObserver: class { observe(){} disconnect(){} },
    Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Error, isNaN, parseInt, parseFloat,
    alert: () => {}, confirm: () => true, prompt: () => null,
    Image: class {}, Audio: class {},
    location: { href: 'http://127.0.0.1/', search: '', hash: '' },
    addEventListener(){}, removeEventListener(){},
    getComputedStyle(){ return { getPropertyValue(){ return ''; } }; }
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  const nodes=new Map();
  function node(){
    const n=makeEl(),classes=new Set();n.isConnected=true;let html='',children=[];
    n.classList={contains:k=>classes.has(k),add:(...ks)=>ks.forEach(k=>classes.add(k)),remove:(...ks)=>ks.forEach(k=>classes.delete(k)),toggle:(k,v)=>v?classes.add(k):classes.delete(k)};
    n.removeAttribute=()=>{};n.querySelector=q=>n.selector==='#walkBoard'&&q==='svg'?makeEl():null;n.contains=c=>children.includes(c);
    n.querySelectorAll=q=>children.filter(c=>q.split(',').some(s=>s==='[data-'+c.key+']'));
    Object.defineProperty(n,'innerHTML',{get:()=>html,set(v){
      html=v;children.forEach(c=>c.isConnected=false);children=[];
      if(!['#modalRoot','#stage'].includes(n.selector))return;
      n.firstElementChild=v?node():null;
      if(v)n.firstElementChild.matches=q=>q.split(',').some(s=>v.split('>')[0].includes(s.slice(1)));
      for(const match of v.matchAll(/\bid="([\w-]+)"/g))nodes.delete('#'+match[1]);
      for(const [,k,x] of v.matchAll(/data-(temper|smelt|trial|prep|nd|boon)="([\w-]+)"/g)){
        const c=node();c.key=k;c.dataset[k]=x;c.setAttribute('data-'+k,x);children.push(c);
      }
    }});
    return n;
  }
  function by(k){if(!nodes.has(k))nodes.set(k,Object.assign(node(),{selector:k}));return nodes.get(k);}
  document.querySelector=by;document.getElementById=k=>by('#'+k);
  sandbox.location.search='?trial=1';sandbox.innerHeight=720;sandbox.innerWidth=1280;
  sandbox.Math=Object.create(Math);sandbox.Math.random=()=>.45;
  game.runInNewContext(sandbox,{timeout:8000});
  const run=sandbox.run;
  assert(run('lifeTrial'));
  return run;
}

const seed=memory(),boot=tab(seed);
const [N,M,...slots]=boot('[NIGHT_KEY,META_KEY,slotKey(1),slotKey(2),slotKey(3)]');
for(let i=1;i<=3;i++)assert(boot(`initGame();P.givenName='试卷${i}';state.screen='map';state.flags.openingDone=true;currentSlot=${i};saveGame(${i})`));
const originals=slots.map(k=>seed.getItem(k));
function fixture(){
  const db=memory();slots.forEach((k,i)=>db.setItem(k,originals[i]));
  db.setItem(M,JSON.stringify({openWins:2,other:71,samsara:{marks:25,lives:0,boons:[]}}));
  const account=()=>JSON.parse(db.getItem(M));
  function intact(){assert.deepEqual(slots.map(k=>db.getItem(k)),originals);eq(account().other,71);eq(account().openWins,2);}
  return {db,run:tab(db),account,intact};
}
const prep=`press('quickNight');press('trial','you');press('prep','hp')`;
const start=`press('prepStart')`;
const play=prep+';'+start;
const end={
  win:`Object.assign(state.ironRun,{cleared:3,denWins:3,wins:6,step:12,turns:24,seals:1});P.totalKills=10;ironSettlement()`,
  death:`state.day=6;P.totalKills=4;P.hp=0;defeat()`,
  retire:`endIronLife()`
};
const gain={win:7,death:3,retire:0};
for(const how of Object.keys(end)){
  for(const fault of ['pending','credit','cleanup','read','post-write','post-remove']){
    const {db,run,account,intact}=fixture();run(play);
    eq(run('state.screen'),'night');const old=db.getItem(N),prior=db.getItem(M);
    const faults={pending:['write',N],credit:['write',M],cleanup:['remove',N],read:['read',M],'post-write':['afterWrite',M],'post-remove':['afterRemove',N]};
    db.deny(...faults[fault]);run(end[how]);db.allow();
    const okScreen=how==='win'?'ironResult':'samsara';
    if(fault==='pending'){
      eq(db.getItem(N),old);eq(db.getItem(M),prior);assert(tab(db)('readNight()'));
      run(`press('nightRetry')`);
    }else if(['credit','read','cleanup'].includes(fault)){
      if(fault==='cleanup')eq(account().samsara.lives,1);else eq(db.getItem(M),prior);
      assert(db.getItem(N));eq(run('readNight()'),null);eq(run('state.screen'),'nightPending');
      assert(!run('keepNight()'));const retry=run(`$('#nightRetry').onclick`);
      const fresh=tab(db);fresh(`press('nightResume')`);eq(fresh('state.screen'),okScreen);
      const committed=db.getItem(M);retry();retry();eq(db.getItem(M),committed);
      if(fault==='cleanup'&&how==='win')assert(fresh('state.ironResult.gain')===7);
    }else eq(run('state.screen'),okScreen);
    eq(db.getItem(N),null);eq(account().samsara.lives,1);eq(account().samsara.marks,23+gain[how]);
    eq(account()[how==='win'?'ironWins':'ironDeaths'],1);intact();
  }
}
console.log('PASS R01: 3 endings x 6 failures; refresh, retry, duplicate tabs, slots unchanged');
for(const fault of ['night','account','after','read','cancel','stale']){
  const {db,run,account,intact}=fixture();run(prep);const go=run(`$('#prepStart').onclick`);
  const faults={night:['write',N],account:['write',M],read:['read',M],after:['afterWrite',M],cancel:['write',M],stale:['write',M]};
  db.deny(...faults[fault]);go();db.allow();
  if(fault!=='after'){
    eq(run('state.screen'),'start');eq(run('startStep'),'prepare');eq(run('newGameBuys.join()'),'hp');
    eq(account().samsara.marks,25);eq(run('readNight()'),null);
    if(fault==='night'||fault==='read'){eq(db.getItem(N),null);go();go();}
    else{
      const fresh=tab(db);fresh(`press('nightResume')`);eq(fresh('newGameBuys.join()'),'hp');
      if(fault==='cancel'){
        fresh(`press('prepClear')`);eq(account().samsara.marks,25);eq(db.getItem(N),null);go();eq(db.getItem(N),null);intact();continue;
      }
      const held=JSON.parse(db.getItem(N));fresh(start);eq(fresh('P.talent'),held.hero.talent);
      const after=db.getItem(N);if(fault==='stale')run(`press('prepClear')`);else go();eq(db.getItem(N),after);
    }
  }else go();
  eq(account().samsara.marks,23);const resumed=tab(db);resumed(`press('nightResume')`);
  eq(resumed('state.screen'),'night');eq(resumed('P.maxHp'),155);intact();
}
console.log('PASS R02: debit once 25 -> 23; cancel 25, frozen choices and stale pages');

{
  const {db,run}=fixture();assert(run('loadGame(1)'));assert(run('P.realmId=2;keepLife()'));
  for(const [action,before,after] of [['kitAim',2,0],['kitFollow',0,2]]){
    run('setLedger(0)');const old=db.getItem(slots[0]);db.deny('write',slots[0]);run(`press('${action}')`);db.allow();
    eq(run('huntTier()'),before);eq(db.getItem(slots[0]),old);assert.match(run('toastEl.textContent'),/未能留卷/);
    run(`press('${action}')`);eq(run('huntTier()'),after);
    eq(tab(db)('loadGame(1);huntTier()'),after);
  }
  run('setLedger(0)');const other=tab(db);assert(other('loadGame(1);P.gold++;keepLife()'));
  const snapshot=db.getItem(slots[0]);run(`press('kitAim')`);eq(db.getItem(slots[0]),snapshot);eq(run('huntTier()'),2);
}
console.log('PASS R03: lock/follow refused, rollback, retry and reload, changed slot');
const gearView=`JSON.stringify([P.gold,P.ore,P.weaponUid,P.weaponPlus,P.armory.map(g=>[g.uid,g.id,g.plus])])`;
for(const iron of [false,true]){
  const {db,run,intact}=fixture(),key=iron?N:slots[0],save=iron?'keepNight()':'keepLife()';
  run(iron?play:'loadGame(1)');
  assert(run(`P.gold=100;P.ore=5;addWeaponInstance('w_wood');equipItem('w_wood',1);addWeaponInstance('w_wood');addWeaponInstance('w_wood');${save}`));
  const persisted=()=>{const d=JSON.parse(db.getItem(key)),p=d.hero||d.P;return JSON.stringify([p.gold,p.ore,p.weaponUid,p.weaponPlus,p.armory.map(g=>[g.uid,g.id,g.plus])]);};
  const select=(action,id)=>run(`openSmith(0);press('${action}',${id});$('#sealAccept').onclick`);
  const cancel=select('temper',1),base=run(gearView);run(`press('sealCancel')`);cancel();eq(run(gearView),base);
  for(const [action,id] of [['temper',1],['temper',3],['smelt',3]]){
    const before=run(gearView),raw=db.getItem(key),accept=select(action,id);
    const delta=JSON.parse(run(`JSON.stringify(${action==='smelt'?`[gearPrice(EQUIP_BY_ID.w_wood),smithOre(EQUIP_BY_ID.w_wood,1)]`:`[-smithQuote(findBlade(${id})).gold,-smithQuote(findBlade(${id})).ore]`})`));
    db.deny('write',key);accept();db.allow();eq(run(gearView),before);eq(db.getItem(key),raw);
    assert.match(run(`$('#sealError').textContent`),/未成/);assert(!run(`$('#sealAccept').disabled`));
    accept({detail:2});eq(run(gearView),before);accept();accept();
    const expected=JSON.parse(before);expected[0]+=delta[0];expected[1]+=delta[1];
    if(id===1)expected[3]++;else if(action==='temper')expected[4][1][2]++;else expected[4].pop();
    eq(run(gearView),JSON.stringify(expected));eq(persisted(),run(gearView));
    if(id===1)eq(expected[0],iron?92:86);
  }
  const roundtrip=tab(db);roundtrip(iron?'resumeNight()':'loadGame(1)');eq(roundtrip(gearView),run(gearView));
  for(const field of ['gold','ore']){
    const noFunds=select('temper',2);run(`P.${field}=0`);const before=run(gearView),raw=db.getItem(key);noFunds();
    eq(run(gearView),before);eq(db.getItem(key),raw);run(`P.${field}=100`);
  }
  if(iron)intact();
}
console.log('PASS R04: both modes, held/spare temper + smelt, UIDs, cancellation, refused writes, retry, insufficient funds and reload');

// Two pages can hold the same pending receipt; only its owner may remove it.
for(const failure of ['write','remove']){
  const {db,run,account,intact}=fixture();run(play);db.deny(failure,failure==='write'?M:N);run(end.win);
  const old=run(`$('#nightRetry').onclick`);db.allow();const next=tab(db);next(`press('nightResume');press('nightAgain');press('prepStart')`);
  eq(next('state.screen'),'night');const now=db.getItem(N),meta=db.getItem(M);old();old();run('ironSettlement();keepOnLeave()');
  eq(db.getItem(N),now);eq(db.getItem(M),meta);eq(account().ironWins,1);intact();
}
{
  const {db,run,account,intact}=fixture(),stale=tab(db);stale(prep);run(play);run(end.retire);
  const paid=db.getItem(M);stale(start);eq(db.getItem(N),null);eq(db.getItem(M),paid);eq(account().samsara.marks,23);intact();
}
{
  const {db,run,account,intact}=fixture();run(play);const legacy=JSON.parse(db.getItem(N));delete legacy.run.ledgerId;
  db.setItem(N,JSON.stringify(legacy));db.setItem(M,JSON.stringify({other:71,openWins:2,samsara:{marks:23}}));
  const loaded=tab(db);loaded('resumeNight()');eq(loaded('state.screen'),'night');assert(loaded('readNight()'));
  const snapshot=db.getItem(N);run(end.win);eq(db.getItem(N),snapshot);eq(account().ironWins,undefined);
  loaded(end.death);eq(account().ironDeaths,1);eq(account().samsara.marks,26);intact();
}
{
  const {db,run,account,intact}=fixture();run(play);run(end.death);const old=db.getItem(M);
  db.deny('write',M);run(`press('samsaraReroll')`);eq(db.getItem(M),old);eq(run('state.samsara.total'),26);
  db.allow();const rr=run(`$('#samsaraReroll').onclick`);rr();rr();eq(account().samsara.marks,24);intact();
}
for(const iron of [true,false]){
  const {db,run}=fixture();run(iron?play:'loadGame(1)');
  run(`P.gold=100;P.ore=5;addWeaponInstance('w_wood');${iron?'keepNight()':'keepLife()'};openSmith(0);press('temper',1)`);
  const key=iron?N:slots[0],old=db.getItem(key),before=run(gearView);
  run(`window.orig=temperBlade;temperBlade=function(){P.gold-=99;P.ore--;P.armory[0].plus++;throw Error('injected')};press('sealAccept');temperBlade=window.orig`);
  eq(run(gearView),before);eq(db.getItem(key),old);
  db.deny('afterWrite',key);run(`press('sealAccept')`);db.allow();eq(run('P.armory[0].plus'),1);eq(run('P.gold'),iron?92:86);
}
console.log('PASS: stale pages after cleanup/new run, legacy v1, reroll and operation exceptions');
// Interrupted after charging: refuse the normal v1 rewrite, then refresh the paid preparation.
{
  const {db,run,account,intact}=fixture();const write=db.setItem.bind(db);
  db.setItem=(k,v)=>{if(k===N&&JSON.parse(v).v===1)throw Error('interrupted');write(k,v);};
  run(play);eq(account().samsara.marks,23);const paid=db.getItem(N);assert(paid);
  db.setItem=write;const fresh=tab(db);fresh(`press('nightResume')`);
  eq(fresh('state.screen'),'night');eq(fresh('P.maxHp'),155);eq(account().samsara.marks,23);intact();
}
for(const iron of [true,false]){
  const {db,run}=fixture();run(iron?play:'loadGame(1)');
  run(`P.gold=100;P.ore=5;addWeaponInstance('w_wood');${iron?'keepNight()':'keepLife()'};openSmith(0);press('smelt',1)`);
  const key=iron?N:slots[0],before=run(gearView),other=tab(db);
  other(iron?'resumeNight();P.gold++;keepNight()':'loadGame(1);P.gold++;keepLife()');
  const stamp=db.getItem(key);run(`press('sealAccept');press('sealAccept')`);
  eq(db.getItem(key),stamp);eq(run(gearView),before);assert(!run(`$('#sealError').hidden`));
}
console.log('PASS: interrupted first autosave after charge and stale smelt in both modes');

// R25: normal UI, real VM reset, then one simulated terminal state.
{
  const {db,run,account,intact}=fixture();run(play);const scene=run('JSON.stringify(nightScene(state.ironRun))');
  run(`press('nightPrefs');press('nightExit');press('nightKeep')`);eq(run('state.screen'),'start');
  const fresh=tab(db);fresh(`press('nightResume')`);eq(fresh('state.screen'),'night');
  eq(fresh('JSON.stringify(nightScene(state.ironRun))'),scene);eq(account().samsara.marks,23);
  fresh(end.win);fresh('ironSettlement()');eq(account().samsara.marks,30);eq(account().ironWins,1);eq(account().samsara.lives,1);
  eq(account().samsara.roadBest.you,fresh('state.ironResult.score'));eq(db.getItem(N),null);intact();
}
console.log('PASS R25: trial, prep, save & exit, fresh VM resume, single win and three intact life slots');

{
  const {db,run}=fixture();assert(run('loadGame(1)'));
  const press=key=>run(`press('${key}')`);
  function scene(sc){eq(run('state.screen'),sc);assert(!run(`/<button/.test(footerEl.innerHTML)`));assert(run(`footerEl.innerHTML.includes('place-verse')`))}
  scene('map');assert(!run(`/留卷<|归卷<|>全屏</.test(topbarEl.innerHTML)`));assert(run(`groundScreen()==='town'&&state.town.id===state.currentId&&stageEl.innerHTML.includes('walkBoard')&&!stageEl.innerHTML.includes('mapField')`));run('renderTopbar()');assert(run(`$('#sceneActions').innerHTML.includes('mapGoalBtn')&&!$('#sceneActions').innerHTML.includes('townBack')`));press('prefOpen');assert(run(`['townBack','trailTown','lifeAgenda','spireGate','codexBtn','townExplore','btnRest'].every(k=>modalRoot.innerHTML.includes(k))`));press('townBack');scene('map');assert(run(`modalRoot.innerHTML.includes('data-exit')&&state.currentId==='n1'`));run('closeModal()');press('prefOpen');press('manageLife');assert(run(`modalRoot.innerHTML.includes('江湖留卷')`));run('closeModal()');press('prefOpen');press('returnTitle');press('rtNo');scene('map');
  press('prefOpen');press('returnTitle');run('P.gold++');db.deny('write',slots[0]);press('rtYes');scene('map');db.allow();press('rtYes');eq(run('state.screen'),'start');assert(run('loadGame(1)'));scene('map');
  let count=run(`state.nodes.map(n=>{state.currentId=n.id;var u=sceneInscription();if(!u.name||!u.desc||!riverVerses[n.id])throw Error(n.id);return n.id;}).length`);eq(count,50);
  run(`state.screen='town';for(var k in TOWN_MAPS){state.currentId=k;state.town={id:k};for(var sp of TOWN_MAPS[k].spots){if(sp.scene){state.town.sub=sp.scene;if(!laneVerses[sp.scene.name]||sceneInscription().name!==sp.scene.name)throw Error(sp.scene.name);state.town.sub=null;}if(INTERIOR_DEFS[sp.type]){state.screen='interior';state.place={town:k,spot:sp.id};if(!roomVerses[sp.type]||!sceneInscription().verse)throw Error(sp.type);state.screen='town';}}}`);
  run(`state.screen='local';for(var k in LOCAL_MAPS){state.localNode=k;if(sceneInscription().name!==LOCAL_MAPS[k].name)throw Error(k)};state.currentId='n2';revealAround('n2');state.localNode='n2';render()`);scene('map');assert(run(`groundScreen()==='local'&&stageEl.innerHTML.includes('walkBoard')&&!state.town`));press('prefOpen');assert(run(`modalRoot.innerHTML.includes('localBack')&&modalRoot.innerHTML.includes('trailLocal')&&!modalRoot.innerHTML.includes('townExplore')`));press('localBack');scene('map');assert(run(`modalRoot.innerHTML.includes('data-exit')&&state.currentId==='n2'`));run('closeModal()');
  run(`state.screen='dungeon';state.currentId='n7';state.dungeon={key:'temple',rooms:[{id:'one',type:'rest',seen:true,visited:true,links:[]}],currentId:'one'};P.hp=1;renderTopbar();renderFooter()`);scene('dungeon');press('dRestRoom');assert(run('P.hp>1&&state.dungeon.rooms[0].cleared'));assert(!run(`$('#sceneActions').innerHTML.includes('dRestRoom')`));
  console.log('PASS scene navigation, settings save failure, return, 50 locations, lanes, interiors, wild paths, dungeon rest');
}

// Tower checkpoints stay with the owner; a failed write must keep the player on the landing.
{
  const {db,run}=fixture();assert(run('loadGame(1)'));
  run(`enterSpire()`);eq(run('state.screen'),'spire');
  const press=key=>run(`press('${key}')`);
  press('spirePrefs');assert(!run(`modalRoot.innerHTML.includes('manageLife')`));
  // A refused write must differ from the existing checkpoint even within the same millisecond.
  const previous=db.getItem(slots[0]),pending=run('P.spire.hp-=1');
  db.deny('write',slots[0]);press('spirePause');eq(run('state.screen'),'spire');eq(db.getItem(slots[0]),previous);
  assert(run(`state.spireUnsaved&&modalRoot.innerHTML.includes('qlRetry')`));
  db.allow();press('qlRetry');eq(run('state.screen'),'spire');
  press('spirePrefs');press('spirePause');eq(run('state.screen'),'start');
  assert(run('loadGame(1)'));eq(run('state.screen'),'spire');eq(run('P.spire.hp'),pending);
  console.log('PASS tower settings: refused checkpoint, retry, leave and resume');
}
