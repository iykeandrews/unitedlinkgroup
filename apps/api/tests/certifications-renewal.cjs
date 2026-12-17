const assert=require('node:assert/strict');
require('./onboarding-fixture.cjs');
const {EmployeesService}=require('../src/employees/employees.service.ts');
const {CompanyCertificationsService}=require('../src/company-certifications/company-certifications.service.ts');
const {credentialStatus}=require('../src/employees/qualification-fields.ts');
const old={id:'license',employeeId:'employee',issueDate:new Date('2020-01-01'),expiryDate:new Date('2021-01-01'),status:'EXPIRED'};
let record={...old};
const db={qualification:{findUnique:async()=>record,findFirst:async()=>record,update:async({data})=>record={...record,...data},create:async({data})=>data},companyCertification:{findFirst:async()=>record,update:async({data})=>record={...record,...data},create:async({data})=>data}};
const service=new EmployeesService(db,{},{},{});
service.findOne=async()=>({id:'employee'});service.getMe=async()=>({id:'employee'});
(async()=>{
 for(const method of ['updateQualification','updateMyQualification']){
  record={...old};
  let result=await service[method]({},'license',{issueDate:'2098-06-01',expiryDate:'2099-06-01'});
  assert.equal(result.issueDate.toISOString(),'2098-06-01T00:00:00.000Z');assert.equal(result.status,'ACTIVE');
  result=await service[method]({},'license',{issueDate:'2020-02-02',expiryDate:'2021-02-02'});
  assert.equal(result.status,'EXPIRED');
  await assert.rejects(()=>service[method]({},'license',{issueDate:'2025-03-01',expiryDate:'2025-02-28'}));
  await assert.rejects(()=>service[method]({},'license',{issueDate:'2025-02-30'}));
  result=await service[method]({},'license',{issueDate:null,expiryDate:null});assert.equal(result.issueDate,null);assert.equal(result.expiryDate,null);assert.equal(result.status,'ACTIVE');
 }
 const names=['Security Guard','Armed Security Guard','Armed Special Police Officer','Security Officer'];
 db.department={findMany:async({where})=>{assert.equal(where.status,'ACTIVE');return names.map((name,id)=>({id:String(id),name}));}};
 service.getBusinessId=async()=> 'business';
 const options=await service.qualificationOptions({});
 assert.deepEqual(options.licenseOptions.filter(d=>d.jurisdiction==='Maryland').map(d=>d.name),['Security Guard','Armed Security Guard']);
 assert.equal(options.licenseOptions[0].issuingOrganization,'Maryland State Police Licensing Division');
 assert.deepEqual(options.departments.map(d=>d.name),names);
 const company=new CompanyCertificationsService(db);company.resolveBusinessId=async()=> 'business';company.assertBusinessAccess=async()=>{};
 record={...old};
 const result=await company.update({},undefined,'license',{issueDate:'2098-06-01',expiryDate:'2099-06-01'});
 assert.equal(result.issueDate.toISOString(),'2098-06-01T00:00:00.000Z');assert.equal(result.status,'ACTIVE');
 assert.equal(credentialStatus('2026-12-17','EXPIRED',new Date('2026-12-17T23:00:00Z')),'ACTIVE','valid through expiry day');
 assert.equal(credentialStatus('2026-12-16','ACTIVE',new Date('2026-12-17T13:00:00Z')),'EXPIRED');
 console.log('PASS renewal through admin, employee and company routes; exact issue dates, validation, clearing and expiry-day boundary.');
})().catch(e=>{console.error(e);process.exitCode=1;});
