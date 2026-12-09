#!/usr/bin/env node
/* R217 research-only exact unique-line anchor comparison.
 * Local fixed-commit reader derives from R215; older tools remain byte-identical.
 * Raw source and anchor keys stay internal to this operation, never serialized.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const R211=require('../pr_wording_gate_r211.js'),R214=require('../action_r214/batch_r214.js');
const SCHEMA='tls.r217.committed-exact-anchor-review.v1',MAX_FILE=65536,MAX_TOTAL=1048576;
const fail=code=>{throw Error('TLS_R217_'+code);};
const utf8=bytes=>new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
function localGit(root){
 // Trusted local Git binary and object store required. No shell, fetch, checkout or filters.
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^GIT_/i.test(k)));
 Object.assign(env,{GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:require('node:os').devNull,LC_ALL:'C'});
 return (args,limit=8192)=>{
  try{return cp.execFileSync('git',['--no-replace-objects','--literal-pathspecs','-C',root,...args],{env,maxBuffer:limit,timeout:10000,stdio:['ignore','pipe','pipe'],windowsHide:true});}
  catch(_){fail('GIT_READ');}
 };
}
function readSources(commit,rawFiles,workspace){
 const files=R214.parseFiles(rawFiles);
 for(const file of files){if(file!==path.posix.normalize(file)||file.endsWith('/')||!['.md','.markdown','.txt'].includes(path.posix.extname(file).toLowerCase()))fail('PATH');}
 if(typeof workspace!=='string'||!path.isAbsolute(workspace)||/[\x00-\x1f\x7f]/u.test(workspace))fail('WORKSPACE');
 const root=fs.realpathSync(workspace),git=localGit(root);
 const line=args=>utf8(git(args)).trim();
 if(fs.realpathSync(line(['rev-parse','--show-toplevel']))!==root)fail('WORKSPACE');
 const format=line(['rev-parse','--show-object-format']);
 if(!['sha1','sha256'].includes(format))fail('OBJECT_FORMAT');
 const oid=new RegExp('^[0-9a-f]{'+(format==='sha1'?40:64)+'}$');

 if(typeof commit!=='string'||!oid.test(commit))fail('COMMIT');
 if(line(['rev-parse','--verify',commit+'^{object}'])!==commit||line(['cat-file','-t',commit])!=='commit')fail('COMMIT');
 const sources=[];let total=0;
 for(const file of files){
  const entry=utf8(git(['ls-tree','-z','--full-tree',commit,'--',file]));
  const match=/^(100644|100755) blob ([0-9a-f]+)\t([^\x00]+)\x00$/u.exec(entry);
  if(!match||!oid.test(match[2])||match[3]!==file)fail('PATH');
  const id=match[2],sizeText=line(['cat-file','-s',id]),size=Number(sizeText);
  if(!/^[0-9]+$/.test(sizeText)||!Number.isSafeInteger(size)||size<1||size>MAX_FILE)fail('SIZE');
  total+=size;if(total>MAX_TOTAL)fail('BATCH_BYTES');sources.push({id,size});
 }
 const texts=[];
 for(const {id,size} of sources){
  const bytes=git(['cat-file','blob',id],MAX_FILE+1);
  if(bytes.length!==size||crypto.createHash(format).update('blob '+size+'\0').update(bytes).digest('hex')!==id)fail('BLOB_IDENTITY');
  const source=utf8(bytes);
  if(source.includes('\0')||source.replace(/^\uFEFF/u,'').startsWith('version https://git-lfs.github.com/spec/v1'))fail('SOURCE');
  texts.push(source.replace(/^\uFEFF/u,''));
 }
 return texts;
}
const COUNT_KEYS=['base_reviewable','head_reviewable','matched_exact_anchors','matched_risk_changed','unmatched_base','unmatched_head','ambiguous_base','ambiguous_head','unanchorable_base','unanchorable_head'];
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))freeze(v);Object.freeze(o);}return o;};
async function scan(source){
 const report=await R211.auditMarkdown(source);
 if(report.schema!==R211.SCHEMA||report.approval!=='NONE'||!Array.isArray(report.findings)||report.findings.length>120||typeof report.review_required!=='boolean')fail('UNSAFE_REPORT');
 for(const k of ['auto_apply','network_requested','contains_source_text','contains_file_names','contains_source_hashes','contains_candidate_ids','contains_replacement_text','full_document_certified','linguistic_quality_verified','external_adoption_verified'])if(report[k]!==false)fail('UNSAFE_REPORT');
 const findings=report.findings.filter(f=>f.reviewable===true);
 if(report.candidates_reviewable!==findings.length||!Number.isSafeInteger(report.omitted_candidates)||report.omitted_candidates<0||report.partial_coverage!==(report.omitted_candidates>0))fail('UNSAFE_REPORT');
 const lines=source.split(/\r\n|\r|\n/u),lineCounts=new Map(),anchors=new Map();
 for(const line of lines)lineCounts.set(line,(lineCounts.get(line)||0)+1);
 let unanchorable=0;
 for(const f of findings){
  if(!Number.isSafeInteger(f.line)||!Number.isSafeInteger(f.column_utf16)||!Number.isSafeInteger(f.length_utf16)||f.line<1||f.line>lines.length||f.column_utf16<1||f.length_utf16<1||!['HIGH','MEDIUM','LOW'].includes(f.tier)||typeof f.reason_code!=='string')fail('UNSAFE_REPORT');
  const line=lines[f.line-1];
  // A candidate crossing a line boundary is intentionally not anchored.
  if(f.column_utf16-1+f.length_utf16>line.length){unanchorable++;continue;}
  const key=JSON.stringify([line,f.column_utf16,f.length_utf16]);
  const group=anchors.get(key)||{line,risks:[]};group.risks.push([f.tier,f.reason_code]);anchors.set(key,group);
 }
 return {report,lineCounts,anchors,unanchorable};
}
function compare(a,b,ordinal){
 const base_reviewable=a.report.candidates_reviewable,head_reviewable=b.report.candidates_reviewable;
 const meta={ordinal,base_reviewable,head_reviewable,base_omitted:a.report.omitted_candidates,head_omitted:b.report.omitted_candidates};
 if(a.report.partial_coverage||b.report.partial_coverage)return {...meta,status:'INCOMPARABLE_PARTIAL_COVERAGE',comparison:null,...Object.fromEntries(COUNT_KEYS.slice(2).map(k=>[k,null]))};
 const counts={matched_exact_anchors:0,matched_risk_changed:0,unmatched_base:0,unmatched_head:0,ambiguous_base:0,ambiguous_head:0,unanchorable_base:a.unanchorable,unanchorable_head:b.unanchorable};
 for(const key of new Set([...a.anchors.keys(),...b.anchors.keys()])){
  const left=a.anchors.get(key),right=b.anchors.get(key),line=(left||right).line;
  const l=left?.risks.length||0,r=right?.risks.length||0;
  // Count duplicate raw lines as ambiguous, including protected/noncandidate lines.
  if((a.lineCounts.get(line)||0)>1||(b.lineCounts.get(line)||0)>1||l>1||r>1){counts.ambiguous_base+=l;counts.ambiguous_head+=r;}
  else if(l===1&&r===1){counts.matched_exact_anchors++;if(left.risks[0][0]!==right.risks[0][0]||left.risks[0][1]!==right.risks[0][1])counts.matched_risk_changed++;}
  else{counts.unmatched_base+=l;counts.unmatched_head+=r;}
 }
 if(counts.matched_exact_anchors+counts.unmatched_base+counts.ambiguous_base+counts.unanchorable_base!==base_reviewable||counts.matched_exact_anchors+counts.unmatched_head+counts.ambiguous_head+counts.unanchorable_head!==head_reviewable)fail('COUNT_CONSERVATION');
 const attention=Object.entries(counts).some(([k,v])=>k!=='matched_exact_anchors'&&v>0);
 return {...meta,...counts,status:attention?'ANCHOR_REVIEW_REQUIRED':base_reviewable+head_reviewable===0?'NO_REVIEWABLE_ANCHORS_NOT_CERTIFIED':'EXACT_ANCHORS_MATCHED_NOT_CERTIFIED',comparison:'UNIQUE_EXACT_LINE_SPAN'};
}
async function run(opts,workspace){
 if(!opts||typeof opts!=='object'||Array.isArray(opts)||Object.keys(opts).some(k=>!['base','head','files','strict'].includes(k)))fail('PARAMS');
 const strict=opts.strict===undefined?'false':opts.strict;if(strict!=='true'&&strict!=='false')fail('STRICT');
 // Read both bounded explicit snapshots before analysis. No file contents are returned.
 const before=readSources(opts.base,opts.files,workspace),after=readSources(opts.head,opts.files,workspace);
 const file_summaries=[];let base_review_required=false,head_review_required=false;
 for(let i=0;i<before.length;i++){
  const a=await scan(before[i]),b=await scan(after[i]);
  base_review_required ||= a.report.review_required;head_review_required ||= b.report.review_required;
  file_summaries.push(compare(a,b,i+1));
 }
 const files_incomparable=file_summaries.filter(f=>f.comparison===null).length;
 const files_needing_anchor_review=file_summaries.filter(f=>f.status==='ANCHOR_REVIEW_REQUIRED').length;
 const aggregate=files_incomparable?null:Object.fromEntries(COUNT_KEYS.map(k=>[k,file_summaries.reduce((n,f)=>n+f[k],0)]));
 const comparison_attention_required=files_incomparable>0||files_needing_anchor_review>0;
 const status=files_incomparable?'INCOMPARABLE_PARTIAL_COVERAGE':files_needing_anchor_review?'ANCHOR_REVIEW_REQUIRED':aggregate.matched_exact_anchors?'EXACT_ANCHORS_MATCHED_NOT_CERTIFIED':'NO_REVIEWABLE_ANCHORS_NOT_CERTIFIED';
 return freeze({schema:SCHEMA,status,source_mode:'TWO_COMMITTED_GIT_TREES',anchor_method:'UNIQUE_EXACT_LINE_SPAN',working_tree_ignored:true,input_files:before.length,files_incomparable,files_needing_anchor_review,aggregate,file_summaries,base_review_required,head_review_required,comparison_attention_required,exit_code:strict==='true'&&comparison_attention_required?2:0,approval:'NONE',auto_apply:false,automatically_modified:false,network_requested:false,contains_source_text:false,contains_source_hashes:false,contains_file_names:false,contains_candidate_ids:false,contains_anchor_keys:false,contains_replacement_text:false,contains_user_identity:false,full_document_certified:false,finding_identity_verified:false,linguistic_quality_verified:false,external_adoption_verified:false});
}
if(require.main===module)run({base:process.env.TLS_R217_BASE,head:process.env.TLS_R217_HEAD,files:process.env.TLS_R217_FILES,strict:process.env.TLS_R217_STRICT},process.cwd()).then(r=>{
 process.stdout.write(JSON.stringify(r)+'\n');process.exitCode=r.exit_code;
},()=>{console.error('TLS_R217_REJECTED INVALID_COMPARISON_INPUT_OR_SOURCE');process.exitCode=1;});
module.exports=Object.freeze({SCHEMA,run});
