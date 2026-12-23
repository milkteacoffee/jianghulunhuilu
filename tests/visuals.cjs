require('./game-harness.cjs')(function visualCoverage(){
  const ok=assert.ok,eq=assert.equal;
  const rows=()=>cxIndex().lookup;
  reset(false);seed(62);
  const ordinary=EQUIP_DB.find(x=>!x.artifact);
  ok(awardGear(ordinary.id));eq(codexShowcaseData(rows()['gear:'+ordinary.id]),null);
  const artifacts=EQUIP_DB.filter(x=>x.artifact&&!oathRule(x.id));
  eq(EQUIP_DB.filter(x=>x.artifact).length,71);
  const first=rows();
  for(const x of artifacts){eq(codexShowcaseData(first['gear:'+x.id]),null);ok(grantArtifact(x.id));}
  const owned=rows();let families=new Set();
  const gradient={addColorStop(){}};
  const trace=[];
  const ctx=new Proxy({canvas:{width:302,height:302},createRadialGradient(){return gradient},createLinearGradient(){return gradient}}, {get(obj,k){if(k in obj)return obj[k];return (...args)=>{for(const a of args)if(typeof a==='number')ok(Number.isFinite(a),String(k));if(k==='arc'||k==='moveTo')trace.push(args)}}});
  function draw(data){
    let view={width:302,height:302,dpr:1,context:ctx,data,yaw:0};
    for(const rotation of [0,Math.PI/2,Math.PI]){
      view.yaw=rotation;codexShowcaseDraw(view,200);if(data.kind==='skill'){ok(view.faces.length>2);for(const f of view.faces)for(const pt of f.view)ok(pt.x>=0&&pt.y>=0&&pt.x<=302&&pt.y<=302,data.name+' exceeds frame');}
      else ok(trace.length>0,data.name+' draws into canvas');
    }
  }
  for(const x of artifacts){
    const row=owned['gear:'+x.id],v=codexShowcaseData(row);ok(v,x.id);
    eq(v.family,x.slot==='weapon'?weaponType(x.id):x.slot);families.add(v.family);ok(v.status.includes('未佩用'));draw(v);
  }
  eq(families.size,10);eq(artifacts.length,69);
  for(const [id,side] of [['c_lamppath','灯'],['c_namebook','册']]){
    const saved=wbBook().history;wbBook().history={plan:side,rescue:side};
    ok(oathClaim(id));const art=codexShowcaseData(rows()['gear:'+id]);ok(art);draw(art);
    wbBook().history=saved;
  }
  const blade=artifacts.find(x=>x.slot==='weapon');ok(equipItem(blade.id));ok(codexShowcaseData(rows()['gear:'+blade.id]).status.includes('当前佩用'));
  for(const id of SKILL_KEYS){eq(codexShowcaseData(first['skills:'+id]),null);P.skills[id]=1;}
  const learned=rows();let high=0;
  for(const id of SKILL_KEYS){
    const row=learned['skills:'+id];eq(codexShowcaseHTML({...row,mask:true}),'');
    const v=codexShowcaseData(row);eq(!!v,skillGrade(id)>=5);if(v){draw(v);high++;}
  }
  ok(high>0);uiPrefs.motion=false;
  for(const mode of ['breakthrough','gather','retry','release','samsara','rebirth','birth']){
    trace.length=0;celestialRings(ctx,300,180,2,mode,0);let before=JSON.stringify(trace);
    trace.length=0;celestialRings(ctx,300,180,9,mode,1);eq(JSON.stringify(trace),before);
  }
  const stats=JSON.stringify(P);uiPrefs.motion=true;trace.length=0;celestialRings(ctx,300,180,2,'gather',.1);
  let a=JSON.stringify(trace);trace.length=0;celestialRings(ctx,300,180,3,'gather',.8);ok(JSON.stringify(trace)!==a);eq(JSON.stringify(P),stats);
  console.log('PASS gallery: '+artifacts.length+' artifacts, '+high+' high arts, hidden and worn states; seven static ceremonies, motion and projection');
});

// Drive the real title frame with a software canvas. No browser profile or real save is used.
require('./game-harness.cjs')(function titleSky(){
  const gradient={addColorStop(){}};
  const frames=[];
  let painted=null, millis=1000;
  const surface={w:1280,h:720};
  const pixels={
    createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},
    putImageData(image){painted=image.data.slice();}
  };
  const context={canvas:{width:1280,height:720},createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,
    drawImage(){assert.ok(painted);frames.push(painted);}};
  surface.ctx=new Proxy(context,{get:(o,k)=>k in o?o[k]:noop});
  document.createElement=()=>({getContext:()=>pixels});
  prepCanvas=()=>surface;
  drawScroll=noop;
  state.screen='start';startStep='save';uiPrefs.motion=true;
  const snapshot=JSON.stringify([P,state]);
  function frame(){millis+=200;loopCanvas(millis);assert.ok(!loopCanvas.warned);}
  frame();frame();assert.equal(frames.length,2,'卷首应默认画出星仪');
  assert.ok(frames[0].some((channel,i)=>channel&&channel!==frames[1][i]),'星体纹理应转动');
  for(const [w,h] of [[667,375],[360,740],[390,844]]){
    surface.w=w;surface.h=h;const prev=frames.length;frame();assert.equal(frames.length,prev+1);
  }
  uiPrefs.motion=false;frame();const stationary=frames.length;frame();assert.equal(frames.length,stationary,'关闭动效后复用静态星图');
  uiPrefs.motion=true;startStep='prepare';frame();assert.equal(frames.length,stationary,'备装页不覆盖星体');
  startStep='save';frame();assert.equal(frames.length,stationary+1);
  assert.equal(JSON.stringify([P,state]),snapshot);assert.equal(storage.size,0);
  console.log('PASS title: animated sphere, desktop and mobile, reduced motion, return, no save changes');
});
