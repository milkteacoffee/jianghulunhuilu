'use strict';
require('./game-harness.cjs')(function sectPractice(){
  const {ok,equal:eq}=assert;
  const icon=(html,id)=>ok(html.includes('data-icon="'+id+'"'),id);
  const buttons={};
  modalRoot.querySelectorAll=selector=>{
    if(!['[data-gov-learn]','[data-sect-learn]'].includes(selector))return [];
    const attr=selector.slice(1,-1);
    return Array.from(modalHTML.matchAll(new RegExp('<button [^>]*'+attr+'="(\\w+)"[^>]*>','g')),m=>{
      const btn={disabled:m[0].includes('disabled'),getAttribute:k=>k===attr?m[1]:null};
      buttons[m[1]]=btn;return btn;
    });
  };
  window.innerWidth=568;window.innerHeight=320;
  let count=0;
  for(const key of Object.keys(SECT_DB)){
    reset(false);const d=SECT_DB[key],book=SCHOOL_SCROLLS[key];state.currentId=d.node;P.fame=20;
    const before=JSON.stringify(P);openSectJoin(key);eq(JSON.stringify(P),before);
    ok(!modalHTML.includes('data-sect-learn'));ok(modalHTML.includes('问心'));
    for(const {id,need} of sectLessons(key)){
      if(skillGrade(id)<6)icon(modalHTML,'skill_'+id);
      else {ok(!modalHTML.includes(id));ok(!modalHTML.includes(SKILL_DB[id].name));}
      ok(modalHTML.includes(need+' 贡献 · '+skillReqName(id)));
    }
    node('#sectJoinYes').onclick();
    chooseEventOption(state.event.ev.options.findIndex(o=>o.label===book.trial[book.trialKey+1]));finishEvent();
    eq(P.sect,key);eq(P.fame,d.evil?15:20);eq(Object.keys(P.skills).length,0);
    for(const {id,need} of sectLessons(key)){
      count++;P.realmId=skillReqRealm(id)-1;P.sectFame=need;state.shichen=2;
      const locked=sectHall(key);if(skillGrade(id)>=6)ok(!locked.includes(id));
      studySectLesson(id);eq(state.shichen,2);ok(!P.skills[id]);P.realmId++;
      if(need){P.sectFame--;studySectLesson(id);eq(state.shichen,2);ok(!P.skills[id]);P.sectFame++;}
      openCharPanel('sect');icon(modalHTML,'skill_'+id);ok(!buttons[id].disabled);
      const gold=P.gold;buttons[id].onclick();eq(P.skills[id],1);eq(state.shichen,3);eq(P.sectFame,need);eq(P.gold,gold);
      ok(buttons[id].disabled);studySectLesson(id);eq(state.shichen,3);
    }
  }
  console.log('PASS eight trials and '+count+' sect lessons: ID, secrecy, gates, cost, duplicate');
  for(const track of ['civil','mil']){
    reset(false);P[track==='mil'?'militaryRank':'rank']=1;P.gold=0;ok(joinSixDoors(track));
    for(const id of GOV_SKILLS)icon(modalHTML,'skill_'+id);
    node('#sixGovSkill').onclick();
    for(const id of GOV_SKILLS){
      const fee=120+skillGrade(id)*40,old=P.learning||0;
      icon(modalHTML,'skill_'+id);ok(buttons[id].disabled);buttons[id].onclick();ok(!P.skills[id]);eq(P.gold,0);
      P.gold=fee;openGovMartial();const btn=buttons[id];ok(!btn.disabled);ok(modalHTML.includes('data-cost="'+fee+'"'));
      btn.onclick();eq(P.gold,0);eq(P.learning,old+1);eq(P.skills[id],1);btn.onclick();eq(P.learning,old+1);
    }
    node('#govReturn').onclick();ok(modalHTML.includes('已习 3 / 3'));
    retireSixDoors();const before=modalHTML;openGovMartial();eq(modalHTML,before);
  }
  reset(false);P.rank=1;ok(joinSixDoors('civil'));P.gold=500;openGovMartial();const expired=buttons.gongdao;
  retireSixDoors();expired.onclick();eq(P.gold,500);ok(!P.skills.gongdao);
  console.log('PASS both Six Doors branches, silver, repeat purchase and expired badge');
  reset(false);
  for(const npc of Object.values(state.npcs).filter(a=>a.teach)){
    npc.met=true;npc.favor=70;openNpcPanel(npc);icon(modalHTML,'skill_'+npc.teach);
    const lesson=modalHTML.match(/id="npcTeachSkill"[^>]*>(.*?)<\/button>/)[1];
    ok(lesson.includes('2 时辰')&&lesson.includes('15 两')&&lesson.includes(SKILL_DB[npc.teach].name));
  }
  P.skills.liehuo=1;P.activeSkills=['liehuo'];
  for(const key of Object.keys(SCHOOL_BOOK)){
    showSchools(key);icon(modalHTML,'equip_'+SCHOOL_EMBLEM[key]);
    if(key==='saber'||key==='fire')icon(modalHTML,'skill_liehuo');
  }
  P.shopStock={artifact:{day:state.day,open:true,offers:{}}};openMarket('misc');
  ok(P.shopStock.artifact.id);icon(modalHTML,'equip_'+P.shopStock.artifact.id);ok(modalHTML.includes('1280 两'));
  console.log('PASS companion lessons, six school emblems, equipped moves and relic offer');
});
