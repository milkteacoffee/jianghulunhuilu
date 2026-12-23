'use strict';
require('./game-harness.cjs')(function itemModels(){
  const {ok,equal:eq,match}=assert;
  const model=id=>gameIcon(id,'物','#fca','sm').match(/<canvas[^>]*data-model="([^"]+)"/)?.[1];
  const trace=[];
  function canvas(id){
    const cv={clientWidth:36,clientHeight:36,dataset:{model:model(id)},closest:()=>null};
    const gradient={addColorStop:noop};
    const ctx=new Proxy({canvas:cv,globalAlpha:1,createRadialGradient:()=>gradient,createLinearGradient:()=>gradient},{get(o,k){return k in o?o[k]:(...a)=>{if(k==='moveTo'||k==='lineTo'){ok(a.every(Number.isFinite));trace.push(a);}};}});
    cv.getContext=()=>ctx;return cv;
  }
  function frame(cv,time){trace.length=0;ok(paintGameModel(cv,time),cv.dataset.model);return JSON.stringify(trace);}
  reset(false);uiPrefs.motion=true;
  const ordinary=EQUIP_DB.filter(it=>!it.artifact),ids=ordinary.map(it=>'equip_'+it.id).concat(Object.keys(ITEM_DEF).map(k=>'item_'+k),Object.keys(WINE_DEF).map(k=>'wine_'+k),['mat_ore','frag_unknown','frag_immortal','frag_skill_huifeng']);
  const snapshot=JSON.stringify(P);
  for(const id of ids){const cv=canvas(id);match(cv.dataset.model,/^item-/);const a=frame(cv,500);ok(trace.length>15,id);ok(frame(cv,1100)!==a,id);}
  eq(JSON.stringify(P),snapshot);
  for(const it of EQUIP_DB.filter(x=>x.artifact))eq(model('equip_'+it.id),'artifact');
  eq(model('skill_huifeng'),'skill-huifeng');eq(model('slot_weapon'),undefined);
  const cv=canvas('bag_potion');uiPrefs.motion=false;frame(cv,1500);eq(frame(cv,2400),'[]');
  modalRoot.classList.contains=()=>true;cv.closest=()=>({classList:{contains:()=>false}});modalRoot.querySelectorAll=()=>[cv];uiPrefs.motion=true;studyFrame(3100);eq(cv._modelFrame,0);modalRoot.querySelectorAll=()=>[];
  for(const iron of [false,true]){
    reset(iron);ok(awardGear('w_iron'));const blade=P.armory.find(x=>x.id==='w_iron');
    openRiverBag('gear');match(modalHTML,/item-gear-w_iron/);match(modalHTML,/data-rv-on="w_iron"/);
    ok(equipItem(blade.id,blade.uid));openRiverBag('gear');match(modalHTML,/data-rv-off="weapon"/);ok(stowGear('weapon'));eq(findBlade(blade.uid).id,'w_iron');
    openSmith(0,null);match(modalHTML,/item-ore/);
  }
  reset(false);openBagPanel('med');for(const k of Object.keys(ITEM_DEF))match(modalHTML,new RegExp('item-'+k+'"'));
  P.fragments.huifeng=2;openBagPanel('frag');match(modalHTML,/item-frag-skill-huifeng/);
  awardGear('w_iron');openBagPanel('equip');match(modalHTML,/item-gear-w_iron/);match(modalHTML,/data-gear-act="equip"/);
  equipItem('w_iron');openCharPanel('gear');match(modalHTML,/item-gear-w_iron/);match(modalHTML,/data-unequip="weapon"/);
  openShop('potion',null,'heal');match(modalHTML,/item-bigPotion/);P.age=18;for(const k of Object.keys(WINE_DEF)){openWineShop(WINE_DEF[k].cat);match(modalHTML,new RegExp('item-wine-'+k));}
  openShop('equip',{town:1,id:'n1'},'weapon');match(modalHTML,/item-gear-/);openMarket('misc');match(modalHTML,/item-frag-unknown/);
  const query=modalRoot.querySelector;modalRoot.querySelector=k=>k==='.codex-modal'?node('codexPanel'):null;
  openCodex('gear',0,'w_iron');match(node('#cxBody').innerHTML,/item-gear-w_iron/);
  openCodex('gear',0,'w_tiger');ok(!node('#cxBody').innerHTML.includes('item-gear-'));
  const secret=EQUIP_DB.find(x=>x.artifact);openCodex('gear',0,secret.id);
  ok(!node('#cxBody').innerHTML.includes(secret.id));ok(!node('#cxBody').innerHTML.includes(secret.name));
  ok(grantArtifact(secret.id));openCodex('gear',0,secret.id);match(node('#cxBody').innerHTML,/id="cxShowcase"/);
  awardGear('w_hand');openCodex('gear',0);match(node('#cxBody').innerHTML,/item-gear-w_hand/);modalRoot.querySelector=query;
  console.log('PASS item models: '+ids.length+' dynamic canvases, real inventory, equipment, both modes, shops, codex privacy, reduced motion');
});
