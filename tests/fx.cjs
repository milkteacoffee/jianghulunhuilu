'use strict';
require('./game-harness.cjs')(function duelFeedback(){
  const eq=assert.equal,ok=assert.ok;
  let now=0;
  performance.now=()=>now;
  drawBattleBg=drawBattleAtmosphere=drawPerson=drawMarchParty=drawAura=noop;
  function fight(iron,speed,reduced,n=1){
    reset(iron);seed(43);now=0;uiPrefs.motion=true;
    Object.assign(combatSettings(),{speed,reduced,clock:'normal'});
    if(iron)state.ironRun.busy=true;
    startBattle(Array.from({length:n},()=>cloneEnemy('wolf',1,{hp:5000,atk:2,spd:1,poiseMax:50})),{source:iron?'night':'wild'});
    const b=state.battle;frameDuel(b,538,174);return b;
  }
  function paint(b,ms){
    now=ms;updateFx(.016);
    const labels=[],stack=[];let x=0,y=0;
    const ctx=new Proxy({
      save(){stack.push([x,y]);},restore(){ok(stack.length);[x,y]=stack.pop();},
      translate(a,b){x+=a;y+=b;},fillText(text,a,b,width){labels.push({text,x:x+a,y:y+b,width});},
      createLinearGradient(){return {addColorStop:noop};},createRadialGradient(){return {addColorStop:noop};}
    },{get:(o,k)=>k in o?o[k]:noop});
    drawBattleFrame(ctx,b,now/1000);eq(stack.length,0);
    ok(labels.every(l=>Number.isFinite(l.x+l.y)));return labels;
  }
  for(const iron of [true,false])for(const speed of [1,2,3])for(const reduced of [false,true]){
    const b=fight(iron,speed,reduced,2),[e,t]=b.enemies;
    ensureBattleClock(b);const due=b.deadline,waiting=queue.length;
    eq(applyDamageToEnemy(e,11,true),11);applyPoiseDamage(e,100);
    spawnFloat(e,'眩晕','#ffe28a','stun');e.burnTurns=2;e.burnDmg=4;
    schoolHit(b,e,{flow:{active:true,key:'fist',fire:true,jin:0,mana:0}},null,1);
    eq(b.damage,26);eq(e.burnTurns,0);eq(e.stun,1);
    applyDamageToEnemy(t,12,false);
    const cues=floatTexts.filter(f=>f.target===e);
    eq(cues.map(f=>f.text).join(','),'-11,破势,眩晕,-15');
    eq(cues[3].kind,'引爆');ok(cues[0].crit);eq(floatTexts.at(-1).start,0);
    for(let j=0;j<4;j++){
      if(j)ok(cues[j].start>cues[j-1].start);
      const labels=paint(b,cues[j].start);
      const rows=labels.filter(l=>/^(暴击|破势|眩晕|引爆)/.test(l.text));
      eq(rows.length,Math.min(3,j+1));
      for(let k=1;k<rows.length;k++)ok(rows[k].y-rows[k-1].y>=20,'overlap');
      eq(rows.at(-1).text,['暴击 -11','破势','眩晕','引爆 -15'][j]);
      if(j===0)ok(labels.some(l=>l.text==='第 1 回合'));
    }
    if(reduced)eq(fxShapes.length+fxParticles.length,0);
    eq(queue.length,waiting);eq(b.deadline,due);eq(b.turn,1);
    applyDamageToEnemy(t,t.hp,false);eq(b.selectedUid,e.uid);
    const kill=floatTexts.at(-1);eq(kill.kind,'finish');ok(kill.start>floatTexts.at(-2).start);
    ok(paint(b,kill.start).some(l=>l.text==='击破'));
    paint(b,2000);eq(floatTexts.length,0);
  }
  console.log('PASS open/iron × speeds 1–3 × full/reduced: crit → break → stun → detonation, defeat, clock');
  for(const speed of [1,2,3]){
    const battle=fight(false,speed,false),enemy=battle.enemies[0];
    P.skills.well_square=1;P.activeSkills=['well_square'];P.hit=200;P.mp=500;P.spd=90;
    Math.random=()=>.4;executeSkill('well_square');
    const hits=floatTexts.filter(f=>f.target===enemy&&f.hit);
    eq(hits.length,4);ok(hits.every((f,i)=>!i||hits[i-1].start<f.start));
    ok(battle.damage>0&&battle.busy);eq(battle.damage,hits.reduce((n,h)=>n-Number(h.text),0));
    for(const hit of hits)ok(paint(battle,hit.start).some(l=>l.text.endsWith(hit.text)));
    drain();eq(battle.turn,2);eq(battle.busy,false);
  }
  console.log('PASS live four-strike skill, synchronous damage, ordered contact frames');
  const b=fight(false,3,false,5);
  for(const e of b.enemies)for(let i=0;i<8;i++)applyDamageToEnemy(e,1,i%2===0);
  spawnFloat(null,'-1','#fff');
  for(const [w,h] of [[538,140],[538,205],[844,390],[320,280],[960,420]]){
    frameDuel(b,w,h);const lanes=duelBeats(b,155);eq(lanes.length,6);
    for(let i=0;i<lanes.length;i++){
      const l=lanes[i];ok(l.cx-l.width/2>=0&&l.cx+l.width/2<=CW);ok(l.bottom<l.y-20);
      if(i)ok(lanes[i-1].cx+lanes[i-1].width/2<l.cx-l.width/2);
      for(const e of b.enemies)if(Math.abs(l.cx-e.x)<l.width/2+40)ok(l.bottom+l.size*.6<e.y+15);
    }
  }
  ok(floatTexts.every(f=>f.start<=460/3));
  console.log('PASS simultaneous hits, bounded timing, five-foe lanes, resize, HP clearance');
  for(const iron of [true,false]){
    const b=fight(iron,1,false),e=b.enemies[0];
    executeAction('guard');drain();eq(b.turn,2);eq(b.busy,false);
    ok(paint(b,421).some(l=>l.text==='第 2 回合'));
    let stamp;stageEl.querySelector=()=>({appendChild(el){stamp=el;}});
    applyDamageToEnemy(e,e.hp,true);ok(checkBattleEnd(b));
    if(iron)eq(state.screen,'night');else eq(state.screen,'battle');
    drain();eq(state.screen,iron?'night':'reward');ok(stamp&&stamp.textContent.includes('击破'));
  }
  console.log('PASS turn rotation and last-hit stamp with unchanged settlement timing');
});
