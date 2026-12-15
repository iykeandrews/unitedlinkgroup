const assert=require('node:assert/strict');
const {fixture,inviteDto,answers}=require('./onboarding-fixture.cjs');
const {unseal}=require('../src/onboarding/onboarding-crypto.ts');
(async()=>{
 for(const formType of ['SO','SPO_ARMED','SPO_UNARMED']){
  const f=fixture(),invite=await f.service.invite(f.admin,{...inviteDto,formType});
  const {session}=await f.service.login({token:new URL(invite.link).hash.slice(8),email:inviteDto.loginEmail,password:invite.temporaryPassword});
  const auth='Bearer '+session,form=await f.service.form(auth);
  const dob=form.sections.find(s=>s.id==='personal').fields.find(v=>v.id==='dateOfBirth');
  assert.equal(dob.required,true);assert.equal(dob.type,'date');
  assert.ok(form.originalLayout.some(p=>p.field==='dateOfBirth'&&p.page===1));
  const values=answers(form.sections);
  for(const invalid of ['', '2026-02-30','2100-01-01']){
   await assert.rejects(()=>f.service.save(auth,{values:{...values,dateOfBirth:invalid},signatureName:'Sample Officer'},true),e=>!!e.getResponse().errors.dateOfBirth);
  }
  values.dateOfBirth='1990-06-15';
  await f.service.save(auth,{values,signatureName:'Sample Officer'},false);
  assert.equal((await f.service.form(auth)).values.dateOfBirth,'1990-06-15');
  assert.equal(unseal(f.state.invitations[0].encryptedAnswers).values.dateOfBirth,'1990-06-15');
  await f.service.save(auth,{values,signatureName:'Sample Officer'},true);
  assert.equal(new Date(f.state.employees[0].dateOfBirth).toISOString().slice(0,10),'1990-06-15');
  const pdf=await f.service.myCompletedPdf({userId:f.state.employees[0].userId,businessId:f.business.id},invite.invitation.id);
  assert.equal(pdf.subarray(0,4).toString(),'%PDF');
 }
 console.log('PASS date of birth: all three officer packets, visible required date, invalid/future rejection, encrypted draft, submission, profile and PDF');
})().catch(e=>{console.error(e);process.exitCode=1;});
