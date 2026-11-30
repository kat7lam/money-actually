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

function prepare(b,token=b.token(),body={}){
  const response=b.send(b.envelope('prepare',token,body));
  assert.equal(response.ok,true,response.error);
  return {token,...response.data};
}

function batchBody(b,draft,route={}){
  const g=JSON.parse(JSON.stringify(draft.game)),choices=[];
  while(g.node!=='wrap'){
    const choiceId=route[g.node]||b.context.MoneyGame.choices(g).find(c=>c.affordable).id;
    const entry={state:g.node,choiceId,responseMs:100,elapsedMs:(choices.length+1)*100};
    b.context.MoneyGame.advanceBatch(g,entry,draft.rolls,draft.startedAt);
    choices.push(entry);
  }
  const {restart,...participant}=demographics;
  return {game:g,body:{revision:draft.revision,participant,choices,reflections:{ticketRecall:38,note:'Synthetic batch response'}}};
}

test('assignment retry keeps its conditions, rolls and global sequence without saving answers',()=>{
  const b=createBackend(),first=prepare(b),again=prepare(b,first.token),legacy=start(b),third=prepare(b);
  assert.deepEqual(again,first);
  assert.equal(first.game.character,'Julia');
  assert.equal(legacy.session.character,'John');
  assert.equal(third.game.character,'Julia');
  const rows=b.rows('Sessions');
  assert.deepEqual(rows.map(r=>r.assignment_sequence),[1,2,3]);
  assert.equal(rows[0].gender,'');
  assert.equal(rows[0].school,'');
  assert.equal(JSON.parse(rows[0].game_json).decisions.length,0);
  assert.equal(b.rows('Decisions').length,0);
  assert.match(b.context.doGet().html,/data-collector-version="github-sheets-batch-v1"/);
});

test('batch validation rejects a changed route, bad timings, unaffordable choices and client-provided outcomes',()=>{
  const b=createBackend(),draft=prepare(b);
  const {body}=batchBody(b,draft,{opening:'tickets',refund:'statement',earn_shift:'pass'});
  const changedChoice=(i,update)=>body.choices.map((choice,n)=>i===n?{...choice,...update}:choice);
  const attempts=[
    {...body,choices:body.choices.slice(0,-1)},
    {...body,choices:changedChoice(0,{state:'refund'})},
    {...body,choices:changedChoice(0,{elapsedMs:900000000})},
    {...body,choices:changedChoice(1,{responseMs:101})},
    {...body,choices:changedChoice(3,{choiceId:'sushi'})},
    {...body,choices:changedChoice(0,{balance:900000})},
    {...body,reflections:{refund:'invented'}},
    {...body,participant:{...body.participant,consent:false}},
    {...body,rolls:{lottery:0,investment:0}}
  ];
  for(const attempt of attempts) assert.equal(b.send(b.envelope('submit',draft.token,attempt)).status,400);
  assert.equal(b.send(b.envelope('submit',draft.token,{...body,revision:999})).status,409);
  assert.equal(b.rows('Decisions').length,0);
  assert.equal(b.rows('Sessions')[0].revision,0);
  assert.equal(b.rows('Sessions')[0].gender,'');
  assert.equal(b.send(b.envelope('submit',draft.token,body)).ok,true);
});

test('both chance reveals are replayed from the assignment and retries repair records without duplicating them',()=>{
  const b=createBackend();
  b.context.random_=()=>0.1;
  const draft=prepare(b);
  const {body,game}=batchBody(b,draft,{fork:'club',lottery:'ticket',after_lottery:'invest'});
  const request=b.envelope('submit',draft.token,body);
  b.context.random_=()=>{throw Error('A final submission must use the assigned rolls');};
  b.failNextDecisionWrite();
  assert.equal(b.send(request).ok,false);
  assert.equal(b.rows('Sessions')[0].complete,true);
  assert.equal(b.rows('Decisions').length,0);
  const retry=b.send(request);
  assert.equal(retry.ok,true,retry.error);
  const session=retry.data.session,decisions=b.rows('Decisions');
  assert.equal(session.balance,game.balance);
  assert.deepEqual(decisions.filter(d=>d.chance_result).map(d=>d.chance_payout_usd),[200,500]);
  assert.ok(decisions.every(d=>d.complete&&d.ticket_recall_usd===38&&d.response_ms===100));
  assert.equal(session.game.batchRolls,undefined);
  assert.equal(session.game.batchSubmissionHash,undefined);
  assert.deepEqual(b.send(b.envelope('submit',draft.token,body)).data.session,session);
  assert.equal(b.send(b.envelope('submit',draft.token,{...body,reflections:{note:'Different'}})).status,409);
  assert.equal(b.rows('Decisions').length,body.choices.length);
  assert.equal(b.rows('Sessions').length,1);
});

