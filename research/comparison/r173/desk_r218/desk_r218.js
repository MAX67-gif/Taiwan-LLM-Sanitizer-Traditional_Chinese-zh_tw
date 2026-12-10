/* R218 local-only manual comparison; no automatic decisions or report export. */
(function(g){'use strict';
const W=g.TLSWordingAssistantR172||(typeof require==='function'?require('../../../../src/core/wording_assistant_r172.js'):null);
const L=g.TLSContextRiskLensR205||(typeof require==='function'?require('../context_risk_lens_r205.js'):null);
const SCHEMA='tls.r218.local-review-desk.v1';
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
function excerpt(line,start,end){
 let a=Math.max(0,start-100),b=Math.min(line.length,end+100);
 if(a>0&&/[\uDC00-\uDFFF]/u.test(line[a]))a--;
 if(b<line.length&&/[\uDC00-\uDFFF]/u.test(line[b]))b++;
 return {excerpt:line.slice(a,b),mark_start:start-a,mark_end:end-a,clipped_before:a>0,clipped_after:b<line.length};
}
async function scan(source){
 if(!W||!L)throw Error('TLS_R218_ENGINE');
 const session=W.createWordingSession({source});
 try{
  const snap=await session.inspect();if(snap.state!=='READY'||snap.schema!=='tls.wording-candidates.v1')throw Error('TLS_R218_SOURCE');
  const lines=source.split(/\r\n|\r|\n/u),counts=new Map(),rows=[];
  for(const line of lines)counts.set(line,(counts.get(line)||0)+1);
  for(const c of snap.candidates){
   if(c.resolution!=='CONTEXT_REQUIRED')continue;
   const f=L.assess(c,source),prefix=source.slice(0,c.start).split(/\r\n|\r|\n/u),line=prefix.length,col=prefix.at(-1).length,len=c.end-c.start;
   const raw=lines[line-1],cross=col+len>raw.length;
   const detail={line,column:col+1,length:len,tier:f.tier,reason:f.reason_code,...(cross?{excerpt:'',mark_start:0,mark_end:0,clipped_before:false,clipped_after:false}:excerpt(raw,col,col+len))};
   rows.push({raw,key:cross?null:JSON.stringify([raw,col,len]),detail});
  }
  const omitted=snap.coverage.omitted_candidate_count;if(!Number.isSafeInteger(omitted)||omitted<0||rows.length>120)throw Error('TLS_R218_COVERAGE');
  return {rows,counts,omitted};
 }finally{session.revoke();}
}
async function compare(base,head){
 const a=await scan(base),b=await scan(head),rows=[];
 const add=(kind,x,y)=>rows.push({kind,base:x?.detail||null,head:y?.detail||null});
 const partial=a.omitted>0||b.omitted>0;
 if(partial){for(const x of a.rows)add('PARTIAL',x,null);for(const y of b.rows)add('PARTIAL',null,y);}
 else{
  const left=new Map(),right=new Map();
  for(const [list,map,side] of [[a.rows,left,'base'],[b.rows,right,'head']])for(const x of list){
   if(x.key===null){add('CROSS_LINE',side==='base'?x:null,side==='head'?x:null);continue;}
   const group=map.get(x.key)||[];group.push(x);map.set(x.key,group);
  }
  for(const key of new Set([...left.keys(),...right.keys()])){
   const l=left.get(key)||[],r=right.get(key)||[],raw=(l[0]||r[0]).raw;
   if((a.counts.get(raw)||0)>1||(b.counts.get(raw)||0)>1||l.length>1||r.length>1){for(const x of l)add('AMBIGUOUS',x,null);for(const y of r)add('AMBIGUOUS',null,y);}
   else if(l.length&&r.length)add(l[0].detail.tier===r[0].detail.tier&&l[0].detail.reason===r[0].detail.reason?'EXACT':'RISK_CHANGED',l[0],r[0]);
   else if(l.length)add('BASE_ONLY',l[0],null);else add('HEAD_ONLY',null,r[0]);
  }
 }
 if(rows.filter(x=>x.base).length!==a.rows.length||rows.filter(x=>x.head).length!==b.rows.length)throw Error('TLS_R218_COUNT_CONSERVATION');
 return freeze({schema:SCHEMA,source_mode:'MANUALLY_PROVIDED_TEXT',base_count:a.rows.length,head_count:b.rows.length,base_omitted:a.omitted,head_omitted:b.omitted,partial,attention:partial||rows.some(x=>x.kind!=='EXACT'),rows,identity_verified:false,linguistic_quality_verified:false,auto_apply:false,approval:'NONE'});
}
const api=Object.freeze({SCHEMA,compare});g.TLSReviewDeskR218=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
