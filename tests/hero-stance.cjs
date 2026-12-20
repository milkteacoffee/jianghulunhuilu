'use strict';
require('./game-harness.cjs')(function(){
  seed(773);reset(false);state.flags.openingDone=true;uiPrefs.motion=false;
  const eq=assert.equal;
  for(const id of ['lu','shen'])Object.assign(state.npcs[id],{active:true,recruited:true,met:true,favor:80});
  P.partyOrder=['lu','shen'];partyRestore();const orig=lineLayout();
  const attacks=new Set(),stats=JSON.stringify(getStats());
  for(const f of PARTY_ARRAYS)for(let q=0;q<9;q++){
    const layout=linePlace(orig,'hero',q);layout.form=f.id;lineSet(layout);partyRestore();
    eq(lineLayout().hero,q);eq(new Set([0,1,2].map(i=>lineCell(lineLayout(),i))).size,3);
    const bonus=marchBonus(lineLayout());attacks.add(f.id+bonus.note);eq(JSON.stringify(getStats()),stats);
    assert(keepLife());assert(loadGame(1));eq(lineLayout().hero,q);
  }
  eq(attacks.size,27);eq(linePlace(orig,'hero',-1),null);eq(linePlace(orig,'hero',9),null);
  const side=linePlace(orig,'hero',lineCell(orig,0));eq(lineCell(side,0),orig.hero);eq(side.seats.length,2);
  const fight=(form,q=7)=>{
    if(state.battle){state.battle=null;state.screen='map';}lineSet(Object.assign(linePlace(orig,'hero',q),{form}));
    startBattle([cloneEnemy('wolf',1,{hp:10000,maxHp:10000,poiseMax:1000})],{source:'dungeon',isBoss:true});
    const b=state.battle,e=b.enemies[0];frameDuel(b,960,420);eq(PLAYER_X,marchSpot(q)[0]);eq(PLAYER_Y,marchSpot(q)[1]);
    for(let i=0;i<2;i++)assert.deepEqual(allySpot(i,2),marchSpot(lineCell(b.layout,i)));
    const profile=strikeProfile(getStats(),e);P.hp=100;P.mp=1;
    const damage=incomingDamage(70,getStats(),b);b.turn=3;seed(9);resolveAllies(b);
    const aid=JSON.stringify([P.hp,P.mp,e.hp,e.poise,b.aidUsed]);P.hp=25;P.mp=0;resolveRoundEnd(b);
    return {profile,damage,aid,hp:P.hp,mp:P.mp};
  };
  const edge=fight('edge'),guard=fight('guard'),spring=fight('spring');
  eq(edge.aid,guard.aid);eq(guard.aid,spring.aid);assert(edge.profile.poise>guard.profile.poise);assert(guard.damage<edge.damage);assert(spring.hp>edge.hp&&spring.mp>edge.mp);
  const rear=fight('edge',0);assert(rear.profile.mult<edge.profile.mult&&rear.profile.crit>edge.profile.crit);
  state.battle=null;state.screen='map';const marks=new Set([heroWearKey()]);
  for(const slot of GEAR_SLOTS){const item=EQUIP_DB.find(x=>x.slot===slot);assert(awardGear(item.id));assert(equipItem(item.id));marks.add(heroWearKey());}
  eq(marks.size,7);const worn=heroWearKey();assert(keepLife()&&loadGame(1));eq(heroWearKey(),worn);
  for(const slot of GEAR_SLOTS)assert(stowGear(slot));assert(marks.has(heroWearKey()));
  reset(true);startBattle([cloneEnemy('wolf',1)],{source:'night'});assert(!state.battle.march&&!state.battle.layout);
  console.log('PASS 27 seat/formation profiles, swaps, saves, hero-only combat effects, six wearable layers, short run isolation');
});
