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
