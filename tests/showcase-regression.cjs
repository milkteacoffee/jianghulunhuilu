'use strict';
require('./game-harness.cjs')(function sharedShowcase(){
  const {ok,equal:eq}=assert;
  reset(false);uiPrefs.motion=true;
  // Check the live screen scheduler, not just the drawing helpers.
  function canvas(model){
    const cv={dataset:{model},clientWidth:76,clientHeight:76,closest:()=>null};
    const grad={addColorStop:noop};let draws=0;
    const ctx=new Proxy({canvas:cv,globalAlpha:1,createLinearGradient:()=>grad,createRadialGradient:()=>grad,clearRect(){draws++;}},
      {get:(o,k)=>k in o?o[k]:noop});
    cv.getContext=()=>ctx;cv.draws=()=>draws;return cv;
  }
  const move=canvas('skill-huifeng'),item=canvas('item-potion'),cover=canvas('skill-tiebu');
  stageEl.querySelectorAll=q=>q.includes('.game-icon')?[move,item]:[];
  modalRoot.querySelectorAll=q=>q.includes('.game-icon')?[cover]:[];
  let time=100;
  for(const screen of ['battle','night','reward','samsara','start','event','spire']){
    state.screen=screen;const before=move.draws();
    studyFrame(time+=100);studyFrame(time+=120);eq(move.draws(),before+2,screen);eq(item.draws(),move.draws());
  }
  const before=move.draws();modalRoot.classList.contains=()=>true;studyFrame(time+=160);
  eq(move.draws(),before);eq(cover.draws(),1);uiPrefs.motion=false;studyFrame(time+=160);studyFrame(time+=160);eq(cover.draws(),2);
  modalRoot.classList.contains=()=>false;
  for(const id of SKILL_KEYS.concat([]).map(id=>'skill_'+id).concat(
    EQUIP_DB.map(it=>'equip_'+it.id),Object.keys(ITEM_DEF).map(id=>'item_'+id),Object.keys(WINE_DEF).map(id=>'wine_'+id),
    Object.keys(BAG_CLUE_KEYS).map(bagClueIcon),Object.keys(BAG_GIFT_KEYS).map(bagGiftIcon),Object.keys(RIVER_SIGILS).map(key=>'sigil_'+key),
    ['frag_immortal','frag_unknown','frag_skill_huifeng','bag_mana','bag_page','mat_samsara','mat_gold','mat_risk','mat_ore','clue'])){
    const icon=gameIcon(id,'物','#fb9','lg'),dataset={icon:id,model:icon.match(/data-model="([^"]+)"/)?.[1],artifact:icon.match(/data-artifact="([^"]+)"/)?.[1]};
    ok(dataset.model,id);const caption=treasureCaption({dataset,closest:()=>null});ok(caption&&caption[0]&&caption[1],id);
  }
  // Pausing to admire a model must not cost the turn or restart the timer.
  for(const iron of [true,false]){
    reset(iron);seed(4);combatSettings().clock='normal';state.screen='battle';
    const b=state.battle={busy:false,ended:false,paused:false,turn:5,deadlineTurn:5,deadline:Date.now()+3100};
    const stats=JSON.stringify(P);const fake=canvas('skill-huifeng'),original=document.createElement;
    let closed=0;
    document.createElement=()=>({style:{setProperty:noop},firstElementChild:{appendChild:noop},querySelector:()=>({focus:noop}),
      setAttribute:noop,showModal(){this.open=true;},close(){closed++;},remove:noop});
    const icon={dataset:{model:'skill-huifeng',icon:'skill_huifeng'},style:{getPropertyValue:()=>''},isConnected:true,
      cloneNode:()=>({querySelector:()=>fake,removeAttribute:noop})};
    ok(admireTreasure(icon));eq(admireTreasure(icon),false);ok(b.paused);eq(b.deadline,0);eq(b.turn,5);ok(b.remaining>0&&b.remaining<=3100);
    const left=b.remaining;putAwayTreasure();putAwayTreasure();eq(closed,1);eq(b.turn,5);ok(!b.paused&&b.deadline-Date.now()<=left&&b.deadline-Date.now()>left-200);
    eq(JSON.stringify(P),stats);document.createElement=original;
  }
  console.log('PASS live non-modal and covered screens, model captions, quiet mode, timed battle inspection and resume');
});
