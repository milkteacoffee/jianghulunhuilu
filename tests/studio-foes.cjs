'use strict';

require('./game-harness.cjs')(function studioFoeTests(){
  const ok=assert.ok,eq=assert.equal;
  let failed=0;
  function test(name,fn){
    try{reset(false);studioScope='';studioLocal={seq:1000000000,rows:[]};fn();console.log('PASS '+name);}
    catch(err){failed++;console.error('FAIL '+name,err.stack.slice(0,850));}
  }
  function foe(id,kind,published,extra){
    return Object.assign({id:id,kind:kind,name:'试制敌影'+id,desc:'用于创作敌人定向测试',published:published,
      color:'#c87857',look:'wolf',node:'n1',hp:120,atk:14,def:4,spd:11,exp:37,gold:23,realm:0,poise:28,drop:0,chance:0},extra||{});
  }
  function gear(id,slot,name){
    return {id:id,kind:'gear',name:name,desc:'试战掉落行头',published:false,color:'#c87857',
      slot:slot,family:'sword',rank:'良',setTier:0,atk:1,def:1,maxHp:0,maxMp:0,spd:0,crit:0,price:0};
  }
  function testCanvas(create){
    let serial=0;
    document.createElement=function(tag){
      if(tag!=='canvas')return create(tag);
      const cv={width:0,height:0};
      const gradient={addColorStop:function(){}};
      const context=new Proxy({globalAlpha:1,lineWidth:1,fillStyle:'#000',strokeStyle:'#000'}, {
        get:function(target,key){
          if(key==='canvas')return cv;
          if(Object.prototype.hasOwnProperty.call(target,key))return target[key];
          return function(){return key==='createLinearGradient'||key==='createRadialGradient'?gradient:undefined;};
        },
        set:function(target,key,value){target[key]=value;return true;}
      });
      cv.getContext=function(){return context;};
      cv.toDataURL=function(type){return 'data:'+(type||'image/png')+';base64,c3R1ZGlv'+(++serial);};
      return cv;
    };
    return function(){document.createElement=create;};
  }
  function actualMap(nodeId){
    state.screen='map';state.currentId=nodeId;state.flags.openingDone=true;state.flags.roadClears={};
    state.event=null;state.battle=null;state.trialOwner=null;state.visited[nodeId]=true;
    const node=getNode(nodeId);node.revealed=true;node.hidden=false;state.layer=node.layer||'mortal';
    const spots=LOCAL_MAPS[nodeId]&&LOCAL_MAPS[nodeId].spots;
    ok(Array.isArray(spots)&&spots.length,'configured node has a real local map '+nodeId);
    return tileWorld(spots,'local/'+nodeId,false,false);
  }

  test('register visible published and tester-only draft foes, reject invisible and non-foe rows',()=>{
    studioScope='local';
    const rows=[
      foe(510,'mob',true),
      foe(511,'boss',true,{look:'jiao_king'}),
      foe(1000000000,'mob',false,{name:'本机草稿'}),
      foe(512,'boss',false,{name:'后台测试草稿'}),
      {id:700,kind:'gear',name:'不是敌人',published:true}
    ];
    applyStudioFoes(rows);
    const mob=studioEnemy(510),boss=studioEnemy(511),local=studioEnemy(1000000000),serverDraft=studioEnemy(512);
    ok(mob&&boss&&local&&serverDraft,'test account can read visible custom rows and local drafts');
    eq(mob.name,'试制敌影510');eq(mob.hp,120);eq(mob.atk,14);eq(mob.def,4);eq(mob.spd,11);
    eq(mob.exp,37);eq(mob.realm,0);eq(mob.poise,28);ok(!mob.isBoss);ok(boss.isBoss);
    eq(local.name,'本机草稿');eq(studioEnemy(700),null);
    studioScope='';
    applyStudioFoes(rows);
    ok(studioEnemy(510));ok(studioEnemy(511));
    eq(studioEnemy(1000000000),null);eq(studioEnemy(512),null);
    eq(studioEnemy(0),null);eq(studioEnemy(-1),null);eq(studioEnemy(1.5),null);
  });

  test('preview drafts use uncached enemy drawing and produce PNG data URLs',()=>{
    studioScope='local';
    const registered=foe(520,'mob',true,{color:'#6397ad'});
    applyStudioFoes([registered]);
    const originalCreate=document.createElement,restore=testCanvas(originalCreate);
    try{
      const cacheBefore=JSON.stringify(Object.keys(enemyPrints).sort());
      const draft=foe(0,'mob',false,{name:'未注册草稿',look:'snow_crane',color:'#6397ad'});
      const first=studioPreview(draft);
      ok(/^data:image\/png;base64,/.test(first),'draft preview is PNG data URL');
      eq(JSON.stringify(Object.keys(enemyPrints).sort()),cacheBefore,'draft preview does not touch battle portrait cache');
      const editing=Object.assign({},draft,{id:1000000000,name:'编辑中的草稿',look:'stone_golem',color:'#8b79c7'});
      const second=studioPreview(editing);
      ok(/^data:image\/png;base64,/.test(second),'editing preview is PNG data URL');
      eq(JSON.stringify(Object.keys(enemyPrints).sort()),cacheBefore,'editing preview does not cache draft image');
      ok(/^data:image\/png;base64,/.test(enemyImage(studioEnemy(520))),'registered enemy is accepted by enemyImage');
      eq(studioPreview(Object.assign({},draft,{name:'<img src=x>'})),'','unsafe preview input fails closed');
    }finally{restore();}
  });

  test('configured node foes coexist with native field encounters and drafts stay account-scoped',()=>{
    const publicMob=foe(530,'mob',true,{node:'n2'});
    const publicBoss=foe(531,'boss',true,{node:'n2',look:'ember_tiger'});
    const serverDraft=foe(532,'mob',false,{node:'n2'});
    const localDraft=foe(1000000000,'boss',false,{node:'n2',look:'shadow_ghost'});
    studioScope='local';
    applyStudioFoes([publicMob,publicBoss,serverDraft,localDraft]);
    try{
      const map=actualMap('n2');
      const encounters=roadFoes(map,map.points);
      const keys=[studioEnemy(530).key,studioEnemy(531).key,studioEnemy(532).key,studioEnemy(1000000000).key];
      const custom=encounters.filter(function(item){return keys.indexOf(item.enemy.key)>=0;});
      eq(custom.length,4,'published and account-visible drafts are placed at configured node');
      eq(new Set(custom.map(function(item){return item.enemy.key;})).size,4,'multiple custom enemies can coexist');
      ok(custom.every(function(item){return tileAccess(map,item.p.foot||item.p);}),
        'every custom field marker has a reachable interaction tile');
      eq(encounters.filter(function(item){return keys.indexOf(item.enemy.key)<0;}).length,3,'original three field enemies are retained');
      studioScope='';applyStudioFoes([publicMob,publicBoss,serverDraft,localDraft]);
      const ordinaryMap=actualMap('n2');
      const ordinary=roadFoes(ordinaryMap,ordinaryMap.points).filter(function(item){return keys.indexOf(item.enemy.key)>=0;});
      eq(ordinary.length,2,'ordinary map only shows published custom foes');
      const otherNode=actualMap('n4');
      const elsewhere=roadFoes(otherNode,otherNode.points).filter(function(item){return keys.indexOf(item.enemy.key)>=0;});
      eq(elsewhere.length,0,'custom foes are restricted to their configured node');
    }finally{}
  });

  test('studio mixed battle pays configured gold and cultivation and grants configured gear',()=>{
    studioScope='local';
    const armor=gear(1000000010,'armor','试战玄衣');
    const accessory=gear(1000000011,'accessory','试战玉佩');
    const mob=foe(1000000100,'mob',false,{name:'试战野怪',hp:70,exp:2300,gold:7000,drop:armor.id,chance:100});
    const boss=foe(1000000101,'boss',false,{name:'试战首领',look:'evil_monk',hp:90,exp:1700,gold:6000,drop:accessory.id,chance:100});
    studioLocal={seq:1000000200,rows:[armor,accessory,mob,boss]};
    applyStudioGear(studioLocal.rows);applyStudioFoes(studioLocal.rows);
    const enemies=[studioEnemy(mob.id),studioEnemy(boss.id)];
    ok(enemies.every(Boolean),'custom enemies can be composed for a test battle');
    const originalFactor=realmService.factor,originalWeather=getWeather;
    realmService.factor=function(){return 1;};
    getWeather=function(){return {id:'sunny',name:'晴',expMul:1,atkMul:1,critAdd:0};};
    try{
      const gold=P.gold,qi=P.cultivation;
      startBattle(enemies,{source:'studio',nonLethal:true,canFlee:true});
      ok(state.battle&&state.battle.nonLethal&&state.battle.canFlee,'test battle keeps nonlethal and flee flags');
      const battle=state.battle;
      battle.enemies.forEach(function(enemy){markEnemyDefeated(enemy);});
      winBattle(battle);drain();
      eq(P.gold-gold,13000,'configured silver payout is applied');
      eq(P.cultivation-qi,4000,'configured cultivation payout is applied');
      const ids=[studioGearId(armor.id),studioGearId(accessory.id)];
      ok(P.bagEquip.includes(ids[0]),'mob configured gear drop is granted');
      ok(P.bagEquip.includes(ids[1]),'boss configured gear drop is granted');
      ok(state.rewardData.equips.some(function(item){return item.id===ids[0];}));
      ok(state.rewardData.equips.some(function(item){return item.id===ids[1];}));
    }finally{realmService.factor=originalFactor;getWeather=originalWeather;}
  });

  if(failed)throw Error(failed+' studio foe test(s) failed');
  console.log('PASS studio foes: row visibility, preview cache isolation, configured field placements, mixed battle rewards and gear drops');
});
