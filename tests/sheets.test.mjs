import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createBackend} from './harness.mjs';
const demographics={gender:'prefer_not',genderDescription:'',school:'Test only',year:'prefer_not',consent:true,restart:false};
function start(b,extra={}){const token=b.token(),p=b.envelope('start',token,{...demographics,...extra}),r=b.send(p);assert.equal(r.ok,true,r.error);return {token,session:r.data.session,request:p};}
function choose(b,p,choiceId){const q=b.envelope('choice',p.token,{choiceId,revision:p.session.revision,responseMs:1234}),r=b.send(q);assert.equal(r.ok,true,r.error);p.session=r.data.session;return q;}
function finish(b,p,note='Synthetic test response'){while(p.session.node!=='wrap')choose(b,p,p.session.choices.find(c=>c.affordable).id);const r=b.send(b.envelope('finish',p.token,{revision:p.session.revision,refund:'restored_money',tiny:'spent',coffee:'saved',ticketRecall:38,note}));assert.equal(r.ok,true,r.error);p.session=r.data.session;return p;}

test('each step persists; sessions resume with the same budget and assigned conditions',()=>{
  const b=createBackend(),p=start(b);choose(b,p,'takeout');
  const r=b.send(b.envelope('session',p.token));assert.equal(r.ok,true);assert.deepEqual(r.data.session,p.session);
  assert.equal(b.rows('Sessions').length,1);assert.equal(b.rows('Decisions').length,1);
  assert.equal(b.rows('Decisions')[0].spend_usd,30);assert.equal(b.rows('Decisions')[0].response_ms,1234);
  assert.equal(b.rows('Sessions')[0].complete,false);assert.equal(p.session.game,undefined);
  const stranger=b.send(b.envelope('session',b.token()));assert.equal(stranger.data.session,null);
});
test('assignments alternate globally and a retried start does not create another participant',()=>{
  const b=createBackend(),a=start(b),r=b.send(a.request),c=start(b);
  assert.equal(r.data.session.id,a.session.id);assert.equal(a.session.character,'Julia');assert.equal(c.session.character,'John');assert.equal(b.rows('Sessions').length,2);
});
test('interrupted decision projection is repaired on retry without duplicate choices or spending',()=>{
  const b=createBackend(),p=start(b),q=b.envelope('choice',p.token,{revision:0,choiceId:'takeout'});
  b.failNextDecisionWrite();assert.equal(b.send(q).ok,false);assert.equal(b.rows('Sessions')[0].revision,1);
  const recovered=b.send(q);assert.equal(recovered.ok,true);assert.equal(recovered.data.session.revision,1);assert.equal(b.rows('Decisions').length,1);
  assert.equal(b.send(q).data.session.revision,1);assert.equal(b.rows('Decisions').length,1);
  const stale=b.send(b.envelope('choice',p.token,{revision:0,choiceId:'tickets'}));assert.equal(stale.status,409);
});
test('full completion saves optional answers, scores and all decision rows; repeat visits are flagged',()=>{
  const b=createBackend(),p=finish(b,start(b),'=HYPERLINK("https://example.invalid")');
  assert.equal(p.session.complete,true);assert.equal(p.session.score.value,0);
  const ds=b.rows('Decisions');assert.equal(ds.length,p.session.game.decisions.length);assert.ok(ds.every(d=>d.complete));assert.ok(ds.every(d=>d.ticket_recall_usd===38));
  assert.equal(p.session.game.reflections.note,'=HYPERLINK("https://example.invalid")');
  assert.equal(b.context.safeCell_('=cmd'),'\'=cmd');assert.equal(b.context.safeCell_('  @danger'),'\'  @danger');
  const r=start(b,{previousToken:p.token,restart:true});assert.equal(r.session.repeat,true);
});
test('schema, consent, revision, origin and affordability checks are enforced on the server',()=>{
  const b=createBackend();let r=b.send(b.envelope('start',b.token(),{...demographics,consent:false}));assert.equal(r.status,400);
  r=b.send(b.envelope('start',b.token(),demographics,{returnOrigin:'https://evil.example'}));assert.equal(r.status,403);assert.equal(b.rows('Sessions').length,0);
  const p=start(b);assert.equal(b.send(b.envelope('finish',p.token,{revision:0})).status,400);
  choose(b,p,'tickets');choose(b,p,'statement');choose(b,p,'pass');
  const denied=p.session.choices.find(c=>!c.affordable);assert.ok(denied);assert.equal(b.send(b.envelope('choice',p.token,{revision:p.session.revision,choiceId:denied.id})).status,400);
  assert.equal(b.send(b.envelope('choice',p.token,{revision:p.session.revision,choiceId:'skip',balance:999999})).status,400);
});
test('lottery and investment routes settle once and still produce complete records',()=>{
  const b=createBackend(),p=start(b);
  while(p.session.node!=='fork')choose(b,p,p.session.choices[0].id);
  choose(b,p,'club');choose(b,p,'ticket');const q=choose(b,p,'reveal');const settled=p.session.balance;
  const retry=b.send(q);assert.equal(retry.data.session.balance,settled);assert.equal(retry.data.session.revision,p.session.revision);
  choose(b,p,'invest');choose(b,p,'reveal');finish(b,p);
  assert.equal(p.session.game.decisions.filter(d=>d.chance).length,2);assert.equal(b.rows('Decisions').filter(d=>d.chance_result).length,2);
});
test('aggregate charts suppress small cells and do not expose demographics or raw responses',()=>{
  const b=createBackend(),players=Array.from({length:10},()=>finish(b,start(b)));
  const p=players[0],r=b.send(b.envelope('results',p.token,{state:'opening',context:'all'}));
  assert.equal(r.ok,true);assert.equal(r.data.all.released,true);assert.equal(r.data.all.n,10);
  const json=JSON.stringify(r.data);assert.ok(!json.includes('Synthetic test response'));assert.ok(!json.includes('Test only'));assert.ok(!json.includes('token_hash'));
  const small=createBackend(),s=finish(small,start(small));assert.equal(small.send(small.envelope('results',s.token,{state:'opening'})).data.all.released,false);
});
test('no global read/export API; expired sessions cannot be reused',()=>{
  const b=createBackend(),p=start(b);
  assert.equal(b.send(b.envelope('research',p.token)).status,400);
  const sheet=b.sheets.get('Sessions'),ix=sheet.rows[0].indexOf('expires_at');sheet.rows[1][ix]='2000-01-01T00:00:00Z';
  assert.equal(b.send(b.envelope('session',p.token)).data.session,null);
  assert.equal(b.send(b.envelope('choice',p.token,{revision:0,choiceId:'keep'})).status,401);
});
test('reply HTML escapes free text and uses an exact target origin',()=>{
  const b=createBackend(),p=finish(b,start(b),'</script><script>alert(1)</script>');
  const html=b.context.doPost({parameter:{payload:JSON.stringify(b.envelope('session',p.token))}}).html;
  assert.ok(!html.includes('</script><script>alert'));assert.ok(html.includes('\\u003c/script>'));assert.ok(html.endsWith(',"https://test.example");</script>'));
});
test('GitHub package uses relative assets and no original same-origin API requests',()=>{
  const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(!/src="\/|href="\/(?!\/)/.test(html));
  const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');assert.ok(!app.includes('fetch(path'));assert.ok(!app.includes('/api/map.svg'));assert.ok(!app.includes('/signin-with-chatgpt'));
});
