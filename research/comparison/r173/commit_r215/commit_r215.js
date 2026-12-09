#!/usr/bin/env node
/* R215 research-only review of explicit files at a locally present Git commit. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const R211=require('../pr_wording_gate_r211.js'),R214=require('../action_r214/batch_r214.js');
const SCHEMA='tls.r215.committed-wording-audit.v1',MAX_FILE=65536,MAX_TOTAL=1048576;
const fail=code=>{throw Error('TLS_R215_'+code);};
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
async function run(opts,workspace){
 if(!opts||typeof opts!=='object'||Array.isArray(opts)||Object.keys(opts).some(k=>!['commit','files','strict'].includes(k)))fail('PARAMS');
 const strict=opts.strict===undefined?'false':opts.strict;
 if(strict!=='true'&&strict!=='false')fail('STRICT');
 const files=R214.parseFiles(opts.files);
 for(const file of files){if(file!==path.posix.normalize(file)||file.endsWith('/')||!['.md','.markdown','.txt'].includes(path.posix.extname(file).toLowerCase()))fail('PATH');}
 if(typeof workspace!=='string'||!path.isAbsolute(workspace)||/[\x00-\x1f\x7f]/u.test(workspace))fail('WORKSPACE');
 const root=fs.realpathSync(workspace),git=localGit(root);
 const line=args=>utf8(git(args)).trim();
 if(fs.realpathSync(line(['rev-parse','--show-toplevel']))!==root)fail('WORKSPACE');
 const format=line(['rev-parse','--show-object-format']);
 if(!['sha1','sha256'].includes(format))fail('OBJECT_FORMAT');
 const oid=new RegExp('^[0-9a-f]{'+(format==='sha1'?40:64)+'}$');
 const commit=opts.commit;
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
 const reports=[];
 for(const {id,size} of sources){
  const bytes=git(['cat-file','blob',id],MAX_FILE+1);
  if(bytes.length!==size||crypto.createHash(format).update('blob '+size+'\0').update(bytes).digest('hex')!==id)fail('BLOB_IDENTITY');
  const source=utf8(bytes);
  if(source.includes('\0')||source.replace(/^\uFEFF/u,'').startsWith('version https://git-lfs.github.com/spec/v1'))fail('SOURCE');
  const report=await R211.auditMarkdown(source.replace(/^\uFEFF/u,''));
  if(report.schema!==R211.SCHEMA||report.approval!=='NONE'||report.auto_apply!==false||report.network_requested!==false||report.contains_source_text!==false||report.contains_file_names!==false||report.contains_source_hashes!==false||report.full_document_certified!==false)fail('UNSAFE_REPORT');
  reports.push(report);
 }
 const summary=R214.summarize(reports);
 return Object.freeze({...summary,schema:SCHEMA,source_mode:'COMMITTED_GIT_TREE',working_tree_ignored:true,exit_code:strict==='true'&&summary.review_required?2:0});
}
if(require.main===module){run({commit:process.env.TLS_R215_COMMIT,files:process.env.TLS_R215_FILES,strict:process.env.TLS_R215_STRICT},process.cwd()).then(report=>{
 process.stdout.write(JSON.stringify(report)+'\n');process.exitCode=report.exit_code;
},error=>{
 const match=/^TLS_R215_([A-Z_]+)$/.exec(String(error.message||''));
 console.error('TLS_R215_REJECTED',match?match[1]:'INVALID_LOCAL_INPUT');process.exitCode=1;
});}
module.exports=Object.freeze({SCHEMA,run});
