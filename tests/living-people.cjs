'use strict';
require('./game-harness.cjs')(function livingPeople(){
  reset(false);uiPrefs.motion=true;combatSettings().reduced=false;
  const eq=assert.deepEqual, different=assert.notDeepEqual;
  const clock=(time,mood='idle',weight=1)=>({time,mood,weight});
  window.Image=class {constructor(){this.complete=true;this.naturalWidth=320;}};
  function brush(){
    const lines=[],stack=[],attrs={globalAlpha:1};
    const c=new Proxy(attrs,{get:(o,k)=>k in o?o[k]:(...args)=>{
      for(const v of args)if(typeof v==='number')assert(Number.isFinite(v),k+' not finite');
      if(k==='save')stack.push({...o});
      if(k==='restore'){assert(stack.length,'brush restore underflow');Object.assign(o,stack.pop());}
      if(k==='drawImage')args[0]=args[0].src;
      lines.push([k,...args]);
      if(k==='createLinearGradient'||k==='createRadialGradient')return {addColorStop:noop};
    }});
    return {c,lines,done(){assert(lines.length);eq(stack.length,0);return lines;}};
  }
  function paint(fn){const b=brush();fn(b.c);return b.done();}
  const paths=ops=>ops.filter(a=>['lineTo','moveTo','quadraticCurveTo','bezierCurveTo','ellipse'].includes(a[0]));
  const picture=(anim,role='player',visual=null,dx=0,dy=1,pace=0)=>paint(c=>
    lensPerson(c,34,75,1,dx,dy,pace,role==='player',role==='player'?0:role,'sunny',false,visual,anim));
  const pupil=ops=>ops.filter(a=>a[0]==='ellipse'&&a[3]===1.19);
  const fight=(time,opts={},kind='player')=>paint(c=>drawPerson(c,kind,62,152,1,1,time,opts));
  P.appearance=faceValues({hair:'long',eyes:'bright',brows:'blade',mark:'scar',mouth:'bud'});
  const before=JSON.stringify([P,state,[...storage]]),rng=Math.random;
  Math.random=()=>assert.fail('painting consumed game RNG');
  const rest=picture(),a=picture(clock(.11)),b=picture(clock(.92));
  eq(rest,picture(clock(1.4,'hurt',0)));eq(a,picture(clock(.11)));
  different(paths(a),paths(b),'layer paths must change, not just global transforms');
  eq(a[1],['translate',34,75]);eq(a[2],['scale',1,1]);
  function feet(ops){return ops.slice(0,ops.findIndex((x,i)=>x[0]==='restore'&&ops.slice(0,i).some(a=>a[0]==='restore'))+1);}
  assert(feet(a).length>50);eq(feet(a),feet(b));
  const gait={phase:1.8,weight:.84};
  eq(feet(picture(clock(1,'move'),'player',null,1,0,gait)),feet(picture(clock(2,'move'),'player',null,1,0,gait)));
  eq(pupil(a).length,2);eq(pupil(picture(clock(.11),'player',null,1,0)).length,1);
  eq(pupil(picture(clock(.11),'player',null,0,-1)).length,0);
  let shut=0;
  for(let f=0;f<110;f++)if(!pupil(picture(clock(f/20))).length)shut++;
  assert(shut>=1&&shut<12,'brief periodic blink');
  const moods=['idle','move','hurt','attack','tired'];
  for(const role of ['player','guard','porter','elder',2]){
    const poses=moods.map(m=>JSON.stringify(paths(picture(clock(.44,m),role))));
    eq(new Set(poses).size,5,role+' expression and cloth');
  }
  for(const id of [...Object.keys(NPCS_DEF),'river:n1','drum:watch','drum:porter']){
    const v=characterAppearance('person',id),src=lineArt(id).src;
    const person=t=>picture(clock(t),'friend',v,-1,1);
    const first=person(.15),later=person(.67);
    assert(first.some(x=>x[0]==='drawImage'&&x[1]===src),id+' original identity');
    const strips=ops=>ops.filter(x=>x[0]==='transform');
    eq(strips(first)[0],strips(later)[0],id+' anchored shoes');different(strips(first),strips(later),id+' breathing');
    different(paths(first),paths(picture(clock(.15,'hurt'),'friend',v,-1,1)),id+' face');
  }
  for(const kind of ['player','bandit']){
    const idle=fight(.3,{},kind);different(paths(idle),paths(fight(1,{},kind)));
    const signatures=[{},{attack:true},{hitFlash:.24},{hpRatio:.12}].map(opts=>JSON.stringify(paths(fight(.3,opts,kind))));
    eq(new Set(signatures).size,4,kind+' combat context');
  }
  uiPrefs.motion=false;
  eq(rest,picture(clock(3,'hurt')));
  for(const kind of ['player','bandit'])eq(fight(1,{},kind),fight(3,{attack:true,hitFlash:.16},kind));
  uiPrefs.motion=true;Math.random=rng;
  eq(JSON.stringify([P,state,[...storage]]),before,'render must not mutate save or state');

  // Verify production frame passes current HP, unscaled time and actual attack/hit windows.
  startBattle([cloneEnemy('bandit',1)],{source:'wild'});const battle=state.battle,e=battle.enemies[0];
  frameDuel(battle,960,420);drawBattleBg=drawBattleAtmosphere=noop;
  const oldDraw=drawPerson,events=[];
  drawPerson=(ctx,kind,x,y,r,dir,time,opts)=>events.push([kind,time,opts]);
  P.hp=1;e.hp=1;e.strike=.2;e.hitFlash=.12;P.animAttack=.18;
  paint(c=>drawBattleFrame(c,battle,2.75));drawPerson=oldDraw;
  const player=events.find(a=>a[0]==='player'&&a[1]===2.75),foe=events.find(a=>a[0]===e.art);
  assert(player[2].hpRatio<.3&&player[2].attack);assert(foe[2].hpRatio<.3&&foe[2].attack&&foe[2].hitFlash>0);
  battle.allies=[state.npcs.su];battle.aidMotion={su:[-150,150]};
  const aid=paint(c=>drawMarchParty(c,battle,.25));battle.aidMotion=null;
  different(paths(aid),paths(paint(c=>drawMarchParty(c,battle,.25))));
  combatSettings().reduced=true;
  for(const kind of ['player','bandit'])eq(fight(.1,{},kind),fight(2,{attack:true,hitFlash:.2},kind));
  eq(paint(c=>drawMarchParty(c,battle,.1)),paint(c=>drawMarchParty(c,battle,3)));

  // A hidden tab has no frame callback. Reopening starts one loop, and manual turns work even when still.
  reset(false);let active=false,start,frames=[];
  const out=brush(),cv={isConnected:true,width:432,height:600,clientWidth:152,getContext:()=>out.c,
    closest:()=>({classList:{contains:()=>active}}),setPointerCapture:noop};
  modalRoot.querySelector=s=>s==='#dressHero'?cv:{addEventListener:(type,fn)=>{start=fn;}};
  requestAnimationFrame=fn=>frames.push(fn);
  bindDress();eq(frames.length,0);active=true;start();start();eq(frames.length,1);
  const read=()=>{const copy=out.done().slice();out.lines.length=0;return copy;};
  const front=read();frames.shift()(700);different(paths(front),paths(read()));
  const turn=()=>cv.onkeydown({key:'ArrowRight',preventDefault:noop,stopPropagation:noop});
  turn();const quarter=read();different(paths(front),paths(quarter));
  const pointer={isPrimary:true,button:0,clientX:5,pointerId:7};
  cv.onpointerdown(pointer);cv.onpointermove({...pointer,clientX:32});cv.onpointerup(pointer);
  eq(pupil(read()).length,1);active=false;frames.shift()(850);eq(frames.length,0);
  active=true;start();uiPrefs.motion=false;frames.shift()(900);eq(frames.length,0);read();turn();read();
  uiPrefs.motion=true;start();cv.isConnected=false;frames.shift()(1000);eq(frames.length,0);
  console.log('PASS living people: independent brushes, expressions, original portraits, feet, combat, still mode and wardrobe lifecycle');
});
