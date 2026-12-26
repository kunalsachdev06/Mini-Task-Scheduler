import { getStore } from '@netlify/blobs';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const project = 'mini-task-scheduler';
const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
const reply = (status, body) => Response.json(body, {status, headers: {'cache-control':'private, no-store'}});
const validTask = t => t && Number.isSafeInteger(t.id) && t.id > 0 &&
  typeof t.title === 'string' && t.title.trim() && t.title.length <= 500 &&
  typeof t.description === 'string' && t.description.length <= 5000 &&
  ['work','personal','study','health','other'].includes(t.category) &&
  ['high','medium','low'].includes(t.priority) && typeof t.completed === 'boolean' &&
  Number.isFinite(new Date(t.due_at).getTime()) && Number.isSafeInteger(t.due_at) &&
  (!t.completed || Number.isSafeInteger(t.completedAt));

export default async function handler(req) {
  if (new URL(req.url).pathname === '/api/health') return reply(200,{status:'ok'});
  let uid;
  try {
    const bearer = /^Bearer (\S+)$/.exec(req.headers.get('authorization') || '');
    if (!bearer) return reply(401,{error:'Sign in required'});
    const {payload} = await jwtVerify(bearer[1],keys,{
      algorithms:['RS256'], issuer:'https://securetoken.google.com/'+project,
      audience:project, requiredClaims:['exp','iat','auth_time','sub']
    });
    const now = Date.now()/1000;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128 ||
        !Number.isFinite(payload.iat) || !Number.isFinite(payload.auth_time) ||
        payload.iat > now || payload.auth_time > now) throw Error();
    uid = Buffer.from(payload.sub).toString('base64url');
  } catch { return reply(401,{error:'Invalid session'}); }

  const store = getStore({name:'scheduler-v1', consistency:'strong'});
  if (req.method === 'GET') {
    const record = await store.getWithMetadata(uid,{type:'json'});
    if (record && !record.etag) {
      // The local Blobs server only provides ETags via list.
      const listed = await store.list({prefix:uid});
      const version = listed.blobs.find(b=>b.key===uid)?.etag;
      if (!version) return reply(503,{error:'Missing task version'});
      return reply(200,{version,tasks:await store.get(uid,{type:'json'})});
    }
    return reply(200,{version:record?.etag ?? null,tasks:record?.data ?? []});
  }
  if (req.method !== 'PUT') return reply(405,{error:'Method not allowed'});
  const raw = await req.text();
  if (raw.length > 2000000) return reply(413,{error:'Task list too large'});
  let data;
  try { data = JSON.parse(raw); } catch { return reply(400,{error:'Invalid JSON'}); }
  const {tasks, version} = data || {};
  if (!Array.isArray(tasks) || !tasks.every(validTask) ||
      new Set(tasks.map(t=>t.id)).size !== tasks.length ||
      !(version === null || (typeof version === 'string' && version.length > 0))) {
    return reply(400,{error:'Invalid tasks'});
  }
  const clean = tasks.map(({id,title,description,category,priority,completed,due_at,completedAt}) =>
    ({id,title,description,category,priority,completed,due_at,completedAt:completed ? completedAt : null}));
  const written = await store.setJSON(uid,clean,version === null ? {onlyIfNew:true} : {onlyIfMatch:version});
  return written.modified ? reply(200,{version:written.etag,tasks:clean}) : reply(409,{error:'Reload before saving'});
}
export const config = {path:['/api/tasks','/api/health']};
