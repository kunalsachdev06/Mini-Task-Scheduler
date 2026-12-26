import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import {getAuth,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import config from './firebase-web.js';
const auth = getAuth(initializeApp(config));
let user, version, key, queue = Promise.resolve();
const serialize = job => {
  const result = queue.then(job);
  queue = result.catch(()=>{});
  return result;
};
const escape = text => {
  const el = document.createElement('span');
  el.textContent = text;
  return el.innerHTML;
};
function normalize(t) {
  return {...t, command:t.title, mood:'focused', completed_at:t.completedAt,
    status:t.completed?'completed':'pending',time:new Date(t.due_at).toTimeString().slice(0,5)};
}
async function request(body) {
  if (auth.currentUser?.uid !== user.uid) throw Error('Session changed');
  const token = await user.getIdToken();
  const res = await fetch('/api/tasks',{method:body?'PUT':'GET',cache:'no-store',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body && JSON.stringify(body)});
  if (!res.ok) throw Error(res.status===409?'Tasks changed on another device. Refresh before editing.':'Could not sync tasks ('+res.status+').');
  return res.json();
}
function accept(data) {
  version = data.version;
  const tasks = data.tasks.map(normalize);
  localStorage.setItem(key, JSON.stringify({version,tasks}));
  return tasks;
}
async function sync(body) {
  const saved = JSON.parse(localStorage.getItem(key) || 'null');
  try {
    if (saved?.pending && !body) {
      try { return accept(await request(saved)); } catch(e) {
        if (!e.message.includes('another device')) throw e;
        localStorage.setItem(key+':conflict',JSON.stringify(saved));
        window.dashboard?.showNotification('Offline edits conflict with newer tasks. A copy was saved on this device.','warning');
      }
    }
    return accept(await request(body));
  } catch(error) {
    if (!(error instanceof TypeError) && navigator.onLine) throw error;
    if (!body && !saved) throw error;
    const local = body || saved;
    version = local.version;
    if (body) localStorage.setItem(key,JSON.stringify({...body,pending:true}));
    window.dashboard?.showNotification('Offline · changes saved on this device','warning');
    return local.tasks.map(normalize);
  }
}
window.planner = {
  escape, load:()=>serialize(()=>sync()),
  save:tasks=>{
    const copy=structuredClone(tasks);
    return serialize(()=>sync({version,tasks:copy}));
  }
};
onAuthStateChanged(auth,current=>{
  if(!current || (user && current.uid!==user.uid)) {
    localStorage.removeItem('authToken');
    location.replace('login.html');
    return;
  }
  if(user) return;
  user=current;
  key='scheduler:'+user.uid;
  planner.name=user.displayName || user.email?.split('@')[0] || 'User';
  document.getElementById('signOut').onclick=async()=>{
    if(JSON.parse(localStorage.getItem(key)||'null')?.pending && !confirm('Discard unsynced offline changes and sign out?')) return;
    localStorage.removeItem(key);
    await signOut(auth);
  };
  window.startPlanner();
});