test('raffle setup adds a Phone numbers tab and preserves the study and prior raffle sheets',()=>{
  const b=createBackend();
  finish(b,start(b));
  const study=JSON.stringify([b.rows('Sessions'),b.rows('Decisions')]);
  const oldRaffle=b.context.SpreadsheetApp.create();
  const oldSheet=oldRaffle.insertSheet('Entries');
  oldSheet.getRange(1,1,2,2).setValues([['phone_number','entry_keys'],['+12025550105','previous-entry']]);
  b.properties.set('RAFFLE_SPREADSHEET_ID',oldRaffle.getId());
  const first=b.context.setupRaffle();
  assert.match(first,/test-sheet\/edit#gid=/);
  assert.equal(b.context.setupRaffle(),first);
  assert.equal(b.spreadsheets.size,2);
  assert.deepEqual(b.rows('Phone numbers'),[]);
  assert.deepEqual(b.rows('Entries',oldRaffle.getId()),[{phone_number:'+12025550105',entry_keys:'previous-entry'}]);
  assert.equal(JSON.stringify([b.rows('Sessions'),b.rows('Decisions')]),study);
});

test('raffle status becomes available once the Phone numbers tab is set up in a private workbook',()=>{
  const b=createBackend();
  const status=()=>b.send(b.envelope('privateRaffleStatus'));
  const enter=()=>b.send(b.envelope('savePrivateRafflePhone',undefined,{phone:'2025550104'}));
  assert.equal(status().data.available,false);
  assert.equal(enter().status,503);
  assert.match(b.context.doGet().html,/data-raffle-configured="false"/);
  b.context.setupRaffle();
  for(const access of ['ANYONE_WITH_LINK','DOMAIN_WITH_LINK',null]) {
    b.setSharing(access);
    assert.equal(status().data.available,false);
    assert.match(b.context.doGet().html,/data-raffle-configured="false"/);
    assert.equal(enter().status,503);
  }
  assert.deepEqual(b.rows('Phone numbers'),[]);
  b.setSharing('PRIVATE');
  assert.equal(status().data.available,true);
  assert.match(b.context.doGet().html,/data-raffle-configured="true"/);
  assert.match(b.context.doGet().html,/data-raffle-mode="private-numbers"/);
});

test('raffle saves and deduplicates only phone numbers without using quiz credentials or changing quiz rows',()=>{
  const b=createBackend();
  finish(b,start(b));
  const study=JSON.stringify([b.rows('Sessions'),b.rows('Decisions')]);
  b.context.setupRaffle();
  const enter=body=>b.send(b.envelope('savePrivateRafflePhone',undefined,body));
  for(const phone of ['=2025550104','202-ABC-0104','+0012345678','+1234567890123456','(...)']) {
    assert.equal(enter({phone}).status,400);
  }
  assert.equal(enter({phone:'2025550104',sessionId:'unrequested'}).status,400);
  assert.deepEqual(b.rows('Phone numbers'),[]);
  assert.deepEqual(enter({phone:'(202) 555-0104'}).data,{available:true,entered:true});
  assert.deepEqual(enter({phone:'+1 202-555-0104'}).data,{available:true,entered:true});
  assert.equal(enter({phone:'202-555-1212'}).ok,true);
  assert.equal(enter({phone:'+44 (20) 7946 0958 ext. 004'}).ok,true);
  assert.equal(enter({phone:'020 7946 0958'}).ok,true);
  assert.deepEqual(b.rows('Phone numbers'),[
    {phone_number:'+12025550104'}, {phone_number:'+12025551212'},
    {phone_number:'+442079460958 x004'}, {phone_number:'02079460958'}
  ]);
  assert.equal(b.sheets.get('Phone numbers').numberFormats.get('5,1'),'@');
  assert.equal(JSON.stringify([b.rows('Sessions'),b.rows('Decisions')]),study);
});
