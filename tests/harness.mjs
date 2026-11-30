import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';

export function createBackend() {
  let failDecisionWrite=false, nextSheetId=0, access='PRIVATE';
  class Sheet {
    constructor(name){this.name=name;this.rows=[];this.id=++nextSheetId;this.numberFormats=new Map();}
    getLastRow(){return this.rows.length;}
    getSheetId(){return this.id;}
    setFrozenRows(){return this;}
    getRange(r,c,n=1,m=1){return {
      getValue:()=>this.rows[r-1]?.[c-1]??'',
      setNumberFormat:format=>{this.numberFormats.set(`${r},${c}`,format);return this.getRange(r,c,n,m);},
      setValue:value=>this.getRange(r,c,n,m).setValues([[value]]),
      getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>this.rows[r-1+i]?.[c-1+j]??'')),
      setValues:values=>{
        if(this.name==='Decisions'&&r>1&&failDecisionWrite){failDecisionWrite=false;throw Error('Simulated write interruption');}
        for(let i=0;i<n;i++){this.rows[r-1+i]??=[];for(let j=0;j<m;j++){let value=values[i][j];if(typeof value==='string'&&value.startsWith("'"))value=value.slice(1);this.rows[r-1+i][c-1+j]=value;}}
      }
    };}
  }
  const spreadsheets=new Map(),properties=new Map([['ALLOWED_ORIGINS','https://test.example,http://127.0.0.1:4173']]);
  function createSpreadsheet(id) {
    const sheets=new Map();
    const ss={
      sheets,getId:()=>id,getUrl:()=>`https://docs.google.com/spreadsheets/d/${id}/edit`,
      getSheetByName:n=>sheets.get(n),insertSheet:n=>{const s=new Sheet(n);sheets.set(n,s);return s;}
    };
    spreadsheets.set(id,ss);
    return ss;
  }
  const ss=createSpreadsheet('test-sheet'),sheets=ss.sheets;
  const props={getProperty:k=>properties.get(k)||null,setProperty:(k,v)=>properties.set(k,v)};
  const context=vm.createContext({console:{log:()=>{}},Intl,Date,Math,JSON,Map,Set,Number,String,Array,Object,Error,parseInt,Utilities:{getUuid:()=>crypto.randomUUID(),DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_algorithm,s)=>Array.from(crypto.createHash('sha256').update(s).digest())},PropertiesService:{getScriptProperties:()=>props},SpreadsheetApp:{getActiveSpreadsheet:()=>ss,openById:id=>{if(!spreadsheets.has(id))throw Error('Unknown spreadsheet ID');return spreadsheets.get(id);},create:()=>createSpreadsheet(crypto.randomUUID()),flush:()=>{}},DriveApp:{Access:{PRIVATE:'PRIVATE'},getFileById:id=>({getSharingAccess:()=>{if(id!==ss.getId()||access===null)throw Error('Drive unavailable');return access;}})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})},HtmlService:{XFrameOptionsMode:{ALLOWALL:'allowall'},createHtmlOutput:html=>({html,setXFrameOptionsMode(){return this;}})}});
  vm.runInContext(fs.readFileSync(new URL('../google-apps-script/Code.gs',import.meta.url),'utf8'),context);
  context.setup();
  const envelope=(action,token,body={},options={})=>({protocol:'money-actually-sheets-v1',requestId:crypto.randomUUID(),nonce:crypto.randomUUID()+'-'+crypto.randomUUID(),returnOrigin:'https://test.example',action,token,body,...options});
  function send(p){
    const result=context.doPost({parameter:{payload:JSON.stringify(p)}});
    const match=result.html.match(/window.top.postMessage\((.*),"https:\/\/test.example"\);/s);
    if(!match)return {ok:false,status:403,error:'No acknowledgement permitted',html:result.html};
    return JSON.parse(match[1]);
  }
  function rows(name,spreadsheetId=ss.getId()){
    const data=spreadsheets.get(spreadsheetId).sheets.get(name).rows;
    return data.slice(1).map(r=>Object.fromEntries(data[0].map((h,i)=>[h,r[i]])));
  }
  return {context,sheets,spreadsheets,properties,envelope,send,rows,token:()=>crypto.randomBytes(32).toString('hex'),failNextDecisionWrite:()=>{failDecisionWrite=true;},setSharing:value=>{access=value;}};
}
