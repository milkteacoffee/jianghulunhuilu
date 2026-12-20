// node tests/lens.cjs [game.html]
'use strict';
require('./game-harness.cjs')(function(){
  for(const pair of [[1090,480],[390,620],[667,205]]){
    const [w,h]=pair,px=w*.37,py=h*.62;
    const normal=lensFrame(w,h,1,0,0),z=lensZoom(normal,w,h,2.25,px,py);
    assert(Math.abs(px*z.z+z.x-px)<1e-7&&Math.abs(py*z.z+z.y-py)<1e-7);
    const reset=lensZoom(z,w,h,.1,px,py);assert(reset.z===1&&!reset.x&&!reset.y);
    for(const val of [-200,1,1.35,3,100]){const a=lensFrame(w,h,val,1e6,-1e6);assert(a.z>=1&&a.z<=3.6&&a.x===0&&Math.abs(a.y-h*(1-a.z))<1e-5);}
  }
  const road={getTotalLength:()=>120,getPointAtLength:t=>t<=60?{x:60-t,y:0}:{x:0,y:t-60}};
  for(const [at,sign,want] of [[17,1,'west'],[67,1,'south'],[10,-1,'east'],[119,-1,'north']]){
    const p=lensRoad(road,at,sign);assert.equal(lensDirection(p.dx,p.dy),want);
  }
  const m={paths:[road],index:1,graph:{edges:[{a:0,b:1}],from:()=>[[0],[]]},points:[{x:60,y:0},{x:0,y:60}]};
  const route=lensPath(m,0);assert.equal(route.length,120);assert.equal(route.point(0).y,60);assert.equal(route.point(120).x,60);
  assert.equal(lensDirection(route.point(25).dx,route.point(25).dy),'north');
  let depth=0,calls=0;const no=()=>{},ctx=new Proxy({save(){depth++},restore(){assert(depth>0);depth--},canvas:{},measureText(){return {width:8}},createRadialGradient(){return {addColorStop:no}},createLinearGradient(){return {addColorStop:no}}},{get(o,k){if(k in o)return o[k];return (...args)=>{calls++;for(const a of args)if(typeof a==='number')assert(Number.isFinite(a));};}});
  const before=JSON.stringify([state,P]),old=Math.random;Math.random=()=>{throw Error('visuals consumed gameplay randomness')};
  for(const [w,h] of [[1100,475],[355,604],[640,188]])for(const def of Object.values(INTERIOR_DEFS)){
    const pts=lensRoomLayout(def.spots,walkLayout(def.spots,w,h).points,w,h).map((p,i)=>Object.assign({},def.spots[i],{x:p.x,y:p.y}));
    if(def.theme==='inn'){
      const door=pts.find(p=>p.act==='exit'),stairs=pts.find(p=>p.act==='room');
      assert(door.y-stairs.y>h*.3);assert(door.y<=h-44);
      for(let i=0;i<pts.length;i++)for(const q of pts.slice(i+1))assert(Math.abs(pts[i].x-q.x)>55||Math.abs(pts[i].y-q.y)>64);
    }
    for(const light of ['day','night']){interiorModel(ctx,w,h,def.theme,pts,light,'rain');assert.equal(depth,0);}
  }
  for(const weather of Object.keys(WEATHER_DB))for(const town of [true,false]){inkValley(ctx,860,420,'luoxia',weather,'day',town,'town/n1',{});assert.equal(depth,0);}
  Math.random=old;assert.equal(before,JSON.stringify([state,P]));assert(calls>2000);
  console.log('PASS camera limits, cursor anchor, reversed bends, room views, terrain, motion isolation');
});
