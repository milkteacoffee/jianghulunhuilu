'use strict';
require('./game-harness.cjs')(function(){
  const {equal:eq,ok}=assert;
  reset(false);document.hidden=false;state.screen='start';
  const jobs=[],started=[],media=[],overlap=[];
  let time=0,contexts=0;
  window.atob=data=>{ok(data.startsWith('T2dnUw'));return 'OggS';};
  function param(){
    function set(v){this.value=v;}
    return {value:1,cancelScheduledValues:noop,setValueAtTime:set,setTargetAtTime:set,linearRampToValueAtTime:set};
  }
  function node(){return {connect(out){this.out=out;},disconnect(){this.out=null;}};}
  function checkSilent(stage){
    if(started.some(s=>!s.stopped)||media.some(m=>!m.paused))overlap.push(stage);
  }
  window.AudioContext=class {
    constructor(){contexts++;this.destination=node();this.state='running';}
    get currentTime(){return time;}
    suspend(){this.state='suspended';}
    resume(){this.state='running';}
    createGain(){return {...node(),gain:param()};}
    createBufferSource(){return {...node(),start(at,offset){checkSilent('start');this.offset=offset;started.push(this);},stop(){this.stopped=true;}};}
    decodeAudioData(bytes,success,error){
      checkSilent('decode');eq(String.fromCharCode(...new Uint8Array(bytes)),'OggS');
      jobs.push({success,error});
      return {then(ok,fail){Object.assign(jobs[jobs.length-1],{ok,fail});}};
    }
  };
  window.Audio=class {
    constructor(){this.paused=true;this.currentTime=0;media.push(this);}
    play(){checkSilent('play');this.paused=false;return {then:resolve=>{this.resolve=resolve;return {catch:reject=>{this.reject=reject;}};}};}
    pause(){this.paused=true;}
  };
  function complete(job,name){
    const buf={name,duration:60,length:2880000,numberOfChannels:2};
    job.success(buf);job.ok(buf);
  }
  function fail(job){job.error();job.fail();}
  audioPrefs.weather=0;audioUnlock();audioSync();audioUnlock();
  eq(contexts,1);eq(jobs.length,1,'只解码配乐');eq(media.length,0);
  complete(jobs.shift(),'opening');
  const b=audioBus,opening=started[0];
  eq(started.length,1);eq(opening.loop,true);eq(opening.out,b.music);
  eq(b.music.out,b.main);eq(b.main.out,b.ctx.destination);ok(!b.voices);
  eq(b.music.gain.value,audioPrefs.music);
  time=67;state.screen='battle';audioSync();audioSync();eq(jobs.length,1);
  ok(opening.stopped,'不等战斗曲解码即停旧曲');eq(b.heads.opening,7);
  const battleJob=jobs.shift();
  state.screen='map';audioSync();state.screen='spire';audioSync();eq(jobs.length,0);
  complete(battleJob,'battle');eq(started.length,1,'过期解码不得启动');eq(jobs.length,1);
  complete(jobs.shift(),'spire');const spire=started[1];eq(spire.buffer.name,'spire');
  state.screen='start';audioSync();ok(spire.stopped);complete(jobs.shift(),'opening');
  const again=started[2];eq(again.offset,7);eq(again.loop,true);
  time=71;audioPause();ok(again.stopped);audioResume();eq(started[3].offset,11);
  time=73;audioPrefs.mute=true;audioSync();ok(started[3].stopped);
  audioPrefs.mute=false;audioSync();eq(started[4].offset,13);eq(jobs.length,0);eq(media.length,0);
  state.screen='battle';audioSync();const cancelled=jobs.shift();
  audioPrefs.music=0;audioSync();complete(cancelled,'battle');eq(started.length,5);
  audioPrefs.music=.5;audioSync();const failed=jobs.shift();fail(failed);
  eq(media.length,1);const el=media[0];el.resolve();drain();eq(el.volume,.5*audioPrefs.master);ok(!el.muted);
  el.currentTime=3;state.screen='start';audioSync();ok(el.paused&&el.muted);eq(b.heads.battle,3);
  const back=started.at(-1);ok(!back.stopped);eq(back.offset,13);
  state.screen='battle';audioSync();ok(back.stopped);const staleError=jobs.shift();
  state.screen='start';audioSync();const fromCache=started.at(-1);fail(staleError);
  eq(media.length,1,'离场后的解码失败不能触发媒体降级');ok(!fromCache.stopped);
  state.screen='battle';audioSync();fail(jobs.shift());const pending=media.at(-1);eq(pending.currentTime,3);
  const oldPlay=pending.resolve,oldFail=pending.reject,oldError=pending.onerror;
  audioPageHide();ok(pending.paused);audioPageShow();eq(b.musicEl,pending);
  pending.resolve();oldPlay();oldFail();oldError();ok(!pending.paused&&!pending.muted,'过期回调不得停掉恢复的同一媒体');
  state.screen='start';audioSync();ok(pending.paused);const current=started.at(-1);
  pending.paused=false;pending.resolve();pending.reject();oldError();
  ok(pending.paused&&pending.muted,'迟到的 play 不能串曲');ok(!current.stopped);eq(b.live.source,current);
  state.screen='battle';audioSync();const hidden=jobs.shift();audioWindowBlur();fail(hidden);
  eq(media.length,2,'后台解码失败不再降级');audioWindowFocus();complete(jobs.shift(),'battle');
  eq(started.at(-1).offset,3);eq(b.track,'battle');
  audioStopAll();drain();ok(started.every(s=>s.stopped));eq(contexts,1);
  assert.deepEqual(overlap,[],'每次解码和启动前旧音源均已停止');
  console.log('PASS BGM stream: exclusive playback, stale decode/play/errors, cached offsets and media fallback');
});

