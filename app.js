'use strict'
const $=id=>document.getElementById(id),form=$('form'),editor=$('editor')
const key='mini-scheduler:v1',day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
const today=()=>day(new Date()), due=t=>new Date(t.date+'T'+t.time)
const priority={High:5,Medium:3,Low:1}
let tasks=[],view='All',editing=null,timer,shown=[],lastDay=today()
function toast(msg,undo){
 clearTimeout(timer)
 const el=$('toast');el.hidden=false;el.textContent=msg
 if(undo)el.append(button('Undo',()=>{undo();el.hidden=true}))
 timer=setTimeout(()=>el.hidden=true,6500)
}
function node(tag,text,cls=''){
 const el=document.createElement(tag);el.textContent=text;el.className=cls;return el
}
function button(label,action,cls=''){
 const el=node('button',label,cls);el.onclick=action;return el
}
function read(){
 try{tasks=JSON.parse(localStorage.getItem(key)||'[]')}
 catch{toast('Storage unavailable. Changes will stay in this tab.')}
}
function save(){
 try{localStorage.setItem(key,JSON.stringify(tasks))}
 catch{toast('Storage full or unavailable. Changes only in this tab.')}
 render()
}
function openEditor(task){
 form.reset();editing=task?.id
 const next=new Date(Date.now()+3600000)
 const data=task||{date:day(next),time:next.toTimeString().slice(0,5)}
 for(const name of Object.keys(data)){
  const field=form.elements.namedItem(name)
  if(field)field.value=data[name]
 }
 $('heading').textContent=task?'Edit task':'New task'
 $('remove').hidden=!task
 editor.showModal()
}
$('add').onclick=()=>openEditor()
$('close').onclick=()=>editor.close()
form.onsubmit=e=>{
 e.preventDefault()
 const data=Object.fromEntries(new FormData(form))
 data.title=data.title.trim()
 if(!data.title||!Number.isFinite(+due(data)))return
 const task=tasks.find(t=>t.id===editing)
 if(task)Object.assign(task,data,{notified:false,modified:true})
 else tasks.push({...data,id:crypto.randomUUID(),created:Date.now(),status:'Pending'})
 editor.close();view='All';$('search').value='';save()
}
function remove(items){
 const old=tasks.slice()
 tasks=tasks.filter(t=>!items.includes(t));save()
 toast(items.length===1?'Task removed':'History cleared',()=>{
  for(const t of items)if(!tasks.some(x=>x.id===t.id))tasks.splice(old.indexOf(t),0,t)
  save()
 })
}
$('remove').onclick=()=>{
 const task=tasks.find(t=>t.id===editing)
 editor.close();if(task)remove([task])
}
function advance(t){
 const d=due(t)
 if(t.repeat==='Monthly'){
  const n=d.getDate()
  d.setDate(1);d.setMonth(d.getMonth()+1)
  d.setDate(Math.min(n,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))
 }else d.setDate(d.getDate()+(t.repeat==='Daily'?1:7))
 return day(d)
}
function toggle(t){
 if(t.done){
  tasks=tasks.filter(x=>x.id!==t.spawn||x.done||x.modified)
  delete t.spawn;delete t.done;t.status='Pending';view='All'
 }else{
  t.done=Date.now();t.status='Completed'
  if(t.repeat!=='Once'){
   t.spawn=crypto.randomUUID()
   const next={...t,id:t.spawn,status:'Pending',date:advance(t),created:t.done,notified:false}
   delete next.done;delete next.spawn;delete next.modified
   tasks.push(next)
  }
 }
 save()
}
function points(t){
 const delay=t.done-due(t)
 return Math.max(1,10+priority[t.priority]+(delay<=0?10:-Math.floor(delay/3600000)))
}
function metrics(all,now){
 const total=all.reduce((n,t)=>n+Number(t.difficulty),0)
 const finished=all.filter(t=>t.done)
 const complete=finished.reduce((n,t)=>n+Number(t.difficulty),0)
 const active=all.filter(t=>!t.done)
 const pressure=active.reduce((n,t)=>n+1-Math.max(0,Math.min(1,(due(t)-now)/604800000)),0)
 return {score:total?10*complete/total:0,pressure:active.length?100*pressure/active.length:0,points:finished.reduce((n,t)=>n+points(t),0)}
}
function stats(){
 const now=new Date(),date=day(now),daily=tasks.filter(t=>t.date===date)
 const n=daily.length,d=daily.filter(t=>t.done).length,pct=n?Math.round(100*d/n):0
 $('date').textContent=now.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'}).toUpperCase()
 const overdue=tasks.filter(t=>!t.done&&due(t)<now).length
 $('intro').textContent=(n-d? (n-d)+' remaining today':'Nothing left due today')+(overdue?' · '+overdue+' overdue':'.')
 $('percent').textContent=pct+'%';$('count').textContent=d+' of '+n
 $('ring').style.background='conic-gradient(var(--accent) '+pct+'%,var(--line) 0)'
 const hours=Array(24).fill(0)
 daily.forEach(t=>hours[due(t).getHours()]++)
 $('heat').replaceChildren(...hours.map((v,i)=>{
  const bar=node('i','');bar.title=i+':00 · '+v+' due'
  bar.style.height=5+v/Math.max(...hours,1)*43+'px'
  if(v)bar.style.background='var(--accent)'
  return bar
 }))
 const m=metrics(tasks,now)
 $('stats').replaceChildren(...[['Productivity',m.score.toFixed(1)+' / 10'],['Deadline pressure',Math.round(m.pressure)+'%'],['Points earned',m.points],['Completed',tasks.filter(t=>t.done).length]].map(([k,v])=>{
  const r=node('div',k,'row');r.append(node('b',v));return r
 }))
}
function changeView(v){view=v;$('search').value='';render()}
function render(){
 stats()
 const past=view==='History',q=$('search').value.trim().toLowerCase(),sort=$('sort').value
 const after=new Date();after.setHours(0,0,0,0);after.setDate(after.getDate()+1-Number($('period').value))
 for(const b of $('tabs').children)b.setAttribute('aria-pressed',b.dataset.view===view)
 $('period').hidden=$('past').hidden=!past;$('sort').hidden=past
 shown=tasks.filter(t=>(past? t.done&&($('period').value==='0'||t.done>=after):!t.done&&(view==='All'||(view==='Today'?t.date===today():t.date>today())))&&[t.title,t.notes,t.category,t.priority,t.mood,t.status].join(' ').toLowerCase().includes(q))
 if(past)shown.sort((a,b)=>b.done-a.done)
 else if(sort!=='Manual')shown.sort((a,b)=>(sort==='Priority'&&priority[b.priority]-priority[a.priority])||due(a)-due(b))
 const list=$('list');list.replaceChildren()
 if(!shown.length){
  const empty=node('div','','empty'),img=new Image();img.src='./icon.svg';img.alt=''
  empty.append(img,node('h2',q?'No matches':past?'No completed tasks':tasks.length?'All clear':'A clean slate'),node('p',q?'Try a different title, priority or category.':past?'Finished tasks will appear here.':'Give your next task a time and a priority.'))
  if(!past&&!q)empty.append(button('Add a task →',()=>openEditor()))
  list.append(empty)
 }
 for(const [i,t] of shown.entries()){
  const row=node('article','','task'),info=node('div','')
  const check=button(past?'✓':'',()=>toggle(t),past?'check done':'check')
  check.setAttribute('aria-label',(past?'Reopen ':'Complete ')+t.title)
  info.append(node('strong',t.title))
  if(t.notes)info.append(node('p',t.notes))
  const late=!past&&due(t)<Date.now()
  info.append(node('p',(late?'Overdue · ':'')+(t.date===today()?'Today':t.date)+' · '+t.time+' · '+t.priority+' · '+t.category+(t.repeat==='Once'?'':' · '+t.repeat),late?'late':''))
  if(past)info.append(node('p','Finished '+new Date(t.done).toLocaleString()+' · '+points(t)+' pts'))
  row.append(check,info)
  if(past)row.append(button('Remove',()=>remove([t])))
  else{
   if(sort==='Manual'){
    const swap=j=>{let a=tasks.indexOf(t),b=tasks.indexOf(shown[j]);[tasks[a],tasks[b]]=[tasks[b],tasks[a]];save()}
    if(i)row.append(button('↑',()=>swap(i-1)))
    if(i+1<shown.length)row.append(button('↓',()=>swap(i+1)))
   }
   row.append(button(t.status,()=>{t.status=t.status==='Pending'?'In progress':'Pending';t.modified=true;save()}),button('Edit',()=>openEditor(t)))
  }
  list.append(row)
 }
 $('clear').disabled=$('export').disabled=!shown.length
}
$('tabs').onclick=e=>{if(e.target.dataset.view)changeView(e.target.dataset.view)}
$('search').oninput=$('sort').onchange=$('period').onchange=render
$('clear').onclick=()=>{if(confirm('Remove the displayed completed tasks?'))remove(shown)}
$('export').onclick=()=>{
 const escape=v=>'"'+String(v).replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"'
 const fields=['title','notes','category','date','time','priority','difficulty','mood','repeat','completed','points']
 const rows=shown.map(t=>fields.map(k=>escape(k==='completed'?new Date(t.done).toISOString():k==='points'?points(t):t[k])).join(','))
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([[fields.join(','),...rows].join('\r\n')],{type:'text/csv'}));a.download='history.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function tick(){
 const now=Date.now()
 if(today()!==lastDay){lastDay=today();render()}
 let changed=false
 for(const t of tasks){
  const elapsed=now-due(t)+Number(t.remind)*60000
  if(t.done||t.notified||t.remind==='-1'||elapsed<0||elapsed>60000)continue
  t.notified=true;changed=true;toast('Reminder · '+t.title)
  if('Notification' in window&&Notification.permission==='granted'){
   try{new Notification(t.title,{body:'Due '+t.time,tag:t.id})}catch{navigator.serviceWorker?.getRegistration().then(r=>r?.showNotification(t.title,{body:'Due '+t.time,tag:t.id}))}
  }
 }
 if(changed)save()
}
$('alerts').onclick=async()=>{
 const ok='Notification' in window&&await Notification.requestPermission()==='granted'
 toast(ok?'Desktop alerts enabled while this page is open':'In-app reminders only. Keep this page open.')
}
$('theme').onclick=()=>{const dark=document.body.classList.toggle('dark');try{localStorage.setItem(key+'-dark',String(dark))}catch{}}
try{document.body.classList.toggle('dark',localStorage.getItem(key+'-dark')==='true')}catch{}
addEventListener('storage',e=>{if(e.key===key){read();render()}})
read();render();tick();setInterval(tick,10000);setInterval(stats,60000)
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('Offline cache unavailable'))
