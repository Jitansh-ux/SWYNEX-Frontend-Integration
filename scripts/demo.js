import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { sqliteStore } from '../src/store.js';
import { createApp } from '../src/app.js';

const dir=mkdtempSync(join(tmpdir(),'taskflow-demo-'));
const store=sqliteStore(join(dir,'demo.sqlite'));
const server=createApp(store,{secret:randomBytes(48).toString('hex')}).listen(0,'127.0.0.1');
await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port+'/api';
let cookie;
async function call(method,path,body,expected){
  const r=await fetch(base+path,{method,headers:{'X-TaskFlow-Request':'1','Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  const result=r.status===204?null:await r.json();
  const setCookie=r.headers.get('set-cookie');if(setCookie)cookie=setCookie.split(';')[0];
  console.log(method+' /api'+path+' -> '+r.status);
  if(r.status!==expected)throw new Error('Unexpected status '+r.status);
  if(result!==null)console.log(JSON.stringify(result,null,2));
  return result;
}
try {
  await call('GET','/health',undefined,200);
  await call('POST','/auth/register',{name:'Demo User',email:'demo@example.test',password:'demo-password-2026'},201);
  await call('POST','/auth/login',{email:'demo@example.test',password:'demo-password-2026'},200);
  await call('POST','/tasks',{},400);
  const task=await call('POST','/tasks',{title:'Build TaskFlow API',priority:'high',dueDate:'2026-12-31'},201);
  await call('GET','/tasks?priority=high',undefined,200);
  await call('PATCH','/tasks/'+task._id,{status:'completed'},200);
  await call('DELETE','/tasks/'+task._id,undefined,204);
  await call('GET','/tasks/'+task._id,undefined,404);
  await call('POST','/auth/logout',undefined,204);
} finally {
  await new Promise(resolve=>server.close(resolve));await store.close();rmSync(dir,{recursive:true,force:true});
}
