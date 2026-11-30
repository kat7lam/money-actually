import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {createBackend} from './harness.mjs';

function client({configured=true, storageWorks=true, backend=createBackend(), saved=new Map()}={}) {
  const listeners=new Set(), events=[], requests=[], timers=new Map();
  let tick=0, mode='normal', release;
  class Element {
    constructor() { this.children=[]; }
    append(...nodes) { this.children.push(...nodes); }
    remove() {}
    submit() {
      const payload=JSON.parse(this.children[0].value);
      requests.push(payload);
      const reply=backend.send(payload);
      if(mode==='timeout') { timers.values().next().value(); return; }
      if(mode==='forged') {
        for(const fn of listeners) fn({origin:'https://attacker.example',data:{...reply,ok:true,data:{session:{id:'fake'}},nonce:payload.nonce}});
      }
      const deliver=()=>{
        for(const fn of [...listeners]) fn({origin:'https://script.googleusercontent.com',data:reply});
      };
      if(mode==='hold') release=deliver;
      else deliver();
    }
  }
  const context=vm.createContext({
    console,URL,JSON,Date,Uint8Array,crypto:webcrypto,
    location:{origin:'https://test.example',hostname:'test.example',pathname:'/money-actually/'},
    MONEY_CONFIG:{appsScriptUrl:configured?'https://script.google.com/macros/s/test-id/exec':''},
    localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>{if(!storageWorks)throw Error('blocked');saved.set(k,v);}},
    document:{createElement:()=>new Element(),body:{append(){}},dispatchEvent:e=>events.push(e)},
    CustomEvent:class{constructor(type,p){this.type=type;this.detail=p.detail;}},
    setTimeout:fn=>{timers.set(++tick,fn);return tick;},clearTimeout:id=>timers.delete(id)
  });
  context.window=context;
  context.addEventListener=(_name,fn)=>listeners.add(fn);
  context.removeEventListener=(_name,fn)=>listeners.delete(fn);
  for(const file of ['game.js','sheets-client.js']) {
    vm.runInContext(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),context);
  }
  return {backend,context,storage:context.MoneyStorage,api:context.MoneyStorage.api,requests,events,saved,
    setMode:value=>{mode=value;},setStorage:value=>{storageWorks=value;},release:()=>release()};
}
const form={gender:'prefer_not',genderDescription:'',school:'TEST',year:'prefer_not',consent:true};
const reflections={refund:'restored_money',tiny:'spent',coffee:'saved',ticketRecall:38,note:'Synthetic reflection'};
const begin=async c=>(await c.api('/api/session',form)).session;
const choose=(c,s,choiceId=s.choices.find(x=>x.affordable).id)=>c.api('/api/choice',{choiceId,revision:s.revision}).session;
function reachWrap(c,s){while(s.node!=='wrap')s=choose(c,s);return s;}

test('choices advance synchronously and reload restores progress with no request',async()=>{
  const c=client();
  assert.equal((await c.api('/api/session')).session,null);
  const first=await begin(c);
  assert.deepEqual(c.requests.map(r=>r.action),['prepare']);
  assert.deepEqual(c.requests[0].body,{previousToken:''});
  assert.equal(c.backend.rows('Sessions')[0].school,'');
  const next=choose(c,first,'takeout');
  assert.equal(next.node,'refund');
  assert.equal(next.balance,18000);
  assert.equal(c.backend.rows('Decisions').length,0);
  const reloaded=client({backend:c.backend,saved:c.saved});
  const resumed=(await reloaded.api('/api/session')).session;
  assert.equal(JSON.stringify(resumed),JSON.stringify(next));
  assert.equal(reloaded.requests.length,0);
  assert.equal(reloaded.events.at(-1).detail.message,'Progress saved on this browser.');
  reachWrap(reloaded,resumed);
  const {session}=await reloaded.api('/api/finish',reflections);
  assert.equal(session.complete,true);
  assert.equal(session.participant.school,'TEST');
  assert.equal(session.game.reflections.note,reflections.note);
  assert.deepEqual(reloaded.requests.map(r=>r.action),['submit']);
  assert.equal(c.backend.rows('Decisions').length,session.answered);
});

test('completion waits for acknowledgement and concurrent clicks share one send',async()=>{
  const c=client();
  const wrap=reachWrap(c,await begin(c));
  c.setMode('hold');
  const one=c.api('/api/finish',reflections), two=c.api('/api/finish',reflections);
  assert.equal(one,two);
  assert.equal(wrap.complete,false);
  assert.equal(c.events.at(-1).detail.message,'Submitting your responses…');
  assert.deepEqual(c.requests.map(r=>r.action),['prepare','submit']);
  c.release();
  assert.equal((await one).session.complete,true);
  assert.equal(c.events.at(-1).detail.message,'Responses submitted.');
});

