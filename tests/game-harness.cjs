(function vmBoot(){
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||require('node:path').join(__dirname,'..','江湖轮回录·玄机卷.html'),'utf8').split(String.fromCharCode(13)).join('');
const src=html.split('<script>')[1].split('</script>')[0];
new vm.Script(src);
let storage=new Map(),nodes=new Map(),keys=[],queue=[];const noop=()=>{};
function elem(id){return {id,style:{setProperty:noop,removeProperty:noop},dataset:{},width:0,height:0,clientWidth:44,clientHeight:44,getContext:()=>null,attributes:[],classList:{contains:()=>false,add:noop,remove:noop,toggle:noop},addEventListener:noop,removeEventListener:noop,setAttribute:noop,removeAttribute:noop,getAttribute:()=>null,appendChild:noop,removeChild:noop,after:noop,focus(){document.activeElement=this},getBoundingClientRect:()=>({width:500,height:400,left:0,top:0}),innerHTML:'',isConnected:true,children:[],querySelector:()=>null,querySelectorAll:()=>[],matches:()=>false,closest:()=>null,scrollTop:0}}
function node(id){if(!nodes.has(id))nodes.set(id,elem(id));return nodes.get(id)}
const document={body:node('body'),documentElement:node('root'),addEventListener:(k,f)=>{if(k==='keydown')keys.push(f)},removeEventListener:noop,querySelector:node,querySelectorAll:()=>[],getElementById:k=>k==='battleLog'?null:node('#'+k),createElement:elem};
const ctx={assert,console,storage,keys,node,html,queue,noop,document,innerWidth:844,innerHeight:390,navigator:{userAgent:'VM'},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},matchMedia:()=>({matches:false,addEventListener:noop}),addEventListener:noop,removeEventListener:noop,setTimeout:f=>queue.push(f),clearTimeout:noop,setInterval:noop,clearInterval:noop,requestAnimationFrame:noop,cancelAnimationFrame:noop,performance:{now:()=>0},devicePixelRatio:1};ctx.window=ctx;
const boot=src.slice(0,src.lastIndexOf('migrateLegacySave();'));
function run(tests){vm.runInNewContext(boot+`\n;toast=renderTopbar=renderBattleDOM=renderFooter=updateBattleUI=render=hideHint=hydrateHints=scheduleSave=closeModal=noop;
var modalHTML='',modalClass='';openModal=function(h,c){modalHTML=h;modalClass=c};
function reset(iron){storage.clear();queue.length=0;P=newPlayer();state=newState();P.mode=iron?'iron':'open';state.screen=iron?'night':'map';if(iron){state.ironRun=newNight();state.ironRun.step=2;P.ironTrial='you';}restoreCombat(P);var st=getStats();P.hp=st.maxHp;P.mp=st.maxMp;combatSettings().reduced=true;combatSettings().clock='off';}
function drain(){var n=0;while(queue.length){if(++n>100)throw Error('timeout loop');queue.shift()()}}
function seed(n){Math.random=function(){n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
reset(false);\n(`+tests.toString()+`)();})();`,ctx,{timeout:60000,filename:'blades-vm'});}
module.exports=run;
})()
