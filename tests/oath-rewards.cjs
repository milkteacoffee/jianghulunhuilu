'use strict';
require('./game-harness.cjs')(function oathRewards(){
  const {ok,equal:eq,match,doesNotMatch:absent}=assert;
  const drum=['echoWard','wakePaddle'],gear=['c_lamppath','c_namebook'],sky=['rainweave','furnacestar'];
  const skills=drum.concat(sky),all=skills.concat(gear);
  function start(iron=false){reset(iron);seed(79);currentSlot=1;P.realmId=9;P.spireBest=100;P.gold=10000;}
  function reload(){ok(saveGame(1));ok(loadGame(1));}
  function locked(id){
    eq(oathClaim(id),false,id);ok(oathHint(id));
    if(SKILL_DB[id]){
      P.fragments[id]=99;
      eq(learnSkill(id),false);eq(learnSkill(id,'oath'),false);eq(advanceSkill(id),false);
      eq(learnFromFragments(id),false);eq(P.fragments[id],99);eq(skillFragCost(id),0);
      ok(!P.skills[id]&&!unlearnedSkills(null,6).includes(id));
    }else{
      eq(awardGear(id),false);eq(grantArtifact(id),false);eq(equipItem(id),false);
      ok(!P.artifacts.includes(id)&&!gearCollectionIds().includes(id));
    }
  }
  start();
  const before=JSON.stringify([P,state]);
  for(const id of ['poshan','w_steel','missing']){eq(oathStatus(id),'');eq(oathHint(id),'');eq(oathClaim(id),false);}
  for(const id of all){eq(oathStatus(id),'waiting');ok(oathHint(id));}
  eq(JSON.stringify([P,state]),before,'read-only hints must not create story state');
  all.forEach(locked);
  const index=cxIndex(),overview=id=>index.db.overview.find(r=>r.id===id);
  eq(overview('skills').status,'0 / '+(SKILL_KEYS.length-2));eq(overview('gear').status,'0 / '+(EQUIP_DB.length-1));
  match(overview('skills').kind,/仙阶 0\/4/);
  for(const id of all){
    const row=index.lookup[(gear.includes(id)?'gear:':'skills:')+id];
    ok(row.mask&&!row.done);eq(cxPicture(row),'');eq(row.detail,oathHint(id));
    ok(!index.lookup['items:frag_skill_'+id]);
  }
  const notes=packSupplies('frag',false).join('');absent(notes,/可研习|研习需|织雨分江诀|炉星落指|合更掌|藏流棍/);
  charSkillView='fragments';openCharPanel('skills');absent(modalHTML,/data-frag-learn=/);
  for(const row of spireReady(100))ok(!spireOffers(row).some(it=>all.includes(it.id)));
  for(const id of sky)ok(spireRedeem(20,'skill:'+id));ok(!spireClaimed(20));
  for(let tier=0;tier<SET_NAMES.length;tier++){
    P.huntRealm=tier;ok(!missingPieces(tier).some(it=>gear.includes(it.id)));
    P.shopStock.artifact={day:state.day,open:true,id:gear[0]};ok(!gear.includes(artifactFateStock().id));
    for(const id of gear)ok(!buyFatePiece(id));
  }
  eq(P.gold,10000);ok(awardPiece(5));ok(learnSkill('poshan'));ok(awardGear('w_wood'));
  P.immortalPages=IMMORTAL_FRAG_COST*16;
  for(let i=0;i<15;i++)ok(learnImmortalFragment());
  ok(!learnImmortalFragment());eq(P.immortalPages,IMMORTAL_FRAG_COST);
  for(const id of sky)ok(!P.skills[id]);
  console.log('PASS locked claims, fragments, unlearned pools, tower, market and public rewards');

  for(let side=0;side<2;side++){
    start();const b=wbBook(),h=b.history,s=b.sky,signal=['town','boats'][side],plan=['灯','册'][side];
    const art=drum[side],relic=gear[side],spell=sky[side],picked=[art,relic,spell],lost=[drum[1-side],gear[1-side],sky[1-side]];
    h.drum={signal};h.plan=plan;s.path=['rain','forge'][side];
    for(const id of picked){eq(oathStatus(id),'bound');locked(id);}
    for(const id of lost){eq(oathStatus(id),'lost');match(oathHint(id),/错过/);locked(id);}
    h.drumGift=['boats','town'][side];h.rescue=['册','灯'][side];s.transmitted=spell;
    for(const id of picked)eq(oathStatus(id),'bound');
    h.drumGift=signal;h.rescue=plan;s.vow={end:'结愿'};delete s.transmitted;
    eq(oathStatus(spell),'bound');reload();ok(!P.skills[spell]);
    // Test the live delivery separately from the reload recovery path.
    ok(P.skills[art]&&P.bagEquip.includes(relic));
    start();const book=wbBook();Object.assign(book.history,{drum:{signal},drumGift:signal,plan,rescue:plan});
    Object.assign(book.sky,{path:['rain','forge'][side],vow:{end:'结愿'},transmitted:spell});
    for(const id of picked){eq(oathStatus(id),'earned');eq(oathClaim(id),true);eq(oathClaim(id),false);}
    lost.forEach(locked);
    eq(P.skills[art],1);eq(P.skills[spell],1);eq(P.artifacts.filter(x=>x===relic).length,1);
    ok(P.activeSkills.includes(art)&&P.activeSkills.includes(spell));ok(useCombatSet(0,true));
    eq(moveSchool(art),side?'staff':'fist');ok(skillMatchesWeapon(art,side?'w_oak':null));
    ok(isArtifact(relic));ok(echoList(P).includes(relic));ok(!sellSpare(relic));
    const base=getStats();ok(equipItem(relic));eq(P.accessory,relic);eq(oathClaim(relic),false);
    const worn=getStats();ok(side?worn.spd>base.spd&&worn.atk>base.atk:worn.def>base.def&&worn.regenMp>base.regenMp);
    absent(gearCompare(EQUIP_BY_ID[relic]),/灯契补缺|秘境追寻|undefined/);
    const rows=cxIndex().lookup;
    for(const id of [art,spell]){const row=rows['skills:'+id];ok(row.done&&!row.mask);ok(cxPicture(row).includes('data-model="skill-'+id+'"'));}
    const entry=rows['gear:'+relic];ok(entry.done&&!entry.mask&&cxPicture(entry).includes('data-artifact="'+relic+'"'));
    match(codexShowcaseData(entry).status,/当前佩用/);
    const cv={clientWidth:120,clientHeight:120,dataset:{model:'artifact',artifact:relic}};
    const gradient=()=>({addColorStop:noop}),ctx=new Proxy({canvas:cv,createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>k in o?o[k]:noop});
    cv.getContext=()=>ctx;ok(paintGameModel(cv,710));eq(cv.dataset.modelReady,'1');
    P.fragments[art]=skillFragCost(art);ok(learnFromFragments(art));eq(P.skills[art],2);
    for(const id of IMMORTAL_SKILLS)if(!sky.includes(id))P.skills[id]=5;
    P.immortalPages=IMMORTAL_FRAG_COST;ok(learnImmortalFragment());eq(P.skills[spell],2);ok(!P.skills[sky[1-side]]);
    reload();eq(P.accessory,relic);eq(P.artifacts.length,1);ok(useCombatSet(0,false));ok(P.activeSkills.includes(art));
    if(side){ok(awardGear('w_oak'));ok(equipItem('w_oak'));}
    P.hit=200;P.spd=150;P.mp=35;
    const foe=cloneEnemy('wolf',1,{hp:50000,maxHp:50000,atk:1,spd:1,poise:500,poiseMax:500});
    startBattle([foe],{source:'wild'});const battle=state.battle,target=battle.enemies[0];
    const mp=P.mp,cost=strikeProfile(getStats(),target,art).cost,poise=target.poise;
    executeSkill(art);ok(target.poise<poise);eq(P.mp,mp-cost+(side?7:0));
    if(side)ok(target.debuffDefDown>0);else ok(battle.defending);
    drain();ok(!battle.log.some(x=>/异常/.test(JSON.stringify(x))));
  }
  console.log('PASS both oath paths, payment gate, reload, skill slots, combat effects, equipment and models');

  for(const prior of [[],[sky[0]],[sky[1]],sky]){
    start();delete P.oathLegacy;
    for(const id of prior){P.skills[id]=3;P.activeSkills.push(id);}
    P.fragments.rainweave=30;P.fragments.furnacestar=30;reload();
    for(const id of sky){
      if(prior.includes(id)){eq(oathStatus(id),'earned');eq(P.skills[id],3);ok(P.activeSkills.includes(id));ok(advanceSkill(id));}
      else{eq(oathStatus(id),'waiting');locked(id);}
    }
    wbBook().sky.path='forge';reload();
    for(const id of prior){eq(oathStatus(id),'earned');eq(P.skills[id],4);ok(!oathClaim(id));}
    if(!prior.includes('rainweave'))eq(oathStatus('rainweave'),'lost');
  }
  start();for(const id of ['poshan','huifeng','yanhui','hanyu'])ok(learnSkill(id));
  const slots=P.activeSkills.join();Object.assign(wbBook().history,{drum:{signal:'town'},drumGift:'town'});
  ok(oathClaim('echoWard'));eq(P.activeSkills.join(),slots);ok(setCombatSlot('poshan','active'));ok(setCombatSlot('echoWard','active'));
  start(true);all.forEach(locked);ok(!wbBook());
  start();ok(saveGame(1));const normalKey=slotKey(1),stamp=slotStamp(1);
  returnToTitle(false);ok(studioSwitch('local'));ok(studioQuickStart());ok(slotKey(1)!==normalKey);
  ok(!studioCommit(()=>learnSkill('rainweave')));ok(!studioCommit(()=>awardGear('c_namebook')));
  ok(studioCommit(()=>learnSkill('poshan')));returnToTitle(false);ok(studioSwitch(''));eq(slotStamp(1),stamp);
  console.log('PASS old saves with zero, one or both spells, full slots, night and workshop isolation');
});
