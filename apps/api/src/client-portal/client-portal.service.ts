import {clientIncidentDocument} from './incident-document';
import {BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException,UnauthorizedException} from '@nestjs/common';
import {JwtService} from '@nestjs/jwt';
import {randomBytes} from 'crypto';
import * as bcrypt from 'bcrypt';
import {PrismaService} from '../prisma.service';
import {SmtpMailerService} from '../common/email/smtp-mailer.service';
import {UploadsService} from '../uploads/uploads.service';
import {complaintOrigin} from '../conduct/complaint-origin';
import {invoiceDocumentRelations,renderInvoiceDocument} from '../invoices/invoice-document';
import {invoiceTracking} from '../invoices/invoice-accounting';
import {CreatePortalAccountDto,UpdatePortalAccountDto} from './client-portal.dto';
import {jsonArray,portalSecret,requirePortalPermission,portalPage,portalDates,portalCsv,portalReportPdf} from './client-portal.util';
const safeAccount=(a:any)=>({id:a.id,email:a.email,displayName:a.displayName,status:a.status,permissions:jsonArray(a.permissions),allLocations:a.allLocations,locationIds:jsonArray(a.locationIds),mustChangePassword:a.mustChangePassword,lastLoginAt:a.lastLoginAt,createdAt:a.createdAt});
const invoiceSelect={id:true,invoiceNumber:true,issueDate:true,dueDate:true,paymentDueDate:true,paymentTermsFromEmail:true,status:true,total:true,subtotal:true,taxAmount:true,taxRate:true,locationId:true,location:{select:{id:true,name:true}},payments:{select:{amountCents:true,voidedAt:true,paidAt:true}}};
const incidentSelect={id:true,reportNumber:true,title:true,description:true,type:true,severity:true,status:true,date:true,incidentAt:true,reportedAt:true,buildingArea:true,responseAction:true,images:true,location:{select:{id:true,name:true,timeZone:true}}};
@Injectable()
export class ClientPortalService{
 constructor(private db:PrismaService,private jwt:JwtService,private mail:SmtpMailerService,private uploads:UploadsService){}
 private get accounts(){return (this.db as any).clientPortalAccount;}
 private async audit(businessId:string,action:string,resourceId:string,actor?:string,details?:any){await this.db.auditLog.create({data:{businessId,userId:actor||null,action,resource:'CLIENT_PORTAL',resourceId,details:details?JSON.stringify(details):undefined}});}
 private async business(user:any,header?:string){
  if(!['SUPER_ADMIN','BUSINESS_ADMIN'].includes(user.role))throw new ForbiddenException('Business administrator access required');
  const id=header||user.businessId;const b=id?await this.db.business.findUnique({where:{id}}):await this.db.business.findFirst({where:{ownerId:user.userId}});
  if(!b)throw new BadRequestException('Select the service-provider business');
  if(user.role!=='SUPER_ADMIN'&&b.ownerId!==user.userId&&!await this.db.employee.findFirst({where:{businessId:b.id,userId:user.userId,status:'ACTIVE'}}))throw new ForbiddenException('Business access denied');
  return b;
 }
 private async client(user:any,id:string,header?:string){const b=await this.business(user,header);const c=await this.db.client.findFirst({where:{id,businessId:b.id}});if(!c)throw new NotFoundException('Client not found');return {business:b,client:c};}
 loginUrl(businessId:string){return complaintOrigin()+'/client/login?provider='+encodeURIComponent(businessId);}
 async provider(id:string){const b=await this.db.business.findFirst({where:{id,status:'ACTIVE'},select:{id:true,name:true}});if(!b)throw new NotFoundException('Service provider not found');return b;}
 async admin(user:any,clientId:string,header?:string){
  const {business:b,client:c}=await this.client(user,clientId,header);
  const [accounts,locations]=await Promise.all([this.accounts.findMany({where:{businessId:b.id,clientId},orderBy:{createdAt:'desc'}}),this.db.location.findMany({where:{businessId:b.id,clientId},select:{id:true,name:true,address:true,status:true}})]);
  return {enabled:(c as any).portalEnabled,loginUrl:this.loginUrl(b.id),provider:b.name,client:c.name,contactEmail:c.email,accounts:accounts.map(safeAccount),locations};
 }
 async adminIncidents(user:any,clientId:string,q:any,header?:string){
  const {business:b}=await this.client(user,clientId,header),pagination=portalPage(q);
  if(q.sharing&&!['all','shared','private'].includes(q.sharing))throw new BadRequestException('Choose a valid sharing filter.');
  const scope={businessId:b.id,location:{businessId:b.id,clientId}};
  if(q.locationId&&!await this.db.location.findFirst({where:{id:String(q.locationId),businessId:b.id,clientId},select:{id:true}}))throw new BadRequestException('Select a site belonging to this client.');
  const shared={clientVisible:true,clientVisibleToId:clientId};
  const search=String(q.search||'').trim().slice(0,120);
  const where={...scope,...(q.locationId?{location:{...scope.location,id:String(q.locationId)}}:{}),...(q.sharing==='shared'?shared:q.sharing==='private'?{OR:[{clientVisible:false},{clientVisibleToId:null},{clientVisibleToId:{not:clientId}}]}:{}),...(search?{AND:[{OR:[{title:{contains:search,mode:'insensitive' as const}},{reportNumber:{contains:search,mode:'insensitive' as const}}]}]}:{})};
  const [total,all,sharedCount]=await Promise.all([this.db.incidentReport.count({where}),this.db.incidentReport.count({where:scope}),this.db.incidentReport.count({where:{...scope,...shared}})]);
  const pages=Math.max(1,Math.ceil(total/pagination.pageSize)),page=Math.min(pagination.page,pages);
  const rows=await this.db.incidentReport.findMany({where,select:{...incidentSelect,clientVisible:true,clientVisibleToId:true},orderBy:[{reportedAt:'desc'},{id:'desc'}],skip:(page-1)*pagination.pageSize,take:pagination.pageSize});
  return {items:rows.map(r=>({...r,images:undefined,photoCount:jsonArray(r.images).length,clientVisible:r.clientVisible&&r.clientVisibleToId===clientId})),total,page,pageSize:pagination.pageSize,pages,summary:{total:all,shared:sharedCount,private:all-sharedCount}};
 }

