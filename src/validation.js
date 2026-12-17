export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = message => { throw new HttpError(400, message); };
const object = value => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) bad('A JSON object is required');
};
function keys(value, allowed) {
  object(value);
  for (const key of Object.keys(value)) if (!allowed.includes(key)) bad('Unknown field: ' + key);
}
function string(value, name, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) bad(name + ' must contain ' + min + '–' + max + ' characters');
  return value.trim();
}
export function credentials(body, register = false) {
  keys(body, register ? ['name','email','password'] : ['email','password']);
  const email = string(body.email, 'email', 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) bad('Invalid email');
  const password = body.password;
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) bad('Password must be at least 8 characters and at most 72 UTF-8 bytes');
  return { email, password, ...(register ? {name:string(body.name,'name',1,80)} : {}) };
}
export const statuses = ['pending','in-progress','completed'];
export const priorities = ['low','medium','high'];
function enumeration(value, name, choices) {
  if (!choices.includes(value)) bad(name + ' must be one of: ' + choices.join(', '));
  return value;
}
export function taskInput(body, partial = false) {
  keys(body,['title','description','status','priority','dueDate']);
  if (partial && !Object.keys(body).length) bad('Provide at least one field to update');
  const out = partial ? {} : {description:'', status:'pending',priority:'medium',dueDate:null};
  if (!partial || 'title' in body) out.title = string(body.title,'title',1,120);
  if ('description' in body) out.description = string(body.description,'description',0,2000);
  if ('status' in body) out.status = enumeration(body.status,'status',statuses);
  if ('priority' in body) out.priority = enumeration(body.priority,'priority',priorities);
  if ('dueDate' in body) {
    const d = body.dueDate;
    if (d === null) out.dueDate = null;
    else {
      if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) bad('dueDate must be YYYY-MM-DD or null');
      const date = new Date(d+'T00:00:00.000Z');
      if (Number.isNaN(+date) || date.toISOString().slice(0,10) !== d) bad('Invalid dueDate');
      out.dueDate = date.toISOString();
    }
  }
  return out;
}
export function taskFilters(query) {
  keys(query,['status','priority']);
  const out = {};
  if ('status' in query) out.status = enumeration(query.status,'status',statuses);
  if ('priority' in query) out.priority = enumeration(query.priority,'priority',priorities);
  return out;
}
export function id(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/.test(value)) bad('Invalid task ID');
  return value;
}
