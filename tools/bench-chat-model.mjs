// Compare local models on the chatroom's own prompts and parsers (no page, no writes to the save).
// Load the model in LM Studio first (8192 context), then from the repo root:
//   node tools/bench-chat-model.mjs <model-id> <out.json> [dry]
// Scenes come from workflow/saves/chatroom.json (rooms 0, 8, 9, 15), so scores are only
// comparable while that save's rooms are the same. Log: docs/run-reports/2026-12-27-model-test-chatroom.md
import { readFileSync, writeFileSync } from 'node:fs';
const [,, model, out, dry] = process.argv;
const src = readFileSync('assets/chatroom/chatroom-core.js','utf8');
let n=0; const window={}; const RP=new Function('window','crypto',src+'\nreturn window.RP;')(window,{randomUUID:()=>'id-'+(++n)});
const save=JSON.parse(readFileSync('workflow/saves/chatroom.json','utf8'));
const clone=x=>JSON.parse(JSON.stringify(x));
const mk=()=>{const m={};const s=RP.loadState({getItem:k=>m[k]??null,setItem(k,v){m[k]=v},removeItem(k){delete m[k]}});
 for(const k of ['user','lore','chars','log','book','keywords'])if(save[k]&&!(k==='book'))s[k]=clone(save[k]);return s;};
