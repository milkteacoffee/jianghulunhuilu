'use strict';
require('./game-harness.cjs')(function(){
  const {equal:eq,ok}=assert;
  reset(false);document.hidden=false;state.screen='start';
  const jobs=[],started=[],media=[];
  let time=0,contexts=0;
  window.atob=data=>{ok(data.startsWith('T2dnUw'));return 'OggS';};
  function param(){
    function set(v){this.value=v;}
    return {value:1,cancelScheduledValues:noop,setValueAtTime:set,setTargetAtTime:set,linearRampToValueAtTime(v,t){this.ramp=t;this.value=v;}};
  }
  function node(){return {connect(out){this.out=out;},disconnect(){this.out=null;}};}
  window.AudioContext=class {
    constructor(){contexts++;this.destination=node();this.state='running';}
    get currentTime(){return time;}
    suspend(){this.state='suspended';}
    resume(){this.state='running';}
    createGain(){return {...node(),gain:param()};}
    createBufferSource(){return {...node(),start(at,offset){this.offset=offset;started.push(this);},stop(){this.stopped=true;}};}
    decodeAudioData(bytes,success,error){
      eq(String.fromCharCode(...new Uint8Array(bytes)),'OggS');
      jobs.push({success,error});
      return {then(ok,fail){Object.assign(jobs[jobs.length-1],{ok,fail});}};
    }
  };
  window.Audio=class {
    constructor(){media.push(this);}
    play(){return {then:resolve=>{this.resolve=resolve;return {catch:reject=>{this.reject=reject;}};}};}
    pause(){this.paused=true;}
  };
  function complete(job,name){
    const buf={name,duration:60,length:2880000,numberOfChannels:2};
    job.success(buf);job.ok(buf);
  }
  audioPrefs.weather=0;audioUnlock();audioSync();audioUnlock();
  eq(contexts,1);eq(jobs.length,2);eq(media.length,0);
  const openingJob=jobs.shift(),voiceJob=jobs.shift();
  complete(openingJob,'opening');complete(voiceJob,'voice_opening');
  const b=audioBus,opening=started[0],voice=started[1];
  eq(started.length,2);eq(opening.loop,true);eq(opening.out.out,b.music);
  eq(voice.out,b.voices);eq(b.voices.out,b.main);eq(b.main.out,b.ctx.destination);
  eq(b.music.gain.value,audioPrefs.music*.32);eq(b.voices.gain.value,audioPrefs.voices);
  const oldEnd=voice.onended;
  time=67;state.screen='battle';audioSync();audioSync();eq(jobs.length,2);
  ok(voice.stopped);ok(!opening.stopped);eq(opening.out.gain.value,1);
  const battleJob=jobs.shift(),battleVoice=jobs.shift();
  state.screen='spire';audioSync();eq(jobs.length,0);
  complete(battleVoice,'voice_battle');complete(battleJob,'battle');
  eq(started.length,2,'过期解码不得启动');eq(jobs.length,1);
  complete(jobs.shift(),'spire');const spire=started[2];
  eq(opening.out.gain.value,0);ok(opening.out.gain.ramp>time);eq(spire.out.gain.value,1);
  drain();ok(opening.stopped);ok(!spire.stopped);
  state.screen='start';audioSync();complete(jobs.shift(),'opening');complete(jobs.shift(),'voice_opening');
  const again=started[3];eq(again.offset,7);eq(again.loop,true);oldEnd();ok(audioVoice);
  audioPrefs.voices=0;audioSync();ok(!audioVoice);eq(b.music.gain.value,audioPrefs.music);
  time=71;audioPause();ok(again.stopped);audioResume();eq(started[5].offset,11);
  time=73;audioPrefs.mute=true;audioSync();ok(started[5].stopped);
  audioPrefs.mute=false;audioSync();eq(started[6].offset,13);eq(jobs.length,0);eq(media.length,0);
  state.screen='battle';audioSync();const cancelled=jobs.shift();
  audioPrefs.music=0;audioSync();complete(cancelled,'battle');eq(started.length,7);
  audioPrefs.music=.5;audioSync();const failed=jobs.shift();failed.error();failed.fail();
  eq(media.length,1);media[0].resolve();drain();eq(media[0].volume,.5*audioPrefs.master);
  state.screen='start';audioSync();ok(!media[0].paused);drain();ok(media[0].paused);
  audioStopAll();drain();ok(started.every(s=>s.stopped));eq(contexts,1);
  console.log('PASS decoded BGM/voice, ducking, stale jobs, ready-only fades, saved loop offsets and media fallback');
});
