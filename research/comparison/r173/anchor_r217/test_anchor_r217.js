'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const A=require('./anchor_r217.js'),D=require('../delta_r216/delta_r216.js'),R215=require('../commit_r215/commit_r215.js');
const CLI=path.join(__dirname,'anchor_r217.js');
const ui='介面 menu。',food='餐廳 menu。',clean='No registered terms here.';
async function fixture(baseText,headText,fn,format='sha1'){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tls-r217-'));
 const git=(...args)=>cp.execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const put=(n,s)=>fs.writeFileSync(path.join(root,n),s);
 const commit=()=>{git('add','--all');git('-c','user.name=TLS fixture','-c','user.email=tls@example.invalid','-c','commit.gpgsign=false','commit','-qm','fixture');return git('rev-parse','HEAD');};
 try{git('init','-q','--object-format='+format);put('a.md',baseText);put('b.md',clean);const base=commit();put('a.md',headText);const head=commit();return await fn({root,git,put,commit,base,head});}finally{fs.rmSync(root,{recursive:true,force:true});}
}
const run=(c,opts={})=>A.run({base:c.base,head:c.head,files:'a.md',...opts},c.root);
const row=r=>r.file_summaries[0];
test('equal R216 risk counts hide changed wording; R217 refuses to pair changed anchors',()=>fixture(ui+'\n',food+'\n',async c=>{
 const old=await D.run({base:c.base,head:c.head,files:'a.md'},c.root);assert.equal(old.status,'COUNTS_UNCHANGED_NOT_CERTIFIED');
 const r=await run(c);assert.equal(r.status,'ANCHOR_REVIEW_REQUIRED');assert.equal(row(r).matched_exact_anchors,0);assert.equal(row(r).unmatched_base,1);assert.equal(row(r).unmatched_head,1);assert.equal(r.exit_code,0);assert.equal((await run(c,{strict:'true'})).exit_code,2);
}));
test('unique unchanged line anchor survives line-number drift and CRLF changes',()=>fixture(ui+'\n'+food+'\n',clean+'\r\n\r\n'+ui+'\r\n'+food+'\r\n',async c=>{
 const r=await run(c,{strict:'true'});assert.equal(r.status,'EXACT_ANCHORS_MATCHED_NOT_CERTIFIED');assert.equal(row(r).matched_exact_anchors,2);assert.equal(row(r).matched_risk_changed,0);assert.equal(r.exit_code,0);assert.equal(r.finding_identity_verified,false);
}));
test('identical repeated lines are ambiguous, even if counts and both commits are identical',()=>fixture(ui+'\n'+ui+'\n',ui+'\n'+ui+'\n'+clean+'\n',async c=>{
 const r=await run(c,{head:c.base,strict:'true'});assert.equal(row(r).ambiguous_base,2);assert.equal(row(r).ambiguous_head,2);assert.equal(row(r).matched_exact_anchors,0);assert.equal(r.exit_code,2);
}));
test('one-to-many and many-to-one never invent a unique pair',()=>fixture(ui+'\n',ui+'\n'+ui+'\n',async c=>{
 for(const opts of [{},{base:c.head,head:c.base}]){const r=await run(c,opts);assert.equal(row(r).matched_exact_anchors,0);assert.equal(row(r).ambiguous_base+row(r).ambiguous_head,3);assert.equal(r.comparison_attention_required,true);}
}));
test('duplicate exact line in protected fenced code still makes source anchor ambiguous',()=>fixture(ui+'\n\n```text\n'+ui+'\n```\n',ui+'\n',async c=>{
 const r=await run(c);assert.equal(row(r).ambiguous_base,1);assert.equal(row(r).ambiguous_head,1);assert.equal(row(r).matched_exact_anchors,0);
}));
test('two different positions on one unique line match separately; UTF16 prefix preserved',()=>fixture('😀 '+ui+' '+food+'\n',clean+'\n😀 '+ui+' '+food+'\n',async c=>{
 const r=await run(c);assert.equal(row(r).matched_exact_anchors,2);assert.equal(row(r).ambiguous_base,0);
}));
test('protected-only source and zero candidates are not certification',()=>fixture('```text\n'+ui+'\n```\n',clean+'\n',async c=>{
 const r=await run(c);assert.equal(r.status,'NO_REVIEWABLE_ANCHORS_NOT_CERTIFIED');assert.equal(r.full_document_certified,false);assert.equal(row(r).base_reviewable,0);assert.equal(row(r).head_reviewable,0);
}));
test('partial coverage invalidates counts for that file and aggregate, but retains complete other files',()=>fixture(ui+'\n',('menu '.repeat(125))+'\n',async c=>{
 const r=await run(c,{files:'a.md\nb.md',strict:'true'});assert.equal(r.status,'INCOMPARABLE_PARTIAL_COVERAGE');assert.equal(r.aggregate,null);assert.equal(row(r).comparison,null);assert.equal(r.file_summaries[1].status,'NO_REVIEWABLE_ANCHORS_NOT_CERTIFIED');assert.equal(r.exit_code,2);
}));
test('disappearing anchor is not proven fixed and strict still requests review',()=>fixture(ui+'\n',clean+'\n',async c=>{
 const r=await run(c,{strict:'true'});assert.equal(row(r).unmatched_base,1);assert.equal(row(r).unmatched_head,0);assert.equal(r.exit_code,2);assert.equal(r.head_review_required,false);
}));
test('R215 parity for reviewable counts; dirty index and worktree ignored',()=>fixture(ui+'\n',food+'\n',async c=>{
 const r=await run(c,{files:'a.md\nb.md'});const before=await R215.run({commit:c.base,files:'a.md\nb.md'},c.root);const after=await R215.run({commit:c.head,files:'a.md\nb.md'},c.root);
 assert.equal(r.aggregate.base_reviewable,before.candidates_reviewable);assert.equal(r.aggregate.head_reviewable,after.candidates_reviewable);
 c.put('a.md',clean);c.git('add','a.md');fs.unlinkSync(path.join(c.root,'b.md'));const state=c.git('status','--porcelain=v1');assert.deepEqual(await run(c,{files:'a.md\nb.md'}),r);assert.equal(c.git('status','--porcelain=v1'),state);
}));
test('invalid refs, paths, strict type, missing file, invalid UTF8 and links reject without partial report',()=>fixture(ui+'\n',food+'\n',async c=>{
 for(const opts of [{base:'HEAD'},{head:c.head.slice(0,10)},{files:'a.md\n./a.md'},{files:'*.md'},{files:'missing.md'},{strict:true},{extra:1}])await assert.rejects(run(c,opts));
 c.put('bad.md',Buffer.from([255]));fs.symlinkSync('a.md',path.join(c.root,'link.md'));const head=c.commit();for(const f of ['bad.md','link.md'])await assert.rejects(run(c,{base:head,head,files:f}));
 fs.unlinkSync(path.join(c.root,'a.md'));const deleted=c.commit();await assert.rejects(run(c,{head:deleted}));
}));
test('native SHA256 repository, complete object IDs and replace refs disabled',()=>fixture(ui+'\n',food+'\n',async c=>{
 const r=await run(c);assert.equal(c.base.length,64);c.git('replace',c.base,c.head);assert.deepEqual(await run(c),r);await assert.rejects(run(c,{head:c.head.slice(0,40)}));
},'sha256'));
test('CLI emits counts only, no source text, anchor keys, paths, hashes or partial error report',()=>fixture(ui+'\n',food+'\n',async c=>{
 const env={...process.env,TLS_R217_BASE:c.base,TLS_R217_HEAD:c.head,TLS_R217_FILES:'a.md',TLS_R217_STRICT:'true'};
 const good=cp.spawnSync(process.execPath,[CLI],{cwd:c.root,env,encoding:'utf8'});assert.equal(good.status,2,good.stderr);const r=JSON.parse(good.stdout);assert.equal(r.schema,A.SCHEMA);assert.equal(good.stderr,'');
 for(const s of [c.root,c.base,c.head,'a.md','menu','餐廳','介面'])assert(!good.stdout.includes(s));
 for(const k of ['contains_source_text','contains_source_hashes','contains_file_names','contains_anchor_keys','auto_apply','network_requested','finding_identity_verified','linguistic_quality_verified','external_adoption_verified'])assert.equal(r[k],false);
 const bad=cp.spawnSync(process.execPath,[CLI],{cwd:c.root,env:{...env,TLS_R217_FILES:'a.md\nmissing.md'},encoding:'utf8'});assert.equal(bad.status,1);assert.equal(bad.stdout,'');assert(!bad.stderr.includes('missing.md'));
}));
