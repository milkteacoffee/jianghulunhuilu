'use strict';
const run = require('./game-harness.cjs');
run(function firstClass(){
  seed(817);
  const {ok,equal:eq}=assert;
  const savedOpen=openModal;
  let picks,preview,answers,feedback,study;
  turnStrip=noop;
  openModal=function(h,c){
    savedOpen(h,c); modalRoot.firstElementChild={setAttribute:noop};
    picks=Array.from(h.matchAll(/class="wb-form" data-form="(\w+)"/g),m=>({id:m[1],setAttribute:noop}));
    preview=null;
    if(h.includes('id="wbLeafPreview"')){
      preview={scrollIntoView:noop,closest:()=>null,querySelectorAll:sel=>sel==='[data-leaf-answer]'?answers:[],
        querySelector:sel=>sel==='.wb-answer'?feedback:sel==='#wbLeafStudy'?study:null,
        set innerHTML(text){
          if(study)study.isConnected=false;
          this.html=text;
          study=text.includes('id="wbLeafStudy"')?{isConnected:true}:null;
          feedback={classList:{toggle:noop}};
          answers=Array.from(text.matchAll(/data-leaf-answer="(\d)"/g),m=>({dataset:{leafAnswer:m[1]},setAttribute:noop}));
        }};
      preview.innerHTML=h;
    }
  };
  modalRoot.querySelector=sel=>sel==='#wbLeafPreview'?preview:null;
  modalRoot.querySelectorAll=sel=>sel==='.wb-form'?picks:[];
  function start(weapon=null,realm=0){
    reset(false);state.flags.openingDone=state.flags.childhoodDone=true;state.currentId='n1';
    P.weapon=weapon;P.realmId=realm;P.gold=P.pages=0;restoreCombat(P);wbShow('lesson');
  }
  const snapshot=()=>JSON.stringify([P,state.day,state.shichen,wbBook()]);
  for(const [weapon,realm,id,correct] of [[null,0,'poshan',0],[null,0,'huifeng',1],['w_wood',0,'yanhui',1],['w_willow',0,'liehuo',0],['w_oak',0,'hengsao',1],['w_dart',1,'feidao',0],[null,0,'hanyu',0]]){
    start(weapon,realm);
    if(id==='hanyu'){learnSkill('poshan');learnSkill('huifeng');wbShow('lesson');}
    ok(modalHTML.includes('data-icon="skill_'+id+'"'));
    const before=snapshot(),old=study;
    picks.find(btn=>btn.id===id).onclick();
    ok(preview.html.includes(SKILL_DB[id].name));
    old.onclick(); answers[1-correct].onclick();ok(feedback.textContent.includes('再试试'));
    answers[correct].onclick();ok(feedback.textContent.includes('接住了'));eq(snapshot(),before);
    const confirm=study;confirm.onclick();eq(wbBook().lesson.skill,id);eq(P.skills[id],1);
    ok(modalHTML.includes('已携带')&&modalHTML.includes('架招'));ok(!study);
    const after=snapshot();confirm.onclick();answers[correct].onclick();eq(snapshot(),after);
  }
  start();ok(modalHTML.includes('铸剑铺'));awardGear('w_wood');wbShow('lesson');
  ok(modalHTML.includes('行囊里已有'));ok(!picks.some(x=>x.id==='yanhui'));
  equipItem('w_wood');wbShow('lesson');eq(picks[0].id,'yanhui');study.onclick();eq(P.skills.yanhui,1);
  start('w_dart');ok(!picks.some(x=>x.id==='feidao'));state.currentId='n2';
  const away=snapshot();study.onclick();eq(snapshot(),away);wbShow('lesson');ok(!preview);
  console.log('OK first class: seven forms, free retry, stale controls, sword and realm gates, post-lesson replay');
});
