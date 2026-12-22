// node tests/boundary.cjs [game.html]. All slots and characters live in memory.
'use strict';
require('./game-harness.cjs')(function(){
  seed(27);reset(false);state.flags.openingDone=true;state.visited.n1=true;revealAround('n1');settleGround();
  const eq=assert.equal,ok=assert.ok;
  eq(state.town.id,'n1');eq(groundScreen(),'town');eq(inkSceneryKey(),'town/n1');
  const next=getNode('n2');ok(boundaryPlan(next));eq(boundaryPlan(getNode('n4')),null);
  getNode('n4').revealed=true;eq(boundaryPlan(getNode('n4')),null,'not adjacent');
  next.revealed=false;eq(boundaryPlan(next),null);next.revealed=true;
  next.reqRealm=99;eq(boundaryPlan(next),null);delete next.reqRealm;
  P.mp=0;eq(boundaryPlan(next,'wind'),null);ok(boundaryPlan(next));eq(boundaryPlan(next,'horse'),null);
  modalRoot.classList.contains=k=>k==='show';modalRoot.querySelector=k=>k==='.modal.atlas'?{}:null;
  state.immortalUnlocked=true;const before=JSON.stringify([P,state]);switchMapLayer('immortal');
  const plan=boundaryPlan(next);onNodeClick(next);startFarTravel(next,knownWay(next));walkProvinces(plan);wanderOpenWorld();enterDungeon('sword');
  eq(JSON.stringify([P,state]),before);modalRoot.classList.contains=()=>false;
  let dens=0,links=0;
  for(const n of state.nodes){n.revealed=true;n.hidden=false;state.visited[n.id]=true;}
  for(const n of state.nodes){
    state.currentId=n.id;state.layer=n.layer||'mortal';state.screen='map';settleGround();
    const t=TOWN_MAPS[n.id],d=t||LOCAL_MAPS[n.id];ok(d,n.id);eq(groundScreen(),t?'town':'local');
    eq(inkSceneryKey(),groundScreen()+'/'+n.id);eq(d.spots.filter(s=>['gate','leave'].includes(s.act)).length,1);
    if(n.dungeon){dens++;ok(d.spots.some(s=>s.act==='enter'));}
    for(const id of n.links){const b=getNode(id),q=boundaryPlan(b);if(!atlasCanPass(b)){eq(q,null);continue;}
      ok(q,n.id+' to '+id);eq(q.legs.length,1);eq(q.legs[0].to,id);eq(q.time,travelSlots(travelDistance(n,b),n));eq(q.time,roadQuote({steps:[n,b]},false).time);links++;}
    if(n.id==='n37')eq(boundaryPlan(getNode('n38'),'gate').layer,'immortal');
    if(n.id==='n38')eq(boundaryPlan(getNode('n37'),'gate').layer,'mortal');
  }
  eq(dens,14);eq(state.nodes.length,50);reset(true);eq(boundaryReady(),false);eq(boundaryPlan(getNode('n2')),null);
  console.log('PASS 50 locations,',dens,'gates,',links,'open edges, fog, costs, atlas guard and night isolation');
});

