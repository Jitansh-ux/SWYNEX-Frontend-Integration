import express from 'express';
import {join} from 'node:path';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { HttpError, credentials, taskInput, taskFilters, id } from './validation.js';

export function createApp(store, {secret, secure=false, staticDir=null} = {}) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret)<32) throw new Error('JWT_SECRET must be at least 32 bytes');
  const app=express();
  app.disable('x-powered-by');
  app.use((req,res,next)=>{
    res.set('Cache-Control','no-store');
    res.set('X-Content-Type-Options','nosniff');
    next();
  });
  app.use(express.json({limit:'32kb'}));
  app.use(cookieParser());
  // Same-origin JSON API: a custom header is required for all mutation requests.
  // Cross-origin forms cannot set this header, and this API grants no CORS permission.
  app.use('/api',(req,res,next)=>{
    if(!['GET','HEAD','OPTIONS'].includes(req.method) && req.get('X-TaskFlow-Request')!=='1')
      return next(new HttpError(403,'X-TaskFlow-Request: 1 is required'));
    if(['POST','PATCH'].includes(req.method) && req.path!=='/auth/logout' && !req.is('application/json'))
      return next(new HttpError(415,'Content-Type must be application/json'));
    next();
  });
  const cookie={httpOnly:true,secure,sameSite:'strict',path:'/api'};
  const session=(res,user)=>res.cookie('taskflow_session',jwt.sign({sub:String(user._id)},secret,{expiresIn:'1h',algorithm:'HS256',issuer:'taskflow',audience:'taskflow-web'}),{...cookie,maxAge:3600000});
  const safeUser=u=>({_id:u._id,name:u.name,email:u.email,createdAt:u.createdAt});
  const auth=(req,res,next)=>{
    try {
      const payload=jwt.verify(req.cookies.taskflow_session,secret,{algorithms:['HS256'],issuer:'taskflow',audience:'taskflow-web'});
      if(typeof payload.sub!=='string'||!/^[a-f0-9]{24}$/.test(payload.sub)) throw new Error('invalid subject');
      req.userId=payload.sub; next();
    } catch {next(new HttpError(401,'Authentication required'));}
  };
  const limiter=rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:'draft-7',legacyHeaders:false,handler:(req,res)=>res.status(429).json({error:'Too many authentication requests'})});
  app.get('/api/health',(req,res)=>res.json({status:'ok',database:store.kind}));
  app.post('/api/auth/register',limiter,async(req,res)=>{
    const {name,email,password}=credentials(req.body,true);
    if(await store.findUser(email))throw new HttpError(409,'Email already registered');
    const user=await store.createUser({name,email,passwordHash:await bcrypt.hash(password,12)});
    res.status(201).json(safeUser(user));
  });
  app.post('/api/auth/login',limiter,async(req,res)=>{
    const {email,password}=credentials(req.body);
    const user=await store.findUser(email);
    if(!user||!await bcrypt.compare(password,user.passwordHash))throw new HttpError(401,'Invalid email or password');
    session(res,user);res.json(safeUser(user));
  });
  app.get('/api/auth/me',auth,async(req,res)=>{
    const user=await store.findUserById(req.userId);
    if(!user)throw new HttpError(401,'Authentication required');
    res.json(safeUser(user));
  });
  app.post('/api/auth/logout',(req,res)=>res.clearCookie('taskflow_session',cookie).status(204).end());
  app.use('/api/tasks',auth);
  app.get('/api/tasks',async(req,res)=>res.json(await store.listTasks(req.userId,taskFilters(req.query))));
  app.post('/api/tasks',async(req,res)=>res.status(201).json(await store.createTask(req.userId,taskInput(req.body))));
  app.get('/api/tasks/:id',async(req,res)=>{
    const task=await store.getTask(req.userId,id(req.params.id));
    if(!task)throw new HttpError(404,'Task not found');
    res.json(task);
  });
  app.patch('/api/tasks/:id',async(req,res)=>{
    const task=await store.updateTask(req.userId,id(req.params.id),taskInput(req.body,true));
    if(!task)throw new HttpError(404,'Task not found');
    res.json(task);
  });
  app.delete('/api/tasks/:id',async(req,res)=>{
    if(!await store.deleteTask(req.userId,id(req.params.id)))throw new HttpError(404,'Task not found');
    res.status(204).end();
  });
  if(staticDir){
    app.use(express.static(staticDir));
    app.get('/',(req,res)=>res.sendFile(join(staticDir,'index.html')));
  }
  app.use((req,res)=>res.status(404).json({error:'Route not found'}));
  app.use((err,req,res,next)=>{
    if(err.code===11000 || (err.code==='ERR_SQLITE_ERROR' && /UNIQUE constraint failed: users.email/.test(err.message)))
      return res.status(409).json({error:'Email already registered'});
    if(err.type==='entity.parse.failed')return res.status(400).json({error:'Invalid JSON'});
    if(err.type==='entity.too.large')return res.status(413).json({error:'Request body too large'});
    if(err instanceof HttpError)return res.status(err.status).json({error:err.message});
    console.error('Unexpected request error:',err.name);
    res.status(500).json({error:'Internal server error'});
  });
  return app;
}
