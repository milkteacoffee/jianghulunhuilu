'use strict';
require('./game-harness.cjs')(function codexModels(){
  const {ok,equal:eq,match,doesNotMatch:absent}=assert;
  const body=node('#cxBody'),panel=node('codexPanel'),tools=node('#cxTools'),pager=node('#cxPager');
  const classes={},layout={};
  modalRoot.querySelector=k=>k==='.codex-modal'?panel:null;
  body.classList.toggle=(k,v)=>classes[k]=v;
  body.style.setProperty=(k,v)=>layout[k]=Number(v);
  function open(tab,id,page=0){openCodex(tab,page,id);return body.innerHTML;}
  function click(id,dataset={}){panel.onclick({target:{closest:()=>({id,dataset,setAttribute:noop})}});return body.innerHTML;}
  function snapshot(){return JSON.stringify([P,state,Array.from(storage)]);}
  function checkSealed(row,index){
    const output=cxCard(row,0)+cxEntry(row,index.lookup);
    match(output,/尚未揭卷/);absent(output,/data-(?:icon|model|artifact|cx-link)=|cxShowcase|cx-notes/);
    eq(row.links.length,0);eq(cxPicture(row),'');
  }
  function checkPicture(row,index,key){
    const card=cxCard(row,0),detail=cxEntry(row,index.lookup);
    const icon=gameIcon(key,esc(row.icon),row.color,'lg');
    ok(card.includes(icon)&&detail.includes(icon),'same real large icon in list and entry: '+key);
    absent(card,/<p>|<details|cxShowcase/);match(detail,/<details class="cx-notes"><summary>/);
    ok(detail.includes('<p>'+esc(row.detail)+'</p></details>'),key+' transcript retained');
    ok(detail.indexOf('class="cx-plate"')<detail.indexOf('class="cx-copy"'),key+' separate image and copy');
    if(!key.startsWith('skill_'))match(icon,/<canvas[^>]+data-model=/,key);
  }
  reset(false);Object.assign(body,{clientWidth:998,clientHeight:462});
  const first=cxIndex(),sealed=first.db.skills.find(r=>r.mask&&r.schools.length&&skillGrade(r.id)<6);
  ok(sealed);const name=SKILL_DB[sealed.id].name;
  for(const tab of ['gear','skills','items'])for(const r of first.db[tab].filter(x=>x.mask))checkSealed(r,first);
  const artifact=EQUIP_DB.find(x=>x.artifact),concealed=open('gear',artifact.id);
  ok(!concealed.includes(artifact.id)&&!concealed.includes(artifact.name));
  absent(open('gear','w_tiger'),/data-(?:model|icon)=/);
  P.fragments[sealed.id]=3;
  ok(!cxIndex().lookup['items:frag_skill_'+sealed.id],'masked fragment must not bypass school privacy');
  open('skills');ok(classes['cx-gallery']);
  tools.onchange({target:{dataset:{filter:'school'},value:sealed.schools[0]}});
  match(body.innerHTML,/尚未揭卷/);ok(!body.innerHTML.includes(name),'school filter must not reveal a masked name');
  tools.oninput({target:{id:'cxSearch',value:name}});match(body.innerHTML,/cx-empty/);
  click('cxReset');ok(!open('skills',sealed.id).includes(name));
  absent(open('items','wine_shao'),/烧刀子|wine_shao|item-wine/);
  absent(open('items','mat_ore'),/镔铁|item-ore/);
  P.skills[sealed.id]=1;P.ore=2;P.immortalPages=3;state.visited.n31=true;
  Object.keys(ITEM_DEF).forEach(k=>P.bag[k]=2);
  const items=cxIndex();
  for(const r of items.db.items){ok(r.done&&!r.mask,r.id);checkPicture(r,items,r.id);}
  for(const k of Object.keys(WINE_DEF))ok(items.lookup['items:wine_'+k].links.includes('places:n31'));
  ok(open('items','frag_skill_'+sealed.id).includes('data-cx-link="skills:'+sealed.id+'"'));
  ok(click('',{cxLink:'skills:'+sealed.id}).includes('data-icon="skill_'+sealed.id+'"'));
  ok(click('cxBack').includes('data-icon="frag_skill_'+sealed.id+'"'));
  reset(false);ok(awardGear('w_iron'));P.armory=[];
  match(open('gear','w_iron'),/item-gear-w_iron/);match(body.innerHTML,/曾得/);
  for(const it of EQUIP_DB){
    if(oathRule(it.id)){ok(!grantArtifact(it.id));continue;}
    if(it.artifact)ok(grantArtifact(it.id));else rememberGear(P,it.id);
  }
  for(const id of SKILL_KEYS)P.skills[id]=2;
  const before=snapshot(),all=cxIndex();
  for(const row of all.db.gear)if(oathRule(row.id))checkSealed(row,all);else checkPicture(row,all,'equip_'+row.id);
  for(const row of all.db.skills)checkPicture(row,all,'skill_'+row.id);
  for(const row of all.db.arts)checkPicture(row,all,'art_'+row.id);
  for(const [tab,id] of [['gear',artifact.id],['skills',IMMORTAL_SKILLS[0]]]){
    match(open(tab,id),/class="cx-showcase-stage" hidden><canvas id="cxShowcase"/);
    const stage=node('.cx-showcase-stage'),model=node('.cx-plate .game-icon');stage.hidden=true;model.hidden=false;
    body.querySelector=node;click('cxTurn');ok(!stage.hidden&&model.hidden);click('cxTurn');ok(stage.hidden&&!model.hidden);
    body.querySelector=()=>null;
  }
  // Use the space left after the modal header, filters and pager; no browser required.
  for(const [width,height,w,h,n] of [[1280,720,998,462,10],[844,390,802,230,4]]){
    Object.assign(window,{innerWidth:width,innerHeight:height});Object.assign(body,{clientWidth:w,clientHeight:h});
    const firstPage=open('skills');eq(layout['--columns']*layout['--cx-rows'],n);
    eq((firstPage.match(/data-cx-row=/g)||[]).length,n);ok(!pager.hidden);
    const second=click('cxNext');ok(second.includes('data-cx-row="'+n+'"'));ok(second!==firstPage);
    match(click('',{cxRow:String(n)}),/class="cx-entry"/);ok(pager.hidden&&tools.hidden);
    eq(click('cxBack'),second);eq(click('cxPrev'),firstPage);
  }
  eq(snapshot(),before,'browsing and filtering must not change save or game state');
  console.log('PASS codex: '+all.db.skills.length+' skills, '+all.db.gear.length+' gear, '+items.db.items.length+' supplies, six arts; sealed school filters and links, read-only turntable, folds and pagination');
});
