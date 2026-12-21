'use strict';
require('./game-harness.cjs')(function appearanceConsistency(){
  const eq=assert.equal, same=assert.deepEqual;
  const shapes={wolf:'wolf',wolf_king:'wolf',hawk:'eagle',tomb_snake:'snake',jiao_king:'drake',
    mud_beast:'boar',cloud_beast:'deer',ember_tiger:'tiger',stone_golem:'golem',tomb_guard:'golem',
    tomb_king:'golem',reed_boar:'boar',snow_crane:'crane',jade_deer:'deer',chronicle_cloud_deer:'deer',
    tide_drake:'drake',sea_tortoise:'tortoise'};
  const enemies=Object.keys(E_T), companions=Object.keys(NPCS_DEF);
  eq(companions.length,9);eq(GEAR_SLOTS.length,6);
  for(const key of Object.keys(shapes))assert(E_T[key],key);
  seed(4711);reset(false);uiPrefs.motion=true;combatSettings().reduced=false;

  // Only appearance resolution and painting are pure; battle setup can legitimately roll dice.
  let label='',serial=0;
  function paint(name,fn){
    label=name;
    const random=Math.random;
    let rolls=0;
    Math.random=()=>{rolls++;return random();};
    try{return fn();}finally{Math.random=random;eq(rolls,0,name+' consumed game RNG');}
  }
  const arity={moveTo:2,lineTo:2,quadraticCurveTo:4,bezierCurveTo:6,arc:5,arcTo:5,ellipse:7,
    rect:4,roundRect:4,fillRect:4,strokeRect:4,clearRect:4,translate:2,scale:2,rotate:1,
    transform:6,setTransform:6,createLinearGradient:4,createRadialGradient:6,addColorStop:1};
  function canvas(){
    const cv={width:320,height:432,images:[]},trace=[],stack=[];
    const attrs={globalAlpha:1,lineWidth:1,fillStyle:'#000',strokeStyle:'#000'};
    let marks=0;
    function call(op,...args){
      const nums=op==='drawImage'||op==='fillText'||op==='strokeText'?args.slice(1):args;
      for(let i=0;i<(arity[op]||0);i++)if(!Number.isFinite(nums[i]))assert.fail(`${label}: ${op}[${i}]=${nums[i]}`);
      for(const n of nums)if(typeof n==='number'&&!Number.isFinite(n))assert.fail(`${label}: ${op} ${n}`);
      if(op==='save')stack.push({...attrs});
      if(op==='restore'){assert(stack.length,label+' restore underflow');Object.assign(attrs,stack.pop());}
      if(op==='drawImage')cv.images.push(args[0].src);
      if(op==='fill'||op==='stroke'||op==='fillRect'||op==='strokeRect'||op==='drawImage')marks++;
      trace.push([op,...nums]);
      if(op==='createLinearGradient'||op==='createRadialGradient')return {addColorStop:(...a)=>call('addColorStop',...a)};
    }
    const ctx=new Proxy(attrs,{
      get:(o,k)=>k==='canvas'?cv:k in o?o[k]:(...args)=>call(k,...args),
      set(o,k,v){
        if(typeof v==='number')assert(Number.isFinite(v),label+' '+k);
        if(k==='fillStyle'||k==='strokeStyle')trace.push([k,v]);
        o[k]=v;return true;
      }
    });
    const url='data:image/png;base64,fixture'+(++serial);
    cv.getContext=()=>ctx;
    cv.check=()=>{eq(stack.length,0,label+' leaked save');assert(marks>0,label+' blank canvas');};
    cv.toDataURL=()=>{cv.check();return url;};
    cv.signature=()=>JSON.stringify(trace);
    return cv;
  }
  const create=document.createElement;
  document.createElement=tag=>tag==='canvas'?canvas():create(tag);
  window.Image=class {constructor(){this.complete=true;this.naturalWidth=160;this.naturalHeight=216;}};
  function renderWith(fn){const cv=canvas();fn(cv.getContext('2d'));cv.check();return cv;}
  const map={cols:12,rows:12,ox:128,oy:80,actors:[]},sun={night:false,id:'sunny'};
  function resident(role,source){
    const actor=tileResident(map,tilePoint(map,4,4),create('button'),role,source);
    const {cv}=tileSprite(map,actor,sun);cv.check();return {actor,cv};
  }
  // Observe the production entry point, not implementation names inside individual painters.
  const draw=drawPerson,calls=[];
  drawPerson=function(ctx,kind,x,y,scale,facing,time,opts={}){
    const visual=opts.appearance||opts;
    calls.push({kind,key:visual.key||visual.id,boss:!!visual.boss,elite:!!visual.elite});
    return draw(ctx,kind,x,y,scale,facing,time,opts);
  };
  drawBattleBg=drawBattleAtmosphere=noop;
  const wrongShapes=[],wrongRanks=[],faces=new Set();
  startBattle([cloneEnemy('wolf',1)],{source:'wild'});
  const b=state.battle;
  for(const key of enemies){
    const e=cloneEnemy(key,1,{alive:true,uid:key,hitFlash:0,deadAnim:0});
    b.enemies=[e];b.selectedUid=key;frameDuel(b,960,420);
    const expected={kind:e.art,key,boss:!!e.isBoss,elite:!!e.isElite};
    paint('enemy '+key,()=>{
      const a=characterAppearance('enemy',e);
      eq(a.key,key,key);eq(a.art,E_T[key].art,key);
      if(shapes[key]&&a.shape!==shapes[key])wrongShapes.push(`${key}: ${a.shape} -> ${shapes[key]}`);
      calls.length=0;
      const {actor}=resident('foe',e);
      eq(actor.appearance.key,key);eq(actor.appearance.shape,a.shape);
      const mapped=calls.find(c=>c.key===key);
      assert(mapped&&mapped.kind===expected.kind,key+' map');
      if([a,mapped].some(v=>v.boss!==expected.boss||v.elite!==expected.elite))wrongRanks.push(key);
      calls.length=0;
      renderWith(c=>drawBattleFrame(c,b,.75));
      assert(calls.some(c=>c.kind==='player'),key+' missing hero');
      same(calls.find(c=>c.key===key),expected,key+' battle');
      renderWith(c=>drawPerson(c,e.art,153,231,1.17,-1,1.2,{...expected,attack:true,hitFlash:.2}));
      const face=battleFace(key,'客');assert(face.includes('data:image/png'),key+' missing portrait');
      eq(battleFace(key,'客'),face,key+' portrait cache');faces.add(face);
    });
  }
  eq(faces.size,enemies.length,'enemy portraits lost their identity');

  const palettes=new Set(),portraits=new Set();
  for(const id of companions)paint('companion '+id,()=>{
    const npc=state.npcs[id],a=characterAppearance('person',id);
    eq(a.id,id);assert(a.palette&&a.palette.robe,id);same(a.palette,portraitArt.palette(id),id);
    palettes.add(a.palette.robe);
    const {actor,cv}=resident('friend',npc.name);
    eq(actor.appearance.id,id,npc.name);same(actor.appearance.palette,a.palette);
    const src=lineArt(id).src;
    assert(cv.images.includes(src),id+' map identity');
    b.allies=[npc];
    const ally=renderWith(c=>drawMarchParty(c,b,.5));
    assert(ally.images.includes(src),id+' battle identity');
    for(const image of [svgAvatar(id),portraitFigure(id),decodeURIComponent(src)])assert(image.includes(a.palette.robe),id+' portrait robe');
    const face=battleFace(id,'友');assert(face.includes(src),id+' battle portrait');portraits.add(face);
  });
  eq(palettes.size,9);eq(portraits.size,9);

  reset(false);
  function hero(name){return paint(name,()=>{
    const a=characterAppearance('player');
    for(const slot of GEAR_SLOTS)eq(a.gear[slot]||'',P[slot]||'',name+' '+slot);
    eq(a.battle.weapon,playerHandArt(),name);
    const walk=renderWith(c=>lensPerson(c,34,75,1,1,0,.4,true,0,'sunny',false));
    const fight=renderWith(c=>drawPerson(c,'player',210,330,1,1,.8,{attack:true,hitFlash:.12}));
    const face=heroImage('face');assert(face&&battleFace('player','侠').includes(face),name+' hero portrait');
    return {walk:walk.signature(),fight:fight.signature(),face};
  });}
  const plain=hero('unarmed');let worn=plain;
  for(const slot of GEAR_SLOTS){
    const item=EQUIP_DB.find(x=>x.slot===slot&&(slot!=='weapon'||weaponType(x.id)==='sword'));
    assert(awardGear(item.id)&&equipItem(item.id),item.id);
    const next=hero('equip '+slot);
    assert(next.walk!==worn.walk,slot+' missing on map');
    assert(next.fight!==worn.fight,slot+' missing in battle');
    assert(next.face!==worn.face,slot+' stale portrait');worn=next;
  }
  startBattle([cloneEnemy('wolf',1)],{source:'wild'});
  const sword=P.weapon;
  readyHand(state.battle,'doujian');eq(playerHandArt(),'sword');const drawn=hero('draw sword');
  readyHand(state.battle,'douquan');eq(playerHandArt(),'bare');const stowed=hero('sheathe');
  eq(P.weapon,sword);assert(stowed.fight!==drawn.fight,'sheathed sword still drawn');
  readyHand(state.battle,'doujian');eq(playerHandArt(),'sword');assert(hero('redraw').fight===drawn.fight);
  state.battle=null;state.screen='map';
  for(const slot of GEAR_SLOTS)assert(stowGear(slot),slot);
  const bare=hero('unequip');assert(bare.walk===plain.walk&&bare.fight===plain.fight,'stale gear after unequip');
  const coats=wayCoats.map((_,i)=>{P.travelCoat=i;return hero('coat '+i);});
  for(const scene of ['walk','fight','face'])eq(new Set(coats.map(c=>c[scene])).size,3,scene+' travel coats');
  const grips=new Set();
  for(const family of ['fist','hidden','saber','staff','sword']){
    const item=EQUIP_DB.find(x=>x.slot==='weapon'&&weaponType(x.id)===family);
    assert(awardGear(item.id)&&equipItem(item.id),family);
    state.battle={sheathed:false};eq(playerHandArt(),family);const drawn=hero(family);
    state.battle.sheathed=true;const stowed=hero('stow '+family);
    eq(stowed.walk,drawn.walk);eq(stowed.face,drawn.face);assert(stowed.fight!==drawn.fight,family+' grip');
    state.battle=null;grips.add(drawn.fight);assert(stowGear('weapon'));
  }
  eq(grips.size,5);
  assert(!wrongShapes.length&&!wrongRanks.length,`shape: ${wrongShapes.join('; ')}; boss/elite: ${wrongRanks.length} (${wrongRanks.slice(0,5).join(', ')})`);
  console.log(`PASS appearance: ${enemies.length} enemies, ${companions.length} companions, six slots, draw/sheathe, map/battle/portrait identity, finite and balanced brushes, unchanged RNG`);
});
