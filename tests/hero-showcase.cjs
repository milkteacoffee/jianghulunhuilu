'use strict';
require('./game-harness.cjs')(function testHeroShowcase(){
  // The shared harness normally disables the top bar. Exercise its real event bindings.
  const top = eval('('+html.match(/function renderTopbar\(.*?\n[\s\S]*?\n\}/)[0]+')');
  const buttons = {}, frames = [], draws = [];
  let figure, active = true;
  const lens = lensPerson;
  lensPerson = (...args) => { draws.push([args[4],args[5],args[12].time]); return lens(...args); };
  const ink = [];
  const ctx = new Proxy({}, {get: (o,k) => k in o ? o[k] : (...a) => {
    if(k==='clearRect')ink.length=0;
    if(k==='createLinearGradient'||k==='createRadialGradient')return {addColorStop:noop};
    if(k==='ellipse'||k==='lineTo'||k==='quadraticCurveTo')ink.push([k,...a]);
  }});
  uiPrefs.motion=true;
  requestAnimationFrame = f => frames.push(f);
  playSceneTransition=noop;
  const capture = openModal;
  openModal = (h, cls) => {
    capture(h,cls);
    if(figure)figure.isConnected=false;
    figure=h.includes('id="heroFigure"')?{isConnected:true,width:432,height:600,clientWidth:200,getContext:()=>ctx,
      closest:()=>({classList:{contains:()=>active}}),setPointerCapture:noop}:null;
    buttons['[data-hero-to]']=Array.from(h.matchAll(/<button [^>]*data-hero-to="([^"]+)"[^>]*>/g),m=>({
      isConnected:true,disabled:m[0].includes('disabled'),dataset:{heroTo:m[1]}}));
    buttons['[data-oview]']=Array.from(h.matchAll(/data-oview="([^"]+)"/g),m=>({dataset:{oview:m[1]}}));
  };
  modalRoot.querySelector = s => s==='#heroFigure'?figure:null;
  modalRoot.querySelectorAll = s => buttons[s]||[];
  function frame(t){frames.splice(0).forEach(f=>f(t));}
  function go(key){buttons['[data-hero-to]'].find(b=>b.dataset.heroTo===key).onclick();}
  function view(key){buttons['[data-oview]'].find(b=>b.dataset.oview===key).onclick();}
  function open(iron){
    top(true);
    const id=iron?'nightHero':'charBox';
    assert(topbarEl.innerHTML.includes('id="'+id+'"'));
    node('#'+id).onclick();
    assert(modalHTML.includes('class="char-panel active" data-char-panel="overview"'));
    assert(figure && typeof figure.onpointerdown==='function');
    assert.equal((modalHTML.match(/data-hero-slot=/g)||[]).length,13);
  }
  function icons(){return Array.from(modalHTML.split('data-char-panel="gear"')[0].matchAll(/data-icon="((?:skill|equip)_[^"]+)"/g),m=>m[1]);}
  function checkMotion(){
    const front=JSON.stringify(ink);
    frame(720);assert.notEqual(JSON.stringify(ink),front,'body paths must change');
    const eyes=()=>ink.filter(a=>a[0]==='ellipse'&&a[3]===1.19).length;
    assert.equal(eyes(),2);frame(1400);assert.equal(eyes(),0,'blink');
    frame(7000);assert(draws.at(-1)[0]>.5,'idle turn');
    const pointer={isPrimary:true,button:0,clientX:10,pointerId:2};
    figure.onpointerdown(pointer);figure.onpointerup(pointer);frame(8000);assert.equal(draws.at(-1)[0],.62);
    active=false;frame(8100);assert.equal(frames.length,0,'no hidden loop');active=true;
  }
  for(const [w,h] of [[844,390],[1280,720]]){
    innerWidth=w;innerHeight=h;reset(false);
    open(false);assert.equal(icons().length,0);assert.equal((modalHTML.match(/hero-piece vacant/g)||[]).length,13);
    checkMotion();
    const worn=['w_iron','a_cloth','c_jade','h_star','b_star','s_star'];
    for(const id of worn){assert(awardGear(id));assert(equipItem(id));}
    assert(awardGear('w_wood'));
    const arts=['poshan','yanhui','huifeng','liehuo','tuna','tiebu','ridge_step'];
    for(const id of arts.concat('hengsao'))assert(learnSkill(id));
    open(false);
    assert.deepEqual(icons(),worn.map(k=>'equip_'+k).concat(arts.map(k=>'skill_'+k)),'no spare or unassigned icons');
    go('gear');assert.equal(charTab,'gear');assert(modalHTML.includes('id="dressHero"'));
    for(const key of ['active','inner','move']){open(false);go(key);assert.equal(charTab,'skills');assert.equal(learnedFilter,key);}
    open(false);view('base');assert(modalHTML.includes('六项根基'));view('records');assert(modalHTML.includes('江湖阅历'));
    view('life');assert(modalHTML.includes('行年小传'));
    P.cultivation=REALMS[1].needQi;P.insight=REALMS[1].needInsight;
    open(false);assert.equal((modalHTML.match(/id="charBreakBtn"/g)||[]).length,1);assert.equal(node('#charBreakBtn').onclick,doBreakthrough);
    reset(true);state.ironRun.step=0;open(true);
    assert(buttons['[data-hero-to]'].every(b=>b.disabled));assert.equal(icons().length,0);
    state.ironRun.step=2;learnSkill('poshan');assert(awardGear('w_iron'));assert(equipItem('w_iron'));
    const before=JSON.stringify([P,state.ironRun]);open(true);
    assert.deepEqual(icons(),['equip_w_iron','skill_poshan']);assert(!/data-char-tab="sect"|charAmbition|charBreakBtn/.test(modalHTML));
    checkMotion();view('base');assert(modalHTML.includes('六项根基'));view('records');assert(modalHTML.includes('渡灯阅历'));
    view('show');go('gear');assert.match(modalClass,/\brv-book\b/);assert.match(modalClass,/\bpack-book\b/);
    open(true);go('active');assert.match(modalClass,/\bnd-book\b/);assert.match(modalClass,/\bwu-book\b/);
    frame(8400);assert.equal(frames.length,0);assert.equal(JSON.stringify([P,state.ironRun]),before,'no run progression or loadout changes');
  }
  console.log('PASS hero showcase: both real top-bar routes, 13 live slots, privacy, turn/blink/idle frames, pane links, breakthrough, night isolation');
});