// Opt in with BOUNDARY_UI=1, open the displayed loopback URL, inspect window.boundaryResult.
// In-memory slots, real page handlers, no test API in the released HTML.
if(process.env.BOUNDARY_UI==='1'){
  const fs=require('node:fs'),http=require('node:http'),file=process.argv[2]||require('node:path').join(__dirname,'..','江湖轮回录·玄机卷.html');
  const server=http.createServer((req,res)=>{
    if(req.url!=='/?trial=1'){res.writeHead(404);return res.end();}
    const source=fs.readFileSync(__filename,'utf8'),cases=source.slice(source.lastIndexOf('async function browserCases('));
    const html=fs.readFileSync(file,'utf8').replace('<script>',`<script>
      const memory=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v)),removeItem:k=>memory.delete(k)}});
      window.addEventListener('error',e=>{document.title='FAIL '+e.message+' '+e.lineno});
    `).replace('migrateLegacySave();',()=>`${cases}
      window.addEventListener('load',async()=>{const r=window.boundaryResult=await browserCases();document.title=r.error?'FAIL '+r.error.split(String.fromCharCode(10))[0]:'PASS '+r.length;});
      migrateLegacySave();`);
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(html);
  });
  server.listen(58643,'127.0.0.1',()=>console.log('http://127.0.0.1:58643/?trial=1'));
  setTimeout(()=>server.close(),1200000).unref();
}
async function browserCases(){
  const results=[];
  const check=(v,n)=>{if(!v)throw Error(n);results.push(n);};
  const click=s=>{const b=document.querySelector(s);if(!b||b.disabled)throw Error('missing '+s);b.click();};
  const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const wait=async (fn,ms=9000)=>{const limit=performance.now()+ms;while(!fn()){if(performance.now()>limit)throw Error('timeout '+fn);await next();}};
  const stance=()=>{const a=$('.lens-hero');return [a.style.left,a.style.top,$('#walkBoard').style.transform,fieldLens.snapshot()];};
  const pose=()=>JSON.stringify([state.screen,state.currentId,state.layer,state.day,state.shichen,P.walkFraction,P.mp,P.gold,state.energy,stance()]);
  const local=id=>check(state.currentId===id&&$('#walkBoard')&&$('#inkGround')._land.tile&&$('.lens-hero')&&!$('#mapField')&&!$('#inkWalker')&&$('#mapGoalBtn')&&$('#sceneActions').children.length===1&&!$('#btnQuest,#lifeAgenda,#spireGate,#codexBtn,#townBack,#localBack')&&$('#fieldEyes').hidden,'local '+id);
  const affairs=id=>{click('#prefOpen');check($('.field-affairs')&&$('#lifeAgenda')&&$('#spireGate')&&$('#codexBtn')&&$('#manageLife')&&$('#returnTitle'),'field actions '+state.currentId);click(id);};
  const key=key=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  const go=name=>{const b=Array.from(modalRoot.querySelectorAll('[data-exit]')).find(b=>b.textContent.startsWith(name));if(!b||b.disabled)throw Error('exit '+name);b.click();};
  const finish=()=>{for(let i=0;state.screen==='event'&&i<12;i++)click(state.event.result?'#evContinue':'#stage [data-i="0"]');};
  const random=Math.random;
  try{
    check(lifeTrial,'isolated');uiPrefs.motion=false;let seed=71;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);startNewGameWithTalent(TALENTS[0],1,'open');finish();await next();await next();local('n1');
    check($('[data-t="gate"]').getBoundingClientRect().width>10,'physical gate');
    click('.place-seal');check(!$('#fieldEyes').hidden&&$('.cell-coordinate').textContent.includes(shichenName()),'camera tools');
    key('Escape');check($('#fieldEyes').hidden&&!modalRoot.firstElementChild,'close camera');
    key('g');check(!!$('.codex-modal'),'codex shortcut');closeModal();
    key('Escape');check(!!$('.boundary-list'),'exit shortcut');closeModal();
    affairs('#codexBtn');check(!!$('.codex-modal'),'settings codex');closeModal();
    affairs('#lifeAgenda');check(!!$('.life-modal'),'agenda');closeModal();
    affairs('#trailTown');check(!!$('.field-study'),'town study');closeModal();
    affairs('#spireGate');check(!!$('#spireStart'),'spire');closeModal();
    affairs('#returnTitle');click('#rtNo');if(modalRoot.firstElementChild)closeModal();check(!$('#app').inert&&state.screen==='map','cancel saving exit');
    click('#prefOpen');const stale=$('#townExplore'),energy=state.energy;closeModal();stale.click();check(state.energy===energy,'detached action');
    click('#mapGoalBtn');check(!!$('.wb-sheet'),'task book');closeModal();
    const stableVisit=()=>{click('[data-t="stable_service"]');check(state.screen==='interior'&&$('#inkGround')._land.site==='stable','stable');click('[data-i="use"]');check(!!$('.boundary-list'),'horse routes');closeModal();click('[data-i="exit"]');};
    stableVisit();
    fieldLens.action('in');const saved=pose(),stable=JSON.stringify(stance().slice(0,2)),board=$('#walkBoard');click('#atlasBtn');await next();
    check(!!$('#atChart .here')&&$('#app').inert&&$('#atScroll').clientHeight>50,'atlas viewport');
    click('#atMore');check($('#atScroll').scrollWidth>$('#atScroll').clientWidth,'zoom');
    click('#atChart [data-spot="n2"]');check($('#atDetail').textContent.includes('官道荒野')&&!$('#atGo')&&!$('#atGoFar')&&!$('#travelGo'),'route only');
    click('#atTrack');check(wbBook().pathPoint==='n2','track');click('#atChart .mist');check($('#atDetail').textContent.includes('雾中'),'fog');
    click('#atHome');click('#atFocus');click('#atExit');await next();check(pose()===saved&&board===$('#walkBoard'),'same pose camera time mp');
    click('[data-t="gate"]');check(!$('.boundary-list').textContent.includes('迷雾竹林'),'adjacent');const gate=pose();closeModal();check(pose()===gate,'cancel at gate');
    stableVisit();const street=$('#walkBoard');
    check(street!==board&&JSON.stringify(stance().slice(0,2))===stable,'return to stable doorstep');
    uiPrefs.motion=true;affairs('#townBack');go('官道荒野');check(street.classList.contains('lens-walking')&&state.currentId==='n1','walk before change');
    click('#atlasBtn');const mid=pose();await next();click('#atExit');await next();check(mid===pose()&&!street.classList.contains('lens-walking'),'cancel walk');
    uiPrefs.motion=false;affairs('#townBack');const start=state.day*12+state.shichen,plan=boundaryPlan(getNode('n2'));Math.random=()=>.57;go('官道荒野');finish();local('n2');
    check(state.day*12+state.shichen===start+plan.time,'one edge');check(keepLife()&&loadGame(1),'resume');local('n2');
    click('[data-ls="leave"]');go('剑冢遗地');finish();local('n5');Math.random=random;affairs('#btnEnter');check(state.screen==='interior','doorway');click('[data-i="use"]');check(state.screen==='dungeon'&&!$('.field-affairs'),'entry');leaveDungeon();click('[data-i="exit"]');local('n5');
    Math.random=()=>.57;affairs('#localBack');go('官道荒野');finish();local('n2');Math.random=random;
    startBattle([cloneEnemy('bandit',1)],{source:'map',canFlee:true});state.battle.enemies[0].hp=0;markEnemyDefeated(state.battle.enemies[0]);check(checkBattleEnd(state.battle),'battle cleared');await wait(()=>state.screen==='reward');click('#rewardNext');finish();local('n2');
    const lane=Object.keys(TOWN_MAPS).find(k=>TOWN_MAPS[k].spots.some(s=>s.scene&&!s.hidden));state.currentId=lane;revealAround(lane);render();
    const sp=TOWN_MAPS[lane].spots.find(s=>s.scene&&!s.hidden);click('[data-t="'+sp.id+'"]');check(state.screen==='town'&&state.town.sub===sp.scene,'lane');click('#townBack');finish();local(lane);
    state.currentId='n1';render();click('[data-t="inn"]');check(state.screen==='interior','room');click('#interiorBack');local('n1');
    state.currentId='n37';revealAround('n37');unlockImmortalLayer();finish();local('n38');const sky=pose();click('#atlasBtn');click('[data-land="mortal"]');click('#atExit');check(pose()===sky,'layer');
    affairs('#townBack');go('云海仙门');finish();local('n37');affairs('#localBack');go('蓬莱坊');finish();local('n38');
    state.currentId='n1';state.layer='mortal';render();check(keepLife(),'checkpoint');stableVisit();
    const field=$('#inkGround')._land,trip=tilePath(field,field.points.find(p=>p.id==='stable_service').foot,field.start);
    const duration=strideTime(trip.length,fieldPace('walk',getWeather().id,windStep().rank).speed);
    uiPrefs.motion=true;affairs('#townBack');go('官道荒野');check($('#walkBoard').classList.contains('lens-walking'),'leaving stable');
    const stamp=slotStamp(1);localStorage.setItem(slotKey(1),'other tab');await wait(()=>!$('#walkBoard').classList.contains('lens-walking'),duration+3000);check(state.currentId==='n1'&&slotStamp(1)==='other tab','conflict stops crossing');
    localStorage.setItem(slotKey(1),stamp);check(loadGame(1),'reload');local('n1');return results;
  }catch(e){return {results,error:e.stack};}finally{Math.random=random;}
}
