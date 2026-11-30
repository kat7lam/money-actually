// Local synthetic demo only. The mock Google Sheet lives in RAM and is never uploaded.
import http from 'node:http';
import fs from 'node:fs';
import {createBackend} from '../tests/harness.mjs';
const root=new URL('../',import.meta.url),backend=createBackend();
backend.context.setupRaffle();
const port=4173,origin='http://127.0.0.1:'+port;
const types={'index.html':'text/html','app.js':'text/javascript','game.js':'text/javascript','sheets-client.js':'text/javascript','diagram.js':'text/javascript','style.css':'text/css'};
http.createServer(async(req,res)=>{
  const u=new URL(req.url,origin),name=u.pathname==='/'?'index.html':u.pathname.slice(1);
  res.setHeader('Cache-Control','no-store');
  if(name==='collector'&&req.method==='POST'){
    let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>20000){res.writeHead(413).end();return;}}
    const payload=new URLSearchParams(raw).get('payload');
    res.setHeader('Content-Type','text/html');res.end(backend.context.doPost({parameter:{payload}}).html);return;
  }
  if(name==='config.js') {res.setHeader('Content-Type','text/javascript');res.end('window.MONEY_CONFIG={appsScriptUrl:'+JSON.stringify(origin+'/collector')+'};');return;}
  if(!types[name]){res.writeHead(404).end('Not found');return;}
  let body=fs.readFileSync(new URL(name,root),'utf8');
  if(name==='index.html')body=body.replace('<body>','<body><div style="padding:12px;text-align:center;background:#2e3a59;color:white">LOCAL DEMO — synthetic responses stay in memory and disappear when this server stops.</div>');
  res.setHeader('Content-Type',types[name]+';charset=utf-8');res.end(body);
}).listen(port,'127.0.0.1',()=>console.log('Local demo: '+origin));
