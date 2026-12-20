// Isolated gate and world regressions. No real browser profile or save keys.
require('./game-harness.cjs')(function(){
  const eq=assert.equal,ok=assert.ok;
  function front(){state=newState();P=newPlayer();startStep='save';state.screen='start';renderStart();}
  reset(false);front();
  const fresh=node('#quickNight').onclick;
  ok(fresh);eq(duetNight(null).label,'拔剑入夜');eq(storage.size,0);
  storage.set(NIGHT_KEY,'broken');fresh.call(node('#quickNight'),{detail:1});
  eq(startStep,'save');eq(storage.get(NIGHT_KEY),'broken');eq(duetNight(nightRecord()).label,'核对暂存');
  node('#nightResume').onclick({detail:1});eq(storage.get(NIGHT_KEY),'broken');
  eq(duetNight({blocked:true}).label,'重试读取');eq(duetNight({ending:true,paid:true}).label,'重试清理');eq(duetNight({unpaid:true}).label,'恢复备装');
  reset(true);ok(keepNight());const stamp=storage.get(NIGHT_KEY);front();const stale=node('#nightResume').onclick;
  storage.set(NIGHT_KEY,'updated');stale.call(node('#nightResume'),{detail:1});eq(state.screen,'start');eq(storage.get(NIGHT_KEY),'updated');
  storage.set(NIGHT_KEY,stamp);front();eq(duetNight(nightRecord()).label,'继续渡灯');
  const before=JSON.stringify([P,state,[...storage]]),random=Math.random;Math.random=()=>{throw Error('visual RNG')};
  let depth=0,poly=0;const grad={addColorStop:noop};const ctx=new Proxy({save(){depth++},restore(){depth--;ok(depth>=0)},createLinearGradient:()=>grad,createRadialGradient:()=>grad},{get:(o,k)=>k in o?o[k]:(...args)=>{poly++;for(const x of args)if(typeof x==='number')ok(Number.isFinite(x),String(k));}});
  for(const [w,h] of [[2000,1101],[1180,690],[667,375],[390,844],[320,568]]){
    const b=orbitBounds(w,h);ok(b.r>0&&b.length>0);ok(b.x-1.88*b.r>0&&b.x+1.88*b.r<w);ok(b.by-b.length*.51>0&&b.by+b.length*.56<h);
    for(const quiet of [true,false]){bladeFrame(ctx,b,1,quiet);bladeFrame(ctx,b,1.25,quiet);eq(depth,0);}
  }
  for(const sky of Object.keys(WEATHER_DB))for(const hour of [3,6,8,11]){
    const sun=skyAt(hour,sky,4);weatherPass(ctx,670,310,1.57,sky,sun,false);eq(depth,0);
    for(const [dx,dy] of [[1,0],[-1,0],[1,-1],[-1,1],[0,1],[0,-1]])lensPerson(ctx,44,80,1,dx,dy,1.27,true,0,sky,sun.night);
  }
  const footsteps=[];for(let i=0;i<100;i++)footTrace(footsteps,{x:i*15,y:70},2,0,i*.02);
  eq(footsteps.length,36);footWake(ctx,footsteps,2.1,'snow');ok(footsteps.length>0);footWake(ctx,footsteps,6,'snow');eq(footsteps.length,0);
  Math.random=random;ok(poly>1000);eq(depth,0);eq(JSON.stringify([P,state,[...storage]]),before);
  console.log('PASS gate state, slot safety, five title sizes, weather, moving actor and trace lifetime');
});
