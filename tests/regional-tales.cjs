'use strict';
// node tests/regional-tales.cjs [game.html]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const file = process.argv[2] || path.join(__dirname, '../江湖轮回录·玄机卷.html');
const html = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const src = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
new vm.Script(src, {filename: file});
assert.doesNotMatch(src, /\bjy_/);
function before(from, to, includeEnd = false) {
  const start = src.indexOf(from), end = src.indexOf(to, start + from.length);
  assert(start >= 0 && end > start, from + ' … ' + to);
  return src.slice(start, end + (includeEnd ? to.length : 0));
}
function table(name, array = false) {return before('var ' + name + '=', array ? '\n];' : '\n};', true);}
function fn(name) {return before('function ' + name + '(', '\n}', true);}
const g = vm.createContext({
  render(){}, toast(){}, recordLife(){}, checkBreakthrough(){}, artStage:n=>n,
  pick:pool=>pool, combatData:()=>({}), skillFamily:()=>'', skillShortCat:()=>'', isGovSkill:()=>false,
  startBattle(enemies, opts) {g.state.screen='battle'; g.state.battle={enemies, opts};}
});
vm.runInContext([
  table('REALMS',true),table('E_T'),table('SKILL_DB'),table('SKILL_APT'),table('EVENTS',true),
  before('var SKILL_GRADES=', 'function skillReqName('),before('var ART_DB=', 'function artCount('),fn('gainArt'),
  before('var OATH_REWARDS=', 'function oathTotal('),
  fn('learnSkill'),fn('gainExp'),fn('cloneEnemy'),before('function wbOpen(', 'function wbRecord('),
  before('function getRealmObjNow(', '\n'),before('function knownSkill(', '\n'),
  before('var LEGEND_EVENTS=', 'function maybeFateEncounter('),fn('pickEventForNode'),fn('pickDungeonEvent'),
  fn('openEvent'),fn('classicize'),fn('chooseEventOption'),fn('finishEvent'),
  'function clear(def){' + before("if(wbOpen()&&def.key==='huashan'", '\n      }\n    });') + '}'
].join('\n'),g);
const tales=Array.from(g.EVENTS.filter(e=>e.regional));
const legends=tales.filter(e=>e.legend), side=tales.filter(e=>!e.legend);
assert.equal(tales.length,21);
assert.equal(new Set(tales.map(e=>e.id)).size,21);
assert.equal(legends.length,12);
assert.deepEqual(Object.keys(g.LEGEND_EVENTS).sort(), 'n24 n25 n26 n27 n28 n29 n30 n33 n34 n35 n36 n9'.split(' '));
assert.deepEqual(side.map(e=>e.nodes.join('/')).sort(), 'n12 n13 n18 n21 n27 n3/n9 n31 n32 n4'.split(' '));
function fresh(history={},mode='open') {
  g.P={mode,realmId:5,skills:{},activeSkills:[],arts:{},bag:{ration:0},gold:0,pages:0,cultivation:0,insight:0,fame:0};
  g.state={flags:{waybook:{history}},screen:'map'};
}
const snap=()=>JSON.stringify([g.P,g.state.flags]);
const pool=id=>g.pickEventForNode({id}).filter(e=>e.regional);
function play(e,i,back='map') {
  g.openEvent(e,back);
  assert(e.text && e.options[i].label);
  const initial=snap();
  g.chooseEventOption(i);
  if (g.state.battle) {
    assert.equal(snap(),initial,'no reward for entering battle');
    const {opts,enemies}=g.state.battle;
    assert.equal(enemies.length,1); assert(opts.canFlee);
    assert(e.options[i].label.includes(g.E_T[enemies[0].key].name));
    g.state.battle=null; g.state.screen='reward';
    opts.afterWin(); const paid=snap(); opts.afterWin(); assert.equal(snap(),paid);
  }
  assert.equal(g.state.screen,'event');
  const text=g.state.event.result;
  assert(text && !/undefined|NaN/.test(text),e.id);
  assert(g.regionalDone(e.id));
  g.finishEvent(); assert.equal(g.state.screen,back);
  const paid=snap();
  for(const opt of e.options) assert(opt.fn().text);
  assert.equal(snap(),paid,'duplicate reward '+e.id);
  return text;
}
let choices=0, battles=0;
for (const e of tales) {
  fresh({},'iron');
  for (const id of e.nodes) {assert(!pool(id).length); assert(!g.maybeLegendEvent({id}));}
  assert(!g.pickDungeonEvent().includes(e));
  fresh();
  if(e.legend) {
    const n={id:e.nodes[0]};
    g.P.realmId=e.req-1; assert(!g.maybeLegendEvent(n));
    g.P.realmId=e.req; assert(g.maybeLegendEvent(n)); assert.equal(g.state.event.ev,e);
    assert(!g.regionalDone(e.id)); assert(!g.maybeLegendEvent(n));
    g.chooseEventOption(0);g.finishEvent();assert(!g.maybeLegendEvent(n));
  } else for(const id of e.nodes) assert.equal(pool(id).includes(e),!e.clearOnly);
  const keys=new Set();
  for(let i=0;i<e.options.length;i++) {
    fresh();
    g.P.realmId=e.req||0;
    if(e.options[i].label.includes('迎战')) {
      battles++;g.openEvent(e,'local');g.chooseEventOption(i);
      assert(g.state.battle);g.state.battle=null;g.state.screen='map';
      assert(!g.regionalDone(e.id));
      if(e.legend)assert(g.maybeLegendEvent({id:e.nodes[0]}));
    }
    play(e,i,'local');choices++;
    for(const id of Object.keys(g.P.skills))assert(g.skillGrade(id)<=2 && g.skillReqMet(id));
    for(const id of e.nodes)assert(!pool(id).includes(e));
    keys.add(g.state.flags.regionalTales[e.id]);
  }
  assert.equal(keys.size,e.options.length);
}
assert.equal(battles,7);
// Run every pair both ways, saving and restoring flags at the midpoint.
function sequence(a,i,b,j) {
  fresh();
  assert(!play(a,i).includes('捎来的信'));
  g.state.flags=JSON.parse(JSON.stringify(g.state.flags));
  const text=play(b,j);
  assert(text.includes('捎来的信'),a.id+' '+b.id);
  return text.split('捎来的信')[1].split('<br>')[0];
}
assert.equal(g.REGIONAL_LETTERS.length,10);
for(const [first,last] of g.REGIONAL_LETTERS) {
  const a=g.findEventById(first), b=g.findEventById(last);
  const endings=new Set();
  for(let i=0;i<a.options.length;i++)for(let j=0;j<b.options.length;j++) {
    const msg=sequence(a,i,b,j);
    assert.equal(sequence(b,j,a,i),msg);endings.add(msg);
  }
  assert(endings.size>=3,first);
}
for(const signal of ['town','boats',null])for(const rescue of ['册','灯',null]) {
  const h={drum:{signal},rescue}, original=JSON.stringify(h);fresh(h);
  g.state.dungeon={};g.clear({key:'huashan'});
  assert.equal(g.state.dungeon,null);assert.equal(g.state.event.ev.id,'tale_lastSpan');
  g.chooseEventOption(signal==='boats'?1:0);
  const msg=g.state.event.result;
  assert(msg.includes(rescue==='册'?'许砌':rescue==='灯'?'金姑':'暂住'));
  assert(msg.includes(signal==='boats'?'阿楝':signal==='town'?'葛勺':'自家人'));
  assert.equal(JSON.stringify(h),original);
  g.finishEvent();g.clear({key:'huashan'});assert.equal(g.state.screen,'map');
}
fresh({},'iron');g.clear({key:'huashan'});assert(!g.state.event);
fresh();g.P.arts.qin=3; assert(play(g.findEventById('tale_whistle'),0).includes('心得 +1'));
fresh();g.P.skills.heyan=1;assert(play(g.findEventById('tale_slats'),0).includes('残页 +1'));
console.log(`OK: ${legends.length} legends + ${side.length} regional; ${choices} choices; ${battles} battles; ${g.REGIONAL_LETTERS.length} reversible pairs; 9 history combinations`);
