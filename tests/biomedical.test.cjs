const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'../biomedical-literature',name),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const code=read('scripts/index.html');
function setup(responses=[]){
 const calls=[],window={};
 vm.runInNewContext(code,{window,URL,AbortController,setTimeout,clearTimeout,fetch:async(url,options)=>{
   calls.push({url,options});const r=responses.shift();if(!r)throw TypeError('no mock');
   return new Response(JSON.stringify(r.payload),{status:r.status??200});
 }});
 return {calls,run:async a=>JSON.parse(await window.ai_edge_gallery_get_result(typeof a==='string'?a:JSON.stringify(a)))}
}
const res=r=>JSON.parse(r.result);
const pm={esearchresult:{count:'12',idlist:['12345678','87654321']}};
const em={hitCount:2,resultList:{result:[{id:'12345678',source:'MED',pmid:'12345678',title:'Exact title',doi:'10.1234/ABC-123',firstPublicationDate:'2026-12-26',abstractText:'Abstract evidence.',journalTitle:'Journal',authorString:'Smith AB',isOpenAccess:'Y'}]}};
const tr={protocolSection:{identificationModule:{nctId:'NCT12345678',briefTitle:'Trial title'},statusModule:{overallStatus:'RECRUITING',lastUpdatePostDateStruct:{date:'2026-12-26'}},designModule:{phases:['PHASE2'],enrollmentInfo:{count:100,type:'ESTIMATED'}}},hasResults:false};
test('offline selftest never fetches',async()=>{const h=setup();const r=res(await h.run({action:'local diagnostic'}));assert.equal(r.network_tested,false);assert.equal(h.calls.length,0)});
test('native PubMed order, IDs, DOI, exact date and direct card',async()=>{
 const h=setup([{payload:pm},{payload:{result:{'87654321':{title:'Second'},'12345678':{title:'First',pubdate:'2026 Dec 26',articleids:[{idtype:'doi',value:'10.1234/AB'}]}}}}]);
 const r=await h.run({action:'search pubmed',query:'glioblastoma[MeSH Terms] AND survival',sort:'recent',limit:2});
 const v=res(r), card=JSON.parse(new URL(r.webview.url,'https://example.test/').searchParams.get('data'));
 assert.equal(v.records[0].pmid,'12345678');assert.equal(card.records[0].doi,'10.1234/AB');assert.equal(card.records[0].date,'2026 Dec 26');
 assert.equal(new URL(h.calls[0].url).searchParams.get('sort'),'pub_date');assert.equal(new URL(h.calls[1].url).searchParams.get('id'),'12345678,87654321');
 assert.equal(h.calls.every(x=>x.options.method==='GET'&&x.options.credentials==='omit'),true);
});
test('native PubMed zero matches avoids extra calls',async()=>{const h=setup([{payload:{esearchresult:{count:'0',idlist:[]}}}]);assert.equal(res(await h.run({action:'pubmed',query:'test'})).records.length,0);assert.equal(h.calls.length,1)});
test('Europe PMC exact identifiers and explicit source',async()=>{const h=setup([{payload:em}]);const r=res(await h.run({action:'search literature',query:'glioblastoma',from:'2026-01-01',to:'2026-12-26',sort:'recent'}));assert.equal(r.provider,'Europe PMC');assert.equal(r.records[0].doi,'10.1234/ABC-123');assert.match(new URL(h.calls[0].url).searchParams.get('query'),/FIRST_PDATE:\[2026-01-01 TO 2026-12-26\].*sort_date:y/);});
test('PMID lookup filters wrong source/ID and returns abstract',async()=>{const h=setup([{payload:{...em,resultList:{result:[...em.resultList.result,{id:'12345678',source:'PRE',title:'Wrong'}]}}}]);const r=res(await h.run({action:'get abstract',id:'12345678'}));assert.equal(r.records.length,1);assert.equal(r.records[0].abstract,'Abstract evidence.');assert.equal(r.records[0].url,'https://pubmed.ncbi.nlm.nih.gov/12345678/');});
test('DOI lookup is exact case insensitive',async()=>{const h=setup([{payload:em}]);const r=res(await h.run({action:'lookup doi',id:'https://doi.org/10.1234/abc-123'}));assert.equal(r.records[0].doi,'10.1234/ABC-123');});
test('clinical trial status filter and registration fields',async()=>{const h=setup([{payload:{studies:[tr],totalCount:1}}]);const r=res(await h.run({action:'search clinical trials',query:'glioblastoma',status:'recruiting'}));assert.equal(r.records[0].nct,'NCT12345678');assert.equal(r.records[0].has_results,false);assert.equal(r.records[0].enrollment_type,'ESTIMATED');assert.equal(new URL(h.calls[0].url).searchParams.get('filter.overallStatus'),'RECRUITING');});
test('trial ID lookup',async()=>{const h=setup([{payload:tr}]);const r=res(await h.run({action:'trial details',id:'nct12345678'}));assert.equal(r.records[0].url,'https://clinicaltrials.gov/study/NCT12345678');assert.match(h.calls[0].url,/studies\/NCT12345678/);});
test('API ping',async()=>{const h=setup([{payload:{version:'2'}}]);assert.equal(res(await h.run({action:'connectivity test',provider:'trials'})).network_tested,true)});
test('bad input/read-only boundary rejects before network',async()=>{const h=setup();for(const a of [{action:'delete'},{action:'pmid',id:'../secret'},{action:'papers',query:'x',limit:20},{action:'papers',query:'x',from:'2026-02-31'},{action:'papers',query:'x',from:'2026-12-26',to:'2026-01-01'},{action:'pubmed',query:'john@example.com'},{action:'trial',id:'NCT123'},{action:'doi',id:'https://evil.example'}])assert.ok((await h.run(a)).error,JSON.stringify(a));assert.equal(h.calls.length,0)});
test('HTTP errors are explicit, not fabricated zero matches',async()=>{const h=setup([{payload:{},status:429}]);assert.match((await h.run({action:'papers',query:'x'})).error,/429/);});
test('webview text rendering preserves PMID and prevents arbitrary links',()=>{
 const roots={},element=tag=>({tag,children:[],textContent:'',appendChild(el){this.children.push(el)}});
 const d={version:'1.0',provider:'Europe PMC',records:[{title:'<script>unsafe</script>',url:'javascript:alert(1)',pmid:'12345678',doi:'10.1234/ABC'}]};
 vm.runInNewContext(read('assets/results.html'),{URL,URLSearchParams,location:{search:'?data='+encodeURIComponent(JSON.stringify(d))},document:{getElementById(id){return roots[id]??=element('div')},createElement:element}});
 const a=roots.items.children[0];assert.equal(a.children[0].tag,'span');assert.equal(a.children[0].textContent,'<script>unsafe</script>');assert.match(a.children[2].textContent,/12345678/);
});
