'use strict';
require('./game-harness.cjs')(function wearDetails(){
  const groups=['teapick','postroad'].map(tag=>['a','h','b','s','c'].map(k=>k+'_'+tag));
  const ids=groups.flat(), eq=assert.equal;
  function paint(dx,dy,pace){
    const paths=[];let depth=0;
    const ctx=new Proxy({save(){depth++},restore(){assert(depth-->0)},
      createLinearGradient(){return {addColorStop:noop}},createRadialGradient(){return {addColorStop:noop}}},
      {get(o,k){return k in o?o[k]:(...args)=>{assert(args.every(Number.isFinite),k);paths.push([k,...args]);};}});
    const rng=Math.random;Math.random=()=>assert.fail('drawing consumed RNG');
    try{lensPerson(ctx,216,565,7.55,dx,dy,pace,true,0,'sunny',false);}finally{Math.random=rng;}
    eq(depth,0);return JSON.stringify(paths);
  }
  for(const iron of [false,true]){
    reset(iron);seed(832);
    const seen=new Set();
    for(let i=0;i<220;i++){
      state.day+=3;
      for(const tier of [1,2]){
        const pool=iron?riverLoot(tier===1?'良':'精',false).map(e=>e.id):gearShopStock({id:'market',town:tier}).ids;
        pool.forEach(id=>seen.add(id));
      }
    }
    const plain=[paint(.62,1,0),paint(-1,0,1.2)];
    for(const id of ids){
      const it=EQUIP_BY_ID[id];assert(seen.has(id),id+' unavailable');eq(setTier(it),-1);assert(!ownsGear(it));
      assert(awardGear(id)&&!awardGear(id)&&equipItem(id));assert(!sellSpare(id));
      assert(paint(.62,1,0)!==plain[0],id+' dressing');assert(paint(-1,0,1.2)!==plain[1],id+' walking');
      assert(stowGear(it.slot));
    }
    for(const group of groups){
      for(const id of group)assert(equipItem(id));
      const old=JSON.parse(JSON.stringify(P));normalizeEquipment(old);
      for(const id of group)eq(old[EQUIP_BY_ID[id].slot],id);
      eq(northCount(),0);paint(0,-1,1.8);
    }
    for(const id of groups[0]){
      const gold=P.gold;assert(sellSpare(id)&&!sellSpare(id));eq(P.gold,gold+gearPrice(EQUIP_BY_ID[id]));
    }
    assert(grantArtifact('a_dou')&&equipItem('a_dou'));eq(northCount(),1);
    assert(equipItem('a_postroad')&&!sellSpare('a_dou'));eq(northCount(),0);
    for(const id of groups[1])assert(stowGear(EQUIP_BY_ID[id].slot));
    assert(paint(.62,1,0)===plain[0]&&paint(-1,0,1.2)===plain[1]);
  }
  console.log('PASS wear: 10 ordinary pieces, shop and vault pools, dressing and motion, normalization, swaps, artifact isolation and resale');
});
