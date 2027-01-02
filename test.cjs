const fs=require('node:fs'),assert=require('node:assert/strict')
const html=fs.readFileSync('index.html','utf8'),src=html.split('<script>')[1].split('</script>')[0]
new Function(src)
for(const [,id] of src.matchAll(/\$\('([^']+)'\)/g))assert(html.includes('id="'+id+'"'),id)
const {transform,validate,example}=new Function(src.split('// UI')[0]+';return {transform,validate,example}')()
validate(example)
const result=example.steps.reduce((t,s)=>transform(s,t),example.input)
assert.equal(result,'- [ ] Priya to review the homepage by Tuesday\n- [ ] Arun to check mobile layout\n- [ ] Share the release notes on Friday')
assert.equal(transform({type:'find',param:'FRIDAY'},result),'- [ ] Share the release notes on Friday')
assert.equal(transform({type:'brief'},'a. b. c. d.'),'a.\nb.\nc.')
assert.throws(()=>validate({input:'x',steps:[{type:'unknown'}]}))
assert.throws(()=>transform({type:'find',param:''},'test'))
console.log(result)

assert.equal(transform({type:'tasks'},'- [ ] Fix labels\n- [x] Done\nTODO: ship\n* [ ] Check report'),'Fix labels\nship\nCheck report')

// Run the actual demo handlers with an in-memory UI.
async function checkEdits(){
 const element=()=>({children:[],classList:{add(){},remove(){}},
   append(...items){this.children.push(...items)},replaceChildren(){this.children=[]}})
 const ui={},document={createElement:element,querySelectorAll:()=>[],
   getElementById:id=>ui[id]??=element()}
 const app=new Function('document','location','setTimeout',src+
   '\nreturn {run,move,read:()=>result}')(document,{},fn=>fn())
 await app.run()
 assert.equal(app.read(),result)
 assert.equal(ui.download.disabled,false)
 ui.input.value+='\\nTODO: Check docs'
 ui.input.oninput?.()
 assert.equal(ui.download.disabled,true)
 assert.equal(app.read(),'')
 assert.equal(ui.log.children.length,0)
 await app.run()
 assert.match(app.read(),/Check docs/)
 app.move(0,1)
 assert.equal(ui.download.disabled,true)
 assert.equal(ui.status.textContent,'Edited')
}
checkEdits().catch(error=>{console.error(error);process.exitCode=1})

// Simulate Ollama being unavailable at startup, then becoming available.
// No real model, account or network connection is used.
async function checkRefresh(){
 const element=()=>({children:[],value:'',classList:{add(){},remove(){}},
  append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items},
  add(item){this.children.push(item)},setAttribute(){}})
 const ui={},document={createElement:element,querySelectorAll:()=>[],
  getElementById:id=>ui[id]??=element()}
 const location={hostname:'127.0.0.1',port:'18764'}
 const replies=[null];let requests=0
 async function fetch(url,options){
  assert.equal(url,'/api');assert.deepEqual(JSON.parse(options.body),{})
  requests++
  const response=await replies.shift()
  return {ok:response!==null,json:async()=>response}
 }
 const app=new Function('document','location','setTimeout','fetch','Option',src+
  '\nreturn {run,reset,read:()=>result}')(document,location,fn=>fn(),fetch,
  function Option(text,value){this.text=text;this.value=value})
 await new Promise(setImmediate)
 assert.match(ui.modelStatus.textContent,/unavailable/i)
 assert.equal(requests,1)
 await app.run()
 const saved=app.read(),source=ui.input.value,history=ui.log.children.length
 assert.ok(saved)
 assert.equal(ui.download.disabled,false)

 let resolve
 replies.push(new Promise(done=>{resolve=done}))
 const refresh=ui.refreshModels.onclick()
 assert.equal(ui.refreshModels.disabled,true)
 await ui.refreshModels.onclick()
 assert.equal(requests,2)
 resolve({models:['fictional-a','fictional-a','fictional-b']});await refresh
 assert.equal(ui.refreshModels.disabled,false)
 assert.match(ui.modelStatus.textContent,/2 local models/)
 assert.equal(ui.input.value,source)
 assert.equal(app.read(),saved)
 assert.equal(ui.download.disabled,false)
 assert.equal(ui.log.children.length,history)

 // Refresh the list without replacing the workflow or changing its selection.
 app.reset({input:'Keep my draft',steps:[{type:'ai',model:'fictional-b',param:'Keep prompt'}]})
 const menu=ui.steps.children[0].children[1]
 assert.equal(menu.value,'fictional-b')
 replies.push({models:['fictional-a','fictional-c']})
 await ui.refreshModels.onclick()
 assert.equal(menu.value,'fictional-b')
 assert.match(menu.children.find(o=>o.value==='fictional-b').text,/not currently listed/i)
 assert.ok(menu.children.some(o=>o.value==='fictional-c'))
 assert.equal(ui.input.value,'Keep my draft')
 assert.equal(ui.steps.children[0].children[2].value,'Keep prompt')

 // An upstream failure or malformed model response leaves previous choices.
 replies.push(null);await ui.refreshModels.onclick()
 assert.match(ui.modelStatus.textContent,/could not refresh/i)
 assert.ok(menu.children.some(o=>o.value==='fictional-c'))
 replies.push({models:[{}]});await ui.refreshModels.onclick()
 assert.match(ui.modelStatus.textContent,/could not refresh/i)
 assert.equal(menu.value,'fictional-b')
 replies.push({models:[]});await ui.refreshModels.onclick()
 assert.match(ui.modelStatus.textContent,/no local models/i)
 assert.equal(menu.value,'fictional-b')
 assert.ok(!menu.children.some(o=>o.value==='fictional-c'))

 // A static HTML copy never tries model discovery.
 const staticUi={},staticDocument={...document,getElementById:id=>staticUi[id]??=element()}
 new Function('document','location','setTimeout','fetch',src)(staticDocument,{},fn=>fn(),
  ()=>{throw Error('Static demo must not contact a model server')})
 assert.equal(staticUi.refreshModels.disabled,true)
 console.log('Local model refresh regression checks passed')
}
checkRefresh().catch(error=>{console.error(error);process.exitCode=1})

