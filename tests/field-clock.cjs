'use strict';
// Same actual path on both clocks. All rolls, slots and characters stay in the test VM.
require('./game-harness.cjs')(function(){
  seed(31);reset(false);currentSlot=1;state.flags.openingDone=true;state.currentId='n31';state.visited.n31=true;revealAround('n31');settleGround();
  const eq=assert.equal,near=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
  const m=tileWorld(riverSeat(townCurrentSpots(),'n31'),inkSceneryKey(),true,false);
  const target=m.points.find(x=>x.name==='长安书院').foot,road=tilePath(m,m.start,target);
  assert(road&&road.points.length>2&&road.length>1120);
  let bridge=false;
  for(let d=0;d<road.length;d+=8){
    const p=road.point(d),k=tileKey(m,p);eq(m.solid[k],0);if(['bridge','plank'].includes(m.floor[k]))bridge=true;
  }
  assert(bridge,'cross the river at a bridge');
  for(let i=1;i<road.points.length;i++){
    const a=road.points[i-1],b=road.points[i];eq(Math.abs(a.x-b.x),Math.abs(a.y-b.y)*2);
  }
  const clock=()=>state.day*12+state.shichen+roadFraction()/1120;
  function journey(layer,pace,parts){
    state.layer=layer;P.walkFraction=235;const start=clock();
    for(let j=0;j<parts;j++)roadAccrue(road.length/parts,pace);
    return clock()-start;
  }
  const plain=fieldPace('walk','sunny',0);eq(plain.speed,156);
  const human=journey('mortal',plain,1);near(human,road.length/2240);
  P.realmId=7;assert(learnSkill('yanzi'));P.mp=getStats().maxMp;
  const trained=fieldPace('walk','sunny',0),tempo=trained.speed/plain.speed;
  assert(tempo>1&&trained.rate<plain.rate,'速度加快脚程并减少路耗');near(trained.rate*tempo,1);
  for(const [mode,rank] of [['walk',0],['walk',3],['wind',3],['sword',3]]){
    for(const sky of ['sunny','fog','rain','snow']){
      const pace=fieldPace(mode,sky,rank),here=journey('mortal',pace,61);
      near(here,journey('mortal',pace,1));near(2*here,journey('immortal',pace,29));
      near(here,road.length*pace.rate/2240);assert.deepEqual(fieldPace(mode,sky,rank),pace);
      if(mode==='walk'&&!rank){const weather={sunny:1,fog:1.07,rain:1.14,snow:1.22}[sky];near(here,human*weather/tempo);near(pace.speed,trained.speed/weather);}
    }
  }
  const brisk=journey('mortal',fieldPace('walk','sunny',3),13),leap=journey('mortal',fieldPace('wind','sunny',3),13),fly=journey('mortal',fieldPace('sword','sunny',3),13);
  assert(human>brisk&&brisk>leap&&leap>fly);
  state.currentId='n37';state.immortalUnlocked=true;state.layer='mortal';getNode('n38').hidden=false;
  state.shichen=11;P.walkFraction=700;const day=state.day,mp=P.mp;
  eq(roadAccrue(400,plain),0);eq(roadFraction(),900);const before=clock();
  switchMapLayer('immortal','n38');eq(state.currentId,'n38');eq(clock(),before);eq(P.mp,mp);
  eq(roadAccrue(300,plain),1);eq(roadFraction(),80);eq(state.day,day+1);eq(state.shichen,0);
  switchMapLayer('mortal','n37');eq(state.currentId,'n37');eq(roadFraction(),80);eq(P.mp,mp);
  const prior=clock();spendTime(2);near(clock(),prior+2);
  const undo=tileSnapshot(),saved=clock(),age=P.age;P.mp-=9;roadAccrue(26880,plain);near(clock(),saved+12);undo();near(clock(),saved);eq(P.mp,mp);eq(P.age,age);
  state.screen='interior';roadAccrue(640,{speed:206,rate:.35});eq(roadFraction(),192);
  for(const k of ['trialOwner','battle']){state[k]={};eq(roadAccrue(5000,plain),0);eq(roadFraction(),192);state[k]=null;}
  P.spire={};eq(roadAccrue(5000,plain),0);eq(roadFraction(),192);delete P.spire;
  state.screen='dungeon';eq(roadAccrue(5000,plain),0);eq(roadFraction(),192);
  for(const id of ['n1','n38']){
    state.layer=id==='n1'?'mortal':'immortal';state.currentId=id;state.screen='map';state.visited[id]=true;revealAround(id);settleGround();
    const a=getNode(id),b=getNode(a.links[0]);b.hidden=false;b.revealed=true;state.visited[b.id]=true;
    const foot=boundaryPlan(b),horse=boundaryPlan(b,'horse'),wind=boundaryPlan(b,'wind'),sword=boundaryPlan(b,'sword');
    assert(foot&&horse&&wind&&sword);eq(horse.time,Math.ceil(foot.time/2));eq(horse.legs[0].gold,Math.max(5,Math.ceil(foot.dist*.42)));
    assert(wind.time<foot.time&&sword.time<=wind.time);eq(sword.time,1);eq(boundaryPlan(b,'wander').time,foot.time);
    assert(pathGuide({tab:'atlas',node:b.id}).text.includes('（'+foot.time+' 时辰）'));
    eq(roadFraction(),192);
  }
  reset(true);P.walkFraction=700;eq(roadAccrue(road.length,plain),0);eq(roadFraction(),700);
  console.log('PASS real tile bridge, two clocks, 16 pace/weather combinations, gate, rollback and all fares');
});
