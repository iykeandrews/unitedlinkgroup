const assert=require('node:assert/strict');
const ts=require('typescript');
const fs=require('node:fs');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,experimentalDecorators:true,emitDecoratorMetadata:true,esModuleInterop:true}}).outputText,file);
const {birthdayCalendar,isBirthday,birthdayEligibleStatuses}=require('../src/birthdays/birthday-calendar.ts');
const {birthdayEmail}=require('../src/birthdays/birthday-email.ts');
const {BirthdaysService}=require('../src/birthdays/birthdays.service.ts');
const birthday=new Date('1990-12-01T00:00:00Z');
assert.deepEqual(birthdayEligibleStatuses,['ACTIVE','ON_LEAVE']);
assert.equal(isBirthday(birthday,birthdayCalendar(new Date('2026-12-01T04:59:59Z'),null)),false);
assert.equal(isBirthday(birthday,birthdayCalendar(new Date('2026-12-01T05:00:00Z'),null)),true);
assert.equal(birthdayCalendar(new Date('2026-12-01T00:00:00Z'),'{"timezone":"Africa/Lagos"}').date,'2026-12-01');
assert.equal(birthdayCalendar(new Date('2026-12-01T00:00:00Z'),'{"timezone":"invalid"}').zone,'America/New_York');
assert.equal(isBirthday(new Date('2000-02-29T00:00:00Z'),birthdayCalendar(new Date('2027-02-28T12:00:00Z'),null)),true);
assert.equal(isBirthday(new Date('2000-02-29T00:00:00Z'),birthdayCalendar(new Date('2028-02-28T12:00:00Z'),null)),false);
const email=birthdayEmail('<Alex>','A&B');
assert.ok(email.html.includes('&lt;Alex&gt;')&&email.html.includes('A&amp;B'));
assert.ok(email.html.includes('cid:birthday-celebration')&&email.text.includes('Happy Birthday'));
assert.ok(!email.html.includes('<script'));
const branded=birthdayEmail('Iyke','United Link Group');
assert.ok(branded.html.includes('United Link Security Agency'));
assert.ok(!branded.html.includes('United Link Group')&&!branded.text.includes('United Link Group'));

(async()=>{
 const logs=new Map(), notices=new Map(), deliveries=[];
 const employees=[{id:'active',firstName:'Active',lastName:'Officer',status:'ACTIVE',email:'personal@example.test',dateOfBirth:birthday},{id:'leave',firstName:'Leave',lastName:'Officer',status:'ON_LEAVE',email:'leave@example.test',dateOfBirth:birthday},{id:'archived',status:'ARCHIVED',email:'archive@example.test',dateOfBirth:birthday},{id:'terminated',status:'TERMINATED',email:'terminated@example.test',dateOfBirth:birthday},{id:'missing',firstName:'Missing',lastName:'Email',status:'ACTIVE',email:'',dateOfBirth:birthday}];
 const business={id:'business',name:'United Link',ownerId:'admin',status:'ACTIVE',settings:null};
 const db={business:{findMany:async()=>[business],findUnique:async()=>business},employee:{findMany:async({where})=>{
   assert.deepEqual(where.status.in,['ACTIVE','ON_LEAVE']);
   if(where.userId)return [];
   return employees.filter(e=>where.status.in.includes(e.status));
 },findUnique:async({where})=>employees.find(e=>e.id===where.id),findFirst:async()=>null},auditLog:{findUnique:async({where})=>logs.get(where.id),findMany:async()=>[...logs.values()],create:async({data})=>{if(logs.has(data.id))throw {code:'P2002'};logs.set(data.id,data);return data;},update:async({where,data})=>{logs.set(where.id,{...logs.get(where.id),...data});},updateMany:async()=>({count:0})},notification:{create:async({data})=>{if(notices.has(data.id))throw {code:'P2002'};notices.set(data.id,data);}}};
 const mailer={prepare:()=>({verify:async()=>true,send:async(to)=>{deliveries.push(to);return {accepted:[to]};},close:()=>{}})};
 const service=new BirthdaysService(db,mailer,{sendPush:async()=>{}});
 const midnight=new Date('2026-12-01T05:00:00Z');
 await service.processBirthdays(midnight); await service.processBirthdays(midnight);
 assert.deepEqual(deliveries,['personal@example.test','leave@example.test']);
 assert.equal(notices.size,3);assert.equal(logs.size,2);
 await assert.rejects(()=>service.today({userId:'outsider',role:'MANAGER'},'business'),/Administrator access/);
 // Multiple workers competing for the same annual claim still deliver once.
 logs.clear();notices.clear();deliveries.length=0;
 const second=new BirthdaysService(db,mailer,{sendPush:async()=>{}});
 await Promise.all([service.processBirthdays(midnight),second.processBirthdays(midnight)]);
 assert.equal(deliveries.length,2);
 // Connection failure remains retryable without claiming that an email was sent.
 logs.clear();deliveries.length=0;
 const failed=new BirthdaysService(db,{prepare:()=>({verify:async()=>{throw Error('offline')},close:()=>{}})},{sendPush:async()=>{}});
 await failed.processBirthdays(midnight);assert.equal(logs.size,0);
 await service.processBirthdays(midnight);assert.equal(deliveries.length,2);
 // An uncertain SMTP result is held for review rather than blindly sending a duplicate.
 logs.clear();deliveries.length=0;
 const uncertain=new BirthdaysService(db,{prepare:()=>({verify:async()=>true,send:async()=>{throw Error('connection lost after DATA')},close:()=>{}})},{sendPush:async()=>{}});
 await uncertain.processBirthdays(midnight);await service.processBirthdays(midnight);
 assert.equal(deliveries.length,0);assert.equal([...logs.values()][0].action,'BIRTHDAY_REVIEW');
 console.log('Birthday regressions passed: midnight, timezone, leap dates, active/on-leave only, personal recipient, yearly deduplication, concurrent workers, tenant access, failure recovery and escaped HTML.');
})().catch(error=>{console.error(error);process.exitCode=1});
