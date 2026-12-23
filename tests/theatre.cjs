'use strict';
require('./game-harness.cjs')(function(){
  const stages=new Set();
  function check(place,expect){ assert.equal(place,expect); stages.add(place); }
  for(const n of state.nodes){
    state.layer=n.layer||'mortal';state.currentId=n.id;
    check(battleScenery({source:'map',bg:'wild'}),FIELD_COUNTRY[n.id][0]);
  }
  assert.equal(stages.size,50);
  reset(false);state.currentId='n7';
  startBattle([cloneEnemy('wolf',1)],{source:'map',bg:'wild'});
  check(state.battle.scenery,'ruined');assert.equal(state.battle.bg,'wild');
  reset(false);state.currentId='n4';state.dungeon={key:'temple'};
  startBattle([cloneEnemy('evil_monk',1)],{source:'dungeon',bg:'temple'});
  check(state.battle.scenery,'fallen');assert.equal(state.battle.dungeonKey,null);
  reset(false);state.currentId='n1';
  openEvent({id:'rain_temple',options:[{fn:()=>({battle:['evil_monk'],battleOpts:{bg:'temple'}})}]},'map');
  chooseEventOption(0);check(state.battle.scenery,'fallen');assert.equal(state.battle.source,'map');
  for(const id of ['snow_lamp','rare_old_battlefield','rare_hidden_cave']) stages.add(battleScenery({source:'map'},id));
  const dens={temple:'fallen',sword:'blades',bandit:'palisade',cliff:'abyss',blood:'altar',grave:'tumulus',marsh:'bog',shaolin:'sutra',huashan:'aerie',den_salt_mirror:'reef',immortal:'celestial',moongate:'moonGate',immortal_sword:'skyblades',star_altar:'stars',tianmen:'gates',changan_well:'crypt',zixiao_cave:'chasm',moon_beacon:'dunes',moon_ferry:'tarn',moon_bamboo:'phantom',moon_stars:'meteors'};
  for(const [key,d] of Object.entries(DUNGEONS)){
    state.dungeon={key};check(battleScenery({source:'dungeon',bg:d.bg}),dens[key]);
    check(battleScenery({source:'dungeon',dungeonKey:key,bg:d.bg}),dens[key]);
  }
  check(battleScenery({source:'spireRisk',bg:'temple'}),'spire');
  for(let i=0;i<3;i++)for(const how of ['guard','fight','risk','road','tower']){
    reset(true);const r=state.ironRun;r.step=i*3+1;r.act=i+1;
    if(how==='tower'){r.step=i+10;r.act=4;r.cleared=i;nightFight(r,'tower');}
    else if(how==='road') nightFight(r,'fight');
    else {
      startRiver(r);r.vault.phase=how==='guard'?'guard':'boss';
      const choice=riverScene(r).opts.find(o=>o[3]===(how==='guard'?'challenge':how));
      assert(choice);riverPick(r,choice);
    }
    const expected=how==='tower'?['lanternTower','chimes','lastLight']:how==='road'?['ferry','rainBridge','reeds']:['waterFort','lanterns','copper'];
    check(state.battle.scenery,expected[i]);
  }
  reset(false);startBattle([cloneEnemy('wolf')],{source:'map'});combatSettings().reduced=false;uiPrefs.motion=true;
  const battle=JSON.stringify(state.battle),hero=JSON.stringify(P);
  Math.random=()=>{throw Error('background consumed gameplay RNG');};
  let created=0,paint=0,blits=0,calls=0,shape=0;
  const stack=[],paintOps=new Set();
  function numbers(...params){for(const value of params)if(!Number.isFinite(value))throw Error('invalid canvas coordinate '+value);calls++;}
  function gradient(...coords){numbers(...coords);return {addColorStop(offset,col){assert(offset>=0&&offset<=1);assert.match(col,/^#[a-f0-9]{6}([a-f0-9]{2})?$/i);}};}
  const c={globalAlpha:1,setTransform(...a){paint++;numbers(...a);},save(){stack.push(this.globalAlpha);},restore(){assert(stack.length);this.globalAlpha=stack.pop();},drawImage(img,...a){blits++;numbers(...a);assert(img.width*img.height<1560000);},createLinearGradient:gradient,createRadialGradient:gradient,ellipse(x,y,w,h,...a){assert(w>=0&&h>=0);numbers(x,y,w,h,...a);},fill(){shape++;},stroke(){shape++;},fillRect:numbers,beginPath:noop,closePath:noop,moveTo:numbers,lineTo:numbers,quadraticCurveTo:numbers,bezierCurveTo:numbers,scale:numbers,rotate:numbers,translate:numbers,arc:numbers};
  document.createElement=tag=>{assert.equal(tag,'canvas');created++;return {getContext:()=>c};};
  function paintOne(place){
    const before=paint;shape=0;
    const plate=drawBattleBg(c,place);assert.equal(paint,before+1);assert.equal(stack.length,0);assert(shape>55,place);
    paintOps.add(shape);const still=calls;
    assert.equal(drawBattleBg(c,place),plate);assert.equal(paint,before+1);assert.equal(calls,still+1);
    drawBattleAtmosphere(c,plate,1.73);assert(calls>still+1,place);assert.equal(stack.length,0);
    return plate;
  }
  for(const place of stages)for(const [w,h,hour,weather] of [[960,420,6,'bloodmoon'],[448,589,11,'moon']]){
    CW=w;CH=h;state.shichen=hour;state.weather=weather;const p=paintOne(place);
    assert.equal(p.light.night,hour===11);assert.equal(p.light.id,hour===11?'moon':'sunny');
  }
  CW=2048;CH=420;cvDpr=2;state.shichen=10;
  for(const w of Object.keys(WEATHER_DB)){state.weather=w;paintOne('ruined');}
  assert(paintOps.size>=35);assert.equal(created,1);assert.equal(blits,paint*2);
  combatSettings().reduced=true;const stopped=calls;drawBattleAtmosphere(c,panoramaCache.fight,10);assert.equal(calls,stopped);combatSettings().reduced=false;
  uiPrefs.motion=false;drawBattleAtmosphere(c,panoramaCache.fight,11);assert.equal(calls,stopped);
  assert.equal(JSON.stringify(state.battle),battle);assert.equal(JSON.stringify(P),hero);
  P.mode='iron';state.weather='sunny';state.shichen=6;assert(drawBattleBg(c,'waterFort').light.night);
  console.log('PASS theatre: 50 locations, '+Object.keys(dens).length+' dungeons, events, iron guards/risk/roads/tower, '+stages.size+' motifs, '+paint+' static plates, one buffer, all weather, quiet mode, RNG and battle state');
});
