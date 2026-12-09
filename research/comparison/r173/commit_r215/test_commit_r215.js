'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const B=require('./commit_r215.js'),CLI=path.join(__dirname,'commit_r215.js');
const risky='# Original\n介面 menu，餐廳 menu。\n';
const clean='# Original\nNo registered terms here.\n';
async function fixture(fn,format='sha1'){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tls-r215-'));
 const git=(...args)=>cp.execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const put=(name,bytes)=>fs.writeFileSync(path.join(root,name),bytes);
 const commit=()=>{git('add','--all');git('-c','user.name=TLS fixture','-c','user.email=tls@example.invalid','-c','commit.gpgsign=false','commit','-qm','fixture');return git('rev-parse','HEAD');};
 try{git('init','-q','--object-format='+format);fs.mkdirSync(path.join(root,'docs'));put('README.md',risky);put('docs/clean.md',clean);const sha=commit();return await fn({root,git,put,commit,sha});}
 finally{fs.rmSync(root,{recursive:true,force:true});}
}
const run=(c,opts={})=>B.run({commit:c.sha,files:'README.md',...opts},c.root);
test('real committed two-file scan ignores dirty and deleted working files, leaves index unchanged',()=>fixture(async c=>{
 const before=await run(c,{files:'README.md\ndocs/clean.md'});assert.equal(before.input_files,2);assert(before.review_required);
 c.put('README.md',clean);fs.unlinkSync(path.join(c.root,'docs/clean.md'));c.git('add','README.md');
 const state=c.git('status','--porcelain=v1');assert.deepEqual(await run(c,{files:'README.md\ndocs/clean.md'}),before);
 assert.equal(c.git('status','--porcelain=v1'),state);assert.equal(fs.readFileSync(path.join(c.root,'README.md'),'utf8'),clean);
}));
test('two actual commits yield different results; strict remains opt-in',()=>fixture(async c=>{
 c.put('README.md',clean);const second=c.commit();
 assert.equal((await run(c)).exit_code,0);assert.equal((await run(c,{strict:'true'})).exit_code,2);
 const r=await run(c,{commit:second,strict:'true'});assert.equal(r.exit_code,0);assert.equal(r.full_document_certified,false);assert.equal(r.review_required,false);
}));
test('explicit full commit only; no HEAD, branch, short SHA, tag object or missing commit',()=>fixture(async c=>{
 c.git('-c','user.name=TLS fixture','-c','user.email=tls@example.invalid','tag','-a','v-test','-m','fixture');
 const tag=c.git('rev-parse','v-test'),blob=c.git('rev-parse','HEAD:README.md');
 for(const commit of ['','HEAD','main','v-test',c.sha.slice(0,12),tag,blob,'0'.repeat(40)])await assert.rejects(run(c,{commit}));
}));
test('only canonical explicit paths; absent, untracked, duplicate, glob, wrong extension rejected',()=>fixture(async c=>{
 c.put('untracked.md',risky);c.put('note.json','{}');const later=c.commit();c.put('new.md',risky);
 for(const files of ['','README.md\n./README.md','./README.md','docs/../README.md','docs//clean.md','../README.md','*.md','/README.md','new.md','missing.md','note.json','docs'])await assert.rejects(run(c,{commit:later,files}));
}));
test('reject committed symbolic links and directory entries with allowed extension',()=>fixture(async c=>{
 fs.symlinkSync('README.md',path.join(c.root,'link.md'));fs.mkdirSync(path.join(c.root,'folder.md'));c.put('folder.md/note.md',clean);const sha=c.commit();
 for(const files of ['link.md','folder.md'])await assert.rejects(run(c,{commit:sha,files}));
}));
test('invalid UTF-8, NUL, empty content and Git LFS pointer rejected',()=>fixture(async c=>{
 c.put('invalid.md',Buffer.from([0xff,0xfe]));c.put('binary.md',Buffer.from([65,0,66]));c.put('empty.md','');c.put('lfs.md','version https://git-lfs.github.com/spec/v1\noid sha256:'+'a'.repeat(64)+'\nsize 123\n');const sha=c.commit();
 for(const name of ['invalid.md','binary.md','empty.md','lfs.md'])await assert.rejects(run(c,{commit:sha,files:'README.md\n'+name}));
}));
test('64 KiB single file and 1 MiB total limits are measured from committed blob sizes',()=>fixture(async c=>{
 c.put('too-large.md','a'.repeat(65537));const names=[];
 for(let i=0;i<17;i++){const n='docs/large'+i+'.md';names.push(n);c.put(n,'a'.repeat(65536));}
 const sha=c.commit();await assert.rejects(run(c,{commit:sha,files:'too-large.md'}),/TLS_R215_SIZE/);await assert.rejects(run(c,{commit:sha,files:names.join('\n')}),/TLS_R215_BATCH_BYTES/);
}));
test('replace refs do not change the pinned commit result',()=>fixture(async c=>{
 const before=await run(c);c.put('README.md',clean);const after=c.commit();c.git('replace',c.sha,after);assert.deepEqual(await run(c),before);
}));
test('partial coverage and anonymous metadata preserved, never quality-certified',()=>fixture(async c=>{
 c.put('many.md','# Original\n'+('menu '.repeat(125)));const sha=c.commit();const r=await run(c,{commit:sha,files:'README.md\nmany.md'});
 assert.equal(r.schema,'tls.r215.committed-wording-audit.v1');assert.equal(r.source_mode,'COMMITTED_GIT_TREE');assert.equal(r.files_partial_coverage,1);assert(r.omitted_candidates>=5);assert(r.review_required);
 for(const k of ['contains_source_text','contains_source_hashes','contains_file_names','contains_replacement_text','auto_apply','network_requested','full_document_certified','external_adoption_verified'])assert.equal(r[k],false);
 const json=JSON.stringify(r);for(const s of [sha,c.root,'README.md','many.md','餐廳','menu'])assert(!json.includes(s));
}));
test('CLI stdout only on success, strict exit 2, no partial JSON or source on failure',()=>fixture(async c=>{
 const env={...process.env,TLS_R215_COMMIT:c.sha,TLS_R215_FILES:'README.md',TLS_R215_STRICT:'true'};
 const ok=cp.spawnSync(process.execPath,[CLI],{cwd:c.root,env,encoding:'utf8'});assert.equal(ok.status,2,ok.stderr);assert.equal(JSON.parse(ok.stdout).exit_code,2);assert.equal(ok.stderr,'');
 const no=cp.spawnSync(process.execPath,[CLI],{cwd:c.root,env:{...env,TLS_R215_FILES:'README.md\nmissing.md'},encoding:'utf8'});assert.equal(no.status,1);assert.equal(no.stdout,'');assert(!no.stderr.includes(c.root));assert(!no.stderr.includes('missing.md'));
}));
test('unknown params, truthy strict, non-root workdir and non-repo fail closed',()=>fixture(async c=>{
 for(const options of [{strict:true},{strict:'TRUE'},{extra:'x'}])await assert.rejects(run(c,options));
 await assert.rejects(B.run({commit:c.sha,files:'README.md'},path.join(c.root,'docs')));await assert.rejects(B.run({commit:c.sha,files:'README.md'},os.tmpdir()));
}));
test('native SHA-256 object-format repository accepts full 64-character commit',()=>fixture(async c=>{
 assert.equal(c.sha.length,64);assert((await run(c)).review_required);await assert.rejects(run(c,{commit:c.sha.slice(0,40)}));
},'sha256'));
