// Only memory-backed characters. The public book and all three real save slots stay untouched.
'use strict';
require('./game-harness.cjs')(function(){
  function arrive(id){state.screen='town';state.currentId=id;state.town={id:id,sub:null};state.energy=getMaxEnergy();state.layer=getNode(id).layer||'mortal';}
  function pick(id,key){const a=riverOffer(id,key);assert(a,id+' '+key);assert.equal(riverApply(id,a),'');}
  function confirm(id,key){riverChoose(id,key);node('#sealAccept').onclick({detail:1});}
  seed(41);
  for(const id of Object.keys(RIVER_FACES)){
    for(const key of ['hands','silver']){
      reset(false);currentSlot=1;arrive(id);const before=JSON.stringify(P),eng=state.energy;
      assert.equal(riverPage(id),null);riverTalk(id);assert.equal(JSON.stringify(P),before);
      assert.equal(riverSeat(townCurrentSpots(),id).filter(s=>s.riverId).length,1);
      const gold=P.gold;pick(id,key);assert.equal(P.gold,gold-(key==='silver'?6:0));assert.equal(state.energy,eng-(key==='hands'?2:0));
      assert(!riverOffer(id,'silver'));assert(!riverOffer(id,'bloom'));assert.equal(riverStep(id,riverPage(id)),'wait');
      state.day+=RIVER_FACES[id].wait;const ins=P.insight;pick(id,'bloom');assert.equal(P.insight,ins+1);assert(!riverOffer(id,'bloom'));
      pick(id,'take');assert(!riverOffer(id,'send'));assert(!riverOffer(id,'year'));
      const other=id==='n1'?'n3':'n1';arrive(other);const food=P.bag.ration;pick(other,'send');assert.equal(P.bag.ration,food+1);assert.equal(riverPage(id).to,other);assert(!riverOffer(other,'send'));
      arrive(id);state.day=31;pick(id,'year');assert(!riverOffer(id,'year'));assert(!riverOffer(id,'take'));
      state.energy=0;assert(!riverOffer(id,'tea'));state.day+=7;pick(id,'tea');assert.equal(state.energy,2);assert(!riverOffer(id,'tea'));
      assert.equal(JSON.parse(storage.get(slotKey(1))).P.riverLetters.homes[id].old,31);
    }
  }
  reset(false);currentSlot=1;arrive('n1');assert(keepLife());const stamp=storage.get(slotKey(1)),initial=P.gold;
  const write=localStorage.setItem;localStorage.setItem=()=>{throw Error('storage denied')};
  assert(riverApply('n1',riverOffer('n1','silver')));assert.equal(P.gold,initial);assert(!P.riverLetters);assert.equal(storage.get(slotKey(1)),stamp);localStorage.setItem=write;
  const start=state.energy;riverChoose('n1','hands');const stale=node('#sealAccept').onclick;arrive('n3');stale({detail:1});assert(!P.riverLetters);
  arrive('n1');node('#sealAccept').disabled=false;confirm('n1','hands');assert.equal(state.energy,start-2);const done=storage.get(slotKey(1));node('#sealAccept').onclick({detail:1});assert.equal(storage.get(slotKey(1)),done);
  state.day=4;pick('n1','bloom');pick('n1','take');arrive('n3');pick('n3','hands');state.day=9;pick('n3','bloom');pick('n3','take');assert.equal(riverSender(riverHistory()),'n3');arrive('n1');assert(riverOffer('n1','take'));
  const gold=P.gold;storage.set(slotKey(1),'changed');assert(riverApply('n1',riverOffer('n1','send')));assert.equal(P.gold,gold);assert.equal(storage.get(slotKey(1)),'changed');assert.equal(riverSender(riverHistory()),'n3');
  reset(true);assert(!riverHere('n1'));assert(!riverOffer('n1','hands'));reset(false);arrive('n1');state.trialOwner={};assert(!riverHere('n1'));state.trialOwner=null;state.town.sub={};assert(!riverHere('n1'));
  console.log('PASS 18 town paths, year, reply, unsent letters, tea, failure, stale and duplicate actions, isolated modes');
});