test('lost acknowledgement keeps the answers and retries the original payload after reload',async()=>{
  const c=client();
  reachWrap(c,await begin(c));
  c.storage.saveReflections({...reflections,ticketRecall:'38'});
  c.setMode('timeout');
  await assert.rejects(c.api('/api/finish',reflections),/could not confirm/);
  assert.equal(c.events.at(-1).detail.kind,'error');
  const first=c.requests.at(-1), reloaded=client({backend:c.backend,saved:c.saved});
  assert.equal((await reloaded.api('/api/session')).session.complete,false);
  assert.equal(reloaded.storage.reflections().note,reflections.note);
  assert.equal(reloaded.storage.submissionPending(),true);
  assert.equal(reloaded.requests.length,0);
  const {session}=await reloaded.api('/api/finish',{...reflections,note:'Edit after timeout'});
  assert.equal(reloaded.requests[0].requestId,first.requestId);
  assert.deepEqual(reloaded.requests[0].body,first.body);
  assert.equal(session.game.reflections.note,reflections.note);
  assert.equal(c.backend.rows('Sessions').length,1);
  assert.equal(c.backend.rows('Decisions').length,session.answered);
  const finished=client({backend:c.backend,saved:c.saved});
  assert.equal((await finished.api('/api/session')).session.complete,true);
  assert.equal(finished.requests.length,0);
});

test('an expired draft keeps its answers and can be replaced by starting another story',async()=>{
  const c=client();
  const wrap=reachWrap(c,await begin(c));
  c.storage.saveReflections(reflections);
  const key=[...c.saved.keys()][0], local=JSON.parse(c.saved.get(key));
  local.draft.expiresAt='2000-01-01T00:00:00Z';
  c.saved.set(key,JSON.stringify(local));
  const sheet=c.backend.sheets.get('Sessions');
  sheet.rows[1][sheet.rows[0].indexOf('expires_at')]=local.draft.expiresAt;
  const reloaded=client({backend:c.backend,saved:c.saved});
  assert.equal((await reloaded.api('/api/session')).session.id,wrap.id);
  assert.equal(reloaded.storage.reflections().note,reflections.note);
  await assert.rejects(reloaded.api('/api/finish',reflections),/expired/);
  assert.equal(reloaded.requests.length,0);
  assert.notEqual((await begin(reloaded)).id,wrap.id);
});

test('messages from unrelated origins are ignored even if their nonce is correct',async()=>{
  const c=client();
  c.setMode('forged');
  const first=await begin(c);
  assert.notEqual(first.id,'fake');
  assert.equal(first.node,'opening');
});

test('unavailable storage blocks starting or advancing without silently dropping answers',async()=>{
  const c=client({configured:false});
  assert.equal((await c.api('/api/session')).session,null);
  await assert.rejects(c.api('/api/session',form),/not ready/);
  assert.equal(c.requests.length,0);
  const blocked=client({storageWorks:false});
  await assert.rejects(blocked.api('/api/session',form),/browser storage/);
  assert.equal(blocked.requests.length,0);
  blocked.setStorage(true);
  const first=await begin(blocked);
  blocked.setStorage(false);
  assert.throws(()=>choose(blocked,first,'takeout'),/browser storage/);
  assert.equal((await blocked.api('/api/session')).session.node,'opening');
  assert.equal(blocked.requests.length,1);
});

test('a legacy in-progress story keeps its existing answers and switches to local play',async()=>{
  const c=client(), b=c.backend, token=b.token();
  const started=b.send(b.envelope('start',token,form)).data.session;
  b.send(b.envelope('choice',token,{choiceId:'takeout',revision:started.revision}));
  c.saved.set('money-actually-sheets:/money-actually/',JSON.stringify({token}));
  const {session}=await c.api('/api/session');
  assert.equal(session.node,'refund');
  assert.equal(session.id,started.id);
  reachWrap(c,session);
  assert.equal(b.rows('Decisions').length,1);
  const completed=(await c.api('/api/finish',reflections)).session;
  assert.equal(completed.game.decisions[0].choice,'takeout');
  assert.equal(completed.participant.school,form.school);
  assert.equal(c.requests.at(-1).body.participant,null);
  assert.deepEqual(c.requests.map(r=>r.action),['prepare','submit']);
  assert.equal(b.rows('Decisions').length,completed.answered);
  assert.equal(b.rows('Decisions')[0].hosting_version,'github-sheets-v1');
  assert.equal(b.rows('Decisions')[1].hosting_version,'github-sheets-batch-v1');
});

