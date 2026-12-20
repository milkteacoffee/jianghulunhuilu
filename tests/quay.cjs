// Walk the actual original river market, using in-memory saves only.
'use strict';
require('./game-harness.cjs')(function(){
  seed(92);reset(false);state.town={id:'n1',sub:null};state.currentId='n1';state.screen='town';
  const spots=riverSeat(TOWN_MAPS.n1.spots,'n1'),pts=streetPlan(spots,true,'town/n1').points;
  const land=districtLand({roomSites:pts,street:true},'town/n1',true),crossed=new Set();let paths=0;
  for(const a of pts)for(const b of pts){
    if(a===b)continue;
    const path=roamCourse(land,a.foot,b.foot,1728,920,23);assert(path,a.id+' to '+b.id);paths++;
    for(let t=0;t<=path.length;t+=2){
      const p=path.point(t);assert(districtClear(land,p.x,p.y));
      const y=quayDeck(land,p.x,p.y,false);assert(Math.abs(quayDeck(land,p.x,y,true)-p.y)<.001);
      if(p.x>882&&p.x<891){assert(Math.abs(p.y-355)<26||Math.abs(p.y-695)<26);crossed.add(p.y<500?'stone':'wood');}
    }
    for(let k=1;k<path.points.length;k++){const p=path.points[k],q=path.points[k-1];assert(p.x===q.x||p.y===q.y);}
  }
  assert.equal(crossed.size,2);assert(!districtClear(land,860,530));assert.equal(quayDeck(land,903,355,false),335);
  assert.equal(quayDeck({key:'town/n24'},903,355,false),355);
  for(const p of pts)assert(!p.gate||p.id==='gate');
  console.log('PASS',paths,'door-to-door routes, both bridges, river rejection, projected click round trips');
});