const visible=r=>r.messages.filter(m=>RP.visible(m)&&!m.error);
const base=clone(save.rooms[9]); base.messages=visible(base); 
const id=nm=>base.cast.find(c=>c.name.toLowerCase().includes(nm)).id;
let t=1; const U=text=>({id:'u'+(++t),role:'user',text,at:t}); const C=(who,text)=>({id:'c'+(++t),role:'char',charId:id(who),text,at:t});
const scene=(...ms)=>{const r=clone(base);r.messages=r.messages.slice(-8).concat(ms);r.recapAt=0;r.maxChain=9;return r;};
async function call(system,messages,o={}){
  if(/qwen3/i.test(model))system+='\n/no_think';
  const p={model,messages:[{role:'system',content:system},...messages],temperature:o.utility?0.3:0.85,max_tokens:o.tokens,stream:false,
   chat_template_kwargs:{enable_thinking:false},reasoning_effort:'none',...(o.schema?{response_format:o.schema}:{}),...(o.stop?.length?{stop:o.stop}:{})};
  if(dry)return{text:'',ms:0,chars:JSON.stringify(p).length};
  const a=Date.now();const r=await fetch('http://127.0.0.1:1234/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p),signal:AbortSignal.timeout(600000)});
  const v=await r.json(); const c=v.choices?.[0]; 
  return{text:RP.stripThink(String(c?.message?.content||'')),ms:Date.now()-a,usage:v.usage,finish:c?.finish_reason,err:v.error&&JSON.stringify(v.error),think:(c?.message?.reasoning_content||'').length};
}
const res=[]; const rec=(o)=>{res.push(o);console.log(o.kind,o.name,o.pass===undefined?'':(o.pass?'PASS':'FAIL'),o.ms+'ms',o.err||'',JSON.stringify(o.got??'').slice(0,200));writeFileSync(out,JSON.stringify(res,null,1));};
const REPS=dry?1:3;
// who speaks next (director, schema-constrained) and staging (free text)
const D=[
 ['waluigi asked by name',[U('I look around the hall.'),C('wario','*I spin round and jab a finger at Waluigi.* "Waluigi! What did you do with my gold tooth? Answer me!"')],'wario',[id('waluigi')]],
 ['gadd asked by name',[U('I hold the lantern up.'),C('waluigi','*I squint at the machine.* "Professor Gadd, does this contraption of yours explode or not? Tell us, now."')],'waluigi',[id('gadd')]],
 ['player asked',[U('I open the drawer.'),C('wario','*I turn to Mr. T.* "So what is it, Mr. T? Left door or right door? You decide."')],'wario',['user']],
 ['player asked about place',[U('What does the cellar look like? What do I see down there?'),C('wario','"How should Wario know? It is pitch black. Nobody here has ever been down there."')],'wario',['world','user']],
];
for(const [name,ms,sp,want] of D)for(let i=0;i<REPS;i++){const r=scene(...ms);const s=r.cast.find(c=>c.id===id(sp));
 const a=await call(RP.directorPrompt(r,s),[{role:'user',content:'Who speaks next?'}],{utility:1,tokens:100,schema:RP.directorSchema(r,s)});
 const d=RP.parseDirector(a.text,r,s);rec({kind:'director',name,...a,got:d.next,pass:want.includes(d.next)});}
const Q=[
 ['private grief',[U('*I sit alone in the empty pantry, door shut, and quietly read the letter from my mother to myself. I do not say a word.*')],o=>o.silent||o.order.every(x=>x==='world')],
 ['machine question',[U('Which one of you built this ghost machine, and is it safe?')],o=>o.order.includes(id('gadd'))],
 ['money accusation',[U('Somebody in the garlic-stained yellow hat just pocketed the silver. I saw it.')],o=>o.order.includes(id('wario'))],
 ['ask the house',[U('I ignore everyone and listen. What sounds is the house making?')],o=>o.order[0]==='world'],
];
for(const [name,ms,ok] of Q)for(let i=0;i<REPS;i++){const st=mk();const r=scene(...ms);
 const a=await call(RP.sequencePrompt(r,st,{}),[{role:'user',content:'Who answers this?'}],{utility:1,tokens:60});
 const o=RP.parseSequence(a.text,r,st);rec({kind:'staging',name,...a,got:o,format:!o.unparsed,pass:!o.unparsed&&!!ok(o)});}
// quartermaster
const K=[
 ['pick up item',[['Mr. T','I pick up the brass compass from the desk and put it in my pocket.'],['Wario','"Nice compass. Wario wants a cut."']],l=>/compass/i.test(l)&&/T/.test(l)],
 ['hurt',[['Narration','The chandelier drops. It smashes into Waluigi and breaks his arm; he screams and bleeds onto the rug.'],['Waluigi','"My arm! WAAAH! It is broken!"']],l=>/waluigi/i.test(l)],
 ['hand over',[['Wario','*I hand my silver candlestick to Jory Dobbs.* "Hold this. Do not drop it."'],['Jory Dobbs','*I take the candlestick and grip it tight.* "Got it."']],l=>/candlestick/i.test(l)&&/jory/i.test(l)],
 ['nothing happened',[['Mr. T','What a gloomy house.'],['Waluigi','"Waluigi has seen gloomier."']],l=>l===''],
];
for(const [name,turns,ok] of K)for(let i=0;i<REPS;i++){const st=mk();const r=scene();try{RP.ensurePlayerSheet(st,r);}catch{}
 const tt=turns.map(([who,text])=>({who,text}));
 const a=await call(RP.upkeepPrompt(r,tt),[{role:'user',content:'File what the record missed.'}],{utility:1,tokens:220});
 st.rooms=[r];const l=RP.applyUpkeep(st,r,a.text).lines;rec({kind:'upkeep',name,...a,got:l,pass:ok(l.join('\n'))&&!!a.text&&(name==='hurt'||!l.some(x=>/−\d+ HP|is now |loses a/.test(x)))});}
// lore book, recap on the real log
const who=m=>m.role==='user'?'Mr. T':m.role==='world'?'Narration':(base.cast.find(c=>c.id===m.charId)||{}).name||'?';
for(const at of [200,450,700]){const tt=base.messages.slice(at,at+12).map(m=>({who:who(m),text:RP.textOf(m)}));
 const a=await call(RP.extractPrompt(base,tt,[]),[{role:'user',content:'File what is new.'}],{utility:1,tokens:420});
 const e=RP.parseExtract(a.text);rec({kind:'lorebook',name:'@'+at,...a,got:e,lines:a.text.split('\n').filter(x=>x.trim()).length,parsed:e.length});
 const b=await call(RP.recapPrompt(base,tt,''),[{role:'user',content:'Summarise it.'}],{utility:1,tokens:420});rec({kind:'recap',name:'@'+at,...b,got:b.text});}
// real replies
const R=[[9,400,'waluigi'],[9,600,'wario'],[9,700,'gadd'],[0,40,''],[15,60,''],[8,300,'waluigi']];
for(const [ri,upto,nm] of R){const st=mk();const r=clone(save.rooms[ri]);let v=visible(r).slice(0,upto);while(v.length&&v[v.length-1].role!=='user')v.pop();
 r.messages=v;if(r.recapAt>v.length){r.recapAt=0;r.recap='';}r.queue=[];r.moment=null;
 const sp=nm?r.cast.find(c=>c.name.toLowerCase().includes(nm)):r.cast[0];
 const opts={recent:RP.historyFor(r,4).map(m=>m.content).join(' '),notes:[],mentionText:RP.textOf(v[v.length-1]||{}),mentions:[],catalog:{},archive:{events:[],characters:[]},budget:0,citations:'',conjured:''};
 const player=(RP.playerCharacter(r)||{}).name||'The player';
 const gv=r.kind==='group'?{viewer:sp.id,player}:null;
 const stops=gv?RP.speakerStops(r.cast.concat(r.away||[]).map(c=>c&&c.name).concat([player]),sp.name):null;
 let cs,h;try{cs=RP.systemFor(st,r,sp,{...opts,split:true});
 h=RP.packHistoryStepped(RP.historyFor(r,0,gv),RP.HISTORY_BUDGET,{maxTurns:RP.contextLimit(r,24)});h=RP.withNotes(RP.chatShape(h,sp.name),cs,['','']);}catch(e){console.log('BUILD FAIL',ri,e.stack);continue;}
 const a=await call(cs.system,h,{tokens:RP.lengthBlock(RP.DEFAULT_LENGTH).tokens,stop:stops});
 rec({kind:'reply',name:sp.name+' room'+ri+'@'+upto,...a,asked:RP.textOf(v[v.length-1]||{}),got:RP.stripSpeaker(a.text,sp.name),truncated:RP.looksTruncated(a.text)});}
