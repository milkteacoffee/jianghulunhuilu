'use strict';
require('./game-harness.cjs')(function(){
 seed(14);reset(false);state.currentId='n1';state.flags.openingDone=true;state.visited.n1=true;revealAround('n1');settleGround();watchSlot(1,slotStamp(1));state.shichen=5;state.weather='sunny';
 const spots=riverSeat(TOWN_MAPS.n1.spots,'n1'),points=quayPlan(spots).points,land=ridgeGround(quayLand({roomSites:points}));const at=id=>ridgeFoot(land,points.find(p=>p.id===id));const from=at('gate'),to=at('smith'),route=districtPath(land,from,to);
 assert.equal(windStep().rank,0);assert(!boundaryPlan(getNode('n2'),'wind'));assert(routeAir(land,from,to,'wind',false).reason);assert.equal(P.walkFraction,undefined);
 const plain=fieldPace('walk','sunny',0);assert.equal(plain.speed,156);assert(plain.speed<fieldPace('walk','sunny',2).speed);assert(plain.speed>fieldPace('walk','rain',0).speed);
 assert(learnSkill('yanzi'));assert(windStep().rank);assert(boundaryPlan(getNode('n2'),'wind'));assert(!routeAir(land,from,to,'wind',false).reason);P.realmId=7;
 // 旧卷已有六刻。读入旧余数不会进位；只有明确消耗一时辰的行动才跨日。
 const day=state.day;state.shichen=11;P.walkFraction=840;
 assert(keepLife());assert(loadGame(1));settleGround();assert.equal(P.walkFraction,840);assert.equal(state.shichen,11);
 passTime(1);assert.equal(state.day,day+1);assert.equal(state.shichen,0);
 assert(keepLife());assert(loadGame(1));settleGround();assert.equal(P.walkFraction,840);assert.equal(state.day,day+1);assert.equal(state.shichen,0);
 const sites=fieldCaches(land);console.log('searchable',sites.map(x=>[x.kind,fieldCellLabel(x)]));assert(sites.length>=3);const p=sites.find(v=>v.kind===0)||sites[0],prior=JSON.stringify([P.gold,P.ore,P.bag]);trailStop(land,p);assert(searchFoot(land,p));const loot=JSON.stringify([P.gold,P.ore,P.bag]);assert.notEqual(loot,prior);assert(searchFoot(land,p).includes('已经搜过'));assert.equal(loot,JSON.stringify([P.gold,P.ore,P.bag]));assert(loadGame(1));settleGround();assert(searchFoot(land,p).includes('已经搜过'));assert.equal(loot,JSON.stringify([P.gold,P.ore,P.bag]));
 const marker=fieldDiamond(p);assert.deepEqual(fieldDiamond(marker),marker);for(const [w,h] of [[1140,495],[390,650],[667,184],[320,415],[1640,900]])for(const z of [.001,.8,1.6,4]){const v=terrainFrame(land.w,land.h,w,h,z,-1e5,1e6);assert(v.x<=.01&&v.y<=.01&&v.x+land.w*v.z>=w-.01&&v.y+land.h*v.z>=h-.01);}
 reset(true);assert.equal(searchFoot(land,p),'');console.log('PASS pacing, rollover, search once across reload, grid, viewport, night');
});