(function(root){
const nodes=[
 ['start',500,60,['Auto assign','Julia / John'],'setup'],
 ['income',180,215,['Income','+$100'],'start'],['bonus',500,215,['Bonus','+$100'],'start'],['label_refund',820,215,['Refund','+$100'],'start'],
 ['opening',500,380,['First spending','decision'],'core'],
 ['refund',500,545,['Return shoes','+$60'],'core'],
 ['earn_shift',240,710,['Campus shift','+$25 or pass'],'earn'],['tiny',500,710,['$3 tea','Dinner choice'],'core'],['happy',760,710,['Happy hour','$10 or $0'],'core'],
 ['cash_view',650,885,['Cash repayment','+$60'],'condition'],['debit_view',880,885,['Debit repayment','+$60'],'condition'],
 ['cash',760,1060,['Sneakers','$60 or $0'],'core'],['snacks',500,1060,['Snack stop','$0 / 10 / 30'],'core'],['rounding',240,1060,['$38 ticket','Merch choice'],'core'],
 ['coffee',240,1235,['Skip coffee','Extra choice'],'core'],['earn_sale',500,1235,['Textbook sale','+$20 or keep'],'earn'],['fork',760,1235,['Bonus chapter','Choose a plan'],'luck'],
 ['lottery',450,1410,['Lottery ticket','$5 or skip'],'luck'],['risk',800,1585,['Risky $50','investment'],'luck'],
 ['lottery_result',450,1585,['Lottery draw','25% win $200'],'luck'],['after_lottery',450,1760,['Keep / spend','or invest'],'luck'],
 ['wrap',800,1935,['Reflect, review','& export'],'end']
];
const edges=[
 ['start','income','random label'],['start','bonus',''],['start','label_refund',''],['income','opening',''],['bonus','opening',''],['label_refund','opening',''],
 ['opening','refund','$0 / $30 / $60'],['refund','earn_shift','shoes: $0 / 30 / 60 / 90'],['earn_shift','tiny','work +$25|or keep time'],['tiny','happy','dinner: $0 / 12 / 36'],
 ['happy','cash_view','assigned cash'],['happy','debit_view','assigned debit'],['cash_view','cash',''],['debit_view','cash',''],['cash','snacks','buy $60 / skip $0'],['snacks','rounding','$0 / $10 / $30'],
 ['rounding','coffee','merch: $0 / 8 / 18'],['coffee','earn_sale','$0 / 6 / 14 / 24'],['earn_sale','fork','sell +$20|or keep book'],
 ['fork','lottery','club $20 / thrift $25'],['fork','risk','invest $50'],['fork','wrap','bottle $18 / home $0','outer'],
 ['lottery','lottery_result','buy $5'],['lottery','wrap','skip $0','right'],['lottery_result','after_lottery','$200 or $0 payout'],['after_lottery','risk','invest $50','curve'],['after_lottery','wrap','keep $0 / food $20'],['risk','wrap','$500 or $0 payout']
];
const escape=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
function diagram(visited=[],payment=10000,includeEarning=true){
 const activeNodes=nodes.filter(n=>includeEarning||n[4]!=='earn');
 const activeEdges=includeEarning?edges:edges.filter(e=>![e[0],e[1]].some(id=>id==='earn_shift'||id==='earn_sale')).concat([['refund','tiny','shoes: $0 / 30 / 60 / 90'],['coffee','fork','$0 / 6 / 14 / 24']]);
 const index=Object.fromEntries(activeNodes.map(n=>[n[0],n]));
 const lines=activeEdges.map(([from,to,label,route])=>{
  const a=index[from],b=index[to],dx=b[1]-a[1],dy=b[2]-a[2],len=Math.hypot(dx,dy),r=60;
  let x1=a[1]+dx/len*r,y1=a[2]+dy/len*r,x2=b[1]-dx/len*(r+8),y2=b[2]-dy/len*(r+8),path=`M ${x1} ${y1} L ${x2} ${y2}`,tx=(x1+x2)/2,ty=(y1+y2)/2-12;
  if(route==='outer'){path='M 820 1235 L 965 1235 L 965 1935 L 868 1935';tx=915;ty=1830;label='bottle $18|or home $0';}
  if(route==='right'){path='M 510 1410 L 630 1410 L 630 1895 L 733 1935';tx=630;ty=1680;}
  if(route==='curve'){path='M 510 1760 Q 800 1760 800 1653';tx=739;ty=1725;}
  return `<g><path d="${path}" fill="none" stroke="#a5ab9b" stroke-width="2" marker-end="url(#arrow)"/><text text-anchor="middle" font-size="12" fill="#63675d" paint-order="stroke" stroke="white" stroke-width="5" stroke-linejoin="round">${label.split('|').map((l,i)=>`<tspan x="${tx}" y="${ty+i*16}">${escape(l)}</tspan>`).join('')}</text></g>`;
 }).join('');
 const circles=activeNodes.map(([id,x,y,words,kind])=>{
  const seen=visited.includes(id),fill=seen?'#656e55':kind==='earn'?'#e8ebdf':kind==='luck'?'#eeeee5':kind==='condition'?'#f0ebe1':kind==='start'?'#e8ebdf':kind==='end'?'#d8c8ac':'white';
  return `<g><circle cx="${x}" cy="${y}" r="59" fill="${fill}" stroke="#656e55" stroke-width="2"/><text text-anchor="middle" fill="${seen?'white':'#2a2d28'}" font-size="14" font-weight="600">${words.map((l,i)=>`<tspan x="${x}" y="${y-7+i*22}">${escape(l==='+$100'?'+$'+payment/100:l)}</tspan>`).join('')}</text></g>`;
 }).join('');
 return `<svg class="fsm" xmlns="http://www.w3.org/2000/svg" viewBox="0 -12 1000 2047" role="img" aria-labelledby="map-title map-desc"><title id="map-title">Money, Actually finite state machine</title><desc id="map-desc">Three equal payment labels merge into shared spending decisions. ${includeEarning?'Everyone sees optional campus work and textbook resale, each returning to the same next scene. ':''}Cash and debit are two randomized presentations of the same sneaker decision. Only affordable options can be selected. After shared spending scenes, optional lottery and investment branches end in reflection. The full map unlocks after completion.</desc><rect x="0" y="-12" width="1000" height="2047" fill="white"/><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#a5ab9b"/></marker></defs><g font-family="Arial,sans-serif">${lines}${circles}<text x="30" y="2015" font-size="13" fill="#63675d">+ amounts add to your balance. Cash/debit is assigned once; it is not a player choice.</text></g></svg>`;
}
root.MoneyDiagram={diagram,nodes,edges};if(typeof module!=='undefined')module.exports=root.MoneyDiagram;
})(typeof globalThis!=='undefined'?globalThis:this);
