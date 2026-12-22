'use strict';
require('./game-harness.cjs')(function iconModels(){
  const {ok,equal:eq,match}=assert;
  const calls=[];
  let badContext=false;
  function record(name){return function(...args){calls.push([name,...args.map(v=>typeof v==='number'?Math.round(v*100)/100:typeof v==='string'?v:'')]);};}
  function gradient(){return {addColorStop:record('stop')};}
  function context(canvas){
    const methods={canvas,globalAlpha:1,createLinearGradient:gradient,createRadialGradient:gradient};
    return new Proxy(methods,{get(o,k){if(k in o)return o[k];if(typeof k==='string')return record(k);},set(o,k,v){o[k]=v;return true;}});
  }
  function mounted(model,id,glyph,color,artifact){
    const host={dataset:{model,artifact:artifact||''},owner:{classList:{contains:()=>true}},closest:()=>null};
    const canvas={dataset:{model,artifact:artifact||''},clientWidth:58,clientHeight:58,width:0,height:0,host,closest:selector=>selector==='.game-icon'?host:selector==='.char-panel'?host.owner:null,
      getContext(){return badContext?null:(this.ctx||(this.ctx=context(this)));}};
    const markup=gameIcon(id,glyph,color,'lg');
    match(markup,/data-model="[^\"]+"/,'model wrapper retained');
    match(markup,/\<canvas[^>]*data-model="[^\"]+"/,'model copied onto canvas');
    return canvas;
  }
  function run(canvas,times){
    const frames=[];
    for(const now of times){calls.length=0;ok(paintGameModel(canvas,now),'model painted at '+now);ok(!canvas.dataset.modelError);ok(canvas.dataset.modelReady==='1');frames.push(JSON.stringify(calls));}
    return frames;
  }
  reset(false);modalRoot.classList={contains:key=>key==='show'};uiPrefs.motion=true;
  const root={classList:{contains:()=>true},querySelectorAll(selector){return selector.includes('data-essence')?essences:models;},querySelector(){return null;}};
  const essences=Object.keys(APT_META).map(k=>({dataset:{essence:k},clientWidth:64,width:96,height:96,still:false,
    getContext(){return this.ctx||(this.ctx=context(this));}}));
  const models=[];for(const k of ['maxHp','maxMp','atk','def','spd','critRate','hitRate','dodge'])models.push(mounted('stat-'+k,'stat_'+k,STAT_META[k].g,STAT_META[k].c));
  for(const k of ART_KEYS)models.push(mounted('art-'+k,'art_'+k,ART_DB[k].icon,ART_COLORS[k]));
  for(const k of Object.keys(SECT_DB))models.push(mounted('sect-'+k,'sect_'+k,SECT_DB[k].name[0],SECT_DB[k].color));
  models.push(mounted('gov-sixdoors','gov_sixdoors','捕','#edc986'));
  const divine=EQUIP_DB.find(x=>x.artifact),artifactCanvas=mounted('artifact','equip_'+divine.id,'神',divine.color,divine.id);artifactCanvas.dataset.artifact=divine.id;artifactCanvas.host.dataset.artifact=divine.id;models.push(artifactCanvas);
  root.querySelectorAll=selector=>selector.includes('data-essence')?essences:models;
  modalRoot.querySelectorAll=selector=>selector.includes('.game-icon')?models:[];
  modalRoot.querySelector=selector=>selector.includes('.apt-grid')?{querySelectorAll:()=>essences}:null;
  stageEl.querySelectorAll=()=>[];stageEl.querySelector=()=>null;
  const mark=now=>{lastStudyFrame=-100;studyFrame(now);};
  mark(1000);eq(models.length,24);for(const cv of models)ok(cv.dataset.modelReady==='1',cv.dataset.model+' painted by studyFrame');
  // The projected faces/highlights must respond to time, not merely paint once.
  for(let i=0;i<models.length;i++){
    const cv=models[i],a=run(cv,[1200])[0],b=run(cv,[1640])[0];
    if(a===b)console.log('TRACE',cv.dataset.model,'quiet',quietScenes(),'frames',a.length,b.length,a.slice(0,220));
    ok(a!==b,cv.dataset.model+' animated painter trace');
  }
  for(let i=0;i<essences.length;i++){
    const cv=essences[i],key=cv.dataset.essence;
    calls.length=0;paintEssence(cv.getContext('2d'),key,64,1.2);const a=JSON.stringify(calls);
    calls.length=0;paintEssence(cv.getContext('2d'),key,64,1.64);const b=JSON.stringify(calls);
    ok(cv.width>0&&cv.height>0&&cv.ctx,'root canvas painted and sized');ok(a!==b,key+' root icon rotates');
  }
  // Confirm the actual sheet mount points use the live models, including court service.
  openModal=function(html){modalHTML=html;};openCharPanel('sect');
  for(const id of ['art_qin','sect_shaolin','gov_sixdoors'])match(modalHTML,new RegExp('data-icon="'+id+'"'),'character-sheet '+id);
  match(modalHTML,/<canvas[^>]*data-model="gov-sixdoors"/,'government badge mounts a canvas');
  charOverviewView='base';openCharPanel('overview');
  for(const id of ['stat_atk','apt_bone'])match(modalHTML,new RegExp('data-icon="'+id+'"'),'attribute sheet '+id);
  eq((modalHTML.match(/data-essence="\w+"/g)||[]).length,6,'all six root canvases mounted');
  ok(!Object.prototype.hasOwnProperty.call(SECT_DB,'gov'),'government remains distinct from joinable sects');
  const govRow=cxIndex().lookup['sects:gov'];ok(govRow,'government codex row retained');
  match(gameIcon('sect_gov','捕','#edc986','sm'),/data-model="gov-sixdoors"/,'government codex painter selected');
  // Inactive character panels are not redrawn by the modal scheduler.
  models[0].host.owner.classList.contains=()=>false;models[0]._modelFrame=1700;lastStudyFrame=-100;studyFrame(1900);eq(models[0]._modelFrame,1700,'inactive panel paint skipped');models[0].host.owner.classList.contains=()=>true;
  // Reduced motion is deterministic and cached after its first complete frame.
  uiPrefs.motion=false;const still=models[0];still._modelFrame=-1;run(still,[2200]);
  calls.length=0;ok(paintGameModel(still,4000));eq(calls.length,0,'static pose reused');
  // Unavailable canvas contexts should not throw and must keep the glyph fallback markup.
  badContext=true;const failed=mounted('stat-atk','stat_atk','攻','#e0705a');eq(paintGameModel(failed,5000),false);ok(failed.dataset.modelError==='1');match(gameIcon('stat_atk','攻','#e0705a','sm'),/<canvas[^>]*data-model="stat-atk"[^>]*><\/canvas><i>攻<\/i>/,'canvas has a legible glyph fallback');
  console.log('PASS icons: six roots, six combat stats, six arts, eight sects and government seal; mounted canvas data, changing 3D frames, reduced motion and fallback');
});
