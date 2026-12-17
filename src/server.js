import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import { openStore } from './store.js';
import { createApp } from './app.js';
const secret=process.env.JWT_SECRET;
if(!secret||secret==='REPLACE_WITH_YOUR_OWN_RANDOM_SECRET'||Buffer.byteLength(secret)<32)throw new Error('Set JWT_SECRET (at least 32 bytes) in .env');
const store=await openStore();
const port=Number(process.env.PORT||3000);
const app=createApp(store,{secret,secure:process.env.NODE_ENV==='production',staticDir:existsSync(resolve('dist/index.html'))?resolve('dist'):null});
const server=app.listen(port,process.env.HOST||'127.0.0.1',()=>console.log('TaskFlow API: http://'+(process.env.HOST||'127.0.0.1')+':'+port+' ('+store.kind+')'));
let closing=false;
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{
  if(closing)return;closing=true;
  server.close(async()=>{await store.close();process.exit(0);});
});
