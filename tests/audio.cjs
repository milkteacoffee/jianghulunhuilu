'use strict';
require('./game-harness.cjs')(function(){
  const {equal:eq,ok}=assert;
  reset(false);state.flags.openingDone=true;state.currentId='n1';state.town={id:'n1',sub:null};
  state.screen='map';state.shichen=6;state.weather='sunny';settleGround();
  ok(saveGame(1,true),'建立角色存档');
  const saved=localStorage.getItem(slotKey(1)),player=JSON.stringify(P);
  ok(saved);assert.notEqual(audioPrefKey(),slotKey(1));
  let randomCalls=0;
  Math.random=()=>{randomCalls++;return .5;};

  audioLoadPrefs();
  const defaults={master:.72,music:.34,weather:.2,effects:.46,mute:false};
  assert.deepEqual(audioPrefs,defaults);
  const custom={master:.41,music:.23,weather:.67,effects:.19,mute:true};
  localStorage.setItem(audioPrefKey(),JSON.stringify({...custom,voices:1,voice:true}));
  audioLoadPrefs();assert.deepEqual(audioPrefs,custom,'忽略旧语音偏好');
  audioSavePrefs();assert.deepEqual(JSON.parse(localStorage.getItem(audioPrefKey())),custom);
  Object.assign(audioPrefs,defaults);audioSavePrefs();
  const panel=audioPanelHTML();
  for(const id of ['audioMaster','audioMusic','audioWeather','audioEffects','audioMute'])ok(panel.includes(id),id);
  ok(!/audioVoice|audioPreview|试听|配音|语音/.test(panel));
  eq(typeof audioPreview,'undefined');eq(typeof audioCueVoice,'undefined');eq(typeof audioVoice,'undefined');
  audioPanelBind({querySelector:node});
  function slide(id,value){
    const el=node('#'+id);el.value=String(value);el.oninput();el.onchange();
  }
  const mute=()=>node('#audioMute').onclick();
  const checkedTunes=new Set();
  function checkTrack(expected,where){
    const key=audioTrackKey();
    if(expected!==undefined)eq(key,expected,where);
    if(state.screen!=='battle')ok(!['battle','boss','cloudBattle','cloudBoss'].includes(key),where+' 非战斗场景误播战曲');
    if(checkedTunes.has(key))return;
    ok(typeof key==='string'&&(Object.hasOwn(MAP_SCORES,key)||Object.hasOwn(GAME_TUNES,key)),where+' 缺少曲目 '+key);
    const data=audioAsset(key);
    // The VM has no Buffer/atob. Check the OggS signature and base64 framing, not a particular recording.
    ok(typeof data==='string'&&data.length>1024&&data.length%4===0&&/^T2dnUw[A-Za-z0-9+/]+={0,2}$/.test(data),where+' 无效内嵌 Ogg：'+key);
    checkedTunes.add(key);
  }
  state.place={town:'n1',spot:'inn'};
  for(const [screen,key] of Object.entries({start:'opening',map:'n1',town:'n1',battle:'battle',interior:'interior',dungeon:'dungeon',exam:'valley',spire:'spire',night:'night'})){
    state.screen=screen;checkTrack(key,screen);
  }
  state.place=null;
  eq(Object.keys(MAP_SCORES).length,50);
  eq(new Set(Object.values(MAP_SCORES)).size,50,'地图不能使用同一份录音');
  eq(new Set(Object.values(MAP_TITLES)).size,50,'五十处地图曲名');
  eq([1,12,11,38].map(i=>MAP_TITLES['n'+i]).join(' / '),'百家接梆 / 隔江回桨 / 击鼓借雨 / 云磬答人间');
  eq(NODE_DEFS.length,50);eq(new Set(NODE_DEFS.map(n=>n.id)).size,50);
  for(const n of NODE_DEFS){
    state.screen='map';state.currentId=n.id;state.layer=n.layer||'mortal';
    state.town=TOWN_MAPS[n.id]?{id:n.id,sub:null}:null;
    state.localNode=state.town?null:n.id;
    const sky=state.layer==='immortal',label=n.id+' '+n.name;
    checkTrack(n.id,label);ok(audioPanelHTML().includes(MAP_TITLES[n.id]),'实际曲名 '+label);
    if(n.dungeon){
      state.screen='dungeon';state.dungeon={key:n.dungeon};
      checkTrack(sky?'cloudRuin':'dungeon',label+' 副本');
      state.dungeon=null;
    }
  }
  state.currentId='n47';state.town={id:'n47',sub:null};state.localNode=null;
  state.layer='immortal';state.screen='interior';state.place={town:'n47',spot:'inn'};
  ok(interiorSpot(),'白玉京云客栈');checkTrack('cloudCity','白玉京云客栈');
  state.currentId='n43';state.localNode='n43';state.town=null;state.place={town:'n43',spot:'stele'};
  eq(siteKind(interiorSpot()),'ruin');checkTrack('cloudRuin','太虚渡遗迹');
  for(const [id,spot,key] of [['n1','inn','interior'],['n1','smith','sect'],['n1','stable_service','road'],
    ['n1','office','journey'],['n1','shop','valley'],['n26','hall','sect'],['n31','west','journey'],
    ['n25','entrance','valley'],['n15','cave','dungeon'],['n38','bridge','cloud'],['n47','inn','cloudCity'],
    ['n9','qin','valley'],['n24','yard','sect'],['n47','tower','cloud'],['n38','seal','cloudRuin']]){
    state.currentId=id;state.layer=getNode(id).layer||'mortal';state.localNode=TOWN_MAPS[id]?null:id;
    const room=(TOWN_MAPS[id]||LOCAL_MAPS[id]).spots.find(s=>s.id===spot);
    state.town=TOWN_MAPS[id]?{id,sub:room.scene||null}:null;
    state.place=room.scene?null:{town:id,spot};state.screen=room.scene?'town':'interior';
    checkTrack(key,room.name);state.event={returnTo:state.screen};state.screen='event';
    checkTrack(key,room.name+' 原地事件');state.event=null;
  }
  for(const layer of ['mortal','immortal']){
    state.currentId=layer==='mortal'?'n1':'n47';state.town={id:state.currentId,sub:null};
    state.layer=layer;state.screen='dungeon';state.dungeon={key:'moon_ferry'};checkTrack('night','夜间秘境');
    state.screen='battle';state.battle={isBoss:true};checkTrack(layer==='mortal'?'boss':'cloudBoss','夜境战斗优先');
    state.battle=null;state.screen='reward';checkTrack('night','夜境结算');
    state.screen='map';checkTrack(state.currentId,'离开夜境');state.dungeon=null;
  }
  state.place=null;state.localNode=null;state.layer='mortal';state.currentId='n1';state.town={id:'n1',sub:null};
  state.screen='start';document.hidden=false;
  // Neither API is mandatory; a failed unlock must remain retryable.
  audioUnlock();audioSync();audioPause();audioResume();audioStopAll();

  // Run delayed work in deadline order, including callbacks scheduled by callbacks.
  let now=0,nextId=0;
  const timers=new Map(),media=[],plays=[],sources=[];
  window.setTimeout=(fn,ms=0)=>{timers.set(++nextId,{at:now+ms,fn});return nextId;};
  window.clearTimeout=id=>timers.delete(id);
  performance.now=Date.now=()=>now;
  function tick(ms=700){
    const until=now+ms;
    for(let n=0;n<5000;n++){
      let first;
      for(const [id,t] of timers)if(t.at<=until&&(!first||t.at<first.at))first={id,...t};
      if(!first){now=until;return;}
      now=first.at;timers.delete(first.id);first.fn();
    }
    assert.fail('音频定时器未收敛');
  }
  // Defer resume completion so a play() delayed until after the gesture is observable.
  const resolved={then(fn){setTimeout(fn,0);return this;},catch(){return this;}};
  window.Audio=class {
    constructor(src){this.src=src;this.paused=true;this.volume=1;this.currentTime=0;this.playCalls=0;media.push(this);}
    play(){
      plays.push(this);this.playCalls++;
      if(window.deferMusicTrack&&this.src.endsWith(audioAsset(window.deferMusicTrack))&&!this.pendingPlay){
        this.pendingPlay=true;this.paused=false;
        return {then(){return this;},catch:fn=>{this._rejectPlay=fn;return this;}};
      }
      this.paused=false;return resolved;
    }
    pause(){this.paused=true;}
    finish(){this.paused=true;this.onended?.();}
    rejectPlay(){this.paused=true;this._rejectPlay?.(new Error('deferred fake play rejected'));}
  };
  function param(){
    function set(v){this.value=v;return this;}
    return {value:1,setValueAtTime:set,setTargetAtTime:set,linearRampToValueAtTime:set,exponentialRampToValueAtTime:set,cancelScheduledValues:noop};
  }
  function unit(){return {connect(out){this.out=out;return out;},disconnect(){this.out=null;}};}
  function source(type){
    return {...unit(),type,frequency:param(),active:false,
      start(){sources.push(this);this.active=true;},
      stop(at=0){
        clearTimeout(this.end);
        const finish=()=>{this.active=false;this.onended?.();};
        if(at>now/1000)this.end=setTimeout(finish,at*1000-now);else finish();
      }};
  }
  let contexts=0;
  window.AudioContext=class {
    constructor(){contexts++;this.state='suspended';this.sampleRate=8000;this.destination=unit();}
    get currentTime(){return now/1000;}
    resume(){this.state='running';return resolved;}
    suspend(){this.state='suspended';return resolved;}
    createGain(){return {...unit(),gain:param()};}
    createOscillator(){return source('oscillator');}
    createBufferSource(){return source('buffer');}
    createBuffer(channels,len){const data=Array.from({length:channels},()=>new Float32Array(len));return {getChannelData:i=>data[i]};}
    createBiquadFilter(){return {...unit(),frequency:param(),Q:param()};}
    createStereoPanner(){return {...unit(),pan:param()};}
  };
  function active(channel){
    return sources.filter(s=>{if(!s.active)return false;for(let n=s.out;n;n=n.out)if(n===audioBus[channel])return true;return false;});
  }
  function music(key){
    const el=audioBus.musicEl;
    ok(el&&!el.paused&&el.loop&&el.src.endsWith(audioAsset(key)),'播放 '+key);
    return el;
  }
  function quiet(){
    const count=plays.length,started=sources.length;
    tick(16000);eq(plays.length,count,'延迟任务不重播');eq(sources.length,started,'延迟任务不发声');
    ok(media.every(a=>a.paused),'媒体全部暂停');ok(!sources.some(s=>s.active),'音源全部停止');
  }

  audioSync();eq(plays.length,0);
  audioUnlock({type:'touchend',isTrusted:true});
  const opening=music('opening'),firstPlays=plays.length;
  opening.currentTime=7;audioUnlock();tick();audioUnlock();audioSync();tick();
  eq(contexts,1);eq(plays.length,firstPlays,'重复手势不重播音乐或短句');
  ok(music('opening')===opening);eq(opening.currentTime,7);ok(opening.volume>0);
  state.screen='map';audioSync();ok(opening.paused,'解码或播放回调前已停旧曲');tick();
  const journey=music('n1');ok(!journey.muted);eq(plays.length,2);
  const fullVolume=journey.volume;ok(fullVolume>0);
  eq(active('weather').length,0);
  const journeyPlayCalls=journey.playCalls;journey.currentTime=8.5;
  state.weather='rain';audioSync();tick();
  eq(audioMood().weather,'rain');ok(active('weather').length>0,'下雨启动雨声');
  ok(music('n1')===journey,'天气不切换配乐');
  eq(journey.playCalls,journeyPlayCalls,'天气变化不重新 play 同曲');
  eq(journey.currentTime,8.5,'天气变化保留同曲进度');
  ok(!('voices' in audioPrefs)&&!('voice_rain' in audioBus.decode),'语音不进入声音通路');
  const before=plays.length;audioSync();audioUnlock();tick();eq(plays.length,before);
  eq(journey.volume,fullVolume,'天气不改变音乐音量');
  tick(15000);ok(active('weather').length>0,'长时间下雨续播');
  state.weather='sunny';audioSync();tick();eq(active('weather').length,0,'晴天停止雨声');
  state.weather='rain';audioSync();tick();
  eq(plays.length,before,'转雨不播放短句');eq(journey.volume,fullVolume);
  slide('audioWeather',0);tick(16000);eq(active('weather').length,0);ok(music('n1')===journey);
  slide('audioWeather',20);tick();ok(active('weather').length>0);
  slide('audioMusic',0);tick();ok(journey.paused);ok(active('weather').length>0);
  slide('audioMusic',34);tick();ok(music('n1').volume>0);
  // Zero music volume must stop only the music channel and restore the same element.
  const resumedJourney=music('n1'),resumedCalls=resumedJourney.playCalls;
  slide('audioMusic',0);ok(resumedJourney.paused,'音乐音量为零时暂停媒体');
  slide('audioMusic',34);tick();ok(music('n1')===resumedJourney,'音乐恢复复用原媒体');
  eq(resumedJourney.playCalls,resumedCalls+1,'音乐恢复只启动一次');
  slide('audioEffects',0);audioEffect('hit');eq(active('effects').length,0);
  slide('audioEffects',46);audioEffect('hit');ok(active('effects').length>0);
  slide('audioMaster',0);audioSync();audioUnlock();quiet();
  slide('audioMaster',72);tick();ok(music('n1').volume>0);ok(active('weather').length>0);

  state.screen='battle';audioSync();tick();music('battle');
  ok(plays.every(el=>el.loop),'标题、天气、战斗均无额外短句媒体');
  mute();eq(JSON.parse(localStorage.getItem(audioPrefKey())).mute,true);
  audioUnlock();audioSync();quiet();
  mute();tick();ok(music('battle').volume>0);
  state.screen='interior';state.place={town:'n1',spot:'inn'};audioSync();tick();
  music('interior');eq(audioMood().weather,'rain');
  state.screen='map';state.place=null;audioSync();tick();music('n1');
  // The actual visibility handler pauses the one music element and resumes it once.
  const leave=keepOnLeave;keepOnLeave=()=>{};
  const visibleJourney=music('n1'),visibleCalls=visibleJourney.playCalls;
  document.hidden=true;audioVisibilityChange();ok(visibleJourney.paused,'后台只暂停媒体');
  document.hidden=false;audioVisibilityChange();tick();
  ok(music('n1')===visibleJourney,'回前台复用同一媒体');
  eq(visibleJourney.playCalls,visibleCalls+1,'回前台不叠播');
  ok(music('n1').volume>0);ok(active('weather').length>0);
  let focused=true;document.hasFocus=()=>focused;
  focused=false;audioWindowBlur();ok(visibleJourney.paused);audioUnlock();audioSync();audioVisibilityChange();quiet();
  focused=true;audioWindowFocus();tick();ok(music('n1')===visibleJourney);
  audioPageHide();audioWindowFocus();audioUnlock();audioVisibilityChange();quiet();
  document.hidden=true;audioPageShow();quiet();document.hidden=false;audioVisibilityChange();tick();
  ok(music('n1')===visibleJourney);eq(visibleJourney.playCalls,visibleCalls+3);
  focused=false;audioSync();quiet();focused=true;audioWindowFocus();tick();ok(music('n1')===visibleJourney);
  keepOnLeave=leave;

  // Keep the same character and screen while changing only currentId or only layer.
  function syncTrack(key){
    checkTrack(key,[state.layer,state.currentId,state.screen].join('/'));
    audioSync();tick();return music(key);
  }
  const townMusic=music('n1'),playCount=plays.length;
  townMusic.currentTime=11;state.screen='event';state.event={returnTo:'map'};
  ok(syncTrack('n1')===townMusic,'原地对话复用播放器');
  eq(townMusic.currentTime,11,'原地对话保留进度');
  ok(!plays.slice(playCount).some(el=>el.loop),'原地对话不重复调用 play');
  state.event=null;state.screen='map';state.currentId='n24';syncTrack('n24');
  eq(audioBus.heads.n1,11,'异地切曲保留原曲进度');
  state.currentId='n1';eq(syncTrack('n1').currentTime,11,'回到听梆镇从上次进度续奏');
  state.currentId='n2';syncTrack('n2');
  state.currentId='n6';syncTrack('n6');
  state.layer='immortal';syncTrack('cloud');
  // Same node across the mortal/immortal boundary routes to different beds.
  state.layer='mortal';state.currentId='n2';syncTrack('n2');
  state.layer='immortal';syncTrack('cloud');
  state.currentId='n38';syncTrack('n38');
  state.currentId='n41';syncTrack('n41');
  state.screen='battle';state.battle={isBoss:false};syncTrack('cloudBattle');
  state.battle.isBoss=true;syncTrack('cloudBoss');
  state.layer='mortal';syncTrack('boss');
  state.battle.isBoss=false;syncTrack('battle');
  state.battle=null;state.currentId='n1';
  state.screen='spire';syncTrack('spire');
  state.screen='night';syncTrack('night');
  state.screen='map';syncTrack('n1');
  eq([...checkedTunes].filter(k=>MAP_SCORES[k]).length,50,'50 首独立地图曲可路由');
  for(const key of Object.keys(SCORE_NAMES))ok(GAME_TUNES[key].startsWith('T2dnUw'),key);

  // A pending OGG play must survive weather changes and resume without spawning a second element.
  window.deferMusicTrack='n1';
  state.currentId='n2';syncTrack('n2');
  state.currentId='n1';syncTrack('n1');
  const pending=music('n1'),pendingCalls=pending.playCalls;
  const pendingMedia=media.filter(a=>a.src.endsWith(MAP_SCORES.n1)).length;
  state.weather='sunny';audioSync();tick();
  ok(!pending.paused,'OGG play pending 时不误停');eq(pending.playCalls,pendingCalls);
  const leavePending=keepOnLeave;keepOnLeave=()=>{};
  document.hidden=true;audioVisibilityChange();ok(pending.paused,'后台暂停 pending OGG');
  document.hidden=false;audioVisibilityChange();tick();
  ok(music('n1')===pending,'pending OGG 恢复复用 musicEl');
  eq(pending.playCalls,pendingCalls+1,'pending OGG 恢复只 play 一次');
  eq(media.filter(a=>a.src.endsWith(MAP_SCORES.n1)).length,pendingMedia,'pending OGG 恢复不叠加媒体');
  keepOnLeave=leavePending;window.deferMusicTrack='';

  // Simulate an unsupported audio codec; the synth must continue, then stop cleanly.
  const failed=music('n1'),fallbackStart=sources.length;failed.onerror();
  tick();ok(failed.paused);
  const fallbackSources=sources.slice(fallbackStart),melody=fallbackSources.filter(s=>s.type!=='buffer'&&s.frequency);
  ok(melody.length>=3,'备用音乐有旋律、泛音和低音节点');
  ok(new Set(melody.map(s=>Math.round(s.frequency.value))).size>=2,'备用音乐不是单一风声频率');
  ok(active('music').some(s=>s.frequency.value>180),'备用音乐有明显持续旋律音高');
  tick(5000);ok(active('music').length>0,'备用音乐持续调度');
  const stoppedNotes=active('music');state.screen='battle';audioSync();
  ok(stoppedNotes.every(s=>!s.active),'进入战斗前同步停掉降级旋律');tick();music('battle');
  tick(5000);eq(active('music').length,0,'过期合成任务不串进战斗');
  audioStopAll();quiet();
  eq(randomCalls,0,'音频不得消耗玩法随机数');
  ok(JSON.stringify(P)===player,'音频不修改角色');
  ok(localStorage.getItem(slotKey(1))===saved,'音频偏好不改写角色存档');
  // Enter through the actual battle path (it does not call render), not a screen assignment.
  Math.random=()=>.5;
  const results=[],effect=audioEffect;
  audioEffect=function(id){if(id==='victory'||id==='defeat')results.push(id);effect(id);};
  audioSync();startBattle([cloneEnemy('wolf'),cloneEnemy('rogue')],{source:'map'});
  const b=state.battle;music('battle');
  applyDamageToEnemy(b.enemies[0],9999,false);eq(checkBattleEnd(b),false);eq(results.length,0);
  applyDamageToEnemy(b.enemies[1],9999,false);eq(checkBattleEnd(b),true);checkBattleEnd(b);winBattle(b);
  assert.deepEqual(results,['victory']);
  reset(false);startBattle([cloneEnemy('wolf')],{source:'map',nonLethal:true});
  const spar=state.battle;P.hp=0;checkBattleEnd(spar);checkBattleEnd(spar);
  assert.deepEqual(results,['victory','defeat']);
  state.screen='start';P=null;audioSync();music('opening');
  console.log('PASS audio: 50 maps, buildings, moon dungeons, four battle tracks, no speech, weather, effects, focus, fallback and saves');
});
