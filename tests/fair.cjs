'use strict';
require('./game-harness.cjs')(function fair(){
  const {ok,equal:eq,deepEqual:same,match,doesNotMatch:absent}=assert;
  seed(23);
  function noDraw(fn){
    const random=Math.random;
    Math.random=()=>assert.fail('selection or settlement rolled a reward');
    try{return fn();}finally{Math.random=random;}
  }
  function select(id,index,gold=0){
    reset(false);P.gold=gold;P.pages=0;P.bag.ration=0;
    const ev=findEventById(id);ok(ev,id);openEvent(ev,'map');
    noDraw(()=>chooseEventOption(index));ok(state.event.result,id);
    const once=JSON.stringify(P);chooseEventOption(index);eq(JSON.stringify(P),once);
    return state.event.result;
  }
  for(const id of ['fair_scale','mill_key']){
    const ev=findEventById(id);eq(ev.options.length,3);
    match(ev.text,id==='fair_scale'?/定盘星.*一斤星/:/轮心.*方槽.*墨线/);
    const results=ev.options.map((opt,i)=>{
      const text=select(id,i);eq(P.gold,0);absent(text,/试运|押注|赌场/);
      same([P.fame,P.bag.ration,P.pages],id==='fair_scale'&&i===1?[2,1,0]:id==='mill_key'&&i===2?[0,0,2]:[0,0,0]);
      return text;
    });
    eq(new Set(results).size,3);
  }
  for(const ev of EVENTS)for(const opt of ev.options)absent(opt.label,/押注|赌|为注|试运|押二十/);
  select('chess_elder',1);eq(P.arts.qi,1);eq(P.insight,1);
  select('rare_chess_sage',1);eq(P.gold,80);
  const tale=select('drunk_swordsman',0);match(tale,/米香/);absent(tale,/酒|醉/);
  same([P.insight,P.fame,P.cultivation],[1,2,20]);
  for(const [id,index,price,read,gain] of [
    ['fake_scroll',0,40,()=>P.pages,2],['con_man',1,25,()=>P.pages,1],
    ['old_sword_stall',0,50,()=>P.armory.filter(w=>w.id==='w_qingfeng').length,1],
    ['rare_river_god',0,10,()=>P.maxMp,47],['rare_hermit',1,50,()=>P.insight,3]
  ]){
    select(id,index,price-1);eq(P.gold,price-1);eq(read(),id==='rare_river_god'?35:0);
    select(id,index,price);eq(P.gold,0);eq(read(),gain);
  }

  // Bind the real shop handlers to just the buttons in each rendered modal.
  const show=openModal,query=document.querySelector;
  let buttons=[];
  openModal=function(h,c){
    show(h,c);
    buttons=Array.from(h.matchAll(/<button\b([^>]*)>/g),([,attrs])=>{
      const values=Object.fromEntries(Array.from(attrs.matchAll(/([\w-]+)="([^"]*)"/g),m=>[m[1],m[2]]));
      return {getAttribute:k=>values[k],disabled:attrs.includes('disabled'),isConnected:true};
    });
  };
  const button=(name,value)=>buttons.find(b=>b.getAttribute(name)===value);
  document.querySelector=s=>button('id',s.slice(1))||query(s);
  modalRoot.contains=b=>buttons.includes(b);
  modalRoot.querySelectorAll=s=>buttons.filter(b=>b.getAttribute(s.slice(1,-1))!==undefined);
  const drink=()=>modalRoot.querySelectorAll('[data-drink]')[0];
  const stats=()=>[P.gold,P.mp,state.energy,P.hp];
  const stall=TOWN_MAPS.n31.spots.find(s=>s.act==='wine');
  for(const age of [8,17,18]){
    reset(false);P.age=age;const adult=age>=18;
    match(stall.name,adult?/酒肆/:/茶肆/);match(roomDefinition(stall).spots[0].name,adult?/酒保/:/茶博士/);
    openBagPanel('wine');match(modalHTML,adult?/烧刀子/:/三梆擂茶/);
    if(!adult)absent(modalHTML,/酒谱|烧刀子|花雕|药酒/);
    P.gold=70;P.mp=state.energy=P.hp=1;
    if(!adult)for(const w of Object.values(WINE_DEF)){eq(w.apply(),false);same(stats(),[70,1,1,1]);}
    openWineShop('烈酒');
    const menu=adult?WINE_DEF:TEA_DEF;
    for(const [i,k] of Object.keys(menu).entries()){
      button('data-wtab',menu[k].cat).onclick();
      if(!adult)absent(modalHTML,/酒|烧刀子|花雕|item-wine|醉/);
      ok(modalHTML.includes(menu[k].name));eq(drink().getAttribute('data-drink'),k);
      const click=drink().onclick,prev=stats();click({detail:2});same(stats(),prev);
      click();click();same(stats(),[[52,26,1,1],[30,26,4,1],[0,26,4,1+Math.floor(getStats().maxHp*0.25)]][i]);
    }
  }
  reset(false);P.mp=1;P.age=18;openWineShop('烈酒');const old=drink().onclick;
  P.age=17;old();eq(P.gold,60);eq(P.mp,1);absent(modalHTML,/酒|烧刀子/);
  const wrong=drink();wrong.getAttribute=()=> 'shao';wrong.onclick();eq(P.gold,60);eq(P.mp,1);
  openWineShop('擂茶');const retry=drink().onclick;P.gold=17;retry();eq(P.gold,17);eq(P.mp,1);
  P.gold=36;P.mp=getStats().maxMp-1;retry();eq(P.gold,18);eq(P.mp,getStats().maxMp);
  drink().onclick();eq(P.gold,0);eq(P.mp,getStats().maxMp);

  reset(false);P.gold=300;P.pages=0;const hp=P.hp;
  // The seven-day artifact shelf may roll before sale, never on paid settlement.
  P.shopStock.artifact={day:state.day,open:false,offers:{}};
  noDraw(()=>{
    openMarket('misc');absent(modalHTML,/试运|中毒|buyMystery|随机/);match(modalHTML,/未知残页 ×2/);
    const buy=id=>button('id',id).onclick;
    const pages=buy('buyLoosePages');P.gold=79;pages();eq(P.gold,79);eq(P.pages,0);
    P.gold=300;pages();pages();eq(P.pages,2);eq(P.gold,220);eq(P.hp,hp);
    const id=unlearnedSkills()[0];ok(id);ok(modalHTML.includes(SKILL_DB[id].name));
    const stale=buy('buyManual');P.skills[id]=1;stale();eq(P.gold,220);eq(Object.keys(P.skills).length,1);
    const next=unlearnedSkills()[0],learn=buy('buyManual');ok(modalHTML.includes(SKILL_DB[next].name));
    learn();learn();eq(P.skills[next],1);eq(P.gold,140);eq(P.hp,hp);
    buy('buyPage')();eq(P.pages,3);eq(P.gold,90);
    buy('buyBigP')();eq(P.bag.bigPotion,1);eq(P.gold,40);
    for(const k of unlearnedSkills())P.skills[k]=1;
    openMarket('misc');ok(!button('id','buyManual'));ok(button('id','buyLoosePages'));
  });
  console.log('PASS fair: scales, water mill, fixed-price events, tea and adult sales, guarded market manuals and original shelves');
});
