const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
function demo(){
 const elements={},events={},document={getElementById(id){return elements[id]??={value:'',innerHTML:'',showModal(){},close(){}}},addEventListener(k,fn){events[k]=fn},querySelector(){return null}}
 const ctx=vm.createContext({document,window:{scrollTo(){}},setTimeout(){},clearTimeout(){}})
 const run=expr=>vm.runInContext(expr,ctx)
 run(fs.readFileSync('dist/icons.js','utf8'));run(fs.readFileSync('dist/vidya-v2.js','utf8'))
 const click=action=>events.click({target:{closest(){return {dataset:{action}}}}})
 return {run,click,html:()=>elements.app.innerHTML,el:document.getElementById}
}
test('all role views render, no missing icons',()=>{const {run,html}=demo();for(let r=0;r<6;r++){run('changeRole('+r+')');for(const page of run('access[role]')){run('go('+JSON.stringify(page)+')');assert(!/undefined|NaN/.test(html()));assert(html().includes('<h1>'))}}})
test('teacher assigned class, attendance save and reset',()=>{const {run,click}=demo();run('changeRole(1)');assert.equal(run('rows().length'),6);click('go:Attendance');click('mark:0:Absent');click('save');assert.equal(run('students[0].register[0]'),'Absent');click('clear');assert.equal(run('students[0].register[0]'),'Present')})
test('admission preview requires consent',()=>{const {run,click,el}=demo();el('request').value=1;click('create');click('next:40');run('changeRole(3)');click('next:40');assert.equal(run('applications[0].state'),1);el('consent').checked=true;click('next:40');run('changeRole(0)');click('next:40');assert.equal(run('students.length'),37)})
test('test payment and linked family receipt',()=>{const {run,click,html}=demo();run('changeRole(3)');click('go:Fees');assert.match(html(),/Pay in demo/);click('paid:0');assert.match(html(),/Receipt/);assert.equal(run('rows().length'),1)})
test('review and publish',()=>{const {run,click,el}=demo();run('changeRole(1)');el('marks').value='92';el('marks').reportValidity=()=>true;click('submit:2');assert.equal(run('students[2].stage'),'Submitted');run('reviewer=true');click('publish:2');assert.equal(run('students[2].stage'),'Published')})
test('class notice, report navigation and audit view',()=>{const {run,click,el,html}=demo();run('changeRole(1)');el('template').selectedOptions=[{text:'Sports day'}];click('send');run('changeRole(3)');click('go:Notices');assert.match(html(),/Sports day/);click('go:Reports');assert.equal(run('page'),'Notices');run('changeRole(5)');click('go:Activity log');assert.match(html(),/Notice published/)})
test('school identity persists across roles and appears in printed documents',()=>{
 const {run,click,html,el}=demo()
 run('var localStorage={setItem(k,v){this[k]=v},getItem(k){return this[k]}}')
 click('brand');el('schoolName').value='शिक्षा & Arts';run("editing.tone=1;editing.logo='data:image/png;base64,QQ=='")
 click('applyBrand');assert.equal(run('loadBrand().tone'),1)
 for(let r=0;r<6;r++){run('changeRole('+r+')');assert.match(html(),/शिक्षा &amp; Arts/);assert.match(html(),/data:image\/png/)}
 run('changeRole(3)')
 for(const op of ['receipt:0','card:0']){click(op);assert.match(el('modal').innerHTML,/शिक्षा &amp; Arts/)}
 click('defaults');el('schoolName').value='Lotus School';click('applyBrand');assert.equal(run('loadBrand().logo'),'')
})
test('invalid name and tampered local logo rejected',()=>{
 const {run,click,el}=demo()
 click('brand')
 for(const value of ['  ','<script>', 'a'.repeat(81)]){el('schoolName').value=value;click('applyBrand');assert.equal(run('brand.name'),'Lotus School')}
 run("var localStorage={getItem(){return JSON.stringify({name:'Fake',tone:1,logo:'https://example.org'})}}")
 assert.equal(run('loadBrand().name'),'Lotus School')
})
test('invalid logo formats, oversized files and invalid signatures rejected',async()=>{
 const {run,click,el}=demo();click('brand')
 for(const f of ["{type:'image/svg+xml'}","{type:'image/png',size:2097153}","{type:'image/png',size:1,slice(){return {arrayBuffer(){return [4]}}}}"]){
 await run('readLogo('+f+')');assert.match(el('issue').textContent,/valid PNG/);assert.equal(run('editing.logo'),'')
 }
})
test('logo editor rescales decoded bitmap and saves only canvas output',async()=>{
 const {run,el,click}=demo();click('brand')
 run("var canvas={getContext(){return {drawImage(){}}},toDataURL(){return 'data:image/png;base64,QQ=='}}; document.createElement=()=>canvas;var createImageBitmap=async()=>({width:960,height:480,close(){}})")
 await run("readLogo({type:'image/jpeg',size:12,slice(){return {arrayBuffer(){return [255,216,255]}}}})")
 assert.equal(run('canvas.width'),320);assert.equal(run('canvas.height'),160)
 el('schoolName').value='Demo';click('applyBrand');assert.equal(run('brand.logo'),'data:image/png;base64,QQ==')
})
