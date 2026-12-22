'use strict';

require('./game-harness.cjs')(function () {
  assert.equal(typeof atlasLandscape, 'function', 'HTML 缺少 atlasLandscape');
  assert.equal(typeof atlasPlaceIcon, 'function', 'HTML 缺少 atlasPlaceIcon');
  seed(27);
  reset(false);
  state.visited.n1 = true;
  revealAround('n1');

  // harness 不解析弹窗 HTML；让实际的 openAtlasOverview 和 paperView 共用同一组节点。
  modalRoot.querySelector = node;
  const sheet = node('#atChart'), pane = node('#atScroll');
  Object.assign(sheet, { offsetWidth: 800, offsetHeight: 480 });
  Object.assign(pane, { scrollLeft: 0, setPointerCapture: noop });
  const snapshot = () => JSON.stringify([P, state, mapCam, roadRun, Array.from(storage)]);
  const paths = svg => Array.from(svg.matchAll(/<path\b[^>]*\bd="([^"]+)"/g), m => m[1]);
  const icon = id => atlasPlaceIcon(getNode(id));

  function inspect(layer, id) {
    const before = snapshot(), sky = layer === 'immortal';
    openAtlasOverview(sky ? 'sky' : null, id);
    const chart = sheet.innerHTML, detail = node('#atDetail').innerHTML;
    const page = chart + detail + node('#atItems').innerHTML;
    const nodes = state.nodes.filter(n => (n.layer || 'mortal') === layer && chartVisible(n));
    const ground = atlasLandscape(layer, nodes);
    assert.ok(ground.includes(sky ? 'atlas-cloud-ground' : 'atlas-mortal-ground'));
    assert.ok(paths(ground).length > 1, '地形不能只是矩形底色');
    assert.ok(chart.startsWith('<svg class="atlas-relief ' + (sky ? 'sky' : 'mortal') + '"'));
    const relief = chart.slice(0, chart.indexOf('</svg>'));
    assert.ok(relief.includes(ground) && relief.indexOf(ground) < relief.indexOf('data-edge='), '地形须在驿路之下');
    assert.ok(chart.indexOf('<button') > relief.length, '标记须在地形 SVG 之外');
    const pins = new Map(Array.from(chart.matchAll(/<button\b[^>]*data-spot="([^"]+)"[^>]*>[\s\S]*?<\/button>/g), m => [m[1], m[0]]));
    assert.equal(pins.size, nodes.length);
    assert.match(pins.get(id), /\bselected\b/);
    for (const n of nodes) {
      const pin = pins.get(n.id);
      assert.ok(pin, n.id);
      if (placeKnown(n)) {
        assert.ok(pin.includes(atlasPlaceIcon(n)) && pin.includes(n.name), n.id + ' 缺少图章或地名');
        assert.doesNotMatch(pin, /at-mist-mark/);
      } else {
        assert.match(pin, /aria-label="雾中"/);
        assert.match(pin, /at-mist-mark/);
        assert.doesNotMatch(pin, /<svg|at-pin-art/);
        assert.ok(!page.includes(n.name), n.id + ' 泄露地名');
      }
    }
    assert.ok(snapshot() === before, '查路不得改变玩家、游戏进度、实地镜头、行程或存档');
    return { chart, detail, ground, nodes };
  }

  const snow = getNode('n13'), crater = getNode('n34');
  assert.ok(!placeKnown(snow) && chartVisible(snow) && !chartVisible(crater));
  assert.doesNotMatch(atlasLandscape('mortal', state.nodes), /atlas-known-(glacier|crater)/);
  const fog = inspect('mortal', snow.id);
  assert.match(fog.detail, /尚未探明/);
  assert.doesNotMatch(fog.detail, /at-trip|at-steps|atTrack|data-cx-place/);
  assert.doesNotMatch(fog.chart, /atlas-known-|data-spot="n34"|data-edge="[^"]*n34\b/);
  assert.ok(!fog.chart.includes(icon(snow.id)) && !fog.chart.includes(icon(crater.id)));
  const fogPage = fog.chart + fog.detail + node('#atItems').innerHTML;
  assert.ok(!fogPage.includes(crater.name) && !fogPage.includes('data-spot="n34"'), '隐藏地点不应出现在舆图或名录');
  assert.equal(node('[data-land="immortal"]').disabled, true);
  openAtlasOverview('sky');
  assert.ok(sheet.innerHTML === fog.chart, '未解锁时不可打开云海');

  const before = snapshot();
  const origin = getNode('n1'), dest = getNode('n2');
  const route = atlasJourney(origin, dest, false, true, true);
  assert.equal(route.steps.length, 2);
  assert.equal(atlasJourney(origin, snow, true, true, true), null);
  const land = inspect('mortal', dest.id);
  assert.ok(land.detail.includes(route.dist + ' 里 · ' + route.time + ' 个时辰'));
  assert.match(land.chart, /data-edge="n1-n2"[^>]+stroke-width="3"/);
  const paper = paperView();
  paper.draw(land.nodes, Object.fromEntries(land.nodes.map(n => [n.id, n])), route, dest, 'mortal');
  assert.ok(sheet.innerHTML === land.chart, '弹窗应组合实际地形、路径和图章');
  pane.onwheel({ preventDefault: noop, clientX: 0, clientY: 0, deltaY: -1 });
  assert.equal(sheet.style.width, '125%');
  pane.onpointerdown({ button: 0, pointerId: 1, clientX: 60, clientY: 30 });
  pane.onpointermove({ pointerId: 1, clientX: 40, clientY: 20 });
  pane.onpointerup({ pointerId: 1 });
  assert.equal(pane.scrollLeft, 20);
  assert.ok(snapshot() === before, '查路、缩放和拖动只应操作纸面');

  snow.revealed = true;
  const glacier = inspect('mortal', snow.id);
  assert.match(glacier.ground, /atlas-known-glacier/);
  assert.doesNotMatch(glacier.ground, /atlas-known-crater/);
  crater.revealed = true;
  assert.match(inspect('mortal', crater.id).ground, /atlas-known-crater/);
  const seals = new Set();
  for (const id of ['n1', 'n13', 'n34', 'n42']) {
    const svg = icon(id);
    assert.match(svg, /^<svg\b[^>]*class="at-pin-art"[^>]*aria-hidden="true"/);
    const shape = paths(svg).join(' ');
    assert.ok(shape && !seals.has(shape), id + ' 图章缺失或轮廓重复');
    seals.add(shape);
  }

  unlockImmortalLayer();
  switchMapLayer('mortal');
  assert.equal(state.currentId, origin.id);
  const sky = inspect('immortal', 'n39');
  assert.match(sky.detail, /本界路程/);
  assert.match(sky.chart, /data-edge="n38-n39"[^>]+stroke-width="3"/);
  assert.doesNotMatch(sky.chart, /atlas-mortal-ground|atlas-known-|data-spot="n1"/);
  assert.doesNotMatch(land.chart, /atlas-cloud-ground|data-spot="n38"/);
  assert.notDeepEqual(paths(sky.ground), paths(fog.ground), '两界必须有不同的地形轮廓');
  assert.match(inspect('immortal', 'n42').detail, /尚未探明/);
  console.log('PASS atlas-art: terrain, seals, fog, paper controls and read-only routes across both layers');
});