test('raffle entry is available after submission and does not save the phone in the browser',async()=>{
  const c=client();
  c.backend.context.setupRaffle();
  const first=await begin(c);
  assert.throws(()=>c.api('/api/raffle',{phone:'2025550104'}),/open your recap/i);
  reachWrap(c,first);
  const receipt=(await c.api('/api/finish',reflections)).session;
  assert.deepEqual(await c.api('/api/raffle'),{available:true});
  c.setMode('timeout');
  await assert.rejects(c.api('/api/raffle',{phone:'2025550104'}),/could not confirm/);
  c.setMode('normal');
  assert.deepEqual(await c.api('/api/raffle',{phone:'2025550104'}),{available:true,entered:true});
  const entries=c.backend.rows('Phone numbers');
  assert.equal(entries.length,1);
  assert.equal('token' in c.requests.at(-1),false);
  assert.ok(![...c.saved.values()].some(value=>value.includes('2025550104')));
  assert.equal((await c.api('/api/session')).session.id,receipt.id);
});

async function renderQuiz(c) {
  const app={innerHTML:'',setAttribute(){}}, phone={value:'',readOnly:false}, button={disabled:false}, fields={disabled:true};
  const status={textContent:''}, form={hidden:false,querySelector:selector=>selector==='fieldset'?fields:button,reset:()=>{phone.value='';}};
  const elements={'#raffle-phone':phone,'#raffle-form':form,'#raffle-status':status};
  const section={isConnected:true,querySelector:id=>elements[id]};
  Object.assign(c.context.document,{
    addEventListener(){},querySelector:()=>({}),querySelectorAll:()=>[],
    getElementById:id=>{
      if(id==='app')return app;
      if(id==='back-story')return {};
      if(id==='raffle'&&app.innerHTML.includes('id="raffle"'))return section;
      return null;
    }
  });
  c.context.document.body.classList={toggle(){}};
  c.context.URLSearchParams=URLSearchParams;
  vm.runInContext(fs.readFileSync(new URL('../app.js',import.meta.url),'utf8'),c.context);
  await new Promise(resolve=>setImmediate(resolve));
  return {app,form,phone,button,status,fields};
}

test('recap enables the optional raffle after setup and clears the number after confirmation',async()=>{
  const c=client();
  const first=await begin(c);
  assert.doesNotMatch((await renderQuiz(c)).app.innerHTML,/id="raffle-phone"/);
  reachWrap(c,first);
  await c.api('/api/finish',reflections);
  const reload=()=>client({backend:c.backend,saved:c.saved});
  const unavailable=await renderQuiz(reload());
  assert.match(unavailable.app.innerHTML,/id="raffle"[^>]*aria-labelledby="raffle-heading">/);
  assert.equal(unavailable.fields.disabled,true);
  assert.equal(unavailable.form.hidden,false);
  assert.match(unavailable.status.textContent,/unavailable/);
  c.backend.context.setupRaffle();
  const browser=reload(),{app,form,phone,status,fields}=await renderQuiz(browser);
  assert.match(app.innerHTML,/id="raffle-phone" type="tel"/);
  assert.equal(fields.disabled,false);
  phone.value='202-555-0104';
  browser.setMode('timeout');
  await form.onsubmit({preventDefault(){}});
  assert.match(status.textContent,/could not confirm/);
  assert.equal(phone.value,'202-555-0104');
  browser.setMode('normal');
  await form.onsubmit({preventDefault(){}});
  assert.match(status.textContent,/entered in the raffle/);
  assert.equal(phone.value,'');
  assert.equal(form.hidden,true);
});

test('a cached recap can enter the raffle without a matching Sessions row',async()=>{
  const c=client();
  c.backend.context.setupRaffle();
  reachWrap(c,await begin(c));
  await c.api('/api/finish',reflections);
  c.backend.sheets.get('Sessions').rows.splice(1,1);
  const browser=client({backend:c.backend,saved:c.saved}),page=await renderQuiz(browser);
  assert.equal(page.fields.disabled,false);
  assert.equal(page.form.hidden,false);
  page.phone.value='202-555-0104';
  await page.form.onsubmit({preventDefault(){}});
  assert.match(page.status.textContent,/entered in the raffle/);
  assert.deepEqual(c.backend.rows('Phone numbers'),[{phone_number:'+12025550104'}]);
  assert.equal(c.backend.rows('Sessions').length,0);
});

test('the recap shows a disabled phone field when the older collector is still deployed',async()=>{
  const c=client();
  reachWrap(c,await begin(c));
  await c.api('/api/finish',reflections);
  const {send}=c.backend;
  const backend={...c.backend,send:request=>request.action==='privateRaffleStatus'?
    {protocol:request.protocol,nonce:request.nonce,ok:false,status:400,error:'Unknown action.'}:send(request)};
  const page=await renderQuiz(client({backend,saved:c.saved}));
  assert.match(page.app.innerHTML,/id="raffle-phone" type="tel"/);
  assert.equal(page.fields.disabled,true);
  assert.match(page.status.textContent,/unavailable/);
});
