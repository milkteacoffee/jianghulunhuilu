// In-memory pathfinding and movement contracts. No player storage.
'use strict';
require('./game-harness.cjs')(function(){
  const ok=assert.ok,eq=assert.equal;seed(27);reset(false);
  const sample=[[[1,8],[2,1]],[[3,2]],[[1,1],[3,20]],[]];
  const path=wayStar(0,3,(i,add)=>sample[i].forEach(([j,c])=>add(j,c)),i=>[3,1,2,0][i]);
  eq(path.cost,4);eq(path.ids.join(','),'0,2,1,3');eq(wayStar(3,1,()=>{},()=>0),null);
  state.immortalUnlocked=true;P.realmId=9;state.nodes.forEach(n=>{n.revealed=true;n.hidden=false;});
  let pairs=0;
  for(const origin of state.nodes){
    const same=state.nodes.filter(n=>(n.layer||'mortal')===(origin.layer||'mortal'));
    const price=new Map([[origin.id,0]]);
    for(let pass=0;pass<same.length;pass++){
      let changed=false;
      for(const a of same)if(price.has(a.id))for(const id of a.links){const b=getNode(id);if(!same.includes(b)||!atlasCanPass(b))continue;
        const v=price.get(a.id)+travelDistance(a,b);if(v<(price.get(id)??Infinity)){price.set(id,v);changed=true;}}
      if(!changed)break;
    }
    // 查另一界时角色仍留在原地。按每条边的出发站分别计算旧时长，再只对人间向上折半。
    const speed=10+getStats().spd*1.4;
    for(const end of same){
      const route=atlasJourney(origin,end,false,true,true),name=origin.id+' to '+end.id;
      eq(route?route.dist:Infinity,price.get(end.id)??Infinity,name);pairs++;
      if(!route)continue;
      const expected=route.steps.slice(1).reduce((sum,b,i)=>{
        const a=route.steps[i],old=Math.max(3,Math.min(6,Math.ceil(travelDistance(a,b)/speed)));
        return sum+(a.layer==='immortal'?old:Math.ceil(old/2));
      },0);
      eq(route.time,expected,name);eq(roadQuote(route,false).time,expected,name);
    }
  }
  eq(atlasJourney(getNode('n1'),getNode('n38'),false,true,true),null);
  const gate=getNode('n2');gate.revealed=false;delete state.visited.n2;eq(knownWay(gate),null);gate.revealed=true;
  const oldReq=gate.reqRealm;gate.reqRealm=99;eq(knownWay(gate),null);gate.reqRealm=oldReq;
  const d={currentId:'a',rooms:[{id:'a',x:0,y:0,links:['b'],type:'entrance',visited:true,cleared:true},{id:'b',x:1,y:0,links:['a','c'],type:'elite',visited:true},{id:'c',x:2,y:0,links:['b'],seen:true}]};
  eq(passRoom(d,'c'),null);d.rooms[1].cleared=true;eq(passRoom(d,'c').cost,2);d.rooms[2].seen=false;eq(passRoom(d,'c'),null);
  eq(fordPath({phase:'walk',at:0},6),null);ok(fordPath({phase:'walk',at:0},1));eq(fordPath({phase:'guard',at:0},1),null);
  const land={segments:[],sites:[],walls:[],river:{axis:0,mid:140,length:400,r:13,wave:0},width:15};
  const a={x:90,y:120},b={x:190,y:120};ok(windLanding(land,a,b,480,400,windStep()));P.skills.yanzi=3;P.combat.move='yanzi';ok(windStep().water);eq(windLanding(land,a,b,480,400,windStep()),'');ok(windLanding(land,a,{x:140,y:120},480,400,windStep()));
  land.walls.push({x:170,y:120,rx:8,ry:16});ok(windLanding(land,a,b,480,400,windStep()));
  reset(false);currentSlot=1;uiPrefs.motion=false;state.nodes.forEach(n=>n.revealed=true);state.visited.n1=true;state.flags.openingDone=true;
  P.skills.yanzi=3;P.combat.move='yanzi';
  const dest=getNode('n4'),r=knownWay(dest);ok(r&&r.steps.length>2);const quote=roadQuote(r,true);const before=P.mp;
  maybeTimeEvent=()=>false;arriveAtNode=n=>{state.screen='event';state.event={};};walkProvinces(quote);eq(state.currentId,quote.legs[0].to);eq(P.mp,before-quote.legs[0].mp);eq(state.screen,'event');eq(roadRun,null);
  reset(false);currentSlot=1;uiPrefs.motion=false;state.nodes.forEach(n=>n.revealed=true);state.visited.n1=true;
  maybeTimeEvent=()=>false;arriveAtNode=()=>{};
  P.skills.yanzi=3;P.combat.move='yanzi';
  const itinerary=roadQuote(knownWay(getNode('n4')),true),startMp=P.mp,startTime=state.day*12+state.shichen;
  walkProvinces(itinerary);eq(state.currentId,'n4');eq(startMp-P.mp,itinerary.cost);eq(state.day*12+state.shichen-startTime,itinerary.time);
  ok(itinerary.legs.every(l=>state.visited[l.to]));eq(roadRun,null);ok(loadGame(1));eq(state.currentId,'n4');
  reset(false);currentSlot=1;uiPrefs.motion=false;state.nodes.forEach(n=>n.revealed=true);state.visited.n1=true;P.mp=0;
  P.skills.yanzi=3;P.combat.move='yanzi';
  const poorPlan=roadQuote(knownWay(getNode('n4')),true);walkProvinces(poorPlan);eq(state.currentId,'n1');eq(P.mp,0);
  state.screen='dungeon';d.currentId='a';d.rooms[2].seen=true;state.dungeon=d;state.energy=1;dungeonMove('c');eq(d.currentId,'a');eq(state.energy,1);
  state.energy=3;dungeonMove('c');eq(d.currentId,'c');eq(state.energy,1);ok(d.rooms[2].visited);
  console.log('PASS',pairs,'world pairs, gates, room routes, water and interrupted journey');
});
