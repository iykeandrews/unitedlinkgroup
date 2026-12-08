import { Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
@Injectable()
export class OnboardingMailer {
 async completed(to:string,name:string,pdf:Buffer){
  const env=(s:string)=>process.env[`EMAIL_${s}`]||process.env[`INVOICE_${s}`]||'';
  const host=env('SMTP_HOST'),user=env('SMTP_USER'),pass=env('SMTP_PASS');
  if(!host||!user||!pass)throw new Error('Employment email sender is not configured');
  const transport=nodemailer.createTransport({host,port:Number(env('SMTP_PORT')||465),secure:env('SMTP_SECURE')!=='false',auth:{user,pass},tls:{rejectUnauthorized:true,servername:host},connectionTimeout:15000,socketTimeout:30000});
  try{
   const from=env('FROM')||user;
   const result=await transport.sendMail({from:{name:'United Link Security Agency',address:from.match(/<([^>]+)>/)?.[1]||from},replyTo:env('REPLY_TO')||undefined,to,
    subject:`Completed employment form | ${name}`,
    text:`Please find attached the completed and signed employment record for ${name}.\n\nThis attachment contains confidential employment information and is intended only for the named recipient.\n\nUnited Link Security Agency`,
    html:`<!doctype html><html><body style="margin:0;background:#eef2f7;font-family:Arial,sans-serif;color:#17233b"><table role="presentation" width="100%"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="600" style="width:100%;max-width:600px;background:white;border-radius:16px"><tr><td style="padding:26px;background:#101b35;color:#e4c788;font-weight:bold">UNITED LINK SECURITY AGENCY</td></tr><tr><td style="padding:32px"><h1 style="font-size:25px">Completed employment record</h1><p style="line-height:1.8">The completed and signed employment record for <strong>${escape(name)}</strong> is attached as a PDF.</p><p style="font-size:13px;line-height:1.7;color:#64748b">This attachment contains confidential employment information and is intended only for the named recipient.</p><p>Warm regards,<br><strong>United Link Security Agency</strong></p></td></tr></table></td></tr></table></body></html>`,
    attachments:[{filename:`Employment - ${name.replace(/[^a-z0-9 -]/gi,'').slice(0,100)}.pdf`,content:pdf,contentType:'application/pdf'}]});
   if(!result.accepted?.length||result.rejected?.length)throw new Error('The mail server did not confirm delivery');
  }finally{transport.close();}
 }
 async invite(to:string,name:string,loginEmail:string,link:string,packet:string,temporaryPassword:string){
  const env=(s:string)=>process.env[`EMAIL_${s}`]||process.env[`INVOICE_${s}`]||'';
  const host=env('SMTP_HOST'),user=env('SMTP_USER'),pass=env('SMTP_PASS');
  if(!host||!user||!pass)throw new Error('Invitation email is not configured');
  const transport=nodemailer.createTransport({host,port:Number(env('SMTP_PORT')||465),secure:env('SMTP_SECURE')!=='false',auth:{user,pass},tls:{rejectUnauthorized:true,servername:host},connectionTimeout:15000,socketTimeout:30000});
  try {
   const from=env('FROM')||user;
   const result=await transport.sendMail({from:{name:'United Link Security Agency',address:from.match(/<([^>]+)>/)?.[1]||from},replyTo:env('REPLY_TO')||undefined,to,cc:to.toLowerCase()==='career@unitedlinksecurity.com'?undefined:'career@unitedlinksecurity.com',subject:'Complete your employment forms | United Link Security Agency',
    text:`Hello ${name},\n\nYour ${packet} employment packet is ready.\n\nOpen your secure form: ${link}\nLogin email: ${loginEmail}\nTemporary form password: ${temporaryPassword}\nThis password opens this employment invitation only.\n\nYou can save and resume. The invitation expires after submission or after 14 days. Never share this link or your password.\n\nUnited Link Security Agency`,
    html:`<!doctype html><html><body style="margin:0;background:#eef2f7;font-family:Arial,sans-serif;color:#17233b"><table role="presentation" width="100%"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="600" style="width:100%;max-width:600px;background:white;border-radius:16px;overflow:hidden"><tr><td style="padding:30px;background:#101b35;color:#e4c788;font-weight:bold">UNITED LINK SECURITY AGENCY</td></tr><tr><td style="padding:34px"><p style="color:#907338;font-size:12px;letter-spacing:2px">WELCOME TO THE TEAM</p><h1 style="font-size:28px">Your employment packet is ready</h1><p>Hello ${escape(name)},</p><p style="line-height:1.7">Please complete your <strong>${escape(packet)}</strong> employment forms. You can save your progress and return before submitting.</p><p style="padding:20px 0"><a href="${escape(link)}" style="background:#153c63;color:white;padding:15px 22px;border-radius:8px;text-decoration:none;font-weight:bold">Complete employment forms</a></p><p><strong>Login email:</strong> ${escape(loginEmail)}</p><p><strong>Temporary form password:</strong> <code style="font-size:17px;background:#eef2f7;padding:8px 12px;border-radius:6px">${escape(temporaryPassword)}</code></p><p style="line-height:1.7">This password opens this employment invitation only. Your link closes after final submission and expires after 14 days if unused.</p><p style="font-size:13px;color:#64748b">Keep this invitation and your password private. Contact your administrator if you need help or a replacement link.</p><p>Warm regards,<br><strong>United Link Security Agency</strong></p></td></tr></table></td></tr></table></body></html>`});
   if(!result.accepted?.length||result.rejected?.length)throw new Error('Invitation was not accepted by the mail server');
  } finally {transport.close();}
 }
}
