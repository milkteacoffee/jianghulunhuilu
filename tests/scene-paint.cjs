'use strict';
// Exercise actual sprite dispatch (including the production cache), not just the region table.
require('./game-harness.cjs')(function(){
  seed(301);reset(false);state.flags.openingDone=state.immortalUnlocked=true;P.realmId=9;
  const groups=new Map(),signs=new Set(),day={night:false,id:'sunny'},night={night:true,id:'moon'};
  const oldCreate=document.createElement,random=Math.random;
  let current='',sprites=0;
  function canvas(){
    let depth=0,count=0,hash=1;
    const grad={addColorStop:check};
    function check(...args){
      for(const arg of args)if(typeof arg==='number'){
        if(!Number.isFinite(arg))throw Error(current+': invalid canvas geometry');
        hash=(Math.imul(hash,31)+Math.round(arg*13))>>>0;
      }
    }
    const ctx=new Proxy({save(){depth++;},restore(){assert(--depth>=0,current);},measureText:()=>({width:35}),
      createLinearGradient(...args){check(...args);return grad;},createRadialGradient(...args){check(...args);return grad;}},
      {get(o,k){if(k in o)return o[k];return o[k]=function(...args){if(k==='ellipse'||k==='arc')assert(args[2]>=0&&!(k==='ellipse'&&args[3]<0),current);count++;check(...args);};}});
    return {getContext:()=>ctx,signature(){assert.equal(depth,0,current);assert(count>8,current+' empty sprite');return count+':'+hash;}};
  }
  document.createElement=k=>k==='canvas'?canvas():oldCreate(k);
  function remember(key,value){if(!groups.has(key))groups.set(key,new Set());groups.get(key).add(value);}
  const original=countrySign;
  countrySign=function(c,m,o,sun){const ok=original(c,m,o,sun);if(ok)signs.add(o.kind);return ok;};
  try{
    Math.random=()=>{throw Error('scene painting changed gameplay randomness');};
    for(const n of state.nodes){
      state.currentId=n.id;state.layer=n.layer||'mortal';n.hidden=false;n.revealed=true;settleGround();
      const town=!!TOWN_MAPS[n.id],def=TOWN_MAPS[n.id]||LOCAL_MAPS[n.id];
      const m=tileWorld(def.spots,inkSceneryKey(),town,false),done=new Set();
      for(const o of m.actors){
        if(o.group==='span'||o.group==='person'||!o.foot&&done.has(o.kind))continue;
        current=m.key+' '+o.kind+' '+(o.name||'');done.add(o.kind);
        const sprite=tileSprite(m,o,day),sig=sprite.cv.signature();
        assert.equal(sprite,tileSprite(m,o,day));sprites++;
        if(o.group==='house'||o.kind==='cave'||o.kind==='rock'||o.kind==='pine'){
          remember(o.kind,sig);tileSprite(m,o,night).cv.signature();
        }
        if(o===m.points[m.entry]&&m.city)remember('town gate',sig);
      }
      assert(done.has('cave'),m.key);
      m.sprites.clear();
    }
    for(const kind of ['bladeGrave','swords','stupa','bell','brazier','banner','brassWheel','starDial','greatKiln','stockFence','jadeRail','daoLamp','lotusLamp','soulLamp','sutraStone','grave','iceShard','wineCask','herbBed','boltStand'])assert(signs.has(kind),'missing painter '+kind);
    for(const [kind,min] of Object.entries({'town gate':9,inn:9,temple:8,rock:25,cave:50,pine:8}))assert(groups.get(kind)?.size>=min,kind+' repeated drawings: '+groups.get(kind)?.size);
  }finally{document.createElement=oldCreate;Math.random=random;countrySign=original;}
  console.log('PASS outdoor sprite geometry, dispatch and variation',{sprites,signs:signs.size,gates:groups.get('town gate').size,inns:groups.get('inn').size});
});
