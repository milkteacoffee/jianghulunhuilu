'use strict';
// Local walking and cross-region travel have distinct clocks. All rolls, slots and characters stay in the test VM.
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
  const clock=()=>state.day*12+state.shichen;
  const plain=fieldPace('walk','sunny',0);eq(plain.speed,156);
  P.realmId=7;assert(learnSkill('yanzi'));P.mp=getStats().maxMp;
  const trained=fieldPace('walk','sunny',0);assert(trained.speed>plain.speed);
  // A long round trip still has a physical duration and step animation, but is not a journey.
  state.shichen=11;P.walkFraction=1119;const before=clock(),age=P.age;
  for(const [mode,rank] of [['walk',0],['walk',3],['wind',3],['sword',3]]){
    for(const sky of ['sunny','fog','rain','snow']){
      const pace=fieldPace(mode,sky,rank),duration=strideTime(road.length,pace.speed);
      assert(duration>0&&Number.isFinite(duration));
      if(mode==='walk'&&!rank)near(pace.speed,trained.speed/{sunny:1,fog:1.07,rain:1.14,snow:1.22}[sky]);
      for(let j=0;j<=60;j++){
        const d=road.length*strideProgress(j/60,duration);walkMotion(d,road.length,pace);trailStop(m,road.point(d));
      }
      eq(clock(),before);eq(P.age,age);eq(P.walkFraction,1119);
    }
  }
  state.currentId='n37';state.immortalUnlocked=true;state.layer='mortal';getNode('n38').hidden=false;
  const mp=P.mp;switchMapLayer('immortal','n38');eq(state.currentId,'n38');eq(clock(),before);eq(P.mp,mp);
  switchMapLayer('mortal','n37');eq(state.currentId,'n37');eq(clock(),before);eq(P.mp,mp);
  spendTime(2);near(clock(),before+2);eq(state.shichen,1);
  const undo=tileSnapshot(),saved=clock(),savedAge=P.age;P.mp-=9;passTime(12);near(clock(),saved+12);undo();near(clock(),saved);eq(P.mp,mp);eq(P.age,savedAge);
  for(const id of ['n1','n38']){
    state.layer=id==='n1'?'mortal':'immortal';state.currentId=id;state.screen='map';state.visited[id]=true;revealAround(id);settleGround();
    const a=getNode(id),b=getNode(a.links[0]);b.hidden=false;b.revealed=true;state.visited[b.id]=true;
    const foot=boundaryPlan(b),horse=boundaryPlan(b,'horse'),wind=boundaryPlan(b,'wind'),sword=boundaryPlan(b,'sword');
    assert(foot&&horse&&wind&&sword);eq(horse.time,Math.ceil(foot.time/2));eq(horse.legs[0].gold,Math.max(5,Math.ceil(foot.dist*.42)));
    assert(wind.time<foot.time&&sword.time<=wind.time);eq(sword.time,1);eq(boundaryPlan(b,'wander').time,foot.time);
    assert(pathGuide({tab:'atlas',node:b.id}).text.includes('（'+foot.time+' 时辰）'));
    eq(P.walkFraction,1119);
  }
  reset(true);eq(boundaryPlan(getNode('n2')),null);
  console.log('PASS real tile bridge, two clocks, 16 pace/weather combinations, gate, rollback and all fares');
});
