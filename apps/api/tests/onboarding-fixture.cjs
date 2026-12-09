const fs=require('node:fs'),ts=require('typescript'),crypto=require('node:crypto');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,experimentalDecorators:true,emitDecoratorMetadata:true,esModuleInterop:true}}).outputText,file);
process.env.JWT_SECRET='local-onboarding-test-secret-never-use-in-production';
process.env.ENCRYPTION_SECRET='local-test-record-encryption';
process.env.PUBLIC_WEB_URL='http://localhost:3105';
const {JwtService}=require('@nestjs/jwt');
const {OnboardingService}=require('../src/onboarding/onboarding.service.ts');
function fixture(){
 let state={users:[],employees:[],invitations:[],notifications:[],audits:[]};const outbox=[];
 const business={id:'review-business',name:'United Link Security Agency',ownerId:'review-admin',status:'ACTIVE',settings:null};
 const admin={userId:'review-admin',role:'BUSINESS_ADMIN',businessId:business.id};
 const matches=(row,where={})=>Object.entries(where).every(([k,v])=>{
  if(v&&typeof v==='object'&&!(v instanceof Date)){if('in'in v)return v.in.includes(row[k]);if('not'in v)return row[k]!==v.not;if('gt'in v)return row[k]>v.gt;}
  return row[k]===v;
 });
 const include=row=>row?structuredClone({...row,employee:row.employeeId?{...state.employees.find(e=>e.id===row.employeeId),user:state.users.find(u=>u.id===state.employees.find(e=>e.id===row.employeeId)?.userId)}:undefined,business}):null;
 const employee=row=>row?structuredClone({...row,user:state.users.find(u=>u.id===row.userId)}):null;
 const create=(collection,data)=>{const row={id:crypto.randomUUID(),createdAt:new Date(),updatedAt:new Date(),...data};state[collection].push(row);return row;};
 const db={
  business:{findUnique:async({where})=>where.id===business.id?business:null},
  user:{findUnique:async({where})=>structuredClone(state.users.find(u=>matches(u,where))||null),create:async({data})=>{if(state.users.some(u=>u.email===data.email))throw {code:'P2002'};return create('users',data);}},
  employee:{findFirst:async({where})=>employee(state.employees.find(e=>matches(e,where))),findUnique:async({where})=>employee(state.employees.find(e=>matches(e,where))),create:async({data})=>create('employees',data),update:async({where,data})=>{const row=state.employees.find(e=>matches(e,where));Object.assign(row,data);return employee(row);}},
  employeeOnboarding:{findUnique:async({where})=>include(state.invitations.find(r=>matches(r,where))),findFirst:async({where})=>include(state.invitations.find(r=>matches(r,where))),findMany:async({where})=>state.invitations.filter(r=>matches(r,where)).map(include).reverse(),create:async({data})=>{if(data.activeKey&&state.invitations.some(r=>r.activeKey===data.activeKey))throw {code:'P2002'};return include(create('invitations',{status:'INVITED',completedFields:0,encryptedAnswers:null,invitationSentAt:null,submittedAt:null,schemaVersion:'2026-12-02',...data}));},update:async({where,data})=>{const row=state.invitations.find(r=>matches(r,where));Object.assign(row,data);return include(row);},updateMany:async({where,data})=>{const found=state.invitations.filter(r=>matches(r,where));found.forEach(r=>Object.assign(r,data,{updatedAt:new Date()}));return {count:found.length};}},
  notification:{create:async({data})=>create('notifications',data)},auditLog:{create:async({data})=>create('audits',data)},
 };
 let lock=Promise.resolve();db.$transaction=async fn=>{const previous=lock;let release;lock=new Promise(r=>release=r);await previous;const before=structuredClone(state);try{return await fn(db);}catch(error){state=before;throw error;}finally{release();}};
 const mail={invite:async(to,name,email,link,packet,temporaryPassword)=>{outbox.push({to,name,email,link,packet,temporaryPassword});},completed:async(to,name,pdf)=>{outbox.push({kind:'COMPLETED_PDF',to,name,bytes:pdf.length});}};
 const jwt=new JwtService(),service=new OnboardingService(db,jwt,mail);
 return {service,db,jwt,business,admin,outbox,get state(){return state;}};
}
const inviteDto={desiredSalary:'23.00',phone:'2025550100',address:'123 Sample Street',city:'Washington',state:'DC',zip:'20020',position:'Special Police Officer',firstName:'Sample',lastName:'Officer',personalEmail:'sample.officer@example.test',loginEmail:'sample.login@example.test',password:'Review-Only-12345!',formType:'SPO_ARMED',workerType:'W2',taxForm:'DC'};
function answers(sections){const out={};for(const s of sections)for(const f of s.fields){if(!f.required)continue;out[f.id]=f.type==='acknowledgement'?true:f.type==='multiselect'?[f.options[0]]:f.type==='select'?f.options[0]:f.type==='date'?'2026-01-01':f.type==='number'?'0':f.type==='ssnLast4'?'0000':f.type==='ssn'?'000000000':f.type==='email'?'sample.officer@example.test':f.type==='tel'?'2025550100':'Sample answer';}out.firstName='Sample';out.lastName='Officer';out.dateOfBirth='1990-01-01';out.over18='Yes';out.appliedBefore='No';out.employedBefore='No';out.currentlyEmployed='No';out.drivingRequired='No';out.hasHistory='No';out.w4Exempt='No';out.stateExempt='No';out.desiredSalary='23.00';const ids=new Set(sections.flatMap(s=>s.fields.map(f=>f.id)));return Object.fromEntries(Object.entries(out).filter(([id])=>ids.has(id)));}
module.exports={fixture,inviteDto,answers};
