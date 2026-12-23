'use strict';
require('./game-harness.cjs')(function tradeIdentity(){
  const {equal:eq,ok,match}=assert;
  reset(false);seed(23);currentSlot=1;P.gold=800;
  const it=EQUIP_BY_ID.w_iron,price=shopPrice(it.price);
  const first=addWeaponInstance(it.id);first.plus=6;ok(equipItem(it.id,first.uid));
  let open=true,live=true,backs=0;
  modalRoot.contains=btn=>open&&btn.isConnected;
  const buy=()=>{
    const button={disabled:false,isConnected:true};
    tradePurchase(button,it,price,()=>live,()=>{backs++;});
    return button.onclick;
  };
  const old=buy();old({detail:2});eq(P.gold,800);old();old();
  eq(P.gold,800-price);eq(P.armory.length,1);eq(P.weaponUid,first.uid);match(modalHTML,/立即佩用/);
  const second=P.armory[0];ok(second.uid!==first.uid);ok(modalHTML.includes('data-wear-uid="'+second.uid+'"'));
  const wear=node('#tradeWear').onclick;wear();wear();eq(P.weaponUid,second.uid);eq(findBlade(first.uid).plus,6);eq(backs,1);
  ok(loadGame(1));eq(P.weaponUid,second.uid);eq(findBlade(first.uid).plus,6);const balance=P.gold;
  live=false;buy()();eq(P.gold,balance);eq(P.armory.length,1);
  live=true;open=false;buy()();eq(P.gold,balance);open=true;
  const set=localStorage.setItem;localStorage.setItem=()=>{throw Error('storage failed');};
  buy()();eq(P.gold,balance);eq(P.armory.length,1);localStorage.setItem=set;
  buy()();eq(P.gold,balance-price);const keep=node('#tradeStore').onclick;keep();keep();
  eq(P.weaponUid,second.uid);eq(P.armory.length,2);eq(findBlade(first.uid).plus,6);
  console.log('PASS trade: exact blade, storage failure, shelf change, double activation, receipt and saved loadout');
});
