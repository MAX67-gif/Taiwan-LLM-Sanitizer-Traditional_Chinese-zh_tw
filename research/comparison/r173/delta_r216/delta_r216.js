#!/usr/bin/env node
/* R216: anonymous matched-file risk-count comparison of two fixed local commits. */
'use strict';
const R215=require('../commit_r215/commit_r215.js');
const SCHEMA='tls.r216.committed-wording-count-delta.v1';
const METRICS=['candidates_reviewable','review_high','review_medium'];
const fail=code=>{throw Error('TLS_R216_'+code);};
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))freeze(v);Object.freeze(o);}return o;};
function counts(row){
 const result={};for(const k of METRICS){if(!Number.isSafeInteger(row[k])||row[k]<0)fail('UNSAFE_REPORT');result[k]=row[k];}return result;
}
function direction(delta){
 const values=Object.values(delta),up=values.some(v=>v>0),down=values.some(v=>v<0);
 return up&&down?'MIXED_COUNTS_CHANGE':up?'COUNTS_INCREASED':down?'COUNTS_DECREASED':'COUNTS_UNCHANGED_NOT_CERTIFIED';
}
function validate(r){
 if(!r||r.schema!==R215.SCHEMA||r.source_mode!=='COMMITTED_GIT_TREE'||r.working_tree_ignored!==true||r.approval!=='NONE'||
 !Array.isArray(r.file_summaries)||r.input_files!==r.file_summaries.length||r.input_files<1||r.input_files>20||typeof r.review_required!=='boolean')fail('UNSAFE_REPORT');
 for(const k of ['auto_apply','network_requested','contains_source_text','contains_file_names','contains_source_hashes','contains_replacement_text','full_document_certified','linguistic_quality_verified','external_adoption_verified'])if(r[k]!==false)fail('UNSAFE_REPORT');
 for(const [i,row] of r.file_summaries.entries()){
  if(row.ordinal!==i+1||!Number.isSafeInteger(row.omitted_candidates)||row.omitted_candidates<0)fail('UNSAFE_REPORT');counts(row);
 }
 if(r.files_partial_coverage!==r.file_summaries.filter(x=>x.omitted_candidates>0).length)fail('UNSAFE_REPORT');
}
async function run(opts,workspace){
 if(!opts||typeof opts!=='object'||Array.isArray(opts)||Object.keys(opts).some(k=>!['base','head','files','strict'].includes(k)))fail('PARAMS');
 const strict=opts.strict===undefined?'false':opts.strict;if(strict!=='true'&&strict!=='false')fail('STRICT');
 // Same explicit ordered list and same installed engine on both commits. No source discovery or checkout.
 const {base,head,files}=opts;
 const before=await R215.run({commit:base,files,strict:'false'},workspace);
 const after=await R215.run({commit:head,files,strict:'false'},workspace);
 validate(before);validate(after);if(before.input_files!==after.input_files)fail('UNSAFE_REPORT');
 let files_increased=0,files_decreased=0,files_mixed=0,files_unchanged=0,files_incomparable=0;
 const net=Object.fromEntries(METRICS.map(k=>[k,0]));
 const file_deltas=before.file_summaries.map((a,i)=>{
  const b=after.file_summaries[i],base_counts=counts(a),head_counts=counts(b);
  const partial=a.omitted_candidates>0||b.omitted_candidates>0;
  const delta=partial?null:Object.fromEntries(METRICS.map(k=>[k,head_counts[k]-base_counts[k]]));
  const status=partial?'INCOMPARABLE_PARTIAL_COVERAGE':direction(delta);
  if(partial)files_incomparable++;else{
   for(const k of METRICS)net[k]+=delta[k];
   if(status==='MIXED_COUNTS_CHANGE')files_mixed++;else if(status==='COUNTS_INCREASED')files_increased++;else if(status==='COUNTS_DECREASED')files_decreased++;else files_unchanged++;
  }
  return {ordinal:i+1,status,base_counts,head_counts,delta,base_omitted:a.omitted_candidates,head_omitted:b.omitted_candidates};
 });
 const up=files_increased+files_mixed>0,down=files_decreased+files_mixed>0;
 const status=files_incomparable?'INCOMPARABLE_PARTIAL_COVERAGE':up&&down?'MIXED_COUNTS_CHANGE':up?'COUNTS_INCREASED':down?'COUNTS_DECREASED':'COUNTS_UNCHANGED_NOT_CERTIFIED';
 const attention=up||files_incomparable>0;
 return freeze({schema:SCHEMA,status,source_mode:'TWO_COMMITTED_GIT_TREES',working_tree_ignored:true,input_files:before.input_files,
  files_increased,files_decreased,files_mixed,files_unchanged,files_incomparable,net_delta:files_incomparable?null:net,file_deltas,
  base_review_required:before.review_required,head_review_required:after.review_required,comparison_attention_required:attention,
  exit_code:strict==='true'&&attention?2:0,approval:'NONE',auto_apply:false,automatically_modified:false,network_requested:false,
  contains_source_text:false,contains_source_hashes:false,contains_file_names:false,contains_candidate_ids:false,contains_replacement_text:false,
  contains_user_identity:false,full_document_certified:false,finding_identity_verified:false,linguistic_quality_verified:false,external_adoption_verified:false});
}
if(require.main===module)run({base:process.env.TLS_R216_BASE,head:process.env.TLS_R216_HEAD,files:process.env.TLS_R216_FILES,strict:process.env.TLS_R216_STRICT},process.cwd()).then(r=>{
 process.stdout.write(JSON.stringify(r)+'\n');process.exitCode=r.exit_code;
},()=>{console.error('TLS_R216_REJECTED INVALID_COMPARISON_INPUT_OR_SOURCE');process.exitCode=1;});
module.exports=Object.freeze({SCHEMA,run});
