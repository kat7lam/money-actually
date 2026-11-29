/* Acknowledged form/iframe transport: no opaque no-cors success assumptions. */
(()=>{
  'use strict';
  const PROTOCOL='money-actually-sheets-v1';
  const KEY='money-actually-sheets:'+location.pathname.replace(/[^/]*$/,'');
  const cfg=window.MONEY_CONFIG||{};
  const localHost=['localhost','127.0.0.1'].includes(location.hostname);
  const localEndpoint=localHost&&cfg.appsScriptUrl?.startsWith(location.origin+'/');
  const configured=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(cfg.appsScriptUrl||'')||localEndpoint;
  let memory={},enteredAt=Date.now(),lastSessionKey='';
  try{memory=JSON.parse(localStorage.getItem(KEY)||'{}');}catch{}
  function persist(){try{localStorage.setItem(KEY,JSON.stringify(memory));return true;}catch{return false;}}
  function id(){return crypto.randomUUID();}
  function token(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');}
  function error(status,message){const e=Error(message);e.status=status;return e;}
  function status(message,kind=''){document.dispatchEvent(new CustomEvent('money-save-status',{detail:{message,kind}}));}
  function trusted(origin){
    if(localEndpoint&&origin===location.origin)return true;
    try{const u=new URL(origin);return u.protocol==='https:'&&(u.hostname==='script.google.com'||u.hostname==='script.googleusercontent.com'||u.hostname.endsWith('-script.googleusercontent.com'));}catch{return false;}
  }
  function transport(payload){
    return new Promise((resolve,reject)=>{
      const nonce=id()+'-'+id(),name='money_'+id();
      const frame=document.createElement('iframe');frame.name=name;frame.hidden=true;frame.title='Saving study response';
      const form=document.createElement('form');form.method='POST';form.action=cfg.appsScriptUrl;form.target=name;form.hidden=true;
      const input=document.createElement('input');input.type='hidden';input.name='payload';input.value=JSON.stringify({...payload,protocol:PROTOCOL,nonce,returnOrigin:location.origin});form.append(input);
      let timer;
      function cleanup(){clearTimeout(timer);window.removeEventListener('message',onMessage);form.remove();frame.remove();}
      function onMessage(event){const m=event.data;if(!trusted(event.origin)||!m||m.protocol!==PROTOCOL||m.nonce!==nonce)return;cleanup();m.ok?resolve(m.data):reject(error(m.status||503,m.error||'The response could not be saved.'));}
      window.addEventListener('message',onMessage);
      timer=setTimeout(()=>{cleanup();reject(error(504,'We could not confirm that this response was saved. Try again, or reload to restore the last saved step.'));},45000);
      document.body.append(frame,form);
      try{form.submit();}catch(e){cleanup();reject(e);}
    });
  }
  async function api(path,body){
    const url=new URL(path,location.origin),action=url.pathname==='/api/session'?(body===undefined?'session':'start'):url.pathname==='/api/choice'?'choice':url.pathname==='/api/finish'?'finish':url.pathname==='/api/results'?'results':null;
    if(!action)throw error(404,'This action is not available.');
    if(!configured){if(action==='session')return {session:null};throw error(503,'This study is not ready to collect responses yet. Please check back later.');}
    if(action==='session'&&!memory.token&&!memory.startToken)return {session:null};
    let auth=memory.token||memory.startToken,b=body?{...body}:{};
    if(action==='start'){
      if(!memory.startToken)memory.startToken=token();
      auth=memory.startToken;b.previousToken=memory.token||'';
      if(!persist())throw error(503,'Please allow browser storage before starting, so your place can be restored.');
    }
    if(action==='results')b=Object.fromEntries(url.searchParams);
    if(action==='choice')b.responseMs=Math.max(0,Date.now()-enteredAt);
    const write=['start','choice','finish'].includes(action);
    const signature=JSON.stringify({action,auth,body:{...b,responseMs:undefined}});
    let requestId=id();
    if(write){
      if(memory.pending?.signature===signature){requestId=memory.pending.requestId;b=memory.pending.body;}
      else{memory.pending={signature,requestId,body:b};persist();}
      status('Saving your response…','saving');
    }
    try{
      const data=await transport({action,token:auth,requestId,body:b});
      if(data.session){
        if(action==='start'||action==='session'&&!memory.token){memory.token=auth;delete memory.startToken;}
        const next=data.session.id+':'+data.session.revision;
        if(next!==lastSessionKey){enteredAt=Date.now();lastSessionKey=next;}
      }else if(action==='session'){delete memory.token;delete memory.startToken;delete memory.pending;}
      if(write)delete memory.pending;
      const stored=persist();
      if(write)status(stored?'Response saved':'Response saved. Keep this tab open; browser storage is unavailable.',stored?'saved':'warning');
      return data;
    }catch(e){if(write)status('Save not confirmed. Please try again.','error');throw e;}
  }
  window.MoneyStorage={api,configured};
})();