 async settings(user:any,clientId:string,enabled:boolean,header?:string){
  const {business:b}=await this.client(user,clientId,header);
  await this.db.$transaction(async tx=>{await tx.client.update({where:{id:clientId},data:{portalEnabled:enabled} as any});await (tx as any).clientPortalAccount.updateMany({where:{businessId:b.id,clientId},data:{tokenVersion:{increment:1}}});await tx.auditLog.create({data:{businessId:b.id,userId:user.userId,action:enabled?'CLIENT_PORTAL_ENABLED':'CLIENT_PORTAL_DISABLED',resource:'CLIENT_PORTAL',resourceId:clientId}});});
  return {enabled};
 }
 private async scopeData(businessId:string,clientId:string,input:any,existing?:any){
  if(['email','displayName','permissions','allLocations','locationIds','status'].some(key=>input[key]===null))throw new BadRequestException('Account fields cannot be null');
  const allLocations=input.allLocations??existing?.allLocations??true;
  const ids=[...new Set<string>(input.locationIds??jsonArray(existing?.locationIds))];
  if(ids.length){const found=await this.db.location.count({where:{id:{in:ids},businessId,clientId}});if(found!==ids.length)throw new BadRequestException('Every selected site must belong to this client and business');}
  return {allLocations,locationIds:JSON.stringify(allLocations?[]:ids),permissions:JSON.stringify([...new Set(input.permissions??jsonArray(existing?.permissions))])};
 }
 async createAccount(user:any,clientId:string,input:CreatePortalAccountDto,header?:string){
  const {business:b}=await this.client(user,clientId,header);
  const email=input.email.trim().toLowerCase(),temporaryPassword=randomBytes(18).toString('base64url')+'aA7!';
  const data=await this.scopeData(b.id,clientId,input);
  try{
   const account=await this.accounts.create({data:{businessId:b.id,clientId,email,displayName:input.displayName.trim(),passwordHash:await bcrypt.hash(temporaryPassword,12),...data}});
   await this.audit(b.id,'CLIENT_PORTAL_ACCOUNT_CREATED',account.id,user.userId,{clientId,email,permissions:input.permissions});
   return {account:safeAccount(account),temporaryPassword,loginUrl:this.loginUrl(b.id)};
  }catch(e:any){if(e.code==='P2002')throw new ConflictException('This email already has a client portal account with this service provider');throw e;}
 }
 async updateAccount(user:any,clientId:string,id:string,input:UpdatePortalAccountDto,header?:string){
  const {business:b}=await this.client(user,clientId,header);const old=await this.accounts.findFirst({where:{id,businessId:b.id,clientId}});if(!old)throw new NotFoundException('Portal account not found');
  const data=await this.scopeData(b.id,clientId,input,old);
  try{const row=await this.accounts.update({where:{id},data:{...data,...(input.email!==undefined?{email:input.email.trim().toLowerCase()}:{}),...(input.displayName!==undefined?{displayName:input.displayName.trim()}:{}),...(input.status?{status:input.status}:{}),tokenVersion:{increment:1}}});await this.audit(b.id,'CLIENT_PORTAL_ACCESS_CHANGED',id,user.userId,{clientId,status:row.status,permissions:jsonArray(row.permissions),allLocations:row.allLocations,locationIds:jsonArray(row.locationIds)});return safeAccount(row);}catch(e:any){if(e.code==='P2002')throw new ConflictException('This email is already assigned to a portal account');throw e;}
 }
 async reset(user:any,clientId:string,id:string,emailInvitation:boolean,header?:string){
  const {business:b,client:c}=await this.client(user,clientId,header);const old=await this.accounts.findFirst({where:{id,businessId:b.id,clientId}});if(!old)throw new NotFoundException('Portal account not found');
  if(emailInvitation&&(!(c as any).portalEnabled||old.status!=='ACTIVE'||c.status!=='ACTIVE'))throw new BadRequestException('Enable this client portal and account before sending an invitation');
  const temporaryPassword=randomBytes(18).toString('base64url')+'aA7!';
  await this.accounts.update({where:{id},data:{passwordHash:await bcrypt.hash(temporaryPassword,12),mustChangePassword:true,tokenVersion:{increment:1}}});
  await this.audit(b.id,'CLIENT_PORTAL_PASSWORD_RESET',id,user.userId,{clientId});
  let emailSent=false;
  if(emailInvitation){
   const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
   try{await this.mail.send({to:old.email,subject:'Your secure client portal | '+b.name,text:'Hello '+old.displayName+',\n\n'+b.name+' has provided access to the client portal for '+c.name+'.\n\nSign in: '+this.loginUrl(b.id)+'\nEmail: '+old.email+'\nTemporary password: '+temporaryPassword+'\n\nYou must choose your own password at first sign-in. Your provider controls available reports and sites.',html:'<div style="background:#eef2f7;padding:32px;font-family:Arial,sans-serif"><div style="max-width:600px;margin:auto;background:white;border-radius:16px;overflow:hidden"><div style="padding:28px;background:#0f172a;color:#e6c98b;font-weight:bold">'+esc(b.name)+'</div><div style="padding:32px;color:#17233b"><p style="font-size:12px;letter-spacing:2px">CLIENT SERVICES</p><h1>Your secure operations portal</h1><p>Hello '+esc(old.displayName)+',</p><p>Review the reports and invoices shared with '+esc(c.name)+'.</p><p><a style="display:inline-block;background:#1e3a5f;color:white;padding:14px 20px;border-radius:8px;text-decoration:none" href="'+esc(this.loginUrl(b.id))+'">Open client portal</a></p><p>Login: <strong>'+esc(old.email)+'</strong></p><p>Temporary password: <strong>'+esc(temporaryPassword)+'</strong></p><p>Choose a new password at first sign-in. Keep these details private. Contact your service provider if you need help.</p></div></div></div>'});emailSent=true;}catch{return {temporaryPassword,loginUrl:this.loginUrl(b.id),emailSent:false,message:'The password was reset, but email delivery was not confirmed. Share the new login details securely or retry.'};}
  }
  return {temporaryPassword,loginUrl:this.loginUrl(b.id),emailSent};
 }
 async publish(user:any,clientId:string,id:string,visible:boolean,header?:string){
  const {business:b,client:c}=await this.client(user,clientId,header);
  const row:any=await this.db.incidentReport.findFirst({where:{id,businessId:b.id,location:{businessId:b.id,clientId}},select:{...incidentSelect,clientVisible:true,clientVisibleToId:true}});if(!row)throw new NotFoundException('Incident report not found for this client');
  const alreadyShared=row.clientVisible&&row.clientVisibleToId===clientId;
  await this.db.incidentReport.update({where:{id},data:{clientVisible:visible,clientVisibleToId:visible?clientId:null} as any});await this.audit(b.id,visible?'CLIENT_INCIDENT_SHARED':'CLIENT_INCIDENT_WITHDRAWN',id,user.userId,{clientId});
  if(!visible||alreadyShared)return {id,visible,emailSent:false,message:alreadyShared?'This report was already shared. No duplicate email was sent.':'Report withdrawn.'};
  const recipient=String(c.email||'').trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient))return {id,visible,emailSent:false,message:'Report shared, but the client has no valid contact email. Update their client profile.'};
  const esc=(v:any)=>String(v||'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]!));
  try{
   const pdf=await clientIncidentDocument(b,row,c.name);
   await this.mail.send({smtpProfile:'REPORT',to:recipient,subject:'Incident report '+(row.reportNumber||'')+' | '+b.name,text:b.name+' has shared an incident report for '+c.name+'.\n\n'+row.title+'\nSite: '+row.location?.name+'\n\nPlease review the attached report. Supporting photographs are available in your secure client portal: '+this.loginUrl(b.id),html:'<div style="background:#f1f4f8;padding:32px;font-family:Arial,sans-serif"><div style="max-width:640px;margin:auto;background:white;border-radius:16px;overflow:hidden"><div style="padding:26px;background:#102239;color:white;font-size:18px;font-weight:bold">'+esc(b.name)+'</div><div style="padding:32px;color:#17283f"><p style="font-size:11px;letter-spacing:2px;color:#8a7043">CONFIDENTIAL INCIDENT REPORT</p><h1 style="font-size:24px">'+esc(row.title)+'</h1><p>Prepared for '+esc(c.name)+'</p><p><strong>Location:</strong> '+esc(row.location?.name)+'</p><p><strong>Status:</strong> '+esc(row.status)+' &nbsp; <strong>Severity:</strong> '+esc(row.severity)+'</p><p style="line-height:1.7">Your security service provider has shared this report. The business-branded PDF is attached. Sign in to review the report and supporting photographs.</p><a href="'+esc(this.loginUrl(b.id))+'" style="display:inline-block;padding:14px 20px;background:#102239;color:white;border-radius:8px;text-decoration:none">View client portal</a><p style="font-size:11px;color:#64748b;margin-top:28px">Confidential. Intended for the named client only.</p></div></div></div>',attachments:[{filename:'incident-report-'+String(row.reportNumber||row.id).replace(/[^a-zA-Z0-9_-]/g,'')+'.pdf',content:pdf,contentType:'application/pdf'}]});
   await this.audit(b.id,'CLIENT_INCIDENT_EMAILED',id,user.userId,{clientId});return {id,visible,emailSent:true};
  }catch{await this.audit(b.id,'CLIENT_INCIDENT_EMAIL_FAILED',id,user.userId,{clientId});return {id,visible,emailSent:false,message:'Report shared, but email delivery was not confirmed. Withdraw and share again to retry.'};}
 }
 private validatePassword(value:string){if(value.length<12||Buffer.byteLength(value,'utf8')>72||!/[a-z]/.test(value)||!/[A-Z]/.test(value)||!/[0-9]/.test(value))throw new BadRequestException('Use 12 or more characters with uppercase, lowercase and a number, up to 72 bytes');}
 async forgotPassword(input:any){
  const response={message:'If an active client account matches this email, a password reset link will be sent. Check your inbox and spam folder.'};
  const row=await this.accounts.findUnique({where:{businessId_email:{businessId:input.businessId,email:input.email.trim().toLowerCase()}},include:{business:true,client:true}});
  if(!row||row.status!=='ACTIVE'||row.business.status!=='ACTIVE'||row.client.status!=='ACTIVE'||!row.client.portalEnabled)return response;
  const token=await this.jwt.signAsync({sub:row.id,scope:'client-portal-reset',version:row.tokenVersion},{secret:portalSecret()+':password-reset',audience:'client-portal-reset',expiresIn:'30m'});
  const link=this.loginUrl(row.businessId)+'#reset='+encodeURIComponent(token),esc=(v:string)=>v.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]!));
  try{await this.mail.send({to:row.email,subject:'Reset your client portal password | '+row.business.name,text:'A password reset was requested for your client portal account. Open this single-use link within 30 minutes: '+link+'\n\nIf you did not request this, ignore this email. Your password has not changed.',html:'<div style="font-family:Arial;background:#eef2f7;padding:32px"><div style="max-width:580px;margin:auto;background:white;border-radius:18px;overflow:hidden"><div style="padding:28px;background:#102239;color:#e4cca0;font-weight:bold">'+esc(row.business.name)+'</div><div style="padding:32px;color:#17283f"><h1 style="font-size:24px">Reset your password</h1><p style="line-height:1.7">Use the button below to choose a new password for your client portal. This link expires in 30 minutes and can only be used once.</p><a href="'+esc(link)+'" style="display:inline-block;background:#102239;color:white;padding:14px 24px;border-radius:10px;text-decoration:none">Choose a new password</a><p style="font-size:12px;line-height:1.7;margin-top:28px;color:#64748b">If you did not request this, ignore this email. Your password has not changed. Never share this reset link.</p></div></div></div>'});await this.audit(row.businessId,'CLIENT_PASSWORD_RECOVERY_REQUESTED',row.id);}catch{await this.audit(row.businessId,'CLIENT_PASSWORD_RECOVERY_EMAIL_FAILED',row.id);}
  return response;
 }
 async resetPassword(input:any){
  this.validatePassword(input.newPassword);
  let payload:any;try{payload=await this.jwt.verifyAsync(input.token,{secret:portalSecret()+':password-reset',audience:'client-portal-reset'});}catch{throw new BadRequestException('This reset link is invalid or expired. Request a new link.');}
  if(payload.scope!=='client-portal-reset')throw new BadRequestException('This reset link is invalid or expired.');
  const row=await this.accounts.findUnique({where:{id:payload.sub},include:{business:true,client:true}});
  if(!row||row.tokenVersion!==payload.version||row.status!=='ACTIVE'||row.business.status!=='ACTIVE'||row.client.status!=='ACTIVE'||!row.client.portalEnabled)throw new BadRequestException('This reset link is invalid or expired.');
  const passwordHash=await bcrypt.hash(input.newPassword,12);
  const result=await this.accounts.updateMany({where:{id:row.id,tokenVersion:payload.version,status:'ACTIVE'},data:{passwordHash,mustChangePassword:false,tokenVersion:{increment:1}}});
  if(result.count!==1)throw new BadRequestException('This reset link has already been used. Request a new link.');
  await this.audit(row.businessId,'CLIENT_PASSWORD_RECOVERED',row.id);return {message:'Your password has been reset. Sign in with your new password.'};
 }
 private async token(row:any){return this.jwt.signAsync({sub:row.id,scope:'client-portal',version:row.tokenVersion},{secret:portalSecret(),audience:'client-portal',expiresIn:'8h'});}
 async login(input:any){
  const row=await this.accounts.findUnique({where:{businessId_email:{businessId:input.businessId,email:input.email.trim().toLowerCase()}},include:{business:true,client:true}});
  // Fixed-cost fallback prevents an email-existence shortcut.
  const hash=row?.passwordHash||'$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW';
  const valid=Buffer.byteLength(input.password,'utf8')<=72&&await bcrypt.compare(input.password,hash);
  if(!valid||!row||row.status!=='ACTIVE'||row.business.status!=='ACTIVE'||row.client.status!=='ACTIVE'||!row.client.portalEnabled||row.client.businessId!==row.businessId)throw new UnauthorizedException('Unable to sign in. Check your login details or contact your service provider.');
  await this.accounts.update({where:{id:row.id},data:{lastLoginAt:new Date()}});await this.audit(row.businessId,'CLIENT_PORTAL_LOGIN',row.id,undefined,{clientId:row.clientId});
  return {token:await this.token(row),profile:this.profile(row)};
 }
 async authenticate(cookie?:string){
  try{const value=(cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('client_portal_session='))?.slice(22);if(!value)throw Error();
   const payload=await this.jwt.verifyAsync(decodeURIComponent(value),{secret:portalSecret(),audience:'client-portal'});
   if(payload.scope!=='client-portal')throw Error();
   const row=await this.accounts.findUnique({where:{id:payload.sub},include:{business:true,client:true}});
   if(!row||row.status!=='ACTIVE'||row.business.status!=='ACTIVE'||row.client.status!=='ACTIVE'||!row.client.portalEnabled||row.tokenVersion!==payload.version||row.client.businessId!==row.businessId)throw Error();
   return row;
  }catch{throw new UnauthorizedException('Your client portal session has ended. Please sign in again.');}
 }
 profile(a:any){return {id:a.id,displayName:a.displayName,email:a.email,client:{id:a.clientId,name:a.client.name},provider:{id:a.businessId,name:a.business.name,currencyCode:a.business.currencyCode||'USD'},permissions:jsonArray(a.permissions),mustChangePassword:a.mustChangePassword};}
 async password(a:any,input:any){if(Buffer.byteLength(input.currentPassword,'utf8')>72||!await bcrypt.compare(input.currentPassword,a.passwordHash))throw new BadRequestException('The current password is incorrect');if(input.newPassword===input.currentPassword)throw new BadRequestException('Choose a different password');if(input.newPassword.length<12||Buffer.byteLength(input.newPassword,'utf8')>72||!/[a-z]/.test(input.newPassword)||!/[A-Z]/.test(input.newPassword)||!/[0-9]/.test(input.newPassword))throw new BadRequestException('Use 12 or more characters with uppercase, lowercase and a number, up to 72 bytes');const row=await this.accounts.update({where:{id:a.id},data:{passwordHash:await bcrypt.hash(input.newPassword,12),mustChangePassword:false,tokenVersion:{increment:1}},include:{business:true,client:true}});await this.audit(a.businessId,'CLIENT_PORTAL_PASSWORD_CHANGED',a.id);return {token:await this.token(row),profile:this.profile(row)};}
 async logout(a:any){await this.accounts.update({where:{id:a.id},data:{tokenVersion:{increment:1}}});return {ok:true};}
 private siteWhere(a:any){return {businessId:a.businessId,clientId:a.clientId,...(!a.allLocations?{id:{in:jsonArray(a.locationIds)}}:{})};}
 async sites(a:any){return this.db.location.findMany({where:this.siteWhere(a),select:{id:true,name:true,address:true,code:true,status:true,timeZone:true},orderBy:{name:'asc'}});}
 private location(a:any,requested?:string){const scoped=this.siteWhere(a);if(requested&&!a.allLocations&&!jsonArray(a.locationIds).includes(requested))throw new ForbiddenException('This site is not included in your access');return {...scoped,...(requested?{id:requested}:{})};}
 private listResult(items:any[],total:number,p:any){return {items,total,page:p.page,pageSize:p.pageSize,pages:Math.max(1,Math.ceil(total/p.pageSize))};}
 private attendanceWhere(a:any,q:any){const range=portalDates(q,true);const search=String(q.search||'').trim().slice(0,120);return {employee:{businessId:a.businessId},location:this.location(a,q.locationId),status:{in:['PENDING','APPROVED']},startTime:range,...(search?{AND:search.split(/\s+/).map(word=>({OR:[{employee:{firstName:{contains:word,mode:'insensitive' as const}}},{employee:{lastName:{contains:word,mode:'insensitive' as const}}},{location:{name:{contains:word,mode:'insensitive' as const}}}]}))}:{})};}
 private attendanceRow(r:any){return {id:r.id,officer:[r.employee.firstName,r.employee.lastName].filter(Boolean).join(' '),location:r.location,startTime:r.startTime,endTime:r.endTime,verification:r.status==='APPROVED'?'Verified':'Recorded',hours:r.endTime?Math.max(0,Math.round((+new Date(r.endTime)-+new Date(r.startTime))/36000)/100):null};}
 async attendance(a:any,q:any,exporting=false){
  requirePortalPermission(a,'attendance');if(exporting)requirePortalPermission(a,'exports');const where=this.attendanceWhere(a,q),p=portalPage(q);const total=await this.db.timesheet.count({where});
  if(exporting&&total>10000)throw new BadRequestException('Choose a shorter date range to export fewer than 10,000 records');
  const rows=await this.db.timesheet.findMany({where,select:{id:true,startTime:true,endTime:true,status:true,employee:{select:{firstName:true,lastName:true}},location:{select:{id:true,name:true,timeZone:true}}},orderBy:[{startTime:'desc'},{id:'desc'}],skip:exporting?0:p.skip,take:exporting?10000:p.take});
  const items=rows.map(r=>this.attendanceRow(r));if(!exporting)return this.listResult(items,total,p);
  await this.audit(a.businessId,'CLIENT_ATTENDANCE_EXPORTED',a.id,undefined,{clientId:a.clientId,from:q.from,to:q.to,count:items.length});
  const format=(time:any,zone:string)=>time?new Date(time).toLocaleString('en-US',{timeZone:zone}):'Still clocked in';
  return portalCsv([['Officer','Site','Clock in','Clock out','Site time zone','Recorded hours','Verification'],...items.map(r=>[r.officer,r.location?.name,format(r.startTime,r.location?.timeZone||'America/New_York'),r.endTime?format(r.endTime,r.location?.timeZone||'America/New_York'):'Still clocked in',r.location?.timeZone||'America/New_York',r.hours,r.verification])]);
 }
 private invoiceWhere(a:any,q:any={}){const issued=['SENT','PAID','OVERDUE','PARTIALLY_PAID','UNPAID'];return {businessId:a.businessId,clientId:a.clientId,status:{in:issued},...(!a.allLocations||q.locationId?{location:this.location(a,q.locationId)}:{}),...(q.search?{invoiceNumber:{contains:String(q.search).trim().slice(0,120),mode:'insensitive' as const}}:{}),...(q.from||q.to?{issueDate:portalDates(q)}:{})};}
 private invoiceRow(row:any){const t=invoiceTracking(row);return {id:t.id,invoiceNumber:t.invoiceNumber,issueDate:t.issueDate,dueDate:t.paymentDueDate||(!t.paymentTermsFromEmail?t.dueDate:null),status:t.status,total:t.total,amountPaid:t.amountPaid,balanceDue:t.balanceDue,location:t.location};}
 async invoices(a:any,q:any){requirePortalPermission(a,'invoices');const where=this.invoiceWhere(a,q),p=portalPage(q);const [rows,total]=await Promise.all([this.db.invoice.findMany({where,select:invoiceSelect,orderBy:[{issueDate:'desc'},{id:'desc'}],skip:p.skip,take:p.take}),this.db.invoice.count({where})]);return this.listResult(rows.map(r=>this.invoiceRow(r)),total,p);}
 async invoicePdf(a:any,id:string){requirePortalPermission(a,'invoices');const invoice=await this.db.invoice.findFirst({where:{...this.invoiceWhere(a),id},include:invoiceDocumentRelations});if(!invoice)throw new NotFoundException('Invoice not found');await this.audit(a.businessId,'CLIENT_INVOICE_DOWNLOADED',id,undefined,{accountId:a.id,clientId:a.clientId});return renderInvoiceDocument(a.business,invoice);}
 private incidentWhere(a:any,q:any={}){return {businessId:a.businessId,clientVisible:true,clientVisibleToId:a.clientId,location:this.location(a,q.locationId),...(q.from||q.to?{reportedAt:portalDates(q)}:{}),...(q.search?{OR:[{title:{contains:String(q.search).trim().slice(0,120),mode:'insensitive' as const}},{reportNumber:{contains:String(q.search).trim().slice(0,120),mode:'insensitive' as const}}]}:{})};}
 private incidentRow(row:any,detail=false){const {images,description,responseAction,...rest}=row;return {...rest,...(detail?{description,responseAction,photos:jsonArray(images).map((_,index)=>({index,url:'/api/client-portal/incidents/'+row.id+'/photos/'+index}))}:{})};}
 async incidents(a:any,q:any){requirePortalPermission(a,'incidents');const where=this.incidentWhere(a,q),p=portalPage(q);const [rows,total]=await Promise.all([this.db.incidentReport.findMany({where,select:incidentSelect,orderBy:[{reportedAt:'desc'},{id:'desc'}],skip:p.skip,take:p.take}),this.db.incidentReport.count({where})]);return this.listResult(rows.map(r=>this.incidentRow(r)),total,p);}
 async incident(a:any,id:string){requirePortalPermission(a,'incidents');const row=await this.db.incidentReport.findFirst({where:{...this.incidentWhere(a),id},select:incidentSelect});if(!row)throw new NotFoundException('Shared incident report not found');return this.incidentRow(row,true);}
 async incidentPdf(a:any,id:string){requirePortalPermission(a,'exports');const r:any=await this.incident(a,id);await this.audit(a.businessId,'CLIENT_INCIDENT_EXPORTED',id,undefined,{accountId:a.id,clientId:a.clientId});return clientIncidentDocument(a.business,r,a.client.name);}
 async photo(a:any,id:string,index:number){requirePortalPermission(a,'incidents');const row=await this.db.incidentReport.findFirst({where:{...this.incidentWhere(a),id},select:{images:true}});if(!row)throw new NotFoundException('Attachment not found');const paths=jsonArray(row.images);if(!Number.isInteger(index)||index<0||index>=paths.length)throw new NotFoundException('Attachment not found');let url:URL;try{url=new URL(paths[index],complaintOrigin());}catch{throw new NotFoundException('Attachment unavailable');}const match=/^\/(?:api\/)?uploads\/([A-Za-z0-9_.-]+)$/.exec(url.pathname);if(!match||match[1].startsWith('conduct-private-')||!/^.*\.(?:png|jpe?g|webp|gif)$/i.test(match[1]))throw new NotFoundException('This photo is not available in the client portal');return {key:match[1],mime:/\.png$/i.test(match[1])?'image/png':/\.webp$/i.test(match[1])?'image/webp':/\.gif$/i.test(match[1])?'image/gif':'image/jpeg'};}
 async overview(a:any){
  const sites=await this.db.location.count({where:this.siteWhere(a)});const permissions=jsonArray(a.permissions);const result:any={sites};
  if(permissions.includes('attendance')){result.clockedIn=await this.db.timesheet.count({where:{employee:{businessId:a.businessId},location:this.siteWhere(a),endTime:null,status:{in:['PENDING','APPROVED']}}});}
  if(permissions.includes('invoices')){const rows=await this.db.invoice.findMany({where:this.invoiceWhere(a),select:invoiceSelect});result.outstanding=rows.reduce((sum,r)=>sum+invoiceTracking(r).balanceDue,0);result.invoices=rows.length;}
  if(permissions.includes('incidents'))result.openIncidents=await this.db.incidentReport.count({where:{...this.incidentWhere(a),status:{in:['OPEN','INVESTIGATING']}}});
  return result;
 }
}