// A file read must never supersede a newer selection or discard a draft
// changed while the file is being read.
async function checkImportLifecycle(){
 const element=()=>({children:[],value:'',classList:{add(){},remove(){}},
  append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items}})
 const ui={},document={createElement:element,querySelectorAll:()=>[],
  getElementById:id=>ui[id]??=element()}
 let confirmations=0,alerts=0,accept=true
 const app=new Function('document','location','setTimeout','confirm','alert','setInterval','clearInterval',src+
  '\nreturn {run,read:()=>result,workflow:()=>({input:$(\'input\').value,steps}),reset}')(document,{},fn=>fn(),()=>{confirmations++;return accept},()=>{alerts++},()=>1,()=>{})
 const workflow=input=>({input,steps:[{type:'clean',param:'',model:''}]})
 const pick=read=>ui.file.onchange({target:{files:[{text:read}],value:'selected'}})
 let resolveOld
 const old=pick(()=>new Promise(done=>{resolveOld=done}))
 await pick(async()=>JSON.stringify(workflow('newest import')))
 resolveOld(JSON.stringify(workflow('older import')));await old
 assert.equal(ui.input.value,'newest import','older read replaced the newest import')
 assert.equal(confirmations,1,'superseded read displayed another confirmation')

 // Changes made while the read is pending take precedence.
 let resolveEdit
 const pending=pick(()=>new Promise(done=>{resolveEdit=done}))
 ui.input.value='my edited draft';ui.input.oninput()
 resolveEdit(JSON.stringify(workflow('stale import')));await pending
 assert.equal(ui.input.value,'my edited draft')
 assert.equal(confirmations,1)
 assert.match(ui.importStatus.textContent,/select.*again/i)

 // Even a completed run during a pending read must preserve its result.
 let resolveRun
 const duringRun=pick(()=>new Promise(done=>{resolveRun=done}))
 await app.run()
 const output=app.read(),history=ui.log.children.length
 resolveRun(JSON.stringify(workflow('outdated after run')));await duringRun
 assert.equal(app.read(),output)
 assert.equal(ui.download.disabled,false)
 assert.equal(ui.log.children.length,history)
 assert.equal(confirmations,1)

 // Reset and scheduling (even if later cancelled) also invalidate a read.
 let resolveReset
 const duringReset=pick(()=>new Promise(done=>{resolveReset=done}))
 app.reset(workflow('reset draft'))
 resolveReset(JSON.stringify(workflow('stale after reset')));await duringReset
 assert.equal(ui.input.value,'reset draft')
 assert.equal(confirmations,1)

 let resolveSchedule
 const duringSchedule=pick(()=>new Promise(done=>{resolveSchedule=done}))
 document.getElementById('when').value=new Date(Date.now()+60000).toISOString()
 ui.schedule.onclick();ui.schedule.onclick()
 resolveSchedule(JSON.stringify(workflow('stale after schedule')));await duringSchedule
 assert.equal(ui.input.value,'reset draft')
 assert.equal(confirmations,1)

 // Superseded invalid content is ignored, but current invalid content
 // provides feedback and does not affect the draft.
 let rejectOld
 const staleError=pick(()=>new Promise((_,reject)=>{rejectOld=reject}))
 await pick(async()=>JSON.stringify(workflow('latest valid')))
 rejectOld(Error('read failed'));await staleError
 assert.equal(ui.input.value,'latest valid')
 assert.match(ui.importStatus.textContent,/imported/i)
 await pick(async()=>'{invalid')
 assert.equal(ui.input.value,'latest valid')
 assert.match(ui.importStatus.textContent,/invalid workflow/i)
 await pick(async()=>JSON.stringify(null))
 assert.equal(ui.input.value,'latest valid')
 assert.match(ui.importStatus.textContent,/invalid workflow/i)

 accept=false
 await pick(async()=>JSON.stringify(workflow('rejected import')))
 assert.equal(ui.input.value,'latest valid')
 assert.match(ui.importStatus.textContent,/cancelled/i)
 accept=true

 // Imports retain supported fields only, not unrelated metadata that
 // would otherwise be re-exported with the saved workflow.
 await pick(async()=>JSON.stringify({input:'clean draft',extra:'ignored',
  steps:[{type:'clean',param:'',model:'',metadata:'ignored'}]}))
 assert.deepEqual(app.workflow(),workflow('clean draft'))
 assert.equal(alerts,0)
 console.log('Workflow import lifecycle regression checks passed')
}
checkImportLifecycle().catch(error=>{console.error(error);process.exitCode=1})
