import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import mongoose from 'mongoose';
import { statuses, priorities } from './validation.js';

const newId = () => randomBytes(12).toString('hex');
const now = () => new Date().toISOString();

export function sqliteStore(path) {
  if (path !== ':memory:') mkdirSync(dirname(path),{recursive:true});
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users (
      _id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
      passwordHash TEXT NOT NULL, createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tasks (
      _id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(_id),
      title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
      description TEXT NOT NULL CHECK(length(description)<=2000),
      status TEXT NOT NULL CHECK(status IN ('pending','in-progress','completed')),
      priority TEXT NOT NULL CHECK(priority IN ('low','medium','high')),
      dueDate TEXT, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS task_owner_status ON tasks(userId,status);
  `);
  return {
    kind:'sqlite',
    async close(){db.close();},
    async findUser(email){return db.prepare('SELECT * FROM users WHERE email=?').get(email);},
    async findUserById(id){return db.prepare('SELECT * FROM users WHERE _id=?').get(id);},
    async createUser(data){
      const row={_id:newId(),...data,createdAt:now()};
      db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(row._id,row.name,row.email,row.passwordHash,row.createdAt);
      return row;
    },
    async listTasks(userId, filters){
      let sql='SELECT * FROM tasks WHERE userId=?'; const args=[userId];
      if(filters.status){sql+=' AND status=?';args.push(filters.status);}
      if(filters.priority){sql+=' AND priority=?';args.push(filters.priority);}
      return db.prepare(sql+' ORDER BY createdAt DESC, _id DESC').all(...args);
    },
    async getTask(userId,id){return db.prepare('SELECT * FROM tasks WHERE userId=? AND _id=?').get(userId,id);},
    async createTask(userId,data){
      const time=now(); const row={_id:newId(),userId,...data,createdAt:time,updatedAt:time};
      db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?)').run(row._id,row.userId,row.title,row.description,row.status,row.priority,row.dueDate,row.createdAt,row.updatedAt);
      return row;
    },
    async updateTask(userId,id,data){
      const allowed=['title','description','status','priority','dueDate'];
      const fields=allowed.filter(k=>Object.hasOwn(data,k));
      const set=[...fields.map(k=>k+'=?'),'updatedAt=?'].join(',');
      return db.prepare('UPDATE tasks SET '+set+' WHERE userId=? AND _id=? RETURNING *').get(...fields.map(k=>data[k]),now(),userId,id);
    },
    async deleteTask(userId,id){return Boolean(db.prepare('DELETE FROM tasks WHERE userId=? AND _id=?').run(userId,id).changes);}
  };
}

export async function mongoStore(uri) {
  if (!uri) throw new Error('MONGODB_URI is required for the MongoDB adapter');
  const conn = await mongoose.createConnection(uri,{serverSelectionTimeoutMS:5000}).asPromise();
  const User = conn.model('User',new mongoose.Schema({
    name:{type:String,required:true,maxlength:80},email:{type:String,required:true,unique:true},
    passwordHash:{type:String,required:true}
  },{timestamps:{createdAt:true,updatedAt:false},versionKey:false}));
  const schema = new mongoose.Schema({
    userId:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},
    title:{type:String,required:true,maxlength:120},description:{type:String,default:'',maxlength:2000},
    status:{type:String,enum:statuses,default:'pending'},priority:{type:String,enum:priorities,default:'medium'},
    dueDate:{type:Date,default:null}
  },{timestamps:true,versionKey:false});
  schema.index({userId:1,status:1});
  const Task=conn.model('Task',schema);
  try { await Promise.all([User.init(),Task.init()]); } catch(e) { await conn.close(); throw e; }
  return {
    kind:'mongodb',
    close:()=>conn.close(),
    findUser:email=>User.findOne({email}).lean(),
    findUserById:_id=>User.findById(_id).lean(),
    createUser:async data=>(await User.create(data)).toObject(),
    listTasks:(userId,filters)=>Task.find({userId,...filters}).sort({createdAt:-1,_id:-1}).lean(),
    getTask:(userId,_id)=>Task.findOne({userId,_id}).lean(),
    createTask:async(userId,data)=>(await Task.create({userId,...data})).toObject(),
    updateTask:(userId,_id,data)=>Task.findOneAndUpdate({userId,_id},{$set:data},{new:true,runValidators:true}).lean(),
    deleteTask:async(userId,_id)=>(await Task.deleteOne({userId,_id})).deletedCount===1
  };
}

export async function openStore(env=process.env) {
  const kind=env.DB_DRIVER || 'sqlite';
  if(kind==='sqlite')return sqliteStore(env.SQLITE_PATH || './data/taskflow.sqlite');
  if(kind==='mongodb')return mongoStore(env.MONGODB_URI);
  throw new Error('DB_DRIVER must be sqlite or mongodb');
}
