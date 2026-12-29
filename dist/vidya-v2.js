'use strict'
const $=id=>document.getElementById(id),modal=$('modal'),money=n=>'₹'+n.toLocaleString('en-IN'),ic=k=>'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[k]+'</svg>'
const defaults={name:'Lotus School',logo:'',tone:0}
const themes=['Emerald','Indigo','Burgundy']
const key='vidya.brand.v1'
const safeName=v=>typeof v==='string'&&v.trim().length>0&&v.length<=80&&!/[<>\u0000-\u001f\u202a-\u202e]/.test(v)
function loadBrand(){
 try{
  const b=JSON.parse(localStorage.getItem(key))
  if(safeName(b.name)&&[0,1,2].includes(b.tone)&&typeof b.logo==='string'&&(!b.logo||/^data:image\/png;base64,[a-z0-9+/]+=*$/i.test(b.logo)))return b
 }catch{}
 return {...defaults}
}
let brand=loadBrand(),editing,revision=0
const escapeText=x=>x.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function seal(b=brand){
 return '<span class="seal">'+(b.logo?'<img alt="School logo" src="'+b.logo+'">':ic('School'))+'</span>'
}
function identity(b=brand){
 return '<div class="identity">'+seal(b)+'<div><strong>'+escapeText(b.name)+'</strong><small>Academic year 2026–27</small></div></div>'
}
function hero(){
 return '<section class="campus">'+seal()+'<div><small>ACADEMIC YEAR 2026–27</small><h2>'+escapeText(brand.name)+'</h2>'+btn('Customize school','brand','customize')+'</div></section>'
}
function previewBrand(){
 const b={...editing,name:$('schoolName').value.trim()||'School name'}
 $('example').className='theme'+b.tone
 $('example').innerHTML=identity(b)
 $('removeLogo').hidden=!b.logo
}
function editor(b){
 revision++
 editing={...b}
 popup('Customize school','<div id="example"></div><label>School name<input id="schoolName" maxlength="80" value="'+escapeText(b.name)+'"></label><label>School logo<input type="file" id="logoFile" accept="image/png,image/jpeg"><small>PNG or JPG · Up to 2 MB · Max 4096 × 4096</small></label><button id="removeLogo" data-action="removeLogo" class="link">Remove logo</button><label>School colours'+select('tone',themes,b.tone,'School colours')+'</label><small>Saved in this browser only. Other visitors keep their own settings.</small><div role="alert" id="issue"></div><div class="actions">'+btn('Restore defaults','defaults','secondary')+'<button id="applyBrand" class="primary" data-action="applyBrand">Save changes</button></div>')
 previewBrand()
}
async function readLogo(file){
 if(!file)return
 const version=++revision
 $('applyBrand').disabled=true
 $('issue').textContent='Preparing logo…'
 try{
  if(file.size>2097152||!['image/png','image/jpeg'].includes(file.type))throw Error()
  const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer())
  if(!(file.type==='image/png'?bytes.join()==='137,80,78,71,13,10,26,10':bytes[0]===255&&bytes[1]===216&&bytes[2]===255))throw Error()
  const img=await createImageBitmap(file)
  try{
   if(version!==revision)return
   if(Math.max(img.width,img.height)>4096)throw Error()
   const scale=Math.min(1,320/Math.max(img.width,img.height))
   const c=document.createElement('canvas')
   c.width=Math.max(1,Math.round(img.width*scale))
   c.height=Math.max(1,Math.round(img.height*scale))
   c.getContext('2d').drawImage(img,0,0,c.width,c.height)
   editing.logo=c.toDataURL('image/png')
   previewBrand()
   $('issue').textContent=''
  }finally{img.close()}
 }catch{
  if(version===revision){$('issue').textContent='Choose a valid PNG or JPG within the size limits. Logo unchanged.';$('logoFile').value=''}
 }finally{if(version===revision)$('applyBrand').disabled=false}
}
function saveBrand(){
 if($('applyBrand').disabled)return
 const name=$('schoolName').value.trim()
 if(!safeName(name))return $('issue').textContent='Enter a school name without angle brackets (up to 80 characters).'
 brand={...editing,name}
 let message='School branding saved in this browser'
 try{localStorage.setItem(key,JSON.stringify(brand))}catch{message='Browser storage unavailable. Branding lasts until refresh.'}
 modal.close();render();toast(message)
}

