/* Money, Actually — finite state engine. Dollar values are stored as integer cents. */
(function(root){
'use strict';
const VERSION='2.4.0';
const dollars=n=>n*100;
const fmt=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:c%100?2:0}).format(c/100);
const sample=(items,rng)=>items[Math.min(items.length-1,Math.floor(rng()*items.length))];
const pick=(id,label,cost,next,aliases=[],extra={})=>({id,label,cost:dollars(cost),next,aliases,...extra});
const STATES={
 opening:{chapter:0,time:'FRIDAY · 4:06 PM',title:'Your weekend just got funded.',body:s=>`A ${fmt(s.openingPayment??30000)} payment from a campus project lands in your account. The transfer memo says “${s.conditions.label.toUpperCase()}.” You had ${fmt(s.openingCash??20000)} before it arrived. Your group chat, which has never once agreed on a restaurant, suddenly has several ideas.${s.budgetVersion?' Your meals and essentials are covered. A $3 tea order and your $38 festival booking are already committed; the budget sets that money aside until they charge. The rest has to last the long weekend.':''}`,prompt:'What’s your first move?',choices:s=>[
  pick('keep','Leave it there. Future me has bills and terrible timing.',0,'refund',['save','keep','nothing']),
  pick('takeout','Order takeout for the group. Nobody’s doing dishes tonight.',30,'refund',['takeout','food']),
  pick('tickets','Get two concert tickets. I already know who I’m taking.',60,'refund',['tickets','concert'])
 ]},
 refund:{chapter:1,time:'SATURDAY · 10:20 AM',title:'Just here for the refund. Allegedly.',enter:s=>credit(s,60,'Refund for shoes bought before the game'),body:()=>`Last week’s $60 shoes looked great online and personally offended your toes. You return them for the full $60. You’re wearing your trusty flip-flops, and your campus office job has a pretty relaxed dress code. Then you walk past the shoe display. Convenient.`,prompt:'Which pair are you leaving with?',choices:()=>[
  pick('none','Keep my flip-flops. The dress code said casual.',0,'tiny',['keep','none','old shoes','flip flops','flipflops']),pick('basic','Get the simple pair. Goes with everything I actually wear.',30,'tiny',['basic','30']),pick('similar','Get the everyday pair. I can already picture five outfits.',60,'tiny',['similar','60']),pick('statement','Get the pair everyone will ask about. Yes, I’ll send the link.',90,'tiny',['statement','90'])
 ]},
 earn_shift:{chapter:1,time:'SATURDAY · 11:00 AM',title:'The group chat has a job opening.',body:()=>`The campus events team needs someone to cover the check-in table for 45 minutes. They’ll pay you $25 when you finish. Your alternative: keep that time for a walk with your roommate and an extremely detailed recap of last night.`,prompt:'Take the shift?',choices:()=>[
  pick('work','Cover the shift. I can point at a sign for $25.',0,'tiny',[],{gain:dollars(25),gainDescription:'Campus check-in shift',gainType:'earned'}),
  pick('pass','Keep my free time. The recap needs a full audience.',0,'tiny')
 ]},
 tiny:{chapter:1,time:'SATURDAY · 12:03 PM',title:'Three dollars, then dinner.',enter:s=>debit(s,3,'Iced tea'),body:()=>`You buy a $3 iced tea between errands. Later, your roommate texts “dinner?” Neither of you offers any further information. There’s pasta at home, the campus rice-bowl place is open, and someone has sent a sushi menu.`,prompt:'Dinner plans?',choices:()=>[
  pick('home','Make the pasta at home. I did buy it with dinner in mind.',0,'happy',['home','cook']),pick('bowl','Get my usual rice bowl. Dinner sorted in ten minutes.',12,'happy',['bowl','campus']),pick('sushi','Do the sushi tasting menu. Dinner can be the whole evening.',36,'happy',['sushi','nobu'])
 ]},
 happy:{chapter:1,time:'SATURDAY · 6:40 PM',title:'You came for the gossip.',body:()=>`After dinner, you meet friends at a restaurant to hear what happened at the party you missed. You weren’t planning to order anything. Then the server mentions happy hour: the usual $20 drink is $10. The water, as always, is free.`,prompt:'Add a drink?',choices:()=>[
  pick('water','Stick with water. I need the story, not a drink.',0,'cash',['water','skip','no']),pick('drink','Get the drink. Half price, and nobody’s leaving yet.',10,'cash',['drink','yes'])
 ]},
 cash:{chapter:2,time:'SUNDAY · 11:10 AM',title:'Your roommate actually paid you back.',enter:s=>credit(s,60,'Roommate repayment for an earlier expense'),body:s=>`Your roommate repays $60 you fronted before the game, ${s.conditions.payment==='cash'?'handing you three $20 bills. That $60 is now in your wallet':'sending it straight to your debit account. That $60 is now in your bank balance'}. It’s included in the budget above. Later, you pass a shop with some $60 sneakers in the window. Apparently this weekend has a shoe subplot.`,prompt:'Are the sneakers coming home?',choices:s=>[
  pick('skip','Leave them for someone else. My shoe situation is handled.',0,'snacks',['skip','no','pass']),pick('buy',`Pay $60 ${s.conditions.payment==='cash'?'in cash':'with debit'}. I’d wear these to class, work, basically everywhere.`,60,'snacks',['buy','yes','shoes'])
 ]},
 snacks:{chapter:2,time:'SUNDAY · 11:45 AM',title:'Trader Joe’s. Just to look.',body:()=>`Your meals for the week are already covered. You still end up at Trader Joe’s, where a tiny sample cup has convinced you to walk down three more aisles. This is now a snack trip.`,prompt:'What goes in the basket?',choices:()=>[
  pick('none','Enjoy the samples and leave. Lovely little outing.',0,'rounding',['none','nothing','skip']),pick('few','Get my two favorites. No need to make this complicated.',10,'rounding',['few','10']),pick('haul','Stock the snack drawer. Sweet, salty, emergency.',30,'rounding',['haul','30','snacks'])
 ]},
 rounding:{chapter:2,time:'SUNDAY · 2:05 PM',title:'The merch table has found you.',enter:s=>debit(s,38,'Festival ticket'),body:()=>`Your prebooked campus festival ticket charges your account: $38. You’re here for the music. You are also, somehow, standing at the merch table. The afternoon is already paid for; these extras aren’t.`,prompt:'Anything coming home with you?',choices:()=>[
  pick('skip','Head back to the music. My blurry videos will be enough.',0,'coffee',['skip','none','show']),pick('sticker','Get the stickers. My laptop has room for one more personality.',8,'coffee',['stickers','sticker']),pick('tote','Get the tote. It fits my laptop and I like the design.',18,'coffee',['tote','bag'])
 ]},
 coffee:{chapter:2,time:'MONDAY · 8:30 AM',title:'Coffee at home, for once.',body:()=>`You make coffee at home instead of buying your usual $6 café drink. Travel mug in hand, you pass a campus pop-up between lectures. There are pastries, lunch upgrades, and a cap that would solve today’s hair situation.`,prompt:'Any little extras today?',choices:()=>[
  pick('none','Keep walking. For once, I’m actually on time.',0,'fork',['none','skip','walk']),pick('pastry','Get the pastry. Homemade coffee deserves company.',6,'fork',['pastry','6']),pick('lunch','Upgrade lunch. I’ve been thinking about it since breakfast.',14,'fork',['lunch','14']),pick('cap','Get the cap. Several future bad-hair days, handled.',24,'fork',['cap','24'])
 ]},
 earn_sale:{chapter:3,time:'MONDAY · 3:30 PM',title:'Your shelf has earning potential.',body:()=>`Someone on the campus book exchange offers $20 for a textbook from a class you’ve finished. You bought it before this weekend. The handoff takes 15 minutes; after that, you won’t have the book if you want to look something up. Right now it mostly supports a plant.`,prompt:'Sell the book?',choices:()=>[
  pick('sell','Sell it for $20. The plant can find another platform.',0,'fork',[],{gain:dollars(20),gainDescription:'Used textbook sale',gainType:'resale'}),
  pick('keep_book','Keep it. I might actually open it again.',0,'fork')
 ]},
 fork:{chapter:3,time:'MONDAY · 5:00 PM',title:'The group chat is not done.',body:()=>`Classes are done. One friend wants to dance, one found an evening thrift market, and one is making dinner. Someone else has an investment idea they’re far too excited about. Your bed has also made a compelling offer.`,prompt:'What’s the plan?',choices:()=>[
  pick('club','Go dancing. My friend promised a good playlist.',20,'lottery',['club','dancing']),pick('shop','Try the thrift market. I’m looking for a jacket with a past.',25,'lottery',['shop','shopping','thrift']),pick('bottle','Bring a bottle to dinner. They cook, I show up with wine.',18,'wrap',['liquor','bottle','dinner']),pick('invest','Try the risky investment. I want to see how this plays out.',50,'risk',['invest','investment']),pick('home','Go home, get comfortable, become unavailable.',0,'wrap',['home','save'])
 ]},
 lottery:{chapter:3,time:'MONDAY · 8:15 PM',title:'Feeling lucky?',body:()=>`You pass a lottery kiosk. Your friend is already discussing what they’d do with the winnings, which feels a little early. In this fictional game, a $5 ticket has a 1-in-4 chance of paying $200, including the ticket stake. A losing ticket pays $0. Real lottery odds are very different.`,prompt:'Take the chance?',choices:()=>[
  pick('skip','Keep my $5. I can daydream for free.',0,'wrap',['skip','no']),pick('ticket','Buy one ticket. A small plot twist for the walk home.',5,'lottery_result',['buy','ticket','yes'])
 ]},
 lottery_result:{chapter:3,time:'MONDAY · 8:16 PM',title:'Okay. Moment of truth.',body:()=>`You paid $5 for the ticket. Your friend has stopped walking and is now fully invested in the reveal.`,prompt:'Ready?',choices:()=>[pick('reveal','Okay, let’s see the numbers.',0,'after_lottery',['reveal','continue'],{chance:'lottery'})]},
 after_lottery:{chapter:3,time:'MONDAY · 8:20 PM',title:'Well. That happened.',body:s=>s.lotteryWin?'The ticket pays $200: a $195 net gain after the $5 ticket. Your group chat discovers this and immediately becomes a committee on how to spend it.':'The ticket pays $0. Your friend quietly retires their lottery strategy. You’re out $5, and the rest of your money is still yours.',prompt:'How do you finish the night?',choices:()=>[
  pick('keep','Keep my money. The group chat can submit a proposal.',0,'wrap',['keep','save','home']),pick('treat','Get late-night food for us. Nobody makes decisions hungry.',20,'wrap',['food','treat']),pick('invest','Try the risky investment. I want to see how this plays out.',50,'risk',['invest','investment'])
 ]},
 risk:{chapter:3,time:'MONDAY · 10:00 PM',title:'High hopes. High risk.',body:()=>`You put in $50. You have checked the result twice in a minute, which probably won’t make it load faster. This fictional high-risk investment has a 25% chance of a $500 payout, otherwise $0. The full $50 can disappear. These dramatic returns exist only for the story.`,prompt:'See how it played out.',choices:()=>[pick('reveal','Check it. One more time.',0,'wrap',['reveal','continue'],{chance:'investment'})]},
 wrap:{chapter:4,time:'TUESDAY · 9:00 AM',title:'Time to check the receipt.',body:()=>`The long weekend is over. Before we pull up the receipt, what do you remember spending? No need to defend your snack purchases.`,prompt:'',choices:()=>[]}
};
function record(s,cents,description,type){s.balance+=cents;s.ledger.push({state:s.node,description,cents,balance:s.balance,type});}
function credit(s,amount,label){record(s,dollars(amount),label,'credit');}
function debit(s,amount,label){record(s,-dollars(amount),label,'debit');}
function create({mode='play',character='Julia',label='random',rng=Math.random}={}){
 if(!['play','study'].includes(mode))throw Error('Choose play or study mode.');
 if(!['Julia','John'].includes(character))throw Error('Choose Julia or John.');
 if(!['random','income','bonus','refund'].includes(label))throw Error('Unknown opening label.');
 const s={version:VERSION,earningScenes:true,budgetVersion:'limited-v1',openingCash:dollars(50),openingPayment:dollars(100),id:(typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():`session-${Date.now()}-${Math.floor(rng()*1e9)}`),mode,character:mode==='study'?sample(['Julia','John'],rng):character,conditions:{label:mode==='study'||label==='random'?sample(['income','bonus','refund'],rng):label,payment:sample(['cash','card'],rng)},node:'opening',balance:dollars(50),ledger:[],decisions:[],visited:['opening'],lastOutcome:'',startedAt:new Date().toISOString(),enteredAt:Date.now(),reflections:{},complete:false};
 credit(s,100,`Campus payment labeled ${s.conditions.label}`);return s;
}
function reserved(s){return s.budgetVersion==='limited-v1'?(s.visited.includes('tiny')?0:300)+(s.visited.includes('rounding')?0:3800):0;}
function available(s){return s.balance-reserved(s);}
function choices(s){return STATES[s.node].choices(s).map(c=>({...c,next:s.earningScenes&&s.node==='refund'?'earn_shift':s.earningScenes&&s.node==='coffee'?'earn_sale':c.next,affordable:available(s)>=c.cost}));}
function normalized(text){return text.toLowerCase().trim().replace(/[’']/g,'').replace(/[^a-z0-9 ]/g,'').replace(/\s+/g,' ');}
function parse(s,input){const cs=choices(s),key=normalized(input);if(!key)return null;const i=Number(key);if(Number.isInteger(i)&&i>=1&&i<=cs.length)return cs[i-1];const matches=cs.filter(c=>[c.id,c.label,...c.aliases].some(v=>normalized(v)===key));return matches.length===1?matches[0]:null;}
function advance(s,id,rng=Math.random,at=Date.now()){
 if(s.complete)throw Error('This story has ended.');
 const c=choices(s).find(c=>c.id===id);if(!c)throw Error('That is not one of the current choices.');if(!c.affordable)throw Error('There is not enough money for that choice.');
 if(s.version!==VERSION)s.copyChangedDuringPlay=true;
 const before=s.balance,ledgerStart=s.ledger.length,availableBefore=available(s),reservedBefore=reserved(s),affordableChoices=choices(s).filter(x=>x.affordable).map(x=>x.id),from=s.node;const chosen=c.label.replace(/[.!?]+$/,'');let outcome=c.cost?`${chosen}. ${fmt(c.cost)} spent.`:`${chosen}. $0 spent.`;
 if(c.cost)record(s,-c.cost,c.label,'choice');
 if(c.gain){record(s,c.gain,c.gainDescription,c.gainType);outcome=`${chosen}. ${fmt(c.gain)} received.`;}
 let chance=null;
 if(c.chance){const win=rng(c.chance)<.25;const payout=win?(c.chance==='lottery'?200:500):0;chance={kind:c.chance,probability:.25,win,payout:dollars(payout)};if(payout)credit(s,payout,c.chance==='lottery'?'Lottery payout':'Speculative investment payout');if(c.chance==='lottery')s.lotteryWin=win;outcome=c.chance==='lottery'?(win?'Your ticket paid $200. Net gain: $195.':'No winning numbers. Your ticket cost $5.'):(win?'The investment paid $500. Net gain on your $50 stake: $450.':'The investment paid $0. You lost your $50 stake.');}
 s.decisions.push({index:s.decisions.length+1,state:from,choice:c.id,label:c.label,spend:c.cost,gain:c.gain||0,gainType:c.gainType||null,balanceBefore:before,availableBefore,reservedBefore,affordableChoices,balanceAfterChoice:s.balance,next:c.next,responseMs:Math.max(0,at-s.enteredAt),timestamp:new Date(at).toISOString(),chance});
 s.node=c.next;s.visited.push(c.next);s.lastOutcome=outcome;STATES[s.node].enter?.(s);s.lastTransactions=s.ledger.slice(ledgerStart).filter(t=>t.type!=='choice');s.enteredAt=at;return s;
}
function advanceBatch(s, entry, rolls, startedAt){
 const {state,choiceId,responseMs,elapsedMs}=entry;
 if(state!==s.node)throw Error('A submitted answer is out of order.');
 const at=startedAt+elapsedMs;
 if(!Number.isSafeInteger(elapsedMs)||at<s.enteredAt||!Number.isSafeInteger(responseMs)||responseMs<0||responseMs>at-s.enteredAt)throw Error('An answer has invalid timing.');
 advance(s,choiceId,chance=>rolls[chance],at);
 const decision=s.decisions[s.decisions.length-1];
 decision.responseMs=responseMs;
 decision.responseTiming='browser_elapsed';
 return s;
}
function totals(s){const spending=-s.ledger.filter(x=>x.cents<0).reduce((a,x)=>a+x.cents,0),credits=s.ledger.filter(x=>x.cents>0).reduce((a,x)=>a+x.cents,0);return {opening:s.openingCash??20000,credits,spending,balance:s.balance,primarySpend:s.decisions.find(x=>x.state==='opening')?.spend??null};}
function finish(s,reflections){if(s.node!=='wrap')throw Error('Finish the story first.');s.reflections=reflections;s.complete=true;s.finishedAt=new Date().toISOString();return s;}
function csv(s){const rows=[['session_id','version','mode','character','character_assignment','participant_gender','gender_self_description','opening_label','payment_method','sequence','state','choice','choice_text','spend_usd','balance_before_usd','balance_after_choice_usd','response_ms','chance_result','chance_payout_usd','reason','ticket_recall_usd','refund_interpretation','coffee_interpretation','tiny_interpretation','started_at','timestamp','final_balance_usd','primary_spend_usd','complete'],...s.decisions.map(d=>[s.id,s.version,s.mode,s.character,s.mode==='study'?'random':'chosen',s.reflections.gender||'',s.reflections.genderText||'',s.conditions.label,s.conditions.payment,d.index,d.state,d.choice,d.label,d.spend/100,d.balanceBefore/100,d.balanceAfterChoice/100,d.responseMs,d.chance?(d.chance.win?'win':'loss'):'',d.chance?d.chance.payout/100:'',s.reflections.reasons?.[d.state]||'',s.reflections.ticketRecall??'',s.reflections.refund||'',s.reflections.coffee||'',s.reflections.tiny||'',s.startedAt,d.timestamp,s.balance/100,(totals(s).primarySpend??0)/100,s.complete])];return rows.map(row=>row.map(v=>{let t=String(v);if(/^[=+\-@\t\r]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"';}).join(',')).join('\r\n');}
const api={VERSION,STATES,fmt,create,choices,reserved,available,parse,advance,advanceBatch,totals,finish,csv};root.MoneyGame=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);

(function(root){
'use strict';
// Each common discretionary scene has equal weight. Prices are integer cents.
const CORE={opening:6000,refund:9000,tiny:3600,happy:1000,cash:6000,snacks:3000,rounding:1800,coffee:2400};
const NAMES={opening:'The first payment',refund:'The shoe return',earn_shift:'The campus shift',earn_sale:'The textbook sale',tiny:'Dinner after a $3 tea',happy:'Happy hour',cash:'Cash or debit: sneakers',snacks:'The snack stop',rounding:'Festival extras',coffee:'Skipping café coffee',fork:'The bonus chapter',lottery:'The lottery ticket',after_lottery:'After the lottery'};
const GROUPS={woman:'Women',man:'Men',nonbinary:'Nonbinary participants',self_described:'Self-described genders',prefer_not:'Gender not shared'};
function score(game){
 const parts=Object.entries(CORE).map(([state,max])=>{const d=game.decisions.find(x=>x.state===state);return {state,title:NAMES[state],spend:d?.spend??null,max,points:d?100*d.spend/max:null};});
 const answered=parts.filter(p=>p.points!==null);
 return {version:'shared-spend-v1',value:answered.length===8?Math.round(answered.reduce((a,p)=>a+p.points,0)/8):null,answered:answered.length,total:8,parts,risk:{lottery:game.decisions.some(d=>d.state==='lottery'&&d.choice==='ticket'),investment:game.decisions.some(d=>['fork','after_lottery'].includes(d.state)&&d.choice==='invest')}};
}
function csvCell(value){let s=String(value??'');if(/^[\s]*[=+\-@]/.test(s)||/^[\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
function toCsv(rows){return rows.map(row=>row.map(csvCell).join(',')).join('\r\n');}
root.MoneyScore={CORE,NAMES,GROUPS,score,toCsv};
})(globalThis);

function storySession(game,revision) {
  var st=MoneyGame.STATES[game.node],common=Object.keys(MoneyScore.CORE);
  return {
    id:game.id, version:game.version, mode:game.mode, character:game.character, node:game.node,
    revision:revision, complete:game.complete, repeat:!!game.repeatVisit,
    scene:{chapter:st.chapter,title:st.title,time:st.time,body:st.body(game),prompt:st.prompt},
    choices:MoneyGame.choices(game).map(function(c){return {id:c.id,label:c.label,cost:c.cost,aliases:c.aliases,affordable:c.affordable,gain:c.gain||0,reveal:!!c.chance};}),
    lastOutcome:game.lastOutcome, moneyUpdates:game.lastTransactions||[],
    paymentMethod:game.node==='cash'?game.conditions.payment:null,
    answered:game.decisions.length, coreAnswered:game.decisions.filter(function(d){return common.includes(d.state);}).length,
    balance:game.balance, availableBalance:MoneyGame.available(game), reservedBalance:MoneyGame.reserved(game),
    openingBalance:game.openingCash+game.openingPayment, openingPayment:game.openingPayment,
    journal:game.decisions.map(function(d){return {title:MoneyGame.STATES[d.state].title,time:MoneyGame.STATES[d.state].time,label:d.label,spend:d.spend,gain:d.gain||0,outcome:d.chance?(d.chance.kind==='lottery'?'Ticket':'Investment')+' paid '+MoneyGame.fmt(d.chance.payout):''};}),
    transactions:game.ledger.map(function(t){return {description:t.description,cents:t.cents,balance:t.balance};})
  };
}

/* Google Apps Script API */
var MA_PROTOCOL = 'money-actually-sheets-v1';
var MA_BATCH_VERSION = 'github-sheets-batch-v1';
var MA_SESSION_MS = 7*86400000;
var MA_RAFFLE_SHEET = 'Phone numbers';
var MA_RAFFLE_COLUMNS = ['phone_number'];
var MA_SESSION_COLUMNS = ['session_id','token_hash','created_at','updated_at','expires_at','complete','revision','gender','gender_description','school','year','story_version','hosting_version','character','character_assignment','assignment_sequence','opening_label','payment_method','repeat_visit','score','finished_at','last_request_id','game_json'];
var MA_DECISION_COLUMNS = ['decision_id','session_id','story_version','hosting_version','character','character_assignment','assignment_sequence','participant_gender','gender_description','school','year','opening_label','payment_method','repeat_visit','complete','sequence','state','choice','choice_text','spend_usd','money_received_usd','money_source','balance_before_usd','spendable_before_usd','committed_before_usd','affordable_choice_ids','balance_after_choice_usd','response_ms','answered_at','chance_result','chance_payout_usd','score','refund_interpretation','tea_interpretation','coffee_interpretation','ticket_recall_usd','reflection','started_at','finished_at'];

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw Error('Open this script from your Google Sheet: Extensions > Apps Script.');
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());
  ensureSheet_(ss, 'Sessions', MA_SESSION_COLUMNS);
  ensureSheet_(ss, 'Decisions', MA_DECISION_COLUMNS);
  return 'Ready. Set ALLOWED_ORIGINS in Script Properties, then deploy as a web app.';
}
function setupRaffle() {
  var lock=LockService.getScriptLock();
  if(!lock.tryLock(20000)) throw Error('The response store is busy. Run setupRaffle again.');
  try {
    var props=PropertiesService.getScriptProperties();
    var studyId=props.getProperty('SPREADSHEET_ID');
    if(!studyId) throw Error('Set up the study response collector first.');
    var ss=SpreadsheetApp.openById(studyId);
    var sheet=ensureSheet_(ss,MA_RAFFLE_SHEET,MA_RAFFLE_COLUMNS);
    SpreadsheetApp.flush();
    if(!rafflePrivate_(studyId)) console.log('Real phone-number collection requires restricted access to the study workbook.');
    var url=ss.getUrl()+'#gid='+sheet.getSheetId();
    console.log(url);
    return url;
  } finally { lock.releaseLock(); }
}
function ensureSheet_(ss, name, columns) {
  var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  if (!sheet.getLastRow()) {
    sheet.getRange(1,1,1,columns.length).setValues([columns]);
    sheet.setFrozenRows(1);
  } else if (sheet.getRange(1,1,1,columns.length).getValues()[0].join('|') !== columns.join('|')) {
    throw Error('Unexpected headers in ' + name + '. Use a new empty spreadsheet.');
  }
  return sheet;
}
function doGet() {
  var studyId=PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  var raffleConfigured=false;
  try { raffleConfigured=!!studyId&&!!raffleSheet_(SpreadsheetApp.openById(studyId))&&rafflePrivate_(studyId); }
  catch (_) { /* Keep the collector status available during spreadsheet setup. */ }
  return HtmlService.createHtmlOutput('<p data-collector-version="'+MA_BATCH_VERSION+'" data-raffle-storage="study-tab" data-raffle-mode="private-numbers" data-raffle-configured="'+raffleConfigured+'">Money, Actually response collector is deployed. No participant records are public here.</p>');
}
function doPost(e) {
  var p, reply;
  try {
    var raw = e && e.parameter && e.parameter.payload;
    if (typeof raw !== 'string' || raw.length > 16000) fail_(400, 'The request could not be read.');
    p = JSON.parse(raw);
    validateEnvelope_(p);
    reply = {ok:true, data:dispatch_(p)};
  } catch (err) {
    reply = {ok:false, status:err.status || 503, error:err.status ? err.message : 'The response store could not confirm this request. Please try again.'};
  }
  // Never use a wildcard target origin, and never return raw participant data on GET.
  if (!p || !originAllowed_(p.returnOrigin) || !/^[a-zA-Z0-9-]{36,100}$/.test(p.nonce || '')) {
    return HtmlService.createHtmlOutput('<p>This request is not allowed.</p>');
  }
  var message = Object.assign({protocol:MA_PROTOCOL,nonce:p.nonce}, reply);
  var js = JSON.stringify(message).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  return HtmlService.createHtmlOutput('<!doctype html><meta charset="utf-8"><script>window.top.postMessage(' + js + ',' + JSON.stringify(p.returnOrigin) + ');</script>')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function originAllowed_(origin) {
  var allowed = PropertiesService.getScriptProperties().getProperty('ALLOWED_ORIGINS') || '';
  return typeof origin === 'string' && allowed.split(',').map(function(x){return x.trim();}).filter(Boolean).indexOf(origin) >= 0;
}
function fail_(status,message) { var e = Error(message); e.status = status; throw e; }
function isRaffleAction_(action) { return action==='privateRaffleStatus'||action==='savePrivateRafflePhone'; }
function validateEnvelope_(p) {
  if (!p || p.protocol !== MA_PROTOCOL || !originAllowed_(p.returnOrigin)) fail_(403,'This study address is not configured for response collection.');
  if (!/^[a-zA-Z0-9-]{36,100}$/.test(p.nonce || '') || !/^[a-zA-Z0-9-]{36,100}$/.test(p.requestId || '')) fail_(400,'Invalid request.');
  if (!isRaffleAction_(p.action)) {
    if (!['session','start','choice','finish','results','prepare','submit'].includes(p.action)) fail_(400,'Unknown action.');
    if (typeof p.token !== 'string' || !/^[a-f0-9]{64}$/.test(p.token)) fail_(401,'Please start a new story.');
  }
  if (!p.body || Array.isArray(p.body) || typeof p.body !== 'object') fail_(400,'Invalid request fields.');
}
function hash_(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,value,Utilities.Charset.UTF_8)
    .map(function(x){return ((x+256)%256).toString(16).padStart(2,'0');}).join('');
}
function random_() { return parseInt(Utilities.getUuid().replace(/-/g,'').slice(0,8),16)/4294967296; }
function text_(value,max) {
  if (typeof value !== 'string' || value.length > max) fail_(400,'Please check the form fields.');
  return value.trim().replace(/[\u0000-\u001f\u007f]/g,'');
}
function fields_(b,allowed) { if(Object.keys(b).some(function(k){return !allowed.includes(k);})) fail_(400,'Unrecognized form fields.'); }
function safeCell_(value) {
  if (value === undefined || value === null) return '';
  return typeof value === 'string' && (/^\s*[=+\-@]/.test(value) || /^[\t\r]/.test(value)) ? "'"+value : value;
}
function readRows_(sheet,columns) {
  if (sheet.getLastRow()<2) return [];
  return sheet.getRange(2,1,sheet.getLastRow()-1,columns.length).getValues().map(function(values,i){
    var row = {_row:i+2}; columns.forEach(function(k,j){row[k]=values[j];}); return row;
  });
}
function rowValues_(columns,row) { return columns.map(function(k){return safeCell_(row[k]);}); }
function writeRow_(sheet,columns,row) {
  if(!row._row) row._row=sheet.getLastRow()+1;
  sheet.getRange(row._row,1,1,columns.length).setValues([rowValues_(columns,row)]);
}
function syncDecisions_(sheet,row,game) {
  var existing=readRows_(sheet,MA_DECISION_COLUMNS).filter(function(d){return d.session_id===row.session_id;});
  var pending=[], score=game.complete?MoneyScore.score(game).value:'', f=game.reflections||{};
  game.decisions.forEach(function(d){
    var key=game.id+':'+d.index, old=existing.find(function(r){return r.decision_id===key;});
    if(old&&(!game.complete||old.complete)) return;
    var item={_row:old && old._row,decision_id:key,session_id:game.id,story_version:game.version,hosting_version:d.hostingVersion||row.hosting_version,character:game.character,character_assignment:game.characterAssignment,assignment_sequence:game.assignmentSequence,participant_gender:row.gender,gender_description:row.gender_description,school:row.school,year:row.year,opening_label:game.conditions.label,payment_method:game.conditions.payment,repeat_visit:!!game.repeatVisit,complete:!!game.complete,sequence:d.index,state:d.state,choice:d.choice,choice_text:d.label,spend_usd:d.spend/100,money_received_usd:(d.gain||0)/100,money_source:d.gainType||'',balance_before_usd:d.balanceBefore/100,spendable_before_usd:d.availableBefore/100,committed_before_usd:d.reservedBefore/100,affordable_choice_ids:d.affordableChoices.join('|'),balance_after_choice_usd:d.balanceAfterChoice/100,response_ms:d.responseMs,answered_at:d.timestamp,chance_result:d.chance?(d.chance.win?'win':'loss'):'',chance_payout_usd:d.chance?d.chance.payout/100:'',score:score,refund_interpretation:f.refund||'',tea_interpretation:f.tiny||'',coffee_interpretation:f.coffee||'',ticket_recall_usd:f.ticketRecall??'',reflection:f.note||'',started_at:game.startedAt,finished_at:game.finishedAt||''};
    if(old) writeRow_(sheet,MA_DECISION_COLUMNS,item);
    else pending.push(rowValues_(MA_DECISION_COLUMNS,item));
  });
  if(pending.length) sheet.getRange(sheet.getLastRow()+1,1,pending.length,MA_DECISION_COLUMNS.length).setValues(pending);
}
function save_(ss,row,game,requestId) {
  row.game_json=JSON.stringify(game); row.updated_at=new Date().toISOString();
  row.complete=!!game.complete; row.score=game.complete?MoneyScore.score(game).value:'';
  row.finished_at=game.finishedAt||''; row.last_request_id=requestId;
  // Sessions is authoritative. If the projection fails, replaying the same request repairs it.
  writeRow_(ss.getSheetByName('Sessions'),MA_SESSION_COLUMNS,row);
  if(game.batchSubmissionHash) SpreadsheetApp.flush();
  syncDecisions_(ss.getSheetByName('Decisions'),row,game);
  SpreadsheetApp.flush();
  return {session:publicSession_(row,game)};
}
function participant_(b) {
  if(!b || b.consent!==true || !['woman','man','nonbinary','self_described','prefer_not'].includes(b.gender) || !['first','second','third','fourth','fifth_plus','graduate','not_enrolled','prefer_not'].includes(b.year)) fail_(400,'Complete the participant form and acknowledge how responses are used.');
  var description=text_(b.genderDescription??'',80),school=text_(b.school??'',120);
  if(b.gender==='self_described'&&!description) fail_(400,'Add your gender description or choose Prefer not to say.');
  return {gender:b.gender,gender_description:b.gender==='self_described'?description:'',school:school,year:b.year};
}
function assign_(rows,tokenHash,previousToken,hostingVersion) {
  var prior=null;
  if(previousToken) {
    if(typeof previousToken!=='string'||!/^[a-f0-9]{64}$/.test(previousToken)) fail_(400,'Invalid previous session.');
    var priorHash=hash_(previousToken);
    prior=rows.find(function(r){return r.token_hash===priorHash;});
    if(prior&&!prior.complete&&Date.parse(prior.expires_at)>Date.now()) fail_(409,'Finish your current story before starting another.');
  }
  var sequence=rows.reduce(function(max,r){return Math.max(max,Number(r.assignment_sequence)||0);},0)+1;
  var game=MoneyGame.create({mode:'study',rng:random_});
  game.id=Utilities.getUuid(); game.character=sequence%2?'Julia':'John'; game.characterAssignment='alternating';
  game.assignmentSequence=sequence; game.repeatVisit=!!prior; game.hostingVersion=hostingVersion;
  var row={session_id:game.id,token_hash:tokenHash,created_at:game.startedAt,expires_at:new Date(Date.now()+MA_SESSION_MS).toISOString(),revision:0,story_version:game.version,hosting_version:hostingVersion,character:game.character,character_assignment:'alternating',assignment_sequence:sequence,opening_label:game.conditions.label,payment_method:game.conditions.payment,repeat_visit:!!prior};
  return {row:row,game:game};
}
function prepare_(ss,rows,row,tokenHash,b) {
  fields_(b,['resume','previousToken']);
  if(!row&&b.resume===true) return {session:null};
  var game;
  if(row) game=JSON.parse(row.game_json);
  else {
    var assigned=assign_(rows,tokenHash,b.previousToken,MA_BATCH_VERSION);
    row=assigned.row;
    game=assigned.game;
  }
  if(game.complete) {
    syncDecisions_(ss.getSheetByName('Decisions'),row,game);
    SpreadsheetApp.flush();
    return {session:publicSession_(row,game),expiresAt:row.expires_at};
  }
  if(!game.batchRolls) {
    game.batchRolls={lottery:random_(),investment:random_()};
    game.batchStartedAt=Date.now();
    row.game_json=JSON.stringify(game); row.updated_at=new Date().toISOString(); row.complete=false;
    writeRow_(ss.getSheetByName('Sessions'),MA_SESSION_COLUMNS,row);
    SpreadsheetApp.flush();
  }
  var draft=Object.assign({},game);
  delete draft.batchRolls;
  delete draft.batchStartedAt;
  return {game:draft,rolls:game.batchRolls,startedAt:game.batchStartedAt,revision:row.revision,expiresAt:row.expires_at,legacy:!!row.gender};
}
function reflections_(b) {
  var allowed={refund:['','new_money','restored_money','unsure'],tiny:['','free','spent','unsure'],coffee:['','made','saved','neither']};
  var reflection={};
  Object.keys(allowed).forEach(function(key){
    var answer=b[key]===undefined?'':b[key];
    if(!allowed[key].includes(answer)) fail_(400,'Please check the reflection responses.');
    reflection[key]=answer;
  });
  var recall=b.ticketRecall===undefined?null:b.ticketRecall;
  if(recall!==null&&(!Number.isFinite(recall)||recall<0||recall>10000)) fail_(400,'Enter a valid dollar amount.');
  reflection.ticketRecall=recall;
  reflection.note=text_(b.note===undefined?'':b.note,1000);
  return reflection;
}
function finish_(game,reflections) {
  if(game.node!=='wrap') fail_(400,'Finish the story before submitting.');
  MoneyGame.finish(game,reflections);
  if(MoneyScore.score(game).value===null) fail_(400,'Complete all shared decisions before submitting.');
}
function submit_(ss,row,game,p) {
  var b=p.body;
  fields_(b,['revision','participant','choices','reflections']);
  var submissionHash=hash_(JSON.stringify(b));
  if(game.complete) {
    if(game.batchSubmissionHash!==submissionHash) fail_(409,'This story has already been submitted.');
    return save_(ss,row,game,p.requestId);
  }
  if(!game.batchRolls||!Number.isInteger(b.revision)||b.revision!==row.revision) fail_(409,'This assignment does not match the saved story.');
  if(!Array.isArray(b.choices)||b.choices.length>Object.keys(MoneyGame.STATES).length) fail_(400,'Please check the story answers.');
  if(!b.reflections||Array.isArray(b.reflections)||typeof b.reflections!=='object') fail_(400,'Please check the reflection responses.');
  fields_(b.reflections,['refund','tiny','coffee','ticketRecall','note']);
  var reflection=reflections_(b.reflections);
  var participant;
  if(!row.gender) {
    if(!b.participant||Array.isArray(b.participant)||typeof b.participant!=='object') fail_(400,'Complete the participant form before submitting.');
    fields_(b.participant,['gender','genderDescription','school','year','consent']);
    participant=participant_(b.participant);
  } else if(b.participant!==null) fail_(400,'This story already has participant details.');
  var start=game.batchStartedAt, maxElapsed=Math.min(MA_SESSION_MS,Date.now()-start+60000);
  b.choices.forEach(function(entry){
    if(!entry||Array.isArray(entry)||typeof entry!=='object') fail_(400,'Please check the story answers.');
    fields_(entry,['state','choiceId','responseMs','elapsedMs']);
    if(entry.elapsedMs>maxElapsed) fail_(400,'An answer has invalid timing.');
    try { MoneyGame.advanceBatch(game,entry,game.batchRolls,start); }
    catch (err) { fail_(400,err.message); }
    game.decisions[game.decisions.length-1].hostingVersion=MA_BATCH_VERSION;
  });
  finish_(game,reflection);
  Object.assign(row,participant);
  game.batchSubmissionHash=submissionHash;
  row.revision+=b.choices.length+1;
  return save_(ss,row,game,p.requestId);
}
function rafflePhone_(value) {
  if(typeof value==='string'&&value.length<=64) {
    var match=value.trim().match(/^(\+?[0-9\s().-]+?)(?:\s*(?:ext\.?|x|#)\s*([0-9]{1,10}))?$/i);
    if(match) {
      var digits=match[1].replace(/\D/g,''), international=match[1].startsWith('+');
      if(international?/^[1-9]\d{1,14}$/.test(digits):/^\d{2,20}$/.test(digits)) {
        var number=international?'+'+digits:digits;
        // Unprefixed North American numbers match their +1 form.
        if(!international&&/^1?[2-9]\d{2}[2-9]\d{6}$/.test(digits)) number=(digits.length===10?'+1':'+')+digits;
        return number+(match[2]?' x'+match[2]:'');
      }
    }
  }
  fail_(400,'Enter a phone number using digits. You can include a country code and extension.');
}
function rafflePrivate_(studyId) {
  try { return DriveApp.getFileById(studyId).getSharingAccess()===DriveApp.Access.PRIVATE; }
  catch (_) { return false; }
}
function raffleSheet_(ss) {
  var sheet=ss.getSheetByName(MA_RAFFLE_SHEET);
  if(!sheet||!sheet.getLastRow()||sheet.getRange(1,1,1,1).getValue()!==MA_RAFFLE_COLUMNS[0]) return null;
  return sheet;
}
function raffle_(ss,p) {
  var entering=p.action==='savePrivateRafflePhone';
  fields_(p.body,entering?['phone']:[]);
  var sheet=raffleSheet_(ss);
  if(!sheet||!rafflePrivate_(ss.getId())) {
    var message='Raffle entry is unavailable right now.';
    if(entering) fail_(503,message);
    return {available:false,error:message};
  }
  if(!entering) return {available:true};
  var phone=rafflePhone_(p.body.phone);
  if(!readRows_(sheet,MA_RAFFLE_COLUMNS).some(function(entry){return entry.phone_number===phone;})) {
    sheet.getRange(sheet.getLastRow()+1,1).setNumberFormat('@').setValue(safeCell_(phone));
    SpreadsheetApp.flush();
  }
  return {available:true,entered:true};
}
function dispatch_(p) {
  var lock=LockService.getScriptLock();
  if(!lock.tryLock(20000)) fail_(503,'The response store is busy. Please try again.');
  try {
    var props=PropertiesService.getScriptProperties(), id=props.getProperty('SPREADSHEET_ID');
    if(!id) fail_(503,'Response collection has not been set up yet.');
    var ss=SpreadsheetApp.openById(id);
    if(isRaffleAction_(p.action)) return raffle_(ss,p);
    var sheet=ss.getSheetByName('Sessions');
    if(!sheet || !ss.getSheetByName('Decisions')) fail_(503,'Response collection has not been set up yet.');
    var rows=readRows_(sheet,MA_SESSION_COLUMNS), tokenHash=hash_(p.token);
    var row=rows.find(function(r){return r.token_hash===tokenHash;});
    if(row && Date.parse(row.expires_at)<=Date.now()) {
      if(p.action==='session'||(p.action==='prepare'&&p.body.resume===true)) return {session:null};
      fail_(401,'This session has expired.');
    }
    if(p.action==='session') {
      if(!row) return {session:null};
      var restored=JSON.parse(row.game_json);
      syncDecisions_(ss.getSheetByName('Decisions'),row,restored); SpreadsheetApp.flush();
      return {session:publicSession_(row,restored)};
    }
    var b=p.body;
    if(p.action==='prepare') return prepare_(ss,rows,row,tokenHash,b);
    if(p.action==='start') {
      fields_(b,['gender','genderDescription','school','year','consent','restart','previousToken']);
      if(row) { var known=JSON.parse(row.game_json); return save_(ss,row,known,p.requestId); }
      var participant=participant_(b), assigned=assign_(rows,tokenHash,b.previousToken,'github-sheets-v1');
      return save_(ss,Object.assign(assigned.row,participant),assigned.game,p.requestId);
    }
    if(!row) fail_(401,'Start a story to continue.');
    var game=JSON.parse(row.game_json);
    if(p.action==='results') return results_(rows,game,b);
    if(p.action==='submit') return submit_(ss,row,game,p);
    if(game.batchRolls&&!game.complete) fail_(409,'Reload the quiz to continue this story.');
    if(row.last_request_id===p.requestId) return save_(ss,row,game,p.requestId);
    if(p.action==='finish' && game.complete) return save_(ss,row,game,p.requestId);
    if(game.complete) fail_(409,'This story is already complete.');
    if(!Number.isInteger(b.revision) || b.revision!==row.revision) fail_(409,'This choice was already updated. Your latest story has been restored.');
    if(p.action==='choice') {
      fields_(b,['choiceId','revision','responseMs']);
      if(typeof b.choiceId!=='string' || !MoneyGame.choices(game).some(function(c){return c.id===b.choiceId&&c.affordable;})) fail_(400,'Choose one of the available options.');
      MoneyGame.advance(game,b.choiceId,random_);
      // Browser elapsed time excludes Apps Script request latency. Server elapsed time is retained too.
      var d=game.decisions[game.decisions.length-1]; d.serverElapsedMs=d.responseMs;
      if(Number.isFinite(b.responseMs) && b.responseMs>=0 && b.responseMs<=7*86400000) {d.responseMs=Math.round(b.responseMs);d.responseTiming='browser_elapsed';}
      row.revision++; return save_(ss,row,game,p.requestId);
    }
    fields_(b,['revision','refund','tiny','coffee','ticketRecall','note']);
    finish_(game,reflections_(b));
    row.revision++; return save_(ss,row,game,p.requestId);
  } finally { lock.releaseLock(); }
}
function publicSession_(row,game) {
  var s=storySession(game,row.revision);
  if(game.complete) {
    s.game=Object.assign({},game);
    delete s.game.batchRolls;
    delete s.game.batchStartedAt;
    delete s.game.batchSubmissionHash;
    s.score=MoneyScore.score(game); s.totals=MoneyGame.totals(game);
    s.participant={gender:row.gender,genderDescription:row.gender_description,school:row.school,year:row.year};
  }
  return s;
}
function results_(rows,game,b) {
  if(!game.complete) fail_(403,'Finish your story before viewing other choices.');
  fields_(b,['state','context']); var state=b.state||'opening',context=b.context||'all';
  if(![...Object.keys(MoneyScore.CORE),'earn_shift','earn_sale','fork','lottery','after_lottery'].includes(state)||!['all','win','loss'].includes(context)||(state!=='after_lottery'&&context!=='all')) fail_(400,'Unknown comparison.');
  var options=MoneyGame.STATES[state].choices(Object.assign({},game,{node:state})).filter(function(c){return !c.chance;}).map(function(c){return {id:c.id,label:state==='cash'&&c.id==='buy'?'Buy the $60 sneakers':c.label,cost:c.cost,gain:c.gain||0};});
  var eligible=rows.filter(function(r){return r.complete && r.story_version===game.version;}).map(function(r){return {row:r,g:JSON.parse(r.game_json)};}).filter(function(x){return x.g.mode===game.mode&&!x.g.copyChangedDuringPlay;}).sort(function(a,z){return a.g.finishedAt.localeCompare(z.g.finishedAt)||a.g.id.localeCompare(z.g.id);});
  eligible=eligible.slice(0,Math.floor(eligible.length/10)*10);
  var reached=eligible.map(function(x){return {row:x.row,g:x.g,d:x.g.decisions.find(function(d){return d.state===state;})};}).filter(function(x){return x.d;});
  function distribution(items) {
    var counts=options.map(function(c){return Object.assign({},c,{count:items.filter(function(x){return x.d.choice===c.id;}).length});});
    if(items.length<10 || counts.some(function(c){return c.count>0&&c.count<5;})) return {released:false};
    var average=items.reduce(function(sum,x){return sum+(x.d.availableBefore===undefined?x.d.balanceBefore:x.d.availableBefore);},0)/items.length;
    return {released:true,n:items.length,averageBalance:Math.round(average/1000)*1000,choices:counts};
  }
  function panel(key,groups) {
    var observed=[...new Set(reached.map(function(x){return x.row[key];}))];
    var release=observed.length>0 && observed.every(function(value){return distribution(reached.filter(function(x){return x.row[key]===value;})).released;});
    return groups.map(function(g){return Object.assign({id:g[0],label:g[1]},release?distribution(reached.filter(function(x){return x.row[key]===g[0];})):{released:false});});
  }
  return {state:state,title:MoneyScore.NAMES[state],mode:game.mode,context:context,policy:{minimumGroup:10,minimumCell:5,batchSize:10},all:distribution(reached.filter(function(x){return context==='all'||x.g.lotteryWin===(context==='win');})),genders:context==='all'?panel('gender',[['woman','Women'],['man','Men'],['nonbinary','Nonbinary participants']]):[],labels:state==='opening'?panel('opening_label',[['income','income'],['bonus','bonus'],['refund','refund']]):[],payments:state==='cash'?panel('payment_method',[['cash','Cash'],['card','Debit']]):[]};
}
