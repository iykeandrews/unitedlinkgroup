import { BadRequestException, ConflictException, ForbiddenException, GoneException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'crypto';
import * as bcrypt from 'bcrypt';
import { readFileSync } from 'fs';
import { join } from 'path';
import { PrismaService } from '../prisma.service';
import { OnboardingMailer } from './onboarding-mailer';
import { complaintOrigin as publicWebOrigin } from '../conduct/complaint-origin';
import { InviteOnboardingDto, OnboardingAnswersDto, OnboardingLoginDto } from './onboarding.dto';
import { onboardingSections, packetLabel, validateAnswers, visibleField } from './onboarding-schema';
import { seal, sessionSecret, tokenHash, unseal } from './onboarding-crypto';
import { originalLayout, originalSections, lastFourValues, originalValues, originalStateStatus } from './original-layout';
import { completedOnboardingPdf } from './onboarding-pdf';

@Injectable()
export class OnboardingService {
 constructor(private db:PrismaService,private jwt:JwtService,private mail:OnboardingMailer){}
 private async business(user:any,businessId?:string){
  if(!['SUPER_ADMIN','BUSINESS_ADMIN'].includes(user.role))throw new ForbiddenException('Administrator access required');
  const id=businessId||user.businessId;
  if(!id)throw new BadRequestException('Select a business');
  const business=await this.db.business.findUnique({where:{id}});
  if(!business||business.status!=='ACTIVE')throw new ForbiddenException('Business unavailable');
  if(user.role!=='SUPER_ADMIN'&&business.ownerId!==user.userId){
   const member=await this.db.employee.findFirst({where:{businessId:id,userId:user.userId,status:{in:['ACTIVE','ON_LEAVE']}}});
   if(!member)throw new ForbiddenException('Access denied');
  }
  return business;
 }
 private summary(row:any){return {id:row.id,businessId:row.businessId,employeeId:row.employeeId,firstName:row.employee.firstName,lastName:row.employee.lastName,personalEmail:row.employee.email,loginEmail:row.employee.user?.email,formType:row.formType,packet:packetLabel(row.formType),workerType:row.workerType,taxForm:row.taxForm,status:row.status==='SUBMITTED'?'SUBMITTED':row.status==='REVOKED'?'REVOKED':row.expiresAt<new Date()?'EXPIRED':row.status,createdAt:row.createdAt,expiresAt:row.expiresAt,submittedAt:row.submittedAt,completedFields:row.completedFields,invitationSentAt:row.invitationSentAt};}
 async list(user:any,businessId?:string){const b=await this.business(user,businessId);const rows=await this.db.employeeOnboarding.findMany({where:{businessId:b.id},include:{employee:{include:{user:{select:{email:true}}}}},orderBy:{createdAt:'desc'},take:500});return rows.map(row=>this.summary(row));}
 async invite(user:any,dto:InviteOnboardingDto,businessId?:string){
  const b=await this.business(user,businessId);
  seal({});sessionSecret(); // Fail before creating a login when protection is not configured.
  const email=dto.personalEmail.trim().toLowerCase(),loginEmail=dto.loginEmail.trim().toLowerCase();
  if(!dto.firstName.trim()||!dto.lastName.trim())throw new BadRequestException('First and last name are required');
  if(dto.workerType==='CONTRACTOR_1099'&&dto.taxForm!=='NONE')throw new BadRequestException('State withholding forms apply to W-2 packets');
  const existing=dto.employeeId?await this.db.employee.findFirst({where:{id:dto.employeeId,businessId:b.id},include:{user:true}}):null;
  if(dto.employeeId&&!existing)throw new NotFoundException('Employee not found');
  if(existing&&['ARCHIVED','TERMINATED'].includes(existing.status))throw new BadRequestException('This employee is archived or terminated');
  if(existing?.userId&&(existing.user?.email.toLowerCase()!==loginEmail||dto.password))throw new BadRequestException('Use the employee’s existing login email. Change normal account details in the employee profile.');
  const existingLogin=await this.db.user.findUnique({where:{email:loginEmail}});
  if(existingLogin&&existingLogin.id!==existing?.userId)throw new ConflictException('This login email is already assigned. Choose the linked employee or another email.');
  if(!existing&&await this.db.employee.findFirst({where:{businessId:b.id,email}}))throw new ConflictException('This employee already exists. Select their employee profile.');
  const adminDefaults={firstName:dto.firstName.trim(),middleName:dto.middleName||existing?.middleName||'',lastName:dto.lastName.trim(),phone:dto.phone||existing?.phone||'',address:dto.address||existing?.address||'',city:dto.city||existing?.city||'',state:dto.state||existing?.state||'',zip:dto.zip||existing?.zip||'',position:packetLabel(dto.formType),desiredSalary:dto.desiredSalary?.trim()||String(existing?.hourlyRate||existing?.salary||'')};
  if(!adminDefaults.desiredSalary)throw new BadRequestException('Enter the offered salary or rate when creating this invitation');
  const temporaryPassword=randomBytes(18).toString('base64url')+'Aa1!';
  const invitationPasswordHash=await bcrypt.hash(temporaryPassword,12);
  const passwordHash=!existing?.userId?await bcrypt.hash(randomBytes(32).toString('base64url'),12):undefined;
  const token=randomBytes(32).toString('base64url'),hash=tokenHash(token),expiresAt=new Date(Date.now()+14*86400000);
  let row:any;
  try {row=await this.db.$transaction(async tx=>{
   if(!existing&&await tx.employee.findFirst({where:{businessId:b.id,email}}))throw new ConflictException('This employee already exists. Select their employee profile.');
   const login=existing?.userId?existing.user!:await tx.user.create({data:{email:loginEmail,password:passwordHash!,firstName:dto.firstName.trim(),lastName:dto.lastName.trim(),role:'EMPLOYEE'}});
   const employee=existing?await tx.employee.update({where:{id:existing.id},data:{userId:login.id,officialEmail:loginEmail}}):await tx.employee.create({data:{businessId:b.id,userId:login.id,firstName:dto.firstName.trim(),lastName:dto.lastName.trim(),email,officialEmail:loginEmail,role:'EMPLOYEE',status:'ACTIVE',type:'ONBOARDING',workerType:dto.workerType,payType:'HOURLY',officerCategory:dto.formType==='SO'?'SO':dto.formType==='SPO_ARMED'?'ARMED_SPO':'UNARMED_SPO'}});
   await tx.employeeOnboarding.updateMany({where:{employeeId:employee.id,status:{in:['INVITED','IN_PROGRESS']}},data:{status:'REVOKED',tokenHash:null,activeKey:null}});
   const record=await tx.employeeOnboarding.create({data:{businessId:b.id,employeeId:employee.id,activeKey:`${b.id}:${employee.id}`,formType:dto.formType,workerType:dto.workerType,taxForm:dto.taxForm,schemaVersion:'2026-12-09-original',tokenHash:hash,encryptedAnswers:seal({invitationPasswordHash,adminDefaults}),expiresAt,createdByUserId:user.userId},include:{employee:{include:{user:{select:{email:true}}}}}});
   await tx.auditLog.create({data:{businessId:b.id,userId:user.userId,action:'ONBOARDING_INVITED',resource:'EmployeeOnboarding',resourceId:record.id}});
   return record;
  },{isolationLevel:'Serializable'});}catch(error:any){if(['P2002','P2034'].includes(error.code))throw new ConflictException('An employee, login or invitation was created at the same time. Refresh and try again.');throw error;}
  return this.sendInvitation(row,token,temporaryPassword);
 }
 private async sendInvitation(row:any,token:string,temporaryPassword:string){
  const origin=publicWebOrigin();
  const link=`${origin}/onboarding/employment#invite=${token}`;
  let emailSent=false;
  try{await this.mail.invite(row.employee.email,row.employee.firstName,row.employee.user.email,link,packetLabel(row.formType),temporaryPassword);await this.db.employeeOnboarding.update({where:{id:row.id},data:{invitationSentAt:new Date()}});emailSent=true;}catch{}
  return {invitation:this.summary(row),link,temporaryPassword,copyEmail:'career@unitedlinksecurity.com',emailSent,...(!emailSent?{deliveryError:'The invitation was created, but email delivery was not confirmed. Copy the private link or resend the invitation.'}:{})};
 }
 async reissue(user:any,id:string,businessId?:string){
  const b=await this.business(user,businessId);const row=await this.db.employeeOnboarding.findFirst({where:{id,businessId:b.id},include:{employee:{include:{user:{select:{email:true}}}}}});
  if(!row)throw new NotFoundException('Invitation not found');
  if(row.status==='SUBMITTED'||row.status==='REVOKED')throw new BadRequestException('Completed or revoked invitations cannot be reissued');
  const token=randomBytes(32).toString('base64url');
  const temporaryPassword=randomBytes(18).toString('base64url')+'Aa1!';
  const invitationPasswordHash=await bcrypt.hash(temporaryPassword,12);
  const changed=await this.db.employeeOnboarding.updateMany({where:{id,businessId:b.id,tokenHash:row.tokenHash,status:{in:['INVITED','IN_PROGRESS']}},data:{encryptedAnswers:seal({...unseal(row.encryptedAnswers),invitationPasswordHash}),tokenHash:tokenHash(token),expiresAt:new Date(Date.now()+14*86400000),invitationSentAt:null}});
  if(!changed.count)throw new ConflictException('The form status changed. Refresh the list.');
  return this.sendInvitation({...row,expiresAt:new Date(Date.now()+14*86400000)},token,temporaryPassword);
 }
 async revoke(user:any,id:string,businessId?:string){const b=await this.business(user,businessId);const changed=await this.db.employeeOnboarding.updateMany({where:{id,businessId:b.id,status:{in:['INVITED','IN_PROGRESS']}},data:{status:'REVOKED',tokenHash:null,activeKey:null}});if(!changed.count)throw new BadRequestException('Invitation is not open');return {ok:true};}
 async login(dto:OnboardingLoginDto){
  const row=await this.db.employeeOnboarding.findUnique({where:{tokenHash:tokenHash(dto.token)},include:{employee:{include:{user:true}},business:true}});
  if(!row||!row.tokenHash||!['INVITED','IN_PROGRESS'].includes(row.status)||row.expiresAt<new Date())throw new GoneException('This invitation has expired or has already been completed. Contact your administrator.');
  const user=row.employee.user;
  const invitationPasswordHash=unseal(row.encryptedAnswers).invitationPasswordHash;
  if(row.business.status!=='ACTIVE'||['ARCHIVED','TERMINATED'].includes(row.employee.status)||!user||user.email.toLowerCase()!==dto.email.trim().toLowerCase()||!await bcrypt.compare(dto.password,invitationPasswordHash||user.password))throw new UnauthorizedException('The login details do not match this invitation');
  const session=await this.jwt.signAsync({sub:user.id,invitationId:row.id,invitationHash:row.tokenHash,scope:'employment-onboarding'},{secret:sessionSecret(),expiresIn:'60m'});
  return {session};
 }
 private async session(authorization?:string){
  try{
   const payload=await this.jwt.verifyAsync((authorization||'').replace(/^Bearer /,''),{secret:sessionSecret()});
   if(payload.scope!=='employment-onboarding')throw new Error();
   const row=await this.db.employeeOnboarding.findUnique({where:{id:payload.invitationId},include:{employee:true,business:true}});
   if(!row||row.employee.userId!==payload.sub||['ARCHIVED','TERMINATED'].includes(row.employee.status)||row.tokenHash!==payload.invitationHash||row.business.status!=='ACTIVE'||!['INVITED','IN_PROGRESS'].includes(row.status)||row.expiresAt<new Date())throw new Error();
   return row;
  }catch{throw new UnauthorizedException('This form session has expired or the form is already submitted. Reopen your invitation to sign in again.');}
 }
 async form(authorization?:string){const row=await this.session(authorization);const saved=unseal(row.encryptedAnswers);return {id:row.id,packet:packetLabel(row.formType),formType:row.formType,workerType:row.workerType,taxForm:row.taxForm,expiresAt:row.expiresAt,schemaVersion:row.schemaVersion,sections:originalSections(row),originalLayout:originalLayout(row),pageCount:row.formType==='SO'?33:37,values:originalValues(row,lastFourValues({firstName:row.employee.firstName,lastName:row.employee.lastName,email:row.employee.email,...saved.adminDefaults,...saved.values,...(saved.adminDefaults?.desiredSalary?{desiredSalary:saved.adminDefaults.desiredSalary}:{}),position:saved.values?.position&&saved.values.position!==saved.adminDefaults?.position?saved.values.position:packetLabel(row.formType)})),signatureName:saved.signatureName||'',signatureData:saved.signatureData||''};}
 async pageImage(pageNumber:number,authorization?:string){const row=await this.session(authorization);if(!Number.isInteger(pageNumber)||pageNumber<1||pageNumber>(row.formType==='SO'?33:37))throw new BadRequestException('Invalid page');return readFileSync(join(__dirname,'assets','pages',`${row.formType==='SO'?'so':'spo'}-${pageNumber}.webp`));}
 async draftPdf(authorization?:string){const row=await this.session(authorization);const saved=unseal(row.encryptedAnswers);return completedOnboardingPdf({...this.summary(row),sections:originalSections(row),values:saved.values||{},signatureData:saved.signatureData,signatureName:saved.signatureName,signatureMethod:saved.signatureMethod});}
 async original(authorization?:string){const row=await this.session(authorization);return readFileSync(join(__dirname,'assets',row.formType==='SO'?'so-employment-clean.pdf':'spo-employment-clean.pdf'));}
 async save(authorization:string|undefined,dto:OnboardingAnswersDto,submit=false){
  const row=await this.session(authorization),sections=originalSections(row);
  const stored=unseal(row.encryptedAnswers);
  if(stored.adminDefaults?.desiredSalary&&dto.values.desiredSalary!==undefined&&dto.values.desiredSalary!==stored.adminDefaults.desiredSalary)throw new BadRequestException('The offered salary is set by your administrator and cannot be changed');
  dto={...dto,values:{...dto.values,...(dto.values.stateFilingStatus!==undefined?{stateFilingStatus:originalStateStatus(row,dto.values.stateFilingStatus)}:{}),...(stored.adminDefaults?.desiredSalary?{desiredSalary:stored.adminDefaults.desiredSalary}:{})}};
  const errors=validateAnswers(sections,dto.values,submit);
  if(submit){
   const expected=[dto.values.firstName,dto.values.middleName,dto.values.lastName].filter(Boolean).join(' ').trim().replace(/\s+/g,' ').toLowerCase();
   if(!dto.signatureName?.trim()||dto.signatureName.trim().replace(/\s+/g,' ').toLowerCase()!==expected)errors.signatureName='Type your full name as entered in Personal information, including your middle name if provided';
  }
  if(Object.keys(errors).length)throw new BadRequestException({message:'Please complete the highlighted fields',errors});
  const fields=sections.flatMap(s=>s.fields);const clean=Object.fromEntries(fields.filter(f=>visibleField(f,dto.values,fields)&&dto.values[f.id]!==undefined).map(f=>[f.id,dto.values[f.id]]));
  const encryptedAnswers=seal({legacyAnswers:{...stored.legacyAnswers,...Object.fromEntries(Object.entries(stored.values||{}).filter(([id])=>!fields.some(f=>f.id===id)))},adminDefaults:stored.adminDefaults,...(!submit?{invitationPasswordHash:unseal(row.encryptedAnswers).invitationPasswordHash}:{}),values:clean,signatureName:dto.signatureName?.trim().replace(/\s+/g,' ')||'',signatureMethod:'TYPED_NAME',signatureData:'',schemaVersion:row.schemaVersion});
  const completedFields=fields.filter(f=>visibleField(f,clean,fields)&&clean[f.id]!==undefined&&clean[f.id]!==''&&clean[f.id]!==false&&(!Array.isArray(clean[f.id])||(clean[f.id] as unknown[]).length)).length;
  await this.db.$transaction(async tx=>{
   const changed=await tx.employeeOnboarding.updateMany({where:{id:row.id,tokenHash:row.tokenHash,status:{in:['INVITED','IN_PROGRESS']},expiresAt:{gt:new Date()}},data:{encryptedAnswers,completedFields,status:submit?'SUBMITTED':'IN_PROGRESS',...(submit?{submittedAt:new Date(),signatureName:dto.signatureName!.trim(),tokenHash:null,activeKey:null}:{})}});
   if(!changed.count)throw new ConflictException('The invitation has expired, been replaced, or already been submitted');
   if(submit){
    const personalEmail=String(clean.email).trim().toLowerCase();
    const duplicate=await tx.employee.findFirst({where:{businessId:row.businessId,email:personalEmail,id:{not:row.employeeId}}});
    if(duplicate)throw new BadRequestException({message:'This personal email is already assigned to another employee',errors:{email:'Use your personal email address'}});
    await tx.employee.update({where:{id:row.employeeId},data:{firstName:String(clean.firstName).trim(),lastName:String(clean.lastName).trim(),middleName:String(clean.middleName||'').trim()||null,email:personalEmail,...(clean.dateOfBirth?{dateOfBirth:new Date(String(clean.dateOfBirth))}:{}),phone:String(clean.phone),address:String(clean.address),city:String(clean.city),state:String(clean.state),zip:String(clean.zip),emergencyContactName:String(clean.emergencyName),emergencyContactPhone:String(clean.emergencyPhone)}});
    await tx.auditLog.create({data:{businessId:row.businessId,userId:row.employee.userId,action:'ONBOARDING_SUBMITTED',resource:'EmployeeOnboarding',resourceId:row.id,details:JSON.stringify({schemaVersion:row.schemaVersion,formType:row.formType,signatureMethod:'TYPED_NAME'})}});
    await tx.notification.create({data:{userId:row.business.ownerId,type:'ONBOARDING',title:'Employment packet submitted',message:`${row.employee.firstName} ${row.employee.lastName} has completed their ${packetLabel(row.formType)} packet.`,metadata:JSON.stringify({businessId:row.businessId,employeeId:row.employeeId,actionUrl:'/dashboard/people/onboarding'})}});
   }
  });
  return {ok:true,status:submit?'SUBMITTED':'IN_PROGRESS',savedAt:new Date().toISOString(),completedFields};
 }
 private async ownEmployee(user:any){
  if(!user?.userId)throw new UnauthorizedException();
  const employee=await this.db.employee.findFirst({where:{userId:user.userId,...(user.businessId?{businessId:user.businessId}:{})},select:{id:true,businessId:true}});
  if(!employee)throw new NotFoundException('Employee profile not found');
  return employee;
 }
 async myCompleted(user:any){
  const employee=await this.ownEmployee(user);
  const rows=await this.db.employeeOnboarding.findMany({where:{employeeId:employee.id,businessId:employee.businessId,status:'SUBMITTED'},select:{id:true,formType:true,submittedAt:true},orderBy:{submittedAt:'desc'}});
  return rows.map(row=>({id:row.id,packet:packetLabel(row.formType),submittedAt:row.submittedAt}));
 }
 async myCompletedPdf(user:any,id:string){
  const employee=await this.ownEmployee(user);
  const row=await this.db.employeeOnboarding.findFirst({where:{id,employeeId:employee.id,businessId:employee.businessId,status:'SUBMITTED'},include:{employee:{include:{user:{select:{email:true}}}}}});
  if(!row)throw new NotFoundException('Completed employment record not found');
  const saved=unseal(row.encryptedAnswers);
  return completedOnboardingPdf({...this.summary(row),sections:row.schemaVersion==='2026-12-09-original'?originalSections(row):onboardingSections(row),values:saved.values||{},signatureName:saved.signatureName,signatureMethod:saved.signatureMethod,signatureData:saved.signatureData});
 }
 async adminRecord(user:any,id:string,businessId?:string){const b=await this.business(user,businessId);const row=await this.db.employeeOnboarding.findFirst({where:{id,businessId:b.id},include:{employee:{include:{user:{select:{email:true}}}}}});if(!row)throw new NotFoundException('Employment record not found');const {invitationPasswordHash,...answers}=unseal(row.encryptedAnswers);return {...this.summary(row),sections:row.schemaVersion==='2026-12-09-original'?originalSections(row):onboardingSections(row),...answers};}
 async pdf(user:any,id:string,businessId?:string){const record=await this.adminRecord(user,id,businessId);if(record.status!=='SUBMITTED')throw new BadRequestException('The employment packet has not been submitted');return completedOnboardingPdf(record);}
 async emailPdf(user:any,id:string,recipient:string,businessId?:string){
  const record=await this.adminRecord(user,id,businessId);
  if(record.status!=='SUBMITTED')throw new BadRequestException('Only a completed employment packet can be emailed');
  const to=recipient.trim().toLowerCase();
  if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to))throw new BadRequestException('Enter a valid recipient email');
  const pdf=await completedOnboardingPdf(record);
  try{await this.mail.completed(to,`${record.firstName} ${record.lastName}`,pdf);}catch{throw new BadRequestException('Email delivery was not confirmed. Verify the recipient before trying again.');}
  await this.db.auditLog.create({data:{businessId:record.businessId||user.businessId||businessId,userId:user.userId,action:'ONBOARDING_PDF_EMAILED',resource:'EmployeeOnboarding',resourceId:id,details:JSON.stringify({recipient:to})}});
  return {ok:true,recipient:to,message:'The completed PDF was accepted by the mail server.'};
 }
}
