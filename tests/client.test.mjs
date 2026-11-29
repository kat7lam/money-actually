import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {createBackend} from './harness.mjs';

function client({configured=true,storageWorks=true}={}){
  const backend=createBackend(),listeners=new Set(),saved=new Map(),events=[],requests=[],timers=new Map();let tick=0,mode='normal';
  class Element{
    constructor(tag){this.tag=tag;this.children=[];}
    append(...nodes){this.children.push(...nodes);}
    remove(){}
    submit(){
      const p=JSON.parse(this.children[0].value);requests.push(p);
      if(mode==='timeout'){backend.send(p);timers.values().next().value();return;}
      const reply=backend.send(p);
      if(mode==='forged'){for(const fn of listeners)fn({origin:'https://attacker.example',data:{...reply,ok:true,data:{session:{id:'fake'}},nonce:p.nonce}});}
      for(const fn of [...listeners])fn({origin:'https://script.googleusercontent.com',data:reply});
    }
  }
  const context=vm.createContext({console,URL,JSON,Date,Uint8Array,crypto:webcrypto,location:{origin:'https://test.example',hostname:'test.example',pathname:'/money-actually/'},MONEY_CONFIG:{appsScriptUrl:configured?'https://script.google.com/macros/s/test-id/exec':''},localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>{if(!storageWorks)throw Error('blocked');saved.set(k,v);}},document:{createElement:tag=>new Element(tag),body:{append(){}},dispatchEvent:e=>events.push(e)},CustomEvent:class{constructor(type,p){this.type=type;this.detail=p.detail;}},setTimeout:fn=>{timers.set(++tick,fn);return tick;},clearTimeout:id=>timers.delete(id)});
  context.window=context;context.addEventListener=(_name,fn)=>listeners.add(fn);context.removeEventListener=(_name,fn)=>listeners.delete(fn);
  vm.runInContext(fs.readFileSync(new URL('../sheets-client.js',import.meta.url),'utf8'),context);
  return {backend,api:context.MoneyStorage.api,requests,events,saved,setMode:x=>mode=x};
}
const form={gender:'prefer_not',genderDescription:'',school:'TEST',year:'prefer_not',consent:true,restart:false};
test('browser adapter saves and restores through an acknowledged collector message',async()=>{
  const c=client();assert.equal((await c.api('/api/session')).session,null);
  const first=(await c.api('/api/session',form)).session;
  const next=(await c.api('/api/choice',{choiceId:'takeout',revision:first.revision})).session;
  assert.equal(next.node,'refund');assert.equal((await c.api('/api/session')).session.id,first.id);
  assert.equal(c.events.at(-1).detail.message,'Response saved');assert.equal(c.backend.rows('Decisions').length,1);
});
test('an unconfirmed save is reported as failure and retry reuses its request ID',async()=>{
  const c=client(),first=(await c.api('/api/session',form)).session;c.setMode('timeout');
  await assert.rejects(c.api('/api/choice',{choiceId:'takeout',revision:first.revision}),/could not confirm/);
  assert.equal(c.events.at(-1).detail.kind,'error');const id=c.requests.at(-1).requestId;c.setMode('normal');
  const next=await c.api('/api/choice',{choiceId:'takeout',revision:first.revision});assert.equal(c.requests.at(-1).requestId,id);
  assert.equal(next.session.revision,1);assert.equal(c.backend.rows('Decisions').length,1);
});
test('messages from unrelated origins are ignored even if their nonce is correct',async()=>{
  const c=client();c.setMode('forged');const r=await c.api('/api/session',form);assert.notEqual(r.session.id,'fake');assert.equal(r.session.node,'opening');
});
test('unconfigured collection and unavailable browser storage cannot silently start a quiz',async()=>{
  const c=client({configured:false});assert.equal((await c.api('/api/session')).session,null);await assert.rejects(c.api('/api/session',form),/not ready/);assert.equal(c.requests.length,0);
  const blocked=client({storageWorks:false});await assert.rejects(blocked.api('/api/session',form),/browser storage/);assert.equal(blocked.requests.length,0);
});
