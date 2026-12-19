'use strict';
// Run from the repository root: node tests/guidance.cjs [game.html]
const run = require('./game-harness.cjs');

run(function guideRegression() {
  seed(713);
  const eq = assert.equal, ok = assert.ok;
  const card = id => wbFind(wbCards(), id);
  function arrive(id) {
    state.currentId = id; state.visited[id] = true; revealAround(id); wbStamp();
  }
  function begin() {
    reset(false); state.flags.openingDone = state.flags.childhoodDone = true; arrive('n1');
  }
  function cycle() {
    ok(saveGame(1, true), 'save'); ok(loadGame(1), 'load'); eq(state.screen, 'map');
  }
  function act(id, i = 0) {
    const c = card(id); ok(wbHere(c), id+' at '+state.currentId);
    const a = c.actions[i]; ok(a, id+' action '+i); wbPerform(id, i, a.label); return a.label;
  }
  function once(id, i = 0) {
    const label = act(id, i); ok(card(id).done, id+' not settled');
    const snapshot = () => JSON.stringify([P, wbBook(), state.day, state.shichen]);
    const before = snapshot(); wbPerform(id, i, label); eq(snapshot(), before, 'duplicate '+id);
    cycle(); ok(card(id).done); eq(card(id).actions.length, 0);
  }
  function click(id) { ok(modalHTML.includes('id="'+id+'"'), id); node('#'+id).onclick(); }
  function text(s) { ok(modalHTML.includes(s), s+' absent: '+modalHTML.slice(0, 650)); }
  const savedOpen = openModal;
  openModal = function(h, c) { savedOpen(h, c); modalRoot.firstElementChild = {setAttribute:noop}; };
  const tabs = [];
  modalRoot.querySelectorAll = function(sel) {
    if (sel !== '[data-wtab]') return [];
    tabs.length = 0;
    for (const m of modalHTML.matchAll(/data-wtab="([a-z]+)"/g)) tabs.push({getAttribute:()=>m[1]});
    return tabs;
  };
  function tab(key) { const btn = tabs.find(t => t.getAttribute() === key); ok(btn, key); btn.onclick(); }

  begin(); P.gold = P.pages = 0; const clock = state.shichen; openQuestLog(0);
  for (const s of ['落霞镇','学武','主线','支线','行程 · 问学','崩山拳','回风腿','不用入城']) text(s);
  ok(!/血魔|心核|云海|仙阶|头一趟担|侠名 \+/.test(modalHTML));
  eq(Object.keys(P.skills).length, 0); eq(wbBook().track, ''); eq(state.shichen, clock);
  tab('story'); text('可选序章'); text('雾起洛水'); tab('job'); text('多出的一寸'); ok(!card('pear'));
  tab('lesson'); click('wbBooks'); text('本次 3 日'); ok(!wbBook().lesson); eq(wbBook().track, '');

  // 按实握筛选，暗器境界未够时只教徒手。无银、无残页仍可自选。
  for (const [weapon, realm, skill, index] of [
    [null,0,'poshan',0], [null,0,'huifeng',1], ['w_hand',0,'poshan',0], ['w_wood',0,'yanhui',0],
    ['w_wood',0,'poshan',1], ['w_willow',0,'liehuo',0], ['w_oak',0,'hengsao',0],
    ['w_dart',0,'poshan',0], ['w_dart',1,'feidao',0]
  ]) {
    begin(); P.gold = P.pages = 0; P.realmId = realm; P.weapon = weapon; restoreCombat(P);
    ok(card('lesson').actions[index].label.includes(SKILL_DB[skill].name), String(weapon));
    if (weapon === 'w_dart' && !realm) ok(!card('lesson').actions.some(a => a.label.includes(SKILL_DB.feidao.name)));
    once('lesson', index); eq(wbBook().lesson.skill, skill); eq(P.skills[skill], 1); eq(P.activeSkills[0], skill);
    eq(Object.keys(P.skills).length, 1); eq(P.weapon, weapon); eq(P.gold, 0); eq(P.pages, 0); eq(wbBook().track, '');
    wbShow('lesson'); text('已携带'); text('第 1 招');
  }
  begin(); learnSkill('poshan'); learnSkill('huifeng'); act('lesson'); eq(wbBook().lesson.skill, 'hanyu');
  begin(); for (const k of ['poshan','huifeng','hanyu','yanhui']) learnSkill(k);
  P.skills.poshan = 4; P.weapon = 'w_wood'; const skills = JSON.stringify(P.skills); once('lesson');
  eq(JSON.stringify(P.skills), skills); eq(wbBook().lesson.end, '已温招');
  begin(); for (const k of ['poshan','huifeng','hanyu','yanhui']) learnSkill(k);
  P.weapon = 'w_willow'; const old = P.activeSkills.join(); wbShow('lesson'); text('四招已满'); once('lesson');
  eq(P.activeSkills.join(), old); eq(P.skills.liehuo, 1); wbShow('lesson'); text('卸招');
  const savedPanel = openCharPanel; let panel = ''; openCharPanel = k => { panel = k; };
  click('wbLearned'); eq(panel, 'skills'); eq(learnedFilter, 'active');
  ok(learnedSkillsHTML().includes('data-toggle-skill="liehuo"')); openCharPanel = savedPanel;
  ok(setCombatSlot('poshan', 'active')); ok(setCombatSlot('liehuo', 'active'));
  cycle(); wbShow('lesson'); text('第 4 招');
  begin(); const stale = card('lesson').actions[0].label, when = state.shichen; P.weapon = 'w_wood';
  wbPerform('lesson', 0, stale); eq(state.shichen, when); ok(!wbBook().lesson);
  arrive('n2'); wbPerform('lesson', 0, card('lesson').actions[0].label); ok(!wbBook().lesson); eq(state.shichen, when);
  wbShow('lesson'); text('落霞镇'); ok(!modalHTML.includes('data-wact='));

  // 两个查访方向 × 两个收尾，回接原纪事及后日谈。
  for (const first of [0,1]) for (const last of [0,1]) {
    begin(); act('drum', first); eq(wbBook().track, 'drum'); cycle();
    const next = first ? 'n3' : 'n2'; eq(card('drum').node, next); eq(pathGuide(card('drum')).step.id, next);
    openQuestLog(0); text('再开'); text(nodeName(next)); const ticks = state.shichen;
    wbPerform('drum', 0, card('drum').actions[0].label); eq(state.shichen, ticks); ok(!card('drum').q.found);
    arrive(next); act('drum'); eq(card('drum').node, 'n1'); text('船票'); cycle(); arrive('n1');
    once('drum', last); eq(P.fame, last ? 0 : 1); eq(P.insight, last ? 2 : 1); eq(wbBook().track, '');
    wbShow('story', 'drum'); click('wbThread'); text('任选两处');
    eq(placeKnown(getNode('n7')), first === 0); eq(card('thread').node, first ? 'n2' : 'n7');
    eq(pathGuide(card('thread')).step.id, 'n2');
    arrive('n2'); eq(card('thread').node, 'n7'); arrive('n7'); wbShow('story', 'thread'); text('入秘境');
    state.clearedDungeons.temple = true; eq(card('thread').node, 'n5'); state.clearedDungeons.sword = true;
    state.flags.story1Done = state.flags.story2Done = true; eq(card('thread').node, 'n11');
    ok(card('manifest').story.includes(last ? '叩响' : '更梆')); arrive('n12'); act('manifest', first); cycle();
    arrive(first ? 'n9' : 'n19'); act('manifest'); eq(wbBook().history.rescue, first ? '册' : '灯');
    state.clearedDungeons.blood = true; state.flags.bloodTrueDone = true;
    ok(card('dawn').story.includes(last ? '敲篙' : '收梆')); arrive('n12'); once('dawn');
  }
  // 支线两条走法 × 两种回访；学过与未学过都有路。
  for (const route of [0,1]) for (const end of [0,1]) {
    begin(); if (end) act('lesson'); const rations = P.bag.ration;
    act('pole', route); ok(!card('pear')); eq(card('pole').node, route ? 'n3' : 'n2'); cycle();
    arrive(card('pole').node); act('pole'); if (!route) eq(card('pole').q.log.at(-1).includes('骆娘'), !!end);
    cycle(); arrive('n1'); once('pole'); eq(P.learning, route); eq(P.bag.ration, rations+1-route);
    wbShow('job', 'pole'); click('wbPear'); text('头一趟担'); eq(card('pear').node, route ? 'n3' : 'n2');
    arrive(card('pear').node); once('pear', end); eq(P.fame, 1-end); eq(P.insight, 2+end); eq(P.totalKills, 0);
  }
  begin(); pathTrack('aim_kit'); act('lesson'); act('pole'); act('drum', 1); cycle();
  eq(wbBook().track, 'aim_kit'); openQuestLog(0); text('六器补缺'); pathTrack('pole'); cycle();
  arrive('n2'); act('pole'); eq(wbBook().track, 'pole'); arrive('n3'); act('drum'); eq(wbBook().track, 'pole');
  arrive('n1'); once('drum'); eq(wbBook().track, 'pole'); pathTrack(''); once('pole'); eq(wbBook().track, '');
  begin(); pathTrack('lesson'); arrive('n2'); openQuestLog(); text('落霞镇');
  arrive('n1'); once('lesson'); eq(wbBook().track, ''); eq(wbBook().pathPinned, false);
  begin(); act('ash'); eq(wbBook().track, 'ash'); act('drum'); act('lesson'); eq(wbBook().track, 'ash');
  pathTrack(''); arrive('n2'); act('drum'); eq(wbBook().track, '');

  // 旧卷既有纪事不补选，已在路上的序章亦不因先破秘境而丢失。
  begin(); state.flags.waybook = {jobs:{}, history:{sign:'拓符'}, track:'thread'};
  state.clearedDungeons.temple = true; cycle(); ok(!card('drum')); eq(wbBook().history.sign, '拓符');
  eq(wbTracked(wbCards()).id, 'thread'); act('lesson'); eq(wbBook().track, 'thread');
  begin(); act('drum'); state.clearedDungeons.temple = true; cycle(); eq(card('drum').node, 'n2');
  begin(); P.clues.push('血魔密令'); ok(!card('drum')); eq(card('thread').node, 'n11');
  begin(); state.flags.bloodTrueDone = true; state.clearedDungeons.blood = true; cycle(); ok(!card('drum')); ok(card('thread').done);
  begin(); for (const id of ['lesson','drum','thread','pole','ash','bell','ink','reed']) {
    pathTrack(id); wbShow(); for (const n of state.nodes.filter(x => !placeKnown(x))) ok(!modalHTML.includes(n.name), id+' leaked '+n.id);
    if (id === 'bell') ok(!modalHTML.includes('80 两'));
  }
  begin(); openQuestLog(); click('wbBooks'); runLifePlan('study', 3); eq(P.practice.study, 3); ok(!wbBook().lesson);
  eq(P.totalKills, 0); eq(pathDates(30).length, 0); P.age = 30; retireLife(); click('sealLife'); eq(state.deathStats.reason, '归隐');
  reset(true); const hero = JSON.stringify(P); eq(wbCards().length, 0); wbShow('lesson'); openQuestLog(); wbPerform('lesson', 0, stale);
  eq(JSON.stringify(P), hero); ok(!state.flags.waybook);
  console.log('OK guide: lessons, 4 main + 4 side paths, tracking, old volumes, retirement and iron isolation');
});