// Separate page globals, shared origin signals, and a storage-denied file preview.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||require('node:path').join(__dirname,'..','江湖轮回录·玄机卷.html'),'utf8');
const runtime=html.slice(html.indexOf('var audioPrefs={'),html.indexOf('function openAudioSettings()'));
const pageScript=new vm.Script(runtime+`\n audioAsset=()=>"test";audioPrefs.weather=0;`);
const owners=new Map(),channels=[],messages=[];
function page(local=false){
  const events={},doc={hidden:false,hasFocus:()=>doc.focused,focused:true};
  const ctx={document:doc,state:null,P:null,Date,performance,clearTimeout,setTimeout,
    addEventListener(k,f){events[k]=f;},
    localStorage:{setItem(k,v){if(local)throw Error('disabled');owners.set(k,v);},getItem:k=>owners.get(k)},
    BroadcastChannel:local?undefined:class {
      constructor(){channels.push(this);}
      postMessage(data){for(const ch of channels)if(ch!==this)messages.push(()=>ch.onmessage({data}));}
    },
    Audio:class {play(){this.paused=false;this.onplaying();}pause(){this.paused=true;}}
  };
  ctx.window=ctx;pageScript.runInNewContext(ctx);
  return {ctx,events,doc,playing:()=>!!ctx.audioBus?.musicEl&&!ctx.audioBus.musicEl.paused};
}
const a=page(),b=page(),file=page(true);
a.ctx.audioUnlock();assert(a.playing());
b.ctx.audioUnlock();while(messages.length)messages.shift()();assert(b.playing()&&!a.playing());
a.ctx.audioSync();assert(!a.playing());
a.events.focus();b.events.storage({key:b.ctx.audioOwnerKey,newValue:a.ctx.audioClaimId});
assert(a.playing()&&!b.playing());
a.doc.focused=false;a.events.blur();file.ctx.audioUnlock();assert(!a.playing()&&file.playing());
file.events.pagehide();file.ctx.audioResume();assert(!file.playing());
file.doc.focused=false;file.events.pageshow();assert(!file.playing());
a.doc.focused=true;a.events.focus();assert(a.playing()&&!file.playing());
console.log('PASS independent pages, stale notifications and isolated file preview focus');