const roles=['Office admin','Teacher','Accountant','Parent','Student','Super admin']
const nav={Overview:'LayoutDashboard',Admissions:'UserRoundPlus',Students:'Users',Attendance:'CalendarCheck',Fees:'Wallet',Exams:'BookMarked',Notices:'Megaphone',Reports:'ChartColumn','Activity log':'ClipboardList'}
const access=[['Overview','Admissions','Students','Attendance','Exams','Notices','Reports'],['Overview','Students','Attendance','Exams','Notices','Reports'],['Overview','Fees','Reports'],['Overview','Admissions','Students','Attendance','Fees','Exams','Notices'],['Overview','Students','Attendance','Fees','Exams','Notices'],['Overview','Activity log','Reports']]
const classes=['6 A','6 B','7 A','7 B','8 A','8 B'],names=['Aarav Mehta','Diya Singh','Kabir Rao','Ananya Das','Ishaan Gupta','Sana Ali','Neha Patel','Veer Sharma','Maya Joshi','Rohan Bose','Tara Nair','Yash Verma','Riya Kapoor','Aryan Roy','Noor Khan','Asha Jain','Dev Iyer','Ira Ghosh','Siya Shah','Nikhil Paul','Arjun Kumar','Meera Mishra','Atharv Kohli','Zoya Sen','Kavya Malik','Naina Jain','Ansh Roy','Vihaan Das','Reva Soni','Samir Rana','Devika Patil','Anika Rao','Yuvraj Bose','Ravi Naidu','Sanya Khanna','Anil Nath','Sara Sinha','Navya Bhat','Mihir Arora','Nitya Menon','Ishika Dhar','Akhil Rao']
let role=0,page='Overview',group='All classes',period=0,reviewer=false,span=0,students,applications,notes,log,draft,seq,timer
function make(i,cls){return {id:i,name:names[i],cls,paid:i%4!==0,register:[i%13===2?'Absent':i%17===8?'Late':'Present',i%10===4?'Absent':'Present'],score:71+i%29,stage:i===1?'Submitted':i===2?'Draft':'Published'}}
function reset(){
 students=names.slice(0,36).map((_,i)=>make(i,classes[Math.floor(i/6)]))
 applications=[{id:36,cls:'6 A',state:2},{id:37,cls:'7 B',state:2},{id:38,cls:'8 B',state:1},{id:39,cls:'6 A',state:0}]
 seq=40
 notes=[['Winter break','School reopens on 4 January. Regular timings will resume.','Whole school'],['Science exhibition','Bring your models to the activity room by 9 am.','6 A'],['Parent–teacher meeting','Meet your class teacher in the auditorium on 9 January.','Whole school']]
 log=['Demo session started'];draft={};group='All classes';period=0;reviewer=false;span=0
}
reset()
const btn=(label,op,style='link',icon='')=>'<button type="button" class="'+style+'" data-action="'+op+'">'+(icon?ic(icon):'')+label+'</button>'
const pill=(label,color='')=>'<span class="pill '+color+'">'+label+'</span>'
const select=(id,options,value,label)=>'<select id="'+id+'" aria-label="'+label+'">'+options.map((v,i)=>'<option value="'+i+'" '+(i===value?'selected':'')+'>'+v+'</option>').join('')+'</select>'
const family=()=>role===3||role===4
const rows=()=>students.filter(s=>family()?s.id===0||applications.some(a=>a.id===s.id&&a.own&&role===3):role===1?s.cls==='6 A':true)
const filtered=()=>rows().filter(s=>group==='All classes'||s.cls===group)
const mine=()=>applications.filter(a=>role===0||a.own)
const person=s=>'<div class="person"><span class="avatar">'+s.name.split(' ').map(x=>x[0]).join('')+'</span><div><strong>'+s.name+'</strong><br><small>VS-'+(2601+s.id)+'</small></div></div>'
const head=(a,b='')=>'<div class="heading"><h2>'+a+'</h2>'+b+'</div>'
const card=(html,css='')=>'<section class="card '+css+'">'+html+'</section>'
const table=(labels,data)=>'<div class="scroller"><table><thead><tr>'+labels.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+data.map(c=>'<tr>'+c.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(!data.length?'<p class="empty">No matching records in this view.</p>':'')
function stat(label,value,why,icon,color=''){return card('<span class="square '+color+'">'+ic(icon)+'</span><small>'+label+'</small><b>'+value+'</b><em>'+why+'</em>','stat')}
const stats=html=>'<div class="grid stats">'+html+'</div>'
const present=(list,n=0)=>list.filter(s=>s.register[n]!=='Absent').length
const pct=(x,n)=>Math.round(100*x/(n||1))+'%'
function ring(label,n,total,first,second,format=String){
const percent=pct(n,total)
return '<div class="ring" style="background:conic-gradient(#0a806b 0 '+percent+',#f8c66a '+percent+' 100%)"><div><b>'+percent+'</b><small>'+label+'</small></div></div><div class="legend"><div><small><i></i>'+first+'</small><b>'+format(n)+'</b></div><div><small><i style="background:#f8c66a"></i>'+second+'</small><b>'+format(total-n)+'</b></div></div>'
}
function bars(list){
 const labels=span?['Jul','Aug','Sep','Oct','Nov','Dec']:['21 Dec','22 Dec','23 Dec','24 Dec','28 Dec','29 Dec']
 const nums=span?[89,94,86,91,97,92]:[88,94,81,96,86,Math.round(present(list)/list.length*100)]
 return '<div class="bararea">'+[0,25,50,75,100].map(v=>'<small style="bottom:'+v+'%">'+v+'%</small>').join('')+nums.map((v,i)=>'<div class="bar" style="height:'+v+'%"><b>'+v+'%</b><small>'+labels[i]+'</small></div>').join('')+'</div>'
}
function notices(short=false){
 const visible=notes.filter(n=>role===0||n[2]==='Whole school'||(role===1?n[2]==='6 A':rows().some(s=>s.cls===n[2])))
 return visible.slice(0,short?2:30).map(n=>'<div class="notice"><small>'+n[2]+'</small><h3>'+n[0]+'</h3>'+(short?'':'<p>'+n[1]+'</p>')+'</div>').join('')
}
const stage=['Awaiting verification','Consent needed','In review','Enrolled']
function intake(short=false){
return table(['Applicant','Class','Status',''],mine().slice(0,short?3:10).map(a=>[a.state<2?'Application '+(a.id+1):names[a.id],a.cls,pill(stage[a.state],a.state===3?'':a.state===2?'blue':'amber'),btn('View','app:'+a.id)]))
}
function gradeRing(r){
const vals=[6,7,8].map(k=>r.filter(x=>+x.cls[0]===k).length)
return '<div class="ring" style="background:conic-gradient(#0a806b 0 '+pct(vals[0],r.length)+',#90d5b8 0 '+pct(vals[0]+vals[1],r.length)+',#f8c66a 0)"><div><b>'+r.length+'</b><small>Students</small></div></div><div class="legend">'+vals.map((x,i)=>'<div><small><i style="background:'+['#0a806b','#90d5b8','#f8c66a'][i]+'"></i>Class '+(6+i)+'</small><b>'+x+'</b></div>').join('')+'</div>'
}
function overview(){
 const r=rows(),n=r.length,att=present(r),paid=r.filter(s=>s.paid).length,due=(n-paid)*6000,waiting=applications.filter(a=>a.state!==3).length
 if(role===5)return stats(stat('School',escapeText(brand.name),'Demo workspace','School')+stat('Roles','6','Preview profiles','Users','blue')+stat('Activity',log.length,'This browser session','Clock','amber'))+card(head('Recent activity')+historyList(),'space')
 if(role===2)return stats(stat('Invoiced',money(n*6000),n+' term invoices','FileText')+stat('Collected',money(paid*6000),paid+' settled','IndianRupee','blue')+stat('Outstanding',money(due),n-paid+' due','Wallet','amber')+stat('Collection rate',pct(paid,n),'Current term','ChartColumn'))+'<br>'+card(head('Open invoices',btn('View fees','go:Fees'))+fees(true))
 if(family())return stats(stat('Students',n,'Linked records','Users')+stat('Attendance',pct(att,n),'Daily • includes late','CalendarCheck','blue')+stat('Balance',money(due),'Term fees','Wallet','amber')+stat('Results',r.filter(s=>s.stage==='Published').length,'Published cards','BookMarked'))+'<div class="grid pair">'+card(head('My records')+studentTable(r))+card(head('Notice board')+notices())+'</div>'
 const office=role===0
 return stats(stat('Total students',n,office?'Across 6 sections':'Assigned class 6 A','GraduationCap')+stat('Attendance',pct(att,n),att+' of '+n+' attended today','CalendarCheck','blue')+(office?stat('Admissions',waiting,'Open applications','UserRoundPlus','amber')+stat('Class sections',classes.length,'Grades 6 to 8','School'):stat('Absent',n-att,'Daily register','Users','amber')+stat('To review',r.filter(s=>s.stage==='Submitted').length,'Submitted assessments','BookMarked')))+
 '<div class="grid pair">'+card(head('Attendance trend',select('span',['Last 6 days','Last 6 months'],span,'Graph period'))+bars(r))+card(head(office?'Enrollment by grade':'Daily attendance',btn(office?'Students':'Register',office?'go:Students':'go:Attendance'))+(office?gradeRing(r):ring('Attended',att,n,'Attended','Absent')))+'</div>'+
 '<div class="grid pair">'+card(head(office?'Admission queue':'My students',btn('View all',office?'go:Admissions':'go:Students'))+(office?intake(true):studentTable(r.slice(0,3))))+card(head('Notice board',btn('View all','go:Notices'))+notices(true))+'</div>'
}
function filters(search=false){return '<div class="filters">'+(search?'<input placeholder="Search by student name or ID" aria-label="Search students" id="search">':'')+(!family()&&role!==1?select('group',['All classes',...classes],classes.indexOf(group)+1,'Class'):'')+(page==='Attendance'?select('period',['Daily register','Period 1'],period,'Attendance register'):'')+'</div>'}
function studentTable(r){return table(['Student','Class',''],r.map(s=>[person(s),s.cls,btn('Profile','student:'+s.id)]))}
function attendance(){return filters()+table(['Student','Class','Attendance'],filtered().map(s=>[person(s),s.cls,role===1?['Present','Late','Absent'].map(v=>btn(v,'mark:'+s.id+':'+v,'seg '+((draft[s.id]||s.register[period])===v?'chosen':''))).join(''):pill(s.register[period],s.register[period]==='Absent'?'red':s.register[period]==='Late'?'amber':'')]))+(role===1?'<br>'+btn('Save register','save','primary','Check'):'')}
function fees(short=false){return table(['Invoice','Student','Amount','Status',''],filtered().filter(s=>!short||!s.paid).map(s=>['INV-'+(7001+s.id),person(s),money(6000),pill(s.paid?'Paid':'Due',s.paid?'':'amber'),s.paid?btn('Receipt','receipt:'+s.id):role===3?btn('Pay in demo','pay:'+s.id,'primary'):role===2?(s.id===0?btn('Parent preview','focus:'+s.id):'—'):'—']))}
function exams(){
return (role===1?'<div class="filters">'+select('duty',['Subject teacher','Independent reviewer'],+reviewer,'Assessment duty')+'</div>':'')+table(['Student','Class','Mathematics','Status',''],filtered().filter(s=>!family()||s.stage==='Published').map(s=>[person(s),s.cls,role===0?'—':s.score+' / 100',pill(s.stage,s.stage==='Published'?'':s.stage==='Draft'?'amber':'blue'),role===1&&s.stage==='Draft'&&!reviewer?btn('Enter marks','grade:'+s.id):role===1&&s.stage==='Submitted'&&reviewer?btn('Review','review:'+s.id):s.stage==='Published'&&role!==0?btn('Report card','card:'+s.id):'—']))}
function historyList(){return log.map((v,i)=>'<div class="listrow"><small>'+String(log.length-i).padStart(2,'0')+'</small><span>'+v+'</span></div>').join('')}
function report(){
if(role===5)return historyList()
const finance=role===2
return table(finance?['Class','Received','Outstanding']:['Class','Students','Attended','Absent','Attendance'],(role===1?['6 A']:classes).map(cls=>{const r=rows().filter(s=>s.cls===cls),n=r.length,att=present(r),paid=r.filter(s=>s.paid).length;return finance?[cls,money(paid*6000),money((n-paid)*6000)]:[cls,n,att,n-att,pct(att,n)]}))
}
function render(){
$('app').className='theme'+brand.tone;modal.className='theme'+brand.tone;document.title=brand.name+' · Vidya ERP demo'
const cur=access[role],title=page==='Overview'?(role===0?'School overview':roles[role]+' overview'):page
const toolbar=page==='Overview'?(role===0?btn('New admission','new','primary','Plus'):role===1?btn('Take attendance','go:Attendance','primary','CalendarCheck'):role===2?btn('View fees','go:Fees','primary','Wallet'):role===5?btn('Activity log','go:Activity log','primary','ClipboardList'):btn('My results','go:Exams','primary','BookMarked')):page==='Admissions'?btn('New admission','new','primary','Plus'):page==='Notices'&&role<2?btn('Post notice','notice','primary','Plus'):page==='Reports'?btn('Print report','print','primary','Printer'):''
const badge='<span class="demo">Interactive demo</span>'
$('app').innerHTML='<aside id="side"><div class="brand">'+ic('BookOpen')+'Vidya <small>ERP</small></div><div class="group">WORKSPACE</div>'+cur.map(v=>btn(v,'go:'+v,v===page?'active':'',nav[v])).join('')+'<div class="foot">'+btn('Customize school','brand','','School')+btn('Reset demo','reset','','RotateCcw')+'<small>Sample records only.<br>Records reset on refresh.</small></div></aside><div class="shell"><header><div class="school">'+btn('','menu','mobile','Menu')+''+identity()+'</div><div class="tools">'+badge+'<label><small>View as</small>'+select('role',roles,role,'Preview role')+'</label>'+(cur.includes('Notices')?btn('','go:Notices','','Bell'):'')+'<span class="avatar">'+['OA','TR','AC','PA','ST','SA'][role]+'</span></div></header><main><div class="printonly">'+identity()+'<p>Sample · '+title+'</p></div>'+(page==='Overview'?hero():'')+'<div class="mobilebadge">'+badge+'</div><div class="title"><div><h1>'+title+'</h1><small>Tuesday, 29 December 2026 · '+(role===1?'Class 6 A':family()?'Family preview':'Sample school data')+'</small></div>'+toolbar+'</div>'+
(page==='Overview'?overview():card(page==='Admissions'?intake():page==='Students'?filters(true)+'<div id="records">'+studentTable(filtered())+'</div>':page==='Attendance'?attendance():page==='Fees'?filters()+fees():page==='Exams'?exams():page==='Notices'?notices():report()))+'</main></div>'
document.querySelector('[data-action=menu]')?.setAttribute('aria-label','Menu')
document.querySelector('header [data-action="go:Notices"]')?.setAttribute('aria-label','Notices')
}
function popup(title,content){modal.innerHTML=head(title,btn('Close','close'))+content;modal.showModal()}
function toast(msg){$('toast').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',3300)}
function commit(msg){log.unshift(roles[role]+' · '+msg);modal.close();render();toast(msg)}
function go(v){if(!access[role].includes(v))return;page=v;group='All classes';draft={};modal.close();render();window.scrollTo(0,0)}
function changeRole(i){role=i;reviewer=false;go('Overview')}
document.addEventListener('input',e=>{if(e.target.id==='schoolName')previewBrand();if(e.target.id==='search')$('records').innerHTML=studentTable(filtered().filter(s=>(s.name+' VS-'+(2601+s.id)).toLowerCase().includes(e.target.value.toLowerCase())))})
document.addEventListener('change',e=>{const k=e.target.id,v=Number(e.target.value);if(k==='logoFile')return readLogo(e.target.files[0]);if(k==='tone'){editing.tone=v;return previewBrand()}if(k==='role')return changeRole(v);if(k==='span')span=v;else if(k==='group')group=e.target.selectedOptions[0].text;else if(k==='period'){period=v;draft={}}else if(k==='duty')reviewer=!!v;else return;render()})
document.addEventListener('click',e=>{
const button=e.target.closest('[data-action]')
if(!button){if(!e.target.closest('aside'))$('side').classList.remove('open');return}
const [op,v,arg]=button.dataset.action.split(':'),id=+v,s=students.find(r=>r.id===id),a=applications.find(r=>r.id===id)
if(op==='go')go(v)
if(op==='switch')changeRole(id)
if(op==='menu')$('side').classList.toggle('open')
if(op==='close')modal.close()
if(op==='brand')editor(brand)
if(op==='defaults')editor(defaults)
if(op==='removeLogo'){revision++;editing.logo='';$('logoFile').value='';$('issue').textContent='';$('applyBrand').disabled=false;previewBrand()}
if(op==='applyBrand')saveBrand()
if(op==='reset')popup('Reset demo?','<p>Restore all sample data and undo demo changes.</p>'+btn('Reset now','clear','primary'))
if(op==='clear'){reset();changeRole(0);toast('Demo reset')}
if(op==='print')window.print()
if(op==='new'){
 if(seq>=names.length)return toast('Reset the demo to try another application.')
 popup('New application','<p>Use a fictional family. No student information is collected before simulated guardian verification and consent.</p><label>Class requested'+select('request',classes,0,'Class')+'</label>'+btn('Start application','create','primary'))
}
if(op==='create'){applications.unshift({id:seq++,cls:classes[+$('request').value],own:true,state:0});page='Admissions';commit('Application started')}
if(op==='app'){
 const step=a.state,expected=step===1?3:0
 popup('Application '+(a.id+1),pill(stage[step])+'<p>Class '+a.cls+'</p><p>'+['Office staff check the adult’s identity and guardianship before any child details are added.','The sample guardian can agree to use fictional details for admission, school records and attendance.',names[id]+' · Sample documents reviewed. Approve to add this learner to the roster.',names[id]+' is on the class roster.'][step]+'</p>'+(step===3?btn('View learner','student:'+id,'primary'):role!==expected?btn('Continue as '+roles[expected],'as:'+expected+':'+id,'primary'):(step===1?'<label><input type="checkbox" id="consent"> I agree on behalf of this fictional family.</label>':'')+btn(['Simulate verification','Consent and submit','Approve admission'][step],'next:'+id,'primary')))
}
if(op==='as'){changeRole(id);go('Admissions');document.querySelector('[data-action="app:'+arg+'"]')?.click()}
if(op==='next'){if(a.state===1&&!$('consent').checked)return; a.own=true;a.state++;if(a.state===3)students.push(make(id,a.cls));commit('Application '+(id+1)+' · '+stage[a.state])}
if(op==='student')popup('Student record',person(s)+'<p>Class '+s.cls+' · Daily attendance '+s.register[0]+'</p>'+btn('View attendance','go:Attendance','primary','CalendarCheck'))
if(op==='mark'){draft[id]=arg;render();document.querySelector('[data-action="mark:'+id+':'+arg+'"]')?.focus({preventScroll:true})}
if(op==='save'){rows().forEach(s=>s.register[period]=draft[s.id]||s.register[period]);draft={};commit('Register saved for class 6 A')}
if(op==='focus'){role=3;page='Fees';group='All classes';if(id!==0&&!applications.some(a=>a.id===id&&a.own)){role=2;return toast('Switch to Parent for the linked student VS-2601.')}render()}
if(op==='pay')popup('Test checkout',person(s)+'<p>Term fees · ₹6,000</p><p>Simulation only. No money will be charged.</p>'+btn('Simulate payment','paid:'+id,'primary','Check'))
if(op==='paid'){s.paid=true;commit('Test payment recorded')}
if(op==='receipt')popup('Sample fee receipt',identity()+'<p>29 December 2026</p>'+person(s)+'<p>INV-'+(7001+id)+' · ₹6,000 · Paid in demo</p>'+btn('Print receipt','print','primary','Printer'))
if(op==='card')popup('Sample report card',identity()+'<p>Term 2 · '+s.cls+'</p>'+person(s)+'<p>Mathematics · '+s.score+' / 100</p>'+pill('Published')+'<p>'+btn('Print card','print','primary','Printer')+'</p>')
if(op==='grade')popup('Enter marks',person(s)+'<label>Mathematics · out of 100<input id="marks" type="number" min="0" max="100" required value="'+s.score+'"></label>'+btn('Submit for review','submit:'+s.id,'primary'))
if(op==='submit'){if(!$('marks').reportValidity())return;s.score=+$('marks').value;s.stage='Submitted';commit('Submitted for independent review')}
if(op==='review')popup('Review assessment',person(s)+'<p>Mathematics · '+s.score+' / 100</p><div class="actions">'+btn('Return to teacher','return:'+s.id,'secondary')+btn('Approve and publish','publish:'+s.id,'primary')+'</div>')
if(op==='return'||op==='publish'){s.stage=op==='return'?'Draft':'Published';commit('Assessment '+s.stage.toLowerCase())}
if(op==='notice')popup('Post a sample notice','<p>Audience · '+(role===1?'Class 6 A':'Whole school')+'</p><label>Notice template'+select('template',['Sports day on Friday','Library books due','Art workshop tomorrow'],0,'Notice template')+'</label>'+btn('Publish in demo','send','primary'))
if(op==='send'){notes.unshift([$('template').selectedOptions[0].text,'Please check with the class teacher for details.',role===1?'6 A':'Whole school']);commit('Notice published in demo')}
})
render()
