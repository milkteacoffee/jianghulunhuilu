'use strict';
require('./game-harness.cjs')(function(){
  seed(42);reset(false);state.currentId='n1';state.visited.n1=true;state.flags.openingDone=true;revealAround('n1');settleGround();
  const pts=quayPlan(riverSeat(TOWN_MAPS.n1.spots,'n1')).points,m=ridgeGround(quayLand({roomSites:pts}));
  const target=id=>ridgeFoot(m,pts.find(p=>p.id===id)),a=target('gate'),b=target('smith');
  assert(QUAY.roots.length>65);let nearInn=0;
  for(const [x,y,r] of QUAY.roots){
    const root={x:x+RIDGE.x,y:y+RIDGE.y};assert.equal(m.solid[districtCell(m,root.x,root.y)],1,'trunk '+x+','+y);
    assert(groveHit(m,root.x,root.y-r),'missing crown');
    if(x>610&&x<920&&y<325){nearInn++;assert(!districtPath(m,a,root));assert(routeAir(m,a,root,'wind',false).reason);}
  }
  assert(nearInn>=3);
  assert(routeAir(m,a,b,'wind',false).reason);assert(!boundaryPlan(getNode('n2'),'wind'));
  P.skills.yanzi=3;P.combat.move='yanzi';
  const w=routeAir(m,a,b,'wind',false);assert(w.leaps>1&&w.cost>0&&w.duration<strideTime(w.route.length,410));
  for(let i=0;i<=100;i++){const pos=airMotion(w,i/100);assert(districtClear(m,pos.x,pos.y),'leap across obstacle');}
  const peak=m.lookouts[0];assert(routeAir(m,a,peak,'sword',false).reason);assert(!boundaryPlan(getNode('n2'),'sword'));
  P.realmId=7;P.mp=210;const sword=routeAir(m,a,peak,'sword',false);assert(sword.sword&&sword.cost>0);assert(airMotion(sword,.5).lift>90);
  assert(wayDistance(airMotion(sword,0),a)<.01&&wayDistance(airMotion(sword,1),peak)<.01);assert(airMotion(sword,1).lift<.01);
  assert(routeAir(m,a,{x:860+RIDGE.x,y:530+RIDGE.y},'sword',false).reason);
  for(const p of m.grottoes){assert(districtPath(m,a,p),p.name);assert(!routeAir(m,a,p,'sword',false).reason,p.name);}
  assert(m.peaks.length>=2&&m.grottoes.length===2);const dest=getNode('n2');const plan=boundaryPlan(dest,'sword');assert(plan&&plan.time===1&&plan.cost===9);
  assert.equal(boundaryPlan(dest).time,2);assert.equal(boundaryPlan(dest,'wind').time,1);
  P.mp=plan.cost-1;assert(!boundaryPlan(dest,'sword'));P.mp=plan.cost;assert(boundaryPlan(dest,'sword'));dest.revealed=false;assert(!boundaryPlan(dest,'sword'));
  // 身法极高时长途轻功也不应抹平御剑优势。调低基础身法以覆盖人间最长一档。
  P.skills.yanzi=5;P.spd=1;P.mp=210;state.immortalUnlocked=true;
  for(const [from,to] of [['n2','n7'],['n38','n39'],['n38','n45']]){
    state.currentId=from;state.layer=getNode(from).layer||'mortal';state.visited[from]=true;settleGround();
    const n=getNode(to);n.revealed=true;n.hidden=false;
    const foot=boundaryPlan(n),wind=boundaryPlan(n,'wind'),blade=boundaryPlan(n,'sword');
    assert(foot.time>=3&&wind.time<foot.time&&wind.time>blade.time,from+' to '+to);
    assert.equal(blade.time,1);assert.equal(blade.cost,8+Math.ceil(foot.dist*12/850));assert.equal(wind.cost,3);
  }
  reset(true);P.realmId=9;assert(!canRideSword());console.log('PASS trees',QUAY.roots.length,'near inn',nearInn,'wind leaps',w.leaps,'peaks',m.peaks.length,'grottoes',m.grottoes.length,'flight + travel gates');
});