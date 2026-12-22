'use strict';
require('./game-harness.cjs')(function(){
  reset(false);
  const keys=['drum:watch','drum:porter',...Object.keys(RIVER_FACES).map(id=>'river:'+id)];
  const drawings=new Set(),before=JSON.stringify([P,state]);
  for(const key of keys){
    const card=lineArt(key),svg=decodeURIComponent(card.src.slice(card.src.indexOf(',')+1));
    assert(card.h>=400&&card.foot<card.h&&card.foot>card.h*.9,key+' feet');
    assert(svg.includes('xmlns="http://www.w3.org/2000/svg"'),key+' standalone SVG');
    assert(!/undefined|NaN|d="\s*</.test(svg),key+' malformed layers');
    assert((svg.match(/<path /g)||[]).length>=18,key+' missing detail');
    assert.equal((svg.match(/<g[ >]/g)||[]).length,(svg.match(/<\/g>/g)||[]).length,key+' unbalanced SVG');
    for(const [,id] of svg.matchAll(/url\(#([^)]+)\)/g))assert(svg.includes('id="'+id+'"'),key+' missing gradient');
    if(key.startsWith('river:')){
      const id=key.slice(6);assert(svg.includes(RIVER_FACES[id].who));
      assert(svg.includes(RIVER_FACES[id].tint));assert(svg.includes('river-hand'));
      assert(riverFigure(id).includes(residentPortrait(key)),key+' same face in dialogue');
    }
    assert.equal(lineArt(key),card);drawings.add(svg);
  }
  assert.equal(drawings.size,11);assert.equal(JSON.stringify([P,state]),before);
  assert.equal(drumFace(0),drumFace(2));assert.notEqual(drumFace(0),drumFace(1));
  assert(!lineArt('ordinary'));assert(drumFace(0).includes('更夫罗伯'));
  const young=lineArt('river:n1');P.riverLetters={v:1,homes:{n1:{path:0,day:1,open:true,old:31}}};state.day=31;
  const old=lineArt('river:n1'),oldSvg=decodeURIComponent(old.src.slice(old.src.indexOf(',')+1));
  assert.notEqual(old.src,young.src,'older portrait refreshed');
  assert(oldSvg.includes(RIVER_FACES.n1.who),'older portrait retains n1 identity');
  assert(oldSvg.includes(RIVER_FACES.n1.tint)&&oldSvg.includes('river-hand'),'older portrait retains n1 content');
  console.log('PASS 11 distinct resident portraits, dialogue, age and raster scale');
});
