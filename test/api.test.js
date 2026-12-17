import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { sqliteStore,mongoStore } from '../src/store.js';

const secret='test-only-secret-not-for-real-use-1234567890';
const temp=mkdtempSync(join(tmpdir(),'taskflow-test-'));
const uri=process.env.TEST_MONGODB_URI;
const dbName='taskflow_test_'+Date.now();
const mongoUri=uri ? new URL(uri) : null;
if(mongoUri)mongoUri.pathname='/'+dbName;
let store, server, base, cookieA, cookieB, taskId;
async function start(){
  store=uri?await mongoStore(mongoUri.toString()):sqliteStore(join(temp,'test.sqlite'));
  server=createApp(store,{secret}).listen(0,'127.0.0.1');
  await once(server,'listening');
  base='http://127.0.0.1:'+server.address().port+'/api';
}
async function stop(){await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));await store.close();}
async function request(method,path,body,cookie,header=true){
  const headers={...(header?{'X-TaskFlow-Request':'1'}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})};
  const response=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
  return {status:response.status,body:response.status===204?null:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
}
test('TaskFlow API integration — '+(uri?'MongoDB':'SQLite'),async t=>{
  await start();
  try {
    await t.test('Health endpoint',async()=>assert.equal((await request('GET','/health')).body.database,uri?'mongodb':'sqlite'));
    await t.test('Register accounts without exposing password hashes',async()=>{
      for(const email of ['alice@example.test','bob@example.test']){
        const r=await request('POST','/auth/register',{name:'Demo User',email,password:'test-password-123'});
        assert.equal(r.status,201);assert.equal(r.body.passwordHash,undefined);
      }
    });
    await t.test('Duplicate email returns 409',async()=>assert.equal((await request('POST','/auth/register',{name:'Demo User',email:'ALICE@example.test',password:'test-password-123'})).status,409));
    await t.test('Invalid registration returns 400',async()=>assert.equal((await request('POST','/auth/register',{name:'',email:'bad',password:'short'})).status,400));
    await t.test('Incorrect password returns 401',async()=>assert.equal((await request('POST','/auth/login',{email:'alice@example.test',password:'wrong-password'})).status,401));
    await t.test('Log in and issue session cookies',async()=>{
      const a=await request('POST','/auth/login',{email:'alice@example.test',password:'test-password-123'});
      const b=await request('POST','/auth/login',{email:'bob@example.test',password:'test-password-123'});
      assert.equal(a.status,200);assert.equal(b.status,200);assert.ok(a.cookie);assert.ok(b.cookie);cookieA=a.cookie;cookieB=b.cookie;
    });
    await t.test('Unauthorized task request returns 401',async()=>assert.equal((await request('GET','/tasks')).status,401));
    await t.test('Reject mutation without CSRF header',async()=>assert.equal((await request('POST','/tasks',{title:'Blocked'},cookieA,false)).status,403));
    await t.test('Create task and persist 201',async()=>{
      const r=await request('POST','/tasks',{title:'Build API',priority:'high',dueDate:'2026-12-31'},cookieA);
      assert.equal(r.status,201);assert.equal(r.body.status,'pending');taskId=r.body._id;
    });
    await t.test('Reject missing title, invalid enum, date, and userId injection',async()=>{
      for (const body of [{},{title:'x',status:'wrong'},{title:'x',dueDate:'2026-02-30'},{title:'x',userId:'spoof'}]) assert.equal((await request('POST','/tasks',body,cookieA)).status,400);
    });
    await t.test('Read and filter owned tasks',async()=>{
      assert.equal((await request('GET','/tasks/'+taskId,undefined,cookieA)).body.title,'Build API');
      assert.equal((await request('GET','/tasks?priority=high',undefined,cookieA)).body.length,1);
      assert.equal((await request('GET','/tasks?priority=low',undefined,cookieA)).body.length,0);
    });
    await t.test('Block cross-account reads, updates, and deletes',async()=>{
      assert.equal((await request('GET','/tasks',undefined,cookieB)).body.length,0);
      assert.equal((await request('GET','/tasks/'+taskId,undefined,cookieB)).status,404);
      assert.equal((await request('PATCH','/tasks/'+taskId,{title:'Hijacked'},cookieB)).status,404);
      assert.equal((await request('DELETE','/tasks/'+taskId,undefined,cookieB)).status,404);
    });
    await t.test('Update task status',async()=>{
      const r=await request('PATCH','/tasks/'+taskId,{status:'completed'},cookieA);
      assert.equal(r.status,200);assert.equal(r.body.status,'completed');
    });
    await t.test('Task survives backend and database connection restart',async()=>{
      await stop();await start();
      const r=await request('GET','/tasks/'+taskId,undefined,cookieA);
      assert.equal(r.status,200);assert.equal(r.body.status,'completed');
    });
    await t.test('Delete task and verify 404',async()=>{
      assert.equal((await request('DELETE','/tasks/'+taskId,undefined,cookieA)).status,204);
      assert.equal((await request('GET','/tasks/'+taskId,undefined,cookieA)).status,404);
    });
    await t.test('Logout clears session cookie',async()=>{
      const r=await request('POST','/auth/logout',undefined,cookieA);
      assert.equal(r.status,204);assert.equal(r.cookie,'taskflow_session=');
      assert.equal((await request('GET','/tasks',undefined,r.cookie)).status,401);
    });
  } finally {
    await stop();
    if(uri){const {default:mongoose}=await import('mongoose');const c=await mongoose.createConnection(mongoUri.toString()).asPromise();await c.dropDatabase();await c.close();}
    rmSync(temp,{recursive:true,force:true});
  }
});
