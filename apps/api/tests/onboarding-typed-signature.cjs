const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {fixture,inviteDto,answers}=require('./onboarding-fixture.cjs');
const {PDFDocument}=require('pdf-lib');
const {completedOnboardingPdf}=require('../src/onboarding/onboarding-pdf.ts');
const normalize=s=>String(s).trim().replace(/\s+/g,' ');
(async()=>{
 let count=0;
 for(const formType of ['SO','SPO_ARMED','SPO_UNARMED'])for(const [workerType,taxForm] of [['W2','DC'],['W2','MD'],['W2','NONE'],['CONTRACTOR_1099','NONE']])for(const completeOptional of [false,true]){
  const f=fixture(),invite=await f.service.invite(f.admin,{...inviteDto,formType,workerType,taxForm},f.business.id);
  const {session}=await f.service.login({token:new URL(invite.link).hash.slice(8),email:inviteDto.loginEmail,password:invite.temporaryPassword});const auth='Bearer '+session,form=await f.service.form(auth),values=answers(form.sections),fields=form.sections.flatMap(s=>s.fields);
  if(completeOptional)for(const field of fields){if(values[field.id]!==undefined||field.readOnly)continue;values[field.id]=field.type==='acknowledgement'?true:field.type==='multiselect'?[field.options[0]]:field.options?field.options[0]:field.type==='number'?'0':field.type==='date'?'2026-01-01':field.type==='email'?'sample@example.test':field.type==='ssnLast4'?'0000':field.type==='tel'?'2025550100':'Sample answer';}
  values.firstName='Sample';values.lastName='Officer';values.middleName=completeOptional?'A.':'';
  if(completeOptional&&workerType==='CONTRACTOR_1099'){values.w9ExemptPayee='1';values.w9Fatca='A';}
  if(workerType==='CONTRACTOR_1099'){delete values.w9ForeignOwners;values.w9Classification=completeOptional?'LLC':'Individual / sole proprietor';if(completeOptional)values.w9LLC='C';}
  if(workerType==='W2')delete values.w4MultipleJobs;
  if(taxForm!=='NONE'){values.stateAllowances='0';values.stateExempt=completeOptional?'Yes':'No';}
  values.photoConsent=completeOptional?'I consent':'I do not consent';
  // Every required answer must have an input on the section's original pages or an acknowledgement control.
  for(const section of form.sections)for(const field of section.fields.filter(f=>f.required&&f.type!=='acknowledgement')){
   const placements=form.originalLayout.filter(p=>p.field===field.id&&section.sourcePages.includes(p.page));assert.ok(placements.length,section.id+': '+field.id+' is not reachable');
   if(placements.some(p=>p.option))for(const option of field.options||[])assert.ok(placements.some(p=>p.option===option),field.id+' cannot answer '+option);
  }
  await assert.rejects(()=>f.service.save(auth,{values,signatureName:'Someone Else'},true),e=>!!e.getResponse().errors.signatureName);
  await assert.rejects(()=>f.service.save(auth,{values:{...values,electronicConsent:false},signatureName:completeOptional?'Sample A. Officer':'Sample Officer'},true),e=>!!e.getResponse().errors.electronicConsent);
  const signatureName=completeOptional?'  Sample   A. Officer  ':'Sample Officer';
  await f.service.save(auth,{values,signatureName},false);const draft=await f.service.form(auth);assert.equal(draft.signatureName,normalize(signatureName));assert.equal(draft.signatureData,'');
  const preview=await f.service.draftPdf(auth);assert.equal((await PDFDocument.load(preview)).getPageCount(),formType==='SO'?33:37);
  await f.service.save(auth,{values,signatureName},true);const record=await f.service.adminRecord(f.admin,invite.invitation.id,f.business.id);
  assert.equal(record.status,'SUBMITTED');assert.equal(record.signatureMethod,'TYPED_NAME');assert.equal(record.signatureName,normalize(signatureName));assert.equal(record.signatureData,'');
  const pdf=await f.service.pdf(f.admin,invite.invitation.id,f.business.id);assert.equal((await PDFDocument.load(pdf)).getPageCount(),formType==='SO'?33:37);
  if(formType==='SPO_ARMED'&&taxForm==='DC'&&completeOptional&&process.env.ONBOARDING_TYPED_SAMPLE)fs.writeFileSync(process.env.ONBOARDING_TYPED_SAMPLE,pdf);
  await assert.rejects(()=>f.service.form(auth),/expired/);count++;
 }
 // Previously completed drawn signatures still render through the original image path.
 const f=fixture(),invite=await f.service.invite(f.admin,inviteDto,f.business.id),sections=require('../src/onboarding/original-layout.ts').originalSections(invite.invitation);
 const old=await completedOnboardingPdf({...invite.invitation,sections,values:answers(sections),signatureData:'data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'fixtures/sample-signature.png')).toString('base64')});assert.equal((await PDFDocument.load(old)).getPageCount(),37);
 console.log(`${count} complete typed-name submissions passed across all officer types, W-2/DC/MD/no-state and 1099 packets, including optional fields, consent, middle names, PDF previews, legacy signatures and closed links. Sample records only.`);
})().catch(error=>{console.error(error);process.exitCode=1});
