const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {fixture,inviteDto,answers}=require('./onboarding-fixture.cjs');
const {PDFDocument}=require('pdf-lib');
(async()=>{
 for(const formType of ['SPO_ARMED','SPO_UNARMED','SO'])for(const exemption of ['Yes','No']){
  const f=fixture(),invite=await f.service.invite(f.admin,{...inviteDto,formType,taxForm:'DC'},f.business.id);
  const {session}=await f.service.login({token:new URL(invite.link).hash.slice(8),email:inviteDto.loginEmail,password:invite.temporaryPassword});
  const auth='Bearer '+session,form=await f.service.form(auth),values=answers(form.sections);
  delete values.w4MultipleJobs;values.stateAllowances='0';values.stateExempt=exemption;
  assert.equal(form.sections.flatMap(s=>s.fields).find(f=>f.id==='w4MultipleJobs').required,false,'Unchecked two-jobs box must not prevent signing');
  const signatureData='data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'fixtures/sample-signature.png')).toString('base64');
  const unsigned=await Promise.allSettled([f.service.save(auth,{values,signatureName:'Sample Officer'},true)]);
  assert.equal(unsigned[0].status,'rejected','Typing a name alone does not sign the form');
  await f.service.save(auth,{values,signatureName:'Sample Officer',signatureData},false);
  await f.service.save(auth,{values,signatureName:'Sample Officer',signatureData},true);
  const record=await f.service.adminRecord(f.admin,invite.invitation.id,f.business.id);
  assert.equal(record.status,'SUBMITTED');assert.equal(record.values.stateAllowances,'0');assert.equal(record.values.stateExempt,exemption);assert.equal(record.values.stateTaxCertification,true);
  const pdf=await PDFDocument.load(await f.service.pdf(f.admin,invite.invitation.id,f.business.id));assert.equal(pdf.getPageCount(),formType==='SO'?33:37);
  await assert.rejects(()=>f.service.form(auth),/expired/);
 }
 console.log('D-4 full-submission checks passed: all officer types, exempt and non-exempt, zero allowances, unchecked W-4 two-jobs box, signature requirements, signed PDFs and link closure. Sample records only.');
})().catch(error=>{console.error(error);process.exitCode=1});
