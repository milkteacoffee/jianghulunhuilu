// node tests/daylight.cjs [game.html]
'use strict';
require('./game-harness.cjs')(function(){
  for(let day=1;day<=30;day++)for(const weather of Object.keys(WEATHER_DB)){
    for(let h=0;h<12;h++){
      const sun=skyAt(h,weather,day);
      assert(Number.isFinite(sun.dx+sun.dy+sun.alt));
      if(h>=3&&h<=9)assert(!sun.night&&!WEATHER_DB[sun.id].night);
      else assert(sun.night&&sun.sun===0);
    }
    assert(skyAt(4,weather,day).dx<0&&skyAt(8,weather,day).dx>0);
    assert(Math.abs(skyAt(6,weather,day).dx)<1e-5);
  }
  assert(skyAt(8,'sunny',4).watch==='day');assert(skyAt(6,'rain',4).cast<skyAt(6,'sunny',4).cast);
  state.weather='bloodmoon';state.shichen=6;assert.equal(getWeather().id,'sunny');state.shichen=11;assert.equal(getWeather().id,'bloodmoon');
  reset(true);state.weather='moon';state.shichen=6;assert.equal(getWeather().id,'moon');reset(false);
  let checked=0;
  for(const [W,H] of [[1090,412],[360,610],[654,222],[1630,840]]){
    for(const place of Object.values(TOWN_MAPS).concat(Object.values(LOCAL_MAPS))){
      const marks=place.spots,points=walkLayout(marks,W,H).points,graph=walkGraph(points),bends=graph.edges.flatMap(e=>groundPath(e.d,0,0,1,1).map(([x,y])=>({x,y}))),a=fieldPitch(points,W,H,50,bends);
      if(!a)continue;
      for(const p of points.concat(bends)){const q=a.at(p.x,p.y);assert(q.x>0&&q.x<W&&q.y>0&&q.y<H,place.name);}
      for(const e of graph.edges){const d=groundPath(a.path(e.d),0,0,1,1),q=a.at(points[e.a].x,points[e.a].y);assert(Math.hypot(q.x-d[0][0],q.y-d[0][1])<.01);}
      checked++;
    }
  }
  assert(checked>110);
  const land={segments:[[10,140,310,140]],sites:[],walls:[{x:85,y:80,rx:10,ry:16}],river:{axis:0,mid:160,length:200,r:16,wave:0},width:18};
  assert(!roamClear(land,160,62,320,200,15));assert(!roamClear(land,85,80,320,200,15));
  const course=roamCourse(land,{x:42,y:50},{x:250,y:70},320,200,15);assert(course&&course.length>218);
  for(let i=0;i<course.length;i++){const p=course.point(i);if(Math.abs(p.x-160)<15)assert(Math.abs(p.y-140)<11);}
  assert.equal(strollLanding(land,{x:160,y:57},320,200,15),null);
  const lip=strollLanding(land,{x:94,y:80},320,200,15);assert(lip&&roamClear(land,lip.x,lip.y,320,200,15));
  for(const [W,H] of [[1090,405],[365,595],[648,211],[1600,820]])for(const region of REGIONS){
    const nodes=state.nodes.filter(n=>region.ids.includes(n.id)&&!n.hidden),cam=fitMapCamera(nodes),paths=[];
    for(const n of nodes)for(const id of n.links){const other=nodes.find(b=>b.id===id);if(other&&n.id<id)paths.push(chartRoad(n,other));}
    const points=nodes.map(n=>({x:(n.x-cam.x0)*W/cam.w,y:(n.y-cam.y0)*H/cam.h}));
    const bends=paths.flatMap(d=>groundPath(d,cam.x0,cam.y0,W/cam.w,H/cam.h).map(([x,y])=>({x,y})));
    const pitch=fieldPitch(points,W,H,43,bends);
    if(pitch)for(const x of points.concat(bends)){const p=pitch.at(x.x,x.y);assert(p.x>=0&&p.y>=0&&p.x<=W&&p.y<=H);}
    const cv={};groundMap(cv,nodes,paths,cam,W,H,pitch?pitch.size:28,pitch);
    const plan=groundPlan(W,H,'region/'+region.key,region.key,false,cv);
    for(const site of plan.sites)assert(!groundWet(plan,site.x,site.y,plan.size*.55));
  }
  const backup=localStorage.setItem;
  for(const key of ['study','train','work']){
    reset(false);currentSlot=1;state.currentId='n1';state.visited.n1=true;state.shichen=8;state.flags.openingDone=true;assert(keepLife());
    const keep=storage.get(slotKey(1)),energy=state.energy;
    localStorage.setItem=()=>{throw Error('denied')};assert(trailNote(key));localStorage.setItem=backup;
    assert.equal(state.shichen,8);assert.equal(state.energy,energy);assert(!P.fieldStudy);assert.equal(storage.get(slotKey(1)),keep);
    assert.equal(trailNote(key),'');assert(trailNote(key));assert.equal(state.shichen,9);assert.equal(state.energy,energy-1);
    assert(loadGame(1));assert.equal(trailRecord(key).days,0);assert(trailReason(key));
    runLifePlan(key,3);assert.equal(trailRecord(key).days,3);assert.equal(trailRank(trailRecord(key)),1);assert(keepLife());assert(loadGame(1));assert.equal(trailRecord(key).days,3);
    state.shichen=11;assert(trailReason(key));
  }
  reset(true);assert(trailNote('work'));assert(!P.fieldStudy);
  reset(false);state.trialOwner={};assert(trailNote('study'));assert(!P.fieldStudy);
  console.log('PASS daylight 12 watches × 6 skies × 30 days; boards',checked,'; river detour; 3 study paths, reload, refused write and mode isolation');
});
