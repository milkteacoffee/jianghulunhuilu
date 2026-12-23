'use strict';
require('./game-harness.cjs')(function(){
  seed(329); uiPrefs.motion=false; currentSlot=1;
  state.flags.openingDone=state.immortalUnlocked=true;
  P.realmId=REALMS.length-1; P.arts.qi=4; P.age=18;
  for(const skill of ['taxue','ridge_step','wind_blades','measure_sky','measure_land'])P.skills[skill]=1;
  state.clearedDungeons={one:true,two:true};
  const eq=assert.equal,styles=new Set(),frames=new Set(),artMarks=new Set();
  const status=()=>[state.energy,state.day,state.shichen,P.gold,P.hp,P.mp,P.insight,P.pages].join('/');
  const original=document.createElement,board=node('#dmapWrap'),pins=[];
  board.appendChild=el=>pins.push(el);
  let depth=0,commands=0,doors=0,lamps=0;
  function context(canvas){
    return new Proxy({canvas},{get(o,k){
      if(k in o)return o[k];
      return o[k]=function(...args){
        for(const arg of args)assert(arg!=null&&(typeof arg!=='number'||Number.isFinite(arg)),String(k));
        if(k==='save')depth++;if(k==='restore')assert(--depth>=0);
        if(k==='ellipse')assert(args[2]>=0&&args[3]>=0);
        if(k==='createRadialGradient'&&args[5]===400)lamps++;
        commands++;
        if(k==='createRadialGradient'||k==='createLinearGradient')return {addColorStop:noop};
      };
    }});
  }
  document.createElement=function(tag){
    const el=original(tag);el.tags=new Set();el.classList.add=x=>el.tags.add(x);
    el.setAttribute=(k,v)=>el.attributes[k]=v;
    if(tag==='canvas'){const c=context(el);el.getContext=()=>c;}
    return el;
  };
  const furnishing=tileFurniture;
  tileFurniture=function(c,k,...args){artMarks.add(k);return furnishing(c,k,...args);};
  function go(id){
    state.dungeon=null;state.town=null;state.place=null;state.currentId=id;state.layer=getNode(id).layer||'mortal';
    state.screen='map';state.visited[id]=true;settleGround();
    for(const sp of TOWN_MAPS[id]?.spots||[])if(sp.hidden)state.flags['town_'+id+'_'+sp.id]=true;
  }
  for(const n of state.nodes){
    const id=n.id;go(id);
    for(const root of (TOWN_MAPS[id]||LOCAL_MAPS[id]).spots)for(const sp of [root,...(root.scene?.spots||[])]){
      const key=siteDungeon(sp);if(!key)continue;
      go(id);const before=status();
      if(root!==sp)assert(townSpotAct(root));
      assert(TOWN_MAPS[id]?townSpotAct(sp):localSpotAct(sp));
      eq(state.screen,'interior');const def=roomDefinition(interiorSpot());
      const m=tileWorld(def.spots,inkSceneryKey(),false,true);styles.add(m.roomArt.style);doors++;
      assert.notEqual(m.site,'cave');assert(!/出洞|岩隙清泉|石扉藏白昼/.test(JSON.stringify(def)));
      assert(!m.actors.some(o=>o.kind==='crystalSpur'||o.kind==='stoneGate'));
      eq(m.points.find(o=>o.id==='use').name,'入秘境');eq(m.points.find(o=>o.id==='light').kind,'oilLamp');
      eq(def.spots.map(s=>s.act).join('/'),'use/talk/light/exit');
      for(const p of m.points)assert(tileAccess(m,p)&&tilePath(m,m.start,p.foot),key+' '+p.id);
      assert(tileAccess(m,tilePoint(m,5,6)),key+' 藏物格');
      if(key==='temple'){
        eq(def.title,'荒寺残殿');eq(def.spots[m.entry].name,'出殿');
        eq(m.points.find(o=>o.id==='detail').kind,'brokenBell');assert(m.actors.some(o=>o.kind==='column'));
        const prior=lamps;visitFixture(sp,'light');assert(state.place.lit);tileBackdrop(m,false);eq(lamps,prior+1);
        assert(keepLife()&&loadGame(1));assert(state.place.lit);eq(interiorSpot().name,sp.name);
        visitFixture(interiorSpot(),'use');eq(state.dungeon.key,key);eq(state.screen,'dungeon');
        assert(keepLife()&&loadGame(1));leaveDungeon();eq(state.screen,'interior');assert(state.place.lit);
      }
      exitInterior();eq(status(),before);eq(depth,0);
    }
  }
  eq(doors,17);eq(styles.size,16);
  const cv=node('#dungeonCanvas'),c=context(cv);
  function redraw(){pins.length=0;renderDungeon();return stageEl.innerHTML;}
  for(const def of Object.values(DUNGEONS)){
    state.screen='dungeon';const rooms=genDungeonRooms(def);state.dungeon={key:def.key,rooms,currentId:rooms[0].id};
    const first=JSON.stringify(state.dungeon),markup=redraw();
    assert(markup.includes('已走过 1/'+rooms.length));assert(markup.includes('已探明 '+rooms.filter(r=>r.seen).length+'/'+rooms.length));
    assert(!markup.includes('洞口'));assert(markup.includes('data-tunnel='));eq(pins.length,rooms.length);
    for(const pin of pins){
      const room=findRoom(rooms,pin.attributes['data-id']);
      eq(pin.tags.has('walked'),room.visited);eq(pin.tags.has('scouted'),room.seen&&!room.visited);
      if(!room.seen)assert(!pin.attributes['aria-label'].includes(DROOM_INFO[room.type].name));
    }
    eq(cv._chamber.key,def.key);assert(cv._chamber.rooms.every(r=>r.seen||r.visited));
    artMarks.clear();const start=commands;
    for(const [w,h] of [[1250,460],[350,510]]){
      cv.width=w;cv.height=h;drawDungeonTerrain(c,w,h,0);const paper=cv._chamber.paper;
      assert(paper&&paper.width===w);drawDungeonTerrain(c,w,h,1);eq(paper,cv._chamber.paper);eq(depth,0);
    }
    assert(artMarks.size&&commands-start>500,def.key);if(def.key==='temple')assert(artMarks.has('brokenBell'));
    frames.add(DEN_ART[def.key].colors.join()+[...artMarks].join());eq(JSON.stringify(state.dungeon),first);
  }
  eq(frames.size,Object.keys(DUNGEONS).length);
  go('n7');state.screen='dungeon';state.energy=9;
  const rooms=genDungeonRooms(DUNGEONS.temple),d=state.dungeon={key:'temple',currentId:rooms[0].id,rooms};
  for(const r of rooms){r.seen=true;if(r!==rooms[0])r.type='rest';}
  const relic=findRoom(rooms,rooms[0].links[0]);relic.type='treasure';
  const caption=redraw();assert(caption.includes('已探明 '+rooms.length+'/'+rooms.length));assert(caption.includes('遗物待取 1'));
  pins.find(p=>p.attributes['data-id']===relic.id).onclick({stopPropagation:noop});
  eq(state.energy,8);eq(d.currentId,relic.id);assert(redraw().includes('已走过 2/'+rooms.length));assert(!relic.cleared);
  bindRoomAction(d,relic);node('#dTreasure').onclick();assert(relic.cleared);assert(!redraw().includes('遗物待取'));
  console.log('PASS threshold continuity, lamp, save and restore, room visibility, click and reward',{doors,styles:styles.size,realms:frames.size,commands});
});
