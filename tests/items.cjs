'use strict';
require('./game-harness.cjs')(function itemCoverage(){
  reset(false);uiPrefs.motion=true;
  const snapshot=JSON.stringify(P),calls=[],shapes=new Map();
  function trace(...args){for(const x of args)if(typeof x==='number')assert.ok(Number.isFinite(x));calls.push(args);}
  function gradient(...args){trace(...args);return {addColorStop:trace};}
  const cv={clientWidth:36,clientHeight:36,dataset:{},closest:()=>null};
  const ctx=new Proxy({canvas:cv,globalAlpha:1,createRadialGradient:gradient,createLinearGradient:gradient},{get(o,k){return k in o?o[k]:trace;}});
  cv.getContext=()=>ctx;
  const ids=Object.keys(RIVER_SIGILS).map(id=>'sigil_'+id).concat('clue',Object.keys(BAG_CLUE_KEYS).map(bagClueIcon),Object.keys(BAG_GIFT_KEYS).map(bagGiftIcon),
    'ore herb gold insight spirit pearl stamp lamp samsara risk'.split(' ').map(id=>'mat_'+id),Object.keys(ITEM_DEF).map(id=>'item_'+id),Object.keys(WINE_DEF).map(id=>'wine_'+id),
    'frag_immortal','frag_unknown','frag_skill_huifeng',EQUIP_DB.map(it=>'equip_'+it.id));
  for(const name of Object.keys(WB_FRIENDS).map(id=>WB_FRIENDS[id][0]).concat('松烟墨','茶饼'))assert.ok(bagGiftIcon(name),name);
  for(const name of ['天河旧尺','暗红旗号','血符残纹','血魔密令','血魔心核'])assert.notEqual(bagClueIcon(name),'clue');
  assert.equal(bagClueIcon('未记载的信物'),'clue');assert.equal(bagGiftIcon('未记载的礼物'),'');
  for(const id of ids){
    const icon=gameIcon(id,'物','#eef','sm'),model=icon.match(/<canvas[^>]*data-model="([^"]+)"/)?.[1];
    assert.match(model,/^(item-|artifact)/,id);cv.dataset={model,artifact:icon.match(/data-artifact="([^"]+)"/)?.[1]};cv._modelFrame=-1;
    function frame(time,yaw){calls.length=0;
      if(yaw==null)assert.ok(paintGameModel(cv,time),id);
      else paintModelContext(ctx,time/1000,m=>{m.yaw=yaw;if(model==='artifact')paintDivineGear(m,EQUIP_BY_ID[cv.dataset.artifact]);else paintBagModel(m,model.slice(5));});
      assert.ok(calls.length>15,id);return JSON.stringify(calls);
    }
    try{
      const a=frame(650);assert.notEqual(frame(1150),a,id);assert.notEqual(frame(700,-.82),frame(700,1.21),id);frame(700,Math.PI);
      if(/^(sigil_|gift_|clue|mat_)/.test(id)){assert.ok(!shapes.has(a),id+' repeats '+shapes.get(a));shapes.set(a,id);}
      uiPrefs.motion=false;frame(1200);calls.length=0;assert.ok(paintGameModel(cv,2000));assert.equal(calls.length,0);uiPrefs.motion=true;
    }catch(e){console.log(id);throw e;}
  }
  assert.equal(JSON.stringify(P),snapshot);console.log('PASS '+ids.length+' item and artifact bindings, including '+shapes.size+' sigils, clues, gifts and materials; dynamic, manual yaw, reduced motion, finite projection, no state changes');
});
