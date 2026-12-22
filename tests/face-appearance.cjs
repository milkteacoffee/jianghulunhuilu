'use strict';
require('./game-harness.cjs')(function faceAppearance(){
  const eq=assert.equal,ok=assert.ok,neq=assert.notEqual;
  const oldCreate=document.createElement;
  let serial=0;
  const arity={moveTo:2,lineTo:2,quadraticCurveTo:4,bezierCurveTo:6,arc:5,arcTo:5,ellipse:7,
    rect:4,roundRect:4,fillRect:4,strokeRect:4,clearRect:4,translate:2,scale:2,rotate:1,
    transform:6,setTransform:6,createLinearGradient:4,createRadialGradient:6,drawImage:9,
    fillText:4,strokeText:4};
  function canvas(){
    const cv={width:320,height:432,images:[]},trace=[],stack=[];
    const attrs={globalAlpha:1,lineWidth:1,fillStyle:'#000',strokeStyle:'#000',font:'10px serif',textAlign:'left'};
    let marks=0;
    function call(op,...args){
      if(op==='getImageData')return {data:[0,0,0,255]};
      const nums=op==='drawImage'||op==='fillText'||op==='strokeText'?args.slice(1):args;
      for(let i=0;i<(arity[op]||0);i++)if(typeof nums[i]==='number')ok(Number.isFinite(nums[i]),op+' finite');
      for(const n of nums)if(typeof n==='number')ok(Number.isFinite(n),op+' finite');
      if(op==='save')stack.push({...attrs});
      if(op==='restore'){ok(stack.length>0,op+' underflow');Object.assign(attrs,stack.pop()||{});}
      if(op==='drawImage')cv.images.push(args[0]&&args[0].src||'canvas');
      if(op==='fill'||op==='stroke'||op==='fillRect'||op==='strokeRect'||op==='drawImage')marks++;
      trace.push([op,...nums]);
      if(op==='createLinearGradient'||op==='createRadialGradient')return {addColorStop(...stop){trace.push(['color',...stop]);}};
      return undefined;
    }
    const ctx=new Proxy(attrs,{get:(o,k)=>k==='canvas'?cv:k in o?o[k]:(...args)=>call(k,...args),set(o,k,v){if(['fillStyle','strokeStyle','globalAlpha','lineWidth','globalCompositeOperation'].includes(k))trace.push(['style',k,String(v)]);o[k]=v;return true;}});
    cv.getContext=function(){return ctx;};
    cv.check=function(){eq(stack.length,0,'canvas save stack');ok(marks>0,'canvas painted');};
    cv.signature=function(){cv.check();return JSON.stringify(trace);};
    cv.toDataURL=function(){cv.check();return 'data:image/png;base64,face'+(++serial);};
    return cv;
  }
  document.createElement=function(tag){return tag==='canvas'?canvas():oldCreate(tag);};
  function paint(fn){const cv=canvas();fn(cv.getContext('2d'));cv.check();return cv;}
  function heroLook(){
    const map=paint(c=>lensPerson(c,34,75,1,.1,1,1.15,true,0,'sunny',false));
    const fight=paint(c=>drawPerson(c,'player',210,330,1,1,.8,{attack:true,hitFlash:.1}));
    const face=heroImage('face');ok(face.includes('data:image/png'),'avatar data url');
    return {map:map.signature(),fight:fight.signature(),face};
  }

  seed(6112);reset(false);state.screen='map';P.mode='open';
  const unitMap={cols:12,rows:12,ox:128,oy:80,actors:[]};
  const foe=cloneEnemy('wolf',1,{alive:true,uid:'clarity-wolf'});
  const resident=tileResident(unitMap,tilePoint(unitMap,4,4),oldCreate('button'),'foe',foe);
  const sprite=tileSprite(unitMap,resident,{night:false,id:'sunny'});
  eq(sprite.w,88,'tile logical width');eq(sprite.h,106,'tile logical height');eq(sprite.x,44,'tile anchor x');eq(sprite.y,89,'tile anchor y');
  eq(sprite.z,3,'unit supersampling scale');eq(sprite.cv.width,264,'unit backing width');eq(sprite.cv.height,318,'unit backing height');
  ok(tileFront({...resident,screenY:resident.y,sprite:sprite,scale:1,flip:false},{x:resident.x,y:resident.y}),'tileFront contract');

  const plain=heroLook();
  P.appearance={gender:'male',face:'square',hair:'long',hairColor:'chestnut',skin:'sun',eyes:'sharp',mouth:'straight'};
  const custom=heroLook();
  neq(custom.map,plain.map,'map look changes');neq(custom.fight,plain.fight,'battle look changes');neq(custom.face,plain.face,'avatar look changes');

  const oldAppearance=P.appearance;
  heroLook();eq(P.appearance,oldAppearance,'painting must not replace a legacy appearance');
  ok(keepLife(),'legacy appearance save');
  P.appearance=faceValues();
  ok(loadGame(1),'legacy appearance reload');
  assert.deepEqual(P.appearance,{...oldAppearance,bangs:'part',brows:'willow',nose:'small',mark:'none',beard:'none'},'keep legacy choices and fill new features');
  const childAge=P.age;P.appearance.beard='long';
  eq(characterAppearance('player').palette.beard,'none','no beard in childhood');
  eq(characterAppearance('player',{appearance:P.appearance,adult:true}).palette.beard,'long','adult preview');
  const childKey=heroWearKey();P.age=18;neq(heroWearKey(),childKey,'age invalidates beard cache');
  for(const [k,values] of Object.entries(FACE_APPEARANCE)){
    const maps=new Set(),fights=new Set(),keys=new Set();
    for(const v of values){
      P.age=k==='beard'?18:8;
      P.appearance=faceValues({gender:'male',[k]:v});const look=heroLook();
      maps.add(look.map);fights.add(look.fight);keys.add(heroWearKey());
    }
    eq(maps.size,values.length,k+' map brush');eq(fights.size,values.length,k+' battle brush');eq(keys.size,values.length,k+' cache key');
  }
  P.age=childAge;P.appearance=faceValues({...oldAppearance,bangs:'fringe',brows:'blade',nose:'high',mark:'plum',beard:'short'});
  const beforeSave=JSON.stringify(P.appearance);ok(keepLife(),'appearance save');P.appearance=faceValues();
  ok(loadGame(1),'appearance reload');eq(JSON.stringify(P.appearance),beforeSave,'appearance saved/reloaded');

  const before=JSON.stringify([P,state,[...storage]]),random=Math.random;let rolls=0;
  Math.random=function(){rolls++;return random();};
  const gaitA=paint(c=>lensPerson(c,34,75,1,1,0,.25,true,0,'sunny',false)).signature();
  const gaitB=paint(c=>lensPerson(c,34,75,1,1,0,1.75,true,0,'sunny',false)).signature();
  Math.random=random;neq(gaitA,gaitB,'walk phase drives brush');eq(rolls,0,'walk phase consumed RNG');eq(JSON.stringify([P,state,[...storage]]),before,'walk phase changed save state');
  const pace=fieldPace('walk','sunny',0),origin={x:1,y:0};
  const turning=walkHeading(origin,0,1,16);
  ok(turning.x>0&&turning.y>0&&turning.y<.5,'turn gradually rather than snapping');
  let heading=origin;for(let n=0;n<8;n++)heading=walkHeading(heading,0,1,16);
  ok(Math.abs(heading.x)<1e-6&&heading.y>.99,'finish turning');
  eq(walkMotion(0,110,pace).weight,0);eq(walkMotion(52,110,pace).weight,1);
  ok(walkMotion(103,110,pace).weight<.35);eq(walkMotion(110,110,pace).weight,0);
  const gait=motion=>paint(c=>lensPerson(c,34,75,1,.3,1,motion,true,0,'sunny',false)).signature();
  eq(gait(walkMotion(110,110,pace)),gait(0),'last step blends into rest without pose snap');
  document.createElement=oldCreate;
  console.log('PASS face appearance: 3x unit backing, face save/reload, map/battle/avatar look identity, stable gait without save/RNG mutation');
});
