'use strict';
// Tile terrain geometry contract: height-aware picking/access and canvas-safe backdrop.
require('./game-harness.cjs')(function(){
  seed(73);reset(false);
  const before=JSON.stringify([P,state]);
  const oldRandom=Math.random;
  const canvasStats={contexts:0,saves:0,restores:0,calls:0,depths:[]};
  const maps=[];
  const finite=(name,args)=>{
    for(const v of args)if(typeof v==='number')assert(Number.isFinite(v),name+' received non-finite number');
  };
  function gradient(...args){
    canvasStats.calls++;finite('gradient',args);
    return {addColorStop:function(...stop){canvasStats.calls++;finite('gradient.addColorStop',stop);}};
  }
  function context(){
    let depth=0;
    canvasStats.depths.push(()=>depth);
    const target={
      save(){depth++;canvasStats.saves++;},
      restore(){assert(depth>0,'canvas restore without save');depth--;canvasStats.restores++;},
      createRadialGradient:gradient,
      createLinearGradient:gradient,
      measureText(){return {width:12};}
    };
    return new Proxy(target,{get(o,k){
      if(k in o)return o[k];
      return function(...args){canvasStats.calls++;finite(String(k),args);};
    },set(o,k,v){o[k]=v;return true;},getOwnPropertyDescriptor(){return {configurable:true,enumerable:true};}});
  }
  function canvas(){
    canvasStats.contexts++;
    const c={width:0,height:0,getContext(){return context();},addEventListener(){},setAttribute(){},style:{},classList:{add(){},remove(){},toggle(){}},isConnected:true};
    return c;
  }
  const oldCreate=document.createElement;
  document.createElement=function(tag){return tag==='canvas'?canvas():oldCreate.call(document,tag);};
  let heightCells=0,stairs=0,cliffs=0,nonZero=0;
  try{
    // Rendering must not consume gameplay randomness or mutate player/world state.
    Math.random=()=>{throw Error('terrain rendering consumed gameplay randomness');};
    for(const town of [true,false])for(const [id,def] of Object.entries(town?TOWN_MAPS:LOCAL_MAPS)){
      const spots=town?riverSeat(def.spots.filter(sp=>!sp.hidden),id):def.spots;
      maps.push(tileWorld(spots,(town?'town/':'local/')+id,town,false));
      for(const sp of def.spots.filter(x=>x.scene))maps.push(tileWorld(sp.scene.spots,'lane/'+id+'_'+sp.id,town,false));
    }
    for(const def of Object.values(INTERIOR_DEFS))maps.push(tileWorld(def.spots,'room/'+def.theme,false,true));
    assert(maps.length>50,'expected populated tile worlds');
    const town=maps.find(m=>m.key==='town/n1');
    for(const [x,y,u,v] of [[2412,577,23,14],[2316,533,20,14]]){
      const hit=tilePick(town,x,y),k=tileKey(town,hit);
      assert.equal(k,tileIndex(town,u,v),'pick the visible wall, not the stairs behind it');
      assert(town.solid[k]&&!tileAccess(town,hit),'wall must block travel');
    }
    for(const m of maps){
      assert(m.tile&&m.solid&&m.paved&&m.floor,m.key);
      for(let k=0;k<m.floor.length;k++){
        const h=tileHeight(m,tilePoint(m,k%m.cols,Math.floor(k/m.cols)).x,tilePoint(m,k%m.cols,Math.floor(k/m.cols)).y);
        assert(Number.isFinite(h)&&h>=0,m.key+' non-finite/negative tile height');
        const kind=m.floor[k];
        if(kind==='stairs'||kind==='cliff'){heightCells++;if(kind==='stairs')stairs++;else cliffs++;assert(h>0,m.key+' '+kind+' must have non-zero height');nonZero++;}
        if(kind==='stairs')assert.equal(m.solid[k],0,m.key+' stair cell became solid');
      }
      assert(m.start&&tileAccess(m,m.start),m.key+' inaccessible start');
      const check=(p,label)=>{if(!p)return;assert(tileAccess(m,p),m.key+' inaccessible '+label);assert(tilePath(m,m.start,p),m.key+' no path to '+label);};
      m.points.forEach(p=>check(p.foot||p,p.name||p.id));
      m.lookouts.forEach(p=>check(p,'lookout'));
      m.foes.forEach(p=>check(p,'foe'));
      // A route must remain in non-solid cells even where its projected Y crosses a rise.
      const destinations=m.points.concat(m.lookouts).map(p=>p.foot||p).filter(p=>tileAccess(m,p));
      for(const to of destinations.slice(0,24)){
        const route=roamCourse(m,m.start,to,m.w,m.h,23);assert(route,m.key+' roamCourse failed');
        for(let d=0;d<=route.length;d+=Math.max(1,route.length/31)){
          const p=route.point(d);assert(districtClear(m,p.x,p.y),m.key+' roamCourse crossed solid');
          const picked=tilePick(m,p.x,p.y-tileHeight(m,p.x,p.y)),key=tileKey(m,picked);
          assert(key>=0&&!m.solid[key],m.key+' tilePick crossed solid');
          assert(tileAccess(m,picked),m.key+' tilePick left reachable ground');
        }
      }
      if(!m.indoor){
        const stairCells=[],cliffCells=[];
        for(let k=0;k<m.floor.length;k++){const p=tilePoint(m,k%m.cols,Math.floor(k/m.cols));if(m.floor[k]==='stairs')stairCells.push(p);if(m.floor[k]==='cliff')cliffCells.push(p);}
        for(const p of stairCells){
          const k=tileIndex(m,p.u,p.v);
          assert(tileAccess(m,p),m.key+' stair tileAccess');
          for(let i=0;i<3;i++){
            const foot=tilePoint(m,p.u,p.v+(i-1)/3),h=tileHeight(m,foot.x,foot.y);
            assert.equal(h,m.levels[k]+[3,0,-3][i],m.key+' tread height');
            assert.equal(tileKey(m,tilePick(m,foot.x,foot.y-h)),k,m.key+' visible stair tread');
            const lip=tilePoint(m,p.u,p.v-.5+(i+1)/3),drop=[3,3,2][i];
            assert.equal(tileKey(m,tilePick(m,lip.x,lip.y-h+drop/2)),k,m.key+' small riser belongs to stair');
          }
          const corners=tileCorners(m,p.u,p.v),next=tileCorners(m,p.u,p.v+1);
          assert.deepEqual(corners[2],next[1],m.key+' right stair landing seam');
          assert.deepEqual(corners[3],next[0],m.key+' left stair landing seam');
        }
        for(const p of cliffCells.slice(0,8)){
          const picked=tilePick(m,p.x,p.y-tileHeight(m,p.x,p.y));assert(Number.isFinite(picked.x+picked.y),m.key+' cliff tilePick NaN');
          assert(!tileAccess(m,p)||m.solid[tileKey(m,p)]===0,m.key+' cliff access crossed solid');
        }
      }
      tileBackdrop(m,!!m.snow);
      assert(m.back&&Number.isFinite(m.back.width)&&Number.isFinite(m.back.height),m.key+' backdrop canvas');
      if(m===town){
        tileBackdrop(m,true);assert(m.snowCap,'snowy stair and cliff pass');
        const wall=tilePoint(m,24,14);
        const lip=tilePoint(m,wall.u,wall.v+.5);
        for(const high of [25,36,47])assert.equal(tileKey(m,tilePick(m,lip.x,lip.y-high)),tileKey(m,wall),'full front face blocks walking');
      }
    }
    assert(heightCells>0&&stairs>0&&cliffs>0,'no stair/cliff terrain cells exercised');
    assert(nonZero===heightCells,'all stair/cliff terrain cells need height');
    assert(canvasStats.contexts>maps.length&&canvasStats.calls>0,'tileBackdrop did not use fake Canvas');
    assert.equal(canvasStats.saves,canvasStats.restores,'Canvas save/restore imbalance');
    assert(canvasStats.depths.every(get=>get()===0),'Canvas context left unbalanced');
  }finally{
    Math.random=oldRandom;document.createElement=oldCreate;
  }
  assert.equal(JSON.stringify([P,state]),before,'terrain checks mutated P/state');
  console.log('PASS tile terrain height, pick/access/roam geometry, backdrop Canvas safety',JSON.stringify({maps:maps.length,heightCells,stairs,cliffs,contexts:canvasStats.contexts,calls:canvasStats.calls}));
});
