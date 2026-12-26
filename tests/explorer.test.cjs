const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../github-explorer/scripts/index.html'),'utf8');
const code=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function setup(payload,status=200,headers={}){
  const calls=[];
  const window={};
  vm.runInNewContext(code,{window,URL,AbortController,setTimeout,clearTimeout,TextDecoder,Uint8Array,atob,fetch:async(url,options)=>{
    calls.push({url,options});
    return new Response(JSON.stringify(payload),{status,headers});
  }});
  return {calls,run:async a=>JSON.parse(await window.ai_edge_gallery_get_result(typeof a==='string'?a:JSON.stringify(a)))};
}
const data=r=>JSON.parse(r.result);
const file={type:'file',encoding:'base64',size:24,path:'README.md',sha:'abc',html_url:'https://github.com/x/y/blob/main/README.md',content:Buffer.from('first\nGrüße\nthird').toString('base64')};
test('repo URLs and GET-only request',async()=>{
  const h=setup({full_name:'x/y',license:{spdx_id:'MIT'},html_url:'https://github.com/x/y'});
  const r=data(await h.run({action:'repo',repo:'https://github.com/x/y'}));
  assert.equal(r.data.repo,'x/y');assert.equal(r.data.license,'MIT');
  assert.equal(h.calls[0].url,'https://api.github.com/repos/x/y');assert.equal(h.calls[0].options.method,'GET');assert.equal(h.calls[0].options.credentials,'omit');
});
test('search filters encoded and page bounded',async()=>{
  const h=setup({total_count:9,incomplete_results:false,items:[{full_name:'x/y'}]},200,{link:'<https://api.github.com/x>; rel="next"'});
  const r=data(await h.run({action:'search',query:'topic:survival language:R',page:2,limit:3}));
  assert.equal(r.data.total,9);assert.equal(r.more_pages,true);
  assert.equal(new URL(h.calls[0].url).searchParams.get('q'),'topic:survival language:R');
});
test('readme UTF-8 excerpt and line numbers',async()=>{
  const h=setup(file);const r=data(await h.run({action:'readme',repo:'x/y',start:2,ref:'feature/branch'}));
  assert.equal(r.data.text,'2: Grüße\n3: third');assert.equal(r.data.truncated,true);
  assert.equal(new URL(h.calls[0].url).searchParams.get('ref'),'feature/branch');
});
test('directory paging',async()=>{
 const h=setup(Array.from({length:5},(_,i)=>({path:'f'+i,type:'file'})));
 const r=data(await h.run({action:'tree',repo:'x/y',path:'',page:2,limit:2}));
 assert.equal(r.data.items[0].path,'f2');assert.equal(r.more_pages,true);
});
test('issue list distinguishes pull requests',async()=>{
 const h=setup([{number:1,pull_request:{}},{number:2,title:'issue'}]);
 const r=data(await h.run({action:'issues',repo:'x/y'}));assert.equal(r.data.items[0].number,2);assert.equal(r.data.filtered_pull_requests,1);
});
test('release, commits, pulls, item, repos and rate routes',async()=>{
 const cases=[
 [{action:'release',repo:'x/y'},{tag_name:'v1'},'/repos/x/y/releases/latest'],
 [{action:'commits',repo:'x/y'},[{sha:'abc',commit:{message:'line1\nline2'}}],'/repos/x/y/commits'],
 [{action:'pulls',repo:'x/y'},[{number:1}],'/repos/x/y/pulls'],
 [{action:'item',repo:'x/y',number:3},{number:3},'/repos/x/y/issues/3'],
 [{action:'repos',owner:'x'},[{full_name:'x/y'}],'/users/x/repos'],
 [{action:'rate'},{resources:{core:{remaining:1}}},'/rate_limit']
 ];
 for(const [args,payload,path] of cases){const h=setup(payload);assert.ok((await h.run(args)).result);assert.equal(new URL(h.calls[0].url).pathname,path);}
});
test('rejects injection, traversal, secrets and mutations before network',async()=>{
 const h=setup({});
 for(const input of [{action:'repo',repo:'https://evil.example/x/y'},{action:'file',repo:'x/y',path:'../private'},{action:'file',repo:'x/y',path:'%2e%2e/a'},{action:'search',query:'ghp_abcdefghijklmnopqrstuvwxyz12345'},{action:'delete',repo:'x/y'},{action:'repo',repo:'x/y',limit:100},{action:'item',repo:'x/y'},'not json']){
  assert.ok((await h.run(input)).error,JSON.stringify(input));
 }
 assert.equal(h.calls.length,0);
});
test('bounded large-file excerpt and binary rejection',async()=>{
 const f={...file,content:Buffer.from('x'.repeat(10000)+'\n'+'y\n'.repeat(100)).toString('base64')};
 const r=data(await setup(f).run({action:'file',repo:'x/y',path:'README.md'}));assert.ok(r.data.text.length<2700);assert.equal(r.data.truncated,true);
 const h=setup({...file,content:Buffer.from([0,255,1]).toString('base64')});
 assert.ok((await h.run({action:'file',repo:'x/y',path:'a'})).error);
});
test('handles permission, missing and rate errors',async()=>{
 for(const [status,headers,pattern] of [[404,{},/not found/],[403,{'x-ratelimit-remaining':'0','x-ratelimit-reset':'2000000000'},/rate limit/],[429,{},/rate limit/],[422,{},/rejected/],[503,{},/service error/]]){
 const h=setup({},status,headers);assert.match((await h.run({action:'repo',repo:'x/y'})).error,pattern);
 }
});
test('repository list card preserves exact identifiers, URLs and ISO timestamps',async()=>{
 const expected={full_name:'rnmcln/cns-tumour-autopsy-trends',html_url:'https://github.com/rnmcln/cns-tumour-autopsy-trends',pushed_at:'2026-12-26T10:02:03Z',stargazers_count:0,language:'Python'};
 const h=setup([expected]);
 const r=await h.run({action:'repos',owner:'rnmcln'});
 const view=new URL(r.webview.url,'https://example.test/assets/');
 const p=JSON.parse(view.searchParams.get('data'));
 assert.equal(p.version,'1.1');assert.equal(p.items[0].repo,expected.full_name);assert.equal(p.items[0].url,expected.html_url);assert.equal(p.items[0].last_push,expected.pushed_at);
 assert.equal(data(r).data.items[0].repo,expected.full_name);
});
test('result card renders exact strings as text and rejects non-GitHub links',()=>{
 const source=fs.readFileSync(require('node:path').join(__dirname,'../github-explorer/assets/results.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
 const roots={};const element=tag=>({tag,children:[],textContent:'',appendChild(el){this.children.push(el)}});
 const payload={version:'1.1',action:'repos',page:1,items:[{repo:'rnmcln/<script>',url:'javascript:alert(1)',last_push:'2026-12-26T10:02:03Z'}]};
 vm.runInNewContext(source,{URL,URLSearchParams,location:{search:'?data='+encodeURIComponent(JSON.stringify(payload))},document:{getElementById(id){return roots[id]??=element('div')},createElement:element}});
 const row=roots.items.children[0];
 assert.equal(row.children[0].children[0].tag,'strong');
 assert.equal(row.children[0].children[0].textContent,'rnmcln/<script>');
 assert.equal(row.children[2].textContent,'2026-12-26T10:02:03Z');
});
test('accepts descriptive action from actual iOS tool trace',async()=>{
 const h=setup([{full_name:'rnmcln/example',html_url:'https://github.com/rnmcln/example'}]);
 for(const action of ['list account repositories','list_account_repositories','List-Account-Repositories','repos']) {
   const r=await h.run({action,owner:'rnmcln',limit:5});
   assert.equal(data(r).action,'repos');
   assert.ok(r.webview);
 }
 assert.equal(h.calls.length,4);
 assert.equal(new URL(h.calls[0].url).pathname,'/users/rnmcln/repos');
});
test('local selftest works without fetch, unknown and mutation actions fail closed',async()=>{
 const h=setup({});
 const r=data(await h.run({action:'selftest'}));
 assert.equal(r.data.network_tested,false);assert.equal(r.version,'1.2');
 for(const action of ['delete repository','list secrets','create issue','unknown']) assert.match((await h.run({action,owner:'rnmcln'})).error,/Unknown action/);
 assert.equal(h.calls.length,0);
});
