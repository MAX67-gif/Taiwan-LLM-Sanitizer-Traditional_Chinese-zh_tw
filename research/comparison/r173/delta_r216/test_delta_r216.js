'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const D=require('./delta_r216.js'),CLI=path.join(__dirname,'delta_r216.js');
const clean='# Original\nNo registered terms here.\n';
const risk='# Original\n介面 menu，餐廳 menu。\n';
const many='# Original\n'+('menu '.repeat(125));
async function fixture(fn){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tls-r216-'));
 const git=(...args)=>cp.execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const put=(n,s)=>fs.writeFileSync(path.join(root,n),s);
 const commit=()=>{git('add','--all');git('-c','user.name=TLS fixture','-c','user.email=tls@example.invalid','-c','commit.gpgsign=false','commit','-qm','fixture');return git('rev-parse','HEAD');};
 try{git('init','-q');put('a.md',risk);put('b.md',clean);const base=commit();put('a.md',clean);put('b.md',risk);const head=commit();return await fn({root,git,put,commit,base,head});}finally{fs.rmSync(root,{recursive:true,force:true});}
}
const run=(c,opts={})=>D.run({base:c.base,head:c.head,files:'a.md\nb.md',...opts},c.root);
test('equal aggregate counts cannot hide risk moving between files',()=>fixture(async c=>{
 const r=await run(c);assert.equal(r.status,'MIXED_COUNTS_CHANGE');assert.equal(r.net_delta.candidates_reviewable,0);assert.equal(r.files_increased,1);assert.equal(r.files_decreased,1);assert(r.comparison_attention_required);assert.equal(r.exit_code,0);assert.equal((await run(c,{strict:'true'})).exit_code,2);
 assert.deepEqual(r.file_deltas.map(x=>x.status),['COUNTS_DECREASED','COUNTS_INCREASED']);
}));
test('counts increase and decrease are distinct, not quality certification',()=>fixture(async c=>{
 assert.equal((await run(c,{files:'b.md'})).status,'COUNTS_INCREASED');const r=await run(c,{files:'a.md',strict:'true'});assert.equal(r.status,'COUNTS_DECREASED');assert.equal(r.exit_code,0);assert.equal(r.full_document_certified,false);
}));
test('same commit still reports unresolved head review and never claims identical wording',()=>fixture(async c=>{
 const r=await run(c,{head:c.base,strict:'true'});assert.equal(r.status,'COUNTS_UNCHANGED_NOT_CERTIFIED');assert.equal(r.head_review_required,true);assert.equal(r.comparison_attention_required,false);assert.equal(r.finding_identity_verified,false);assert.equal(r.exit_code,0);
}));
test('partial coverage invalidates comparison even if other file improves',()=>fixture(async c=>{
 c.put('b.md',many);const head=c.commit();const r=await run(c,{head,strict:'true'});assert.equal(r.status,'INCOMPARABLE_PARTIAL_COVERAGE');assert.equal(r.net_delta,null);assert.equal(r.file_deltas[1].delta,null);assert.equal(r.file_deltas[0].status,'COUNTS_DECREASED');assert.equal(r.exit_code,2);
}));
test('partial baseline alone remains incomparable after head is repaired',()=>fixture(async c=>{
 c.put('a.md',many);const base=c.commit();c.put('a.md',clean);const head=c.commit();const r=await run(c,{base,head,files:'a.md',strict:'true'});assert.equal(r.status,'INCOMPARABLE_PARTIAL_COVERAGE');assert.equal(r.head_review_required,false);assert.equal(r.exit_code,2);
}));
test('missing file in either commit rejects rather than treating absent file as zero',()=>fixture(async c=>{
 fs.unlinkSync(path.join(c.root,'b.md'));const head=c.commit();await assert.rejects(run(c,{head}));await assert.rejects(run(c,{base:head}));
}));
test('dirty working files and staging are ignored',()=>fixture(async c=>{
 const before=await run(c);c.put('a.md',many);c.git('add','a.md');fs.unlinkSync(path.join(c.root,'b.md'));const status=c.git('status','--porcelain=v1');assert.deepEqual(await run(c),before);assert.equal(c.git('status','--porcelain=v1'),status);
}));
test('bad parameters and movable refs fail closed',()=>fixture(async c=>{
 for(const opts of [{base:'HEAD'},{head:c.head.slice(0,10)},{files:'a.md\n./a.md'},{files:'*.md'},{strict:true},{extra:1}])await assert.rejects(run(c,opts));
}));
test('CLI only emits anonymous complete report, strict opt-in and no report on failure',()=>fixture(async c=>{
 const env={...process.env,TLS_R216_BASE:c.base,TLS_R216_HEAD:c.head,TLS_R216_FILES:'a.md\nb.md',TLS_R216_STRICT:'true'};
 const good=cp.spawnSync(process.execPath,[CLI],{cwd:c.root,env,encoding:'utf8'});assert.equal(good.status,2,good.stderr);const r=JSON.parse(good.stdout);assert.equal(r.schema,D.SCHEMA);assert.equal(good.stderr,'');
 for(const s of [c.root,c.base,c.head,'a.md','b.md','menu','餐廳'])assert(!good.stdout.includes(s));
 for(const k of ['auto_apply','network_requested','contains_source_text','contains_file_names','contains_source_hashes','linguistic_quality_verified','external_adoption_verified'])assert.equal(r[k],false);
 const bad=cp.spawnSync(process.execPath,[CLI],{cwd:c.root,env:{...env,TLS_R216_FILES:'a.md\nmissing.md'},encoding:'utf8'});assert.equal(bad.status,1);assert.equal(bad.stdout,'');assert(!bad.stderr.includes('missing.md'));
}));
