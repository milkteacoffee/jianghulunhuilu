'use strict';
require('./game-harness.cjs')(function studioGear(){
  const eq=assert.equal,ok=assert.ok;
  const oldSource=typeof studioSource==='function'?studioSource:null;
  const oldTesting=typeof studioTesting==='function'?studioTesting:null;
  let source='',testing=false;
  studioSource=()=>source;studioTesting=()=>testing;
  function row(id,patch={}){
    return Object.assign({id,kind:'gear',name:'星纹行头'+id,desc:'攻防随身',published:true,color:'#35a7cc',
      slot:'armor',family:'sword',rank:'绝',setTier:4,atk:7,def:9,maxHp:35,maxMp:12,spd:3,crit:8,price:520},patch);
  }
  try{
    reset(false);source='';testing=false;
    const offlineId=studioGearId(1);eq(offlineId,studioGearId(1));ok(offlineId.startsWith('studio_'));
    source='https://realm-a.example';const remoteId=studioGearId(1);ok(remoteId!==offlineId);
    source='';eq(studioGearId(1),offlineId);
    eq(studioGearId(0),null);eq(studioGearId(-1),null);eq(studioGearId(Number.MAX_SAFE_INTEGER+1),null);

    const publicRowId=studioGearId(1);
    eq(applyStudioGear([row(1),row(2,{kind:'artifact',slot:'boots',setTier:7,published:false}),row(3,{published:false}),row(4,{id:1000000000,published:true})]),1);
    ok(EQUIP_BY_ID[publicRowId]);ok(!EQUIP_BY_ID[studioGearId(3)]);
    testing=true;eq(applyStudioGear([row(1),row(2,{kind:'artifact',slot:'boots',setTier:7,published:false}),row(3,{published:false}),row(4,{id:1000000000,published:true})]),4);
    const localDraft=studioGearId(3),testPublished=studioGearId(1000000000);
    ok(EQUIP_BY_ID[localDraft]&&EQUIP_BY_ID[localDraft].testOnly);
    ok(EQUIP_BY_ID[testPublished]&&EQUIP_BY_ID[testPublished].testOnly);
    eq(grantStudioGear(3),true);eq(grantStudioGear(3),false);
    ok(P.bagEquip.includes(localDraft));ok(P.studioGearSnapshots[localDraft]);
    testing=false;applyStudioGear([row(1),row(2,{kind:'artifact',slot:'boots',setTier:7,published:false}),row(3,{published:false})]);
    ok(!studioGearVisibleItems().some(item=>item.id===localDraft));
    ok(!EQUIP_BY_ID[localDraft]);ok(!P.studioGearSnapshots[localDraft]);
    eq(P.bagEquip.includes(localDraft),true);normalizeEquipment(P);eq(P.bagEquip.includes(localDraft),false);

    testing=true;source='';applyStudioGear([row(2,{kind:'artifact',slot:'boots',setTier:7,published:false})]);
    const artifactId=studioGearId(2);ok(grantStudioGear(2));eq(isArtifact(artifactId),true);
    ok(P.artifacts.includes(artifactId));ok(RIVER_ECHO[artifactId]);ok(echoList(P).includes(artifactId));
    const activeEcho=echoList(P)[0];testing=false;eq(setTier(EQUIP_BY_ID[artifactId]),-1);
    ok(!isArtifact(artifactId));eq(equipItem(artifactId),false);testing=true;
    ok(equipItem(artifactId));eq(P.boots,artifactId);eq(setTier(EQUIP_BY_ID[artifactId]),7);
    eq(echoList(P)[0],activeEcho);
    ok(getStats().spd>=11);ok(wearDye(artifactId,'#000000')==='#35a7cc');
    const bladeRow=row(5,{slot:'weapon',family:'hidden',rank:'良',price:240});
    applyStudioGear([bladeRow,row(2,{kind:'artifact',slot:'boots',setTier:7,published:false})]);
    const bladeId=studioGearId(bladeRow.id);ok(grantStudioGear(bladeRow.id));
    const blade=P.armory.find(item=>item.id===bladeId);P.gold=100;P.ore=3;
    ok(temperBlade(blade.uid,bladeId,0));eq(findBlade(blade.uid).plus,1);
    ok(sellGear(bladeId,blade.uid,1));eq(findBlade(blade.uid),undefined);ok(P.gold>100&&P.ore===4);
    const set=GEAR_SLOTS.map((slot,i)=>row(20+i,{kind:'artifact',slot,setTier:3,published:true}));
    applyStudioGear(set);const gearIds=set.map(item=>studioGearId(item.id));
    gearIds.forEach(id=>ok(grantStudioGear(EQUIP_BY_ID[id].studioRowId)));
    gearIds.forEach(id=>ok(equipItem(id)));
    eq(northCount(),6);ok(getStats().regenMp>=2);ok(setLine().includes('惊潮 6/6'));
    ok(cxIndex().lookup['gear:'+gearIds[0]]);
    const held=gearIds[0],stored=JSON.parse(JSON.stringify(P.studioGearSnapshots[held]));
    source='https://realm-b.example';applyStudioGear([]);normalizeEquipment(P);
    eq(EQUIP_BY_ID[held].name,set[0].name);
    source='';applyStudioGear([]);normalizeEquipment(P);normalizeEquipment(P);
    eq(EQUIP_BY_ID[held].name,set[0].name);eq(EQUIP_BY_ID[held].color,set[0].color);
    eq(P.studioGearSnapshots[held].source,stored.source);eq(P.studioGearSnapshots[held].row.name,stored.row.name);eq(northCount(),6);
    state.screen='map';currentSlot=1;ok(saveGame(1));
    for(let cycle=0;cycle<3;cycle++){
      source=cycle%2?'https://realm-b.example':'';
      applyStudioGear([]);ok(loadGame(1));normalizeEquipment(P);normalizeEquipment(P);
      eq(EQUIP_BY_ID[held].name,set[0].name);eq(P.studioGearSnapshots[held].source,stored.source);
      ok(P[set[0].slot]===held||P.armory.some(item=>item.id===held));
      ok(saveGame(1));
    }
    source='';applyStudioGear([]);normalizeEquipment(P);eq(northCount(),6);
    eq(P.weapon,held);ok(getStats().atk>12);
    ok(sellSpare(gearIds[1])===false,'artifacts cannot be sold');

    const damaged=JSON.parse(JSON.stringify(P));damaged.studioGearSnapshots[held].row.atk=100000;
    restoreStudioGear(damaged);ok(!EQUIP_BY_ID[held]||damaged.studioGearSnapshots[held]===undefined);
    const untrusted=JSON.parse(JSON.stringify(P));untrusted.studioGearSnapshots[held].source='00000000000000000000000000000000';
    restoreStudioGear(untrusted);eq(untrusted.studioGearSnapshots[held],undefined);

    const bad=[row(80,{slot:'invalid'}),row(81,{color:'url(javascript:1)'}),row(82,{crit:10000}),row(83,{price:100000}),row(84,{setTier:10}),row(85,{atk:-1})];
    bad.forEach(item=>eq(studioCleanGearRow(item),null));
    const polluted=row(90,{extra:'credential',token:'private'}),clean=studioCleanGearRow(polluted);
    ok(!('extra' in clean)&&!('token' in clean));
    eq(applyStudioGear(null),0);
    console.log('PASS studio-gear: source IDs, strict snapshots, draft isolation, all six slots, combat stats, resonance, color and offline restore');
  }finally{
    if(oldSource)studioSource=oldSource;else delete globalThis.studioSource;
    if(oldTesting)studioTesting=oldTesting;else delete globalThis.studioTesting;
  }
});
