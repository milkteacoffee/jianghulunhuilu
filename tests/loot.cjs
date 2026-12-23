'use strict';
require('./game-harness.cjs')(function lootTests(){
  const {ok,equal:eq,match}=assert, originalPick=pick;
  const tap=(btn,detail=1)=>btn.onclick({detail});
  const action=(key,detail)=>tap(node('#'+key),detail);
  const json=x=>JSON.stringify(x);
  let buttons=[],slots=[];
  stageEl.querySelectorAll=key=>{
    let kinds=key==='[data-nd]'?['nd']:key.includes('data-loot-gear')?['loot-gear','loot-skill']:[];
    const list=[];
    for(const k of kinds){
      const attr=k.replace(/-(.)/g,(_,c)=>c.toUpperCase());
      for(const a of stageEl.innerHTML.matchAll(new RegExp('data-'+k+'="(\\d+)"','g'))){
        const n={isConnected:true,dataset:{[attr]:a[1]},getAttribute:()=>a[1]};list.push(n);buttons.push(n);
      }
    }
    return list;
  };
  modalRoot.querySelectorAll=key=>{
    if(key!=='[data-loot-slot]')return [];
    slots=Array.from(modalHTML.matchAll(/data-loot-slot="(\d+)"/g),m=>({isConnected:true,dataset:{lootSlot:m[1]}}));return slots;
  };
  function redraw(){buttons=[];if(state.screen==='night')renderNight();if(state.screen==='reward')renderReward();}
  render=redraw;
  const find=(type,i)=>buttons.findLast(b=>b.dataset[type]===String(i));
  function init(iron=false){reset(iron);currentSlot=1;seed(33);pick=originalPick;buttons=[];slots=[];window.innerWidth=568;window.innerHeight=320;}
  function forceGear(id){pick=a=>a.includes(EQUIP_BY_ID[id])?EQUIP_BY_ID[id]:originalPick(a);}
  function win(){const b=state.battle;ok(b);b.enemies.forEach(e=>{e.hp=0;e.alive=false;});winBattle(b);winBattle(b);drain();ok(!state.battle);return b;}
  function fight(den,count=1,afterWin){
    const def=DUNGEONS[den];startBattle(Array.from({length:count},()=>cloneEnemy(def.boss,1,{isBoss:true})),{isBoss:true,dungeonKey:den,source:'dungeon',afterWin});win();
    eq(state.screen,'reward');return state.rewardData;
  }
  function resume(){ok(keepNight());state.screen='start';resumeNight();eq(state.screen,'night');return state.ironRun;}
  init();
  const old=addWeaponInstance('w_clepsydra'),spare=addWeaponInstance('w_clepsydra');old.plus=8;spare.plus=3;ok(equipItem(old.id,old.uid));
  learnSkill('poshan');combatData().practice.poshan=practiceNeed(1)-1;
  state.bounties=[{target:DUNGEONS.temple.boss,title:'<榜>',gold:21,pages:4,fame:9,expire:state.day+1}];
  P.sect='shaolin';P.ambition='zong';P.hp=getStats().maxHp;
  const before=lootBefore();let after=0;
  forceGear('w_clepsydra');Math.random=()=>0;
  startBattle([0,1].map(()=>cloneEnemy(DUNGEONS.temple.boss,1,{isBoss:true})),{source:'dungeon',dungeonKey:'temple',afterWin(){after++;state.screen='map';}});
  state.battle.usedSkills.poshan=true;win();
  const d=state.rewardData;ok(d.firstClear);eq(d.ore,3);eq(d.sect,5);eq(d.fame,9);eq(d.bounties.length,1);
  for(const key of ['gold','pages','insight','fame','ore'])eq(d[key],P[key]-before[key],key);
  eq(d.exp,P.cultivation-before.exp);eq(d.fragments[0].count,P.fragments[d.fragments[0].id]);
  eq(d.items.length,3);d.items.forEach(it=>{eq(it.count,2);eq(P.bag[it.id]-before.bag[it.id],it.count);});
  ok(d.skills.some(x=>x.id==='poshan'&&x.from===1&&x.level===2));ok(d.skills.some(x=>x.id==='tiebu'&&!x.from));
  const gear=d.equips.filter(g=>g.id==='w_clepsydra');eq(gear.length,2);ok(gear[0].uid!==gear[1].uid);ok(gear[0].uid>spare.uid);
  for(const word of ['神器','绝品','首通','实战精进','初掌','已生效','item_potion','金创药 ×2','frag_skill_','skill_tiebu','skill_poshan','sigil_'+d.sigil.id,'mat_gold','mat_insight','mat_ore','&lt;榜&gt;'])ok(stageEl.innerHTML.includes(word),word);
  ok(!stageEl.innerHTML.includes('[object Object]'));ok(!stageEl.innerHTML.includes('undefined'));
  const paid=json(P);redraw();redraw();eq(json(P),paid);ok(!keepLife());
  tap(find('lootGear',1));match(modalHTML,/#1 \+8/);match(modalHTML,/#4 \+0/);match(modalHTML,/攻击 -/);action('lootBack');eq(json(P),paid);
  tap(find('lootGear',1));action('lootWear',2);eq(P.weaponUid,old.uid);const wear=node('#lootWear').onclick;action('lootWear');eq(P.weaponUid,gear[1].uid);eq(findBlade(old.uid).plus,8);eq(findBlade(spare.uid).plus,3);
  tap(find('lootGear',0));action('lootWear');eq(P.weaponUid,gear[0].uid);wear.call(node('#lootWear'),{detail:1});eq(P.weaponUid,gear[0].uid);
  const next=node('#rewardNext').onclick;action('rewardNext');next.call(node('#rewardNext'));eq(after,1);ok(!state.rewardData);ok(!state.afterReward);
  ok(keepLife());ok(loadGame(1));eq(P.weaponUid,gear[0].uid);eq(findBlade(old.uid).plus,8);eq(findBlade(gear[1].uid).plus,0);
  console.log('PASS real first clear, rarity order, stacked drops, bounty totals, practice, two identical blades, repeat clicks, save and reload');
  init();forceGear('a_dragon');awardGear('a_dragon');const dup=fight('temple');eq(dup.converted,60);ok(!dup.equips.some(x=>x.id==='a_dragon'));ok(stageEl.innerHTML.includes('折银 60'));action('rewardNext');const repeat=fight('temple');ok(!repeat.firstClear&&!repeat.sigil);eq(repeat.converted,60);
  init();const moon=fight('moon_beacon');ok(moon.firstClear&&!moon.sigil&&dungeonPassed('moon_beacon'));ok(!state.clearedDungeons.moon_beacon);
  init();forceGear('w_heavy');const lost=fight('temple');const missing=lost.equips[0],copy=addWeaponInstance(missing.id);tap(find('lootGear',0));P.armory=P.armory.filter(g=>g.uid!==missing.uid);action('lootWear');eq(P.weapon,null);ok(findBlade(copy.uid));eq(lootGearState(missing),'');
  init();forceGear('w_heavy');const stale=fight('temple');tap(find('lootGear',0));const other=addWeaponInstance('w_iron');equipItem(other.id,other.uid);action('lootWear');eq(P.weaponUid,other.uid);eq(lootGearState(stale.equips[0]),'bag');
  init();for(const id of ['poshan','liehuo','huifeng','hengsao','guixi','tuna'])learnSkill(id);
  const oldSkills=P.activeSkills.slice(),sk=fight('sword');let i=sk.skills.findIndex(x=>x.id==='yanhui');ok(i>=0);tap(find('lootSkill',i));eq(slots.length,4);eq(json(P.activeSkills),json(oldSkills));tap(slots[2]);eq(P.activeSkills[2],'yanhui');eq(P.activeSkills.length,4);ok(P.skills.huifeng);action('rewardNext');
  const passive=fight('temple');i=passive.skills.findIndex(x=>x.id==='tiebu');tap(find('lootSkill',i));eq(slots.length,2);const main=P.combat.main;tap(slots[1]);eq(P.combat.main,main);eq(P.combat.sub,'tiebu');
  console.log('PASS conversion only, independent moon reward, stale UID/slot rejection, full active slots, main and secondary skill control');
  init();forceGear('a_dragon');const room={id:1,type:'boss',enemies:[cloneEnemy('sword_guard',1)]};const den=state.dungeon={key:'sword',rooms:[room],currentId:1};state.screen='dungeon';bindRoomAction(den,room);action('dBoss');win();ok(state.rewardData.fullAtWin);tap(find('lootGear',0));action('lootWear');action('rewardNext');ok(room.cleared);eq(state.screen,'event');ok(state.flags.swordHiddenDone);
  console.log('PASS actual dungeon button, equipment change, sword guardian follow-up');
  // Current routes offer either the second relic or the ambush bonus, never both.
  for(const route of ['risk','bond']){
    init(true);const run=state.ironRun;run.step=1;startRiver(run);run.vault.phase='boss';run.vault.at=6;run.vault.guardWon=true;
    P.gold=1000;P.ore=10;P.insight=10;P.pages=10;const choice=nightScene(run).opts.findIndex(o=>o[3]===route);ok(choice>=0);nightPick(choice,run.serial);win();
    const d=run.vault.spoils;eq(d.equips.length,1);eq(d.risk,route==='risk'?1:0);eq(!!EQUIP_BY_ID[d.equips[0].id].artifact,route==='bond');
  }
  // An old vault saved before route contracts still pays out the original double reward.
  init(true);let r=state.ironRun;r.step=1;startRiver(r);delete r.vault.route;r.vault.phase='guard';r.vault.at=r.vault.types.indexOf('guard');nightPick(0,r.serial);win();eq(r.vault.phase,'prize');eq(r.vault.spoils.ore,2);ok(!r.vault.spoils.gold);
  const firstOptions=r.vault.loot.map(it=>it.id).join();r=resume();eq(r.vault.loot.map(it=>it.id).join(),firstOptions);
  const arm=r.vault.loot.findIndex(it=>it.slot==='weapon');ok(arm>=0);const firstArm=r.vault.loot[arm];tap(find('nd',arm));eq(P.artifacts.length,0);match(modalHTML,/只收入囊/);action('lootBack');eq(r.vault.phase,'prize');tap(find('nd',arm));const claim=node('#lootWear').onclick;action('lootWear');eq(r.vault.phase,'walk');eq(P.artifacts.length,1);eq(P.weapon,firstArm.id);claim.call(node('#lootWear'),{detail:1});eq(P.artifacts.length,1);
  r.vault.phase='boss';r.vault.at=6;P.hp=30;P.mp=1;const bank=lootBefore();nightPick(1,r.serial);win();eq(r.vault.phase,'clear');let gain=r.vault.spoils;
  eq(gain.risk,1);eq(gain.gold,42);eq(gain.pages,1);eq(gain.insight,2);eq(gain.ore,3);eq(gain.equips.length,2);eq(gain.items[0].id,'manaPotion');eq(gain.hp,P.hp-30);eq(gain.mp,P.mp-1);eq(P.gold-bank.gold,42);ok(stageEl.innerHTML.includes('mat_risk'));
  const bonus=gain.equips.find(g=>g.slot==='weapon');ok(bonus&&bonus.uid);const originalUid=P.weaponUid;const saved=json(gain);r=resume();gain=r.vault.spoils;eq(json(gain),saved);
  tap(find('lootGear',gain.equips.findIndex(g=>g.uid===bonus.uid)));action('lootWear');eq(P.weaponUid,bonus.uid);ok(findBlade(originalUid));
  const seal=nightScene(r).opts[0][4],lv=riverRank(seal),btn=find('nd',0);tap(btn);eq(riverRank(seal),lv+1);ok(r.draft.spoils.sigil);eq(r.denWins,1);tap(btn);eq(riverRank(seal),lv+1);eq(r.denWins,1);
  r=resume();eq(P.weaponUid,bonus.uid);eq(r.draft.spoils.sigil.id,seal);ok(stageEl.innerHTML.includes('skill_'+r.draft.opts[0][4].skill));const choose=find('nd',0);tap(choose);eq(r.step,2);eq(r.forms.length,1);tap(choose);eq(r.step,2);
  console.log('PASS guard choice, boss double reward, actual vitals, unique UID after resume, seal then insight, serial isolation');
  init(true);r=state.ironRun;r.step=1;startRiver(r);r.vault.phase='prize';r.vault.loot=riverLoot(null,true);redraw();tap(find('nd',0));action('lootStore');eq(P.artifacts.length,1);eq(P.weapon,null);eq(r.vault.phase,'walk');
  init(true);r=state.ironRun;r.step=10;nightPick(0,r.serial);win();ok(r.draft.spoils);eq(r.draft.spoils.gold,22);eq(r.draft.spoils.insight,1);eq(r.draft.spoils.risk,0);eq(r.draft.spoils.ore,2);ok(!stageEl.innerHTML.includes('mat_risk'));
  console.log('PASS bag-only reward and normal tower payout');
});
