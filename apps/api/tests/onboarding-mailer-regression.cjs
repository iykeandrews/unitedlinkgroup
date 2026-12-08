require('./onboarding-fixture.cjs');
const assert=require('node:assert/strict'),nodemailer=require('nodemailer');
const {OnboardingMailer}=require('../src/onboarding/onboarding-mailer.ts');
(async()=>{
 const original=nodemailer.createTransport;const messages=[];
 Object.assign(process.env,{EMAIL_SMTP_HOST:'smtp.example.test',EMAIL_SMTP_USER:'sender@example.test',EMAIL_SMTP_PASS:'mock-only'});
 nodemailer.createTransport=()=>({sendMail:async message=>{messages.push(message);return {accepted:[message.to,message.cc].filter(Boolean),rejected:[]};},close(){}});
 try{
  await new OnboardingMailer().invite('officer@example.test','Sample Officer','login@example.test','https://www.unitedlinkgroup.com/onboarding/employment#invite=sample','Security Officer','Sample-Temporary-123!');
  const m=messages[0];assert.equal(m.cc,'career@unitedlinksecurity.com');assert.equal(m.to,'officer@example.test');
  assert(m.text.includes('Sample-Temporary-123!'));assert(m.html.includes('Sample-Temporary-123!'));assert(m.html.includes('Temporary form password'));assert(!m.text.includes('provided separately'));
  await new OnboardingMailer().invite('career@unitedlinksecurity.com','Sample','login@example.test','https://www.unitedlinkgroup.com/onboarding/employment#invite=sample','Security Officer','Sample-Temporary-123!');
  assert.equal(messages[1].cc,undefined);
  console.log('PASS: invitation email contains generated form credentials and career copy; no real email sent.');
 }finally{nodemailer.createTransport=original;}
})().catch(e=>{console.error(e);process.exitCode=1});
