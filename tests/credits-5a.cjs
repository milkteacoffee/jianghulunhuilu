// Run against the isolated copy using the shared in-memory save harness.
require('./game-harness.cjs')(function(){
  const {equal,ok}=assert;
  const entry=node('#credit5A');
  function front(){
    state=newState(); P=newPlayer(); state.screen='start'; startStep='save';
    entry.onclick=null; renderStart();
    equal(typeof entry.onclick,'function');
    const markup=stageEl.innerHTML;
    equal(markup.split('id="credit5A"').length,2);
    ok(/<header class="duet-heading">[^]*?id="credit5A" aria-haspopup="dialog"[^]*?<\/header>/.test(markup));
    const nav=markup.match(/<nav class="duet-tools">(.*?)<\/nav>/)[1];
    ok(!nav.includes('credit5A') && nav.includes('openLedger') && nav.includes('duetMotion'));
  }
  function inspect(){
    const before=JSON.stringify([P,state,[...storage]]);
    modalHTML=''; bladePilot.hot=orbitPilot.pressed=true;
    entry.onclick({detail:1});
    equal(modalClass,'credit-book');
    for(const label of ['AI 角色','AI 音乐','AI 剧情','AI 设计','AI 开发','全 AI 制作','AI 辅助谱写，本地合成',
      '听梆镇、渡簿与向来年借雨的云堰','预先制作','不调用 AI 模型','官方评级、质量等级或法律认证',
      'credit-ferry','credit-rain','class="close-btn"']) ok(modalHTML.includes(label),label);
    equal((modalHTML.match(/<dt>/g)||[]).length,5);
    ok(!bladePilot.hot && !orbitPilot.pressed);
    equal(JSON.stringify([P,state,[...storage]]),before);
  }
  front();inspect();
  storage.set(NIGHT_KEY,'unreadable');front();inspect();
  modalHTML='';entry.isConnected=false;entry.onclick({detail:1});equal(modalHTML,'');
  entry.isConnected=true;entry.onclick({detail:2});equal(modalHTML,'');
  startStep='trial';renderStart();ok(!stageEl.innerHTML.includes('credit5A'));
  entry.onclick({detail:1});equal(modalHTML,'');
  equal(storage.get(NIGHT_KEY),'unreadable');
  const description=html.match(/<meta name="description" content="([^"]*)"/)[1];
  ok(description.includes('本地合成') && description.includes('不调用 AI 模型'));
  console.log('PASS 5A title, five credits, static/local disclosure, rebind, stale clicks and save isolation');
});
