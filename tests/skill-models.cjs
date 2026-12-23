'use strict';
require('./game-harness.cjs')(function skillModels(){
  const {ok,equal:eq,notEqual:ne,match}=assert;
  const model=html=>html.match(/<canvas[^>]*data-model="([^"]+)"/)?.[1];
  const icon=id=>gameIcon(id,'武','#fb8','sm');
  function canvas(key,size=36){
    const cv={clientWidth:size,clientHeight:size,dataset:{model:key},closest:()=>null,points:[],paths:0};
    function point(x,y){ok(Number.isFinite(x)&&Number.isFinite(y),key);cv.points.push([x,y]);}
    const grad={addColorStop:noop},ctx={canvas:cv,globalAlpha:1,createLinearGradient:()=>grad,createRadialGradient:()=>grad,
      beginPath:noop,closePath:noop,arc:noop,ellipse:noop,save:noop,restore:noop,scale:noop,translate:noop,rotate:noop,
      setTransform:noop,clearRect:noop,stroke:noop,quadraticCurveTo:noop,bezierCurveTo:noop,fill:()=>cv.paths++,
      moveTo:point,lineTo:point};
    cv.getContext=()=>ctx;return cv;
  }
  function frame(cv,time){
    cv.points.length=cv.paths=0;
    ok(paintGameModel(cv,time),cv.dataset.model);eq(cv.dataset.modelReady,'1');
    return JSON.stringify(cv.points);
  }
  // Only solid vertices, not the orbit, lighting, canvas translations or fallback glyph.
  function solid(cv,id,t,yaw){
    const points=[];
    paintModelContext(cv.getContext(),t,m=>{
      m.yaw=yaw;const project=m.project;
      m.project=(x,y,z,p,r)=>{const q=project(x,y,z,p,r);if(p!==0||r!==0)points.push(q);return q;};
      paintSkillModel(m,id);
    });
    const max=Math.max(...points.map(p=>Math.hypot(p.x,p.y)));
    ok(max>=36&&max<70,id+' core radius '+max);
    ok(new Set(points.map(p=>p.z.toFixed(3))).size>5,id+' depth');
    return points.map(p=>[p.x.toFixed(2),p.y.toFixed(2)]).join(';');
  }
  reset(false);uiPrefs.motion=true;
  const snapshot=()=>JSON.stringify([P,state,SKILL_DB,Array.from(storage)]),before=snapshot();
  const ids=Object.keys(SKILL_DB),shapes=new Set();
  for(const id of ids){
    const sk=SKILL_DB[id],html=gameIcon('skill_'+id,sk.icon,skillColor(id),'lg');
    eq(model(html),'skill-'+id);eq((html.match(/data-model=/g)||[]).length,2,id);ok(html.includes('<i>'+sk.icon+'</i>'),id);
    const cv=canvas(model(html)),first=frame(cv,510);
    ok(cv.paths>=8&&cv.points.length>40,id);ne(frame(cv,1290),first,id);
    const core=solid(cv,id,.51);shapes.add(core);ne(solid(cv,id,1.29),core,id+' solid motion');
    const turned=solid(cv,id,.51,-.7);ne(solid(cv,id,.51,.7),turned,id+' viewer yaw');
  }
  eq(shapes.size,ids.length,'individual spatial signatures');
  for(const id of IMMORTAL_SKILLS){const cv=canvas('skill-'+id,240);frame(cv,800);solid(cv,id,0,Math.PI);}
  eq(model(icon('skill_missing')),undefined);eq(model(icon('skill_constructor')),undefined);
  eq(model(icon('frag_skill_huifeng')),'item-frag-skill-huifeng');eq(model(icon('art_qin')),'art-qin');
  for(const key of ['gongfa_tuna','inner_tuna','wuxue_tuna','passive_tuna'])eq(model(icon(key)),'skill-tuna');
  const cv=canvas('skill-measure_sky');uiPrefs.motion=false;
  const still=frame(cv,1400);ne(still,'[]');eq(frame(cv,2600),'[]');
  uiPrefs.motion=true;const fresh=canvas('skill-measure_sky'),media=window.matchMedia;
  window.matchMedia=()=>({matches:true});eq(frame(fresh,9999),still);eq(frame(fresh,10700),'[]');window.matchMedia=media;
  for(const getContext of [()=>null,()=>{throw Error('no canvas');}]){
    const fallback=canvas('skill-huifeng');fallback.getContext=getContext;
    eq(paintGameModel(fallback,600),false);eq(fallback.dataset.modelError,'1');
  }
  eq(snapshot(),before,'rendering must not affect skills, player, game or storage');
  console.log('PASS skill models: '+ids.length+' real IDs, moving solids, depth, manual yaw, static frames, context fallback, fragment isolation');
});
