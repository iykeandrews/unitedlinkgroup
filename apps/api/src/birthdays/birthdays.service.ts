import { ForbiddenException, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { BirthdayMailer } from './birthday-mailer';
import { birthdayCalendar, birthdayEligibleStatuses, isBirthday } from './birthday-calendar';

const mailId = (employeeId: string, year: number) => `birthday-email-${employeeId}-${year}`;
const validEmail = (value: string) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value.trim());

@Injectable()
export class BirthdaysService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BirthdaysService.name);
  private running = false;
  constructor(private db: PrismaService, private mailer: BirthdayMailer, private notifications: NotificationsService) {}

  onApplicationBootstrap() { void this.processBirthdays().catch(() => this.logger.error('Birthday automation could not start')); }

  private async candidates(businessId: string, today: ReturnType<typeof birthdayCalendar>) {
    const employees = await this.db.employee.findMany({where:{businessId,status:{in:birthdayEligibleStatuses},dateOfBirth:{not:null}},select:{id:true,firstName:true,lastName:true,email:true,dateOfBirth:true,status:true}});
    return employees.filter(e => e.dateOfBirth && isBirthday(e.dateOfBirth,today));
  }

  async today(user: any, businessId?: string) {
    if(!['SUPER_ADMIN','BUSINESS_ADMIN','MANAGER'].includes(user.role)) throw new ForbiddenException('Administrator access required');
    const id = businessId || user.businessId;
    if (!id) throw new ForbiddenException('Select a business');
    const business = await this.db.business.findUnique({where:{id}});
    if (!business || business.status !== 'ACTIVE') throw new ForbiddenException('Business unavailable');
    if(user.role !== 'SUPER_ADMIN' && business.ownerId !== user.userId) {
      const membership = await this.db.employee.findFirst({where:{businessId:id,userId:user.userId,status:{in:birthdayEligibleStatuses}}});
      if(!membership) throw new ForbiddenException('Administrator access required');
    }
    const today = birthdayCalendar(new Date(),business.settings);
    const employees = await this.candidates(id,today);
    const logs = await this.db.auditLog.findMany({where:{id:{in:employees.map(e=>mailId(e.id,today.year))}},select:{id:true,action:true,createdAt:true}});
    return {date:today.date,timeZone:today.zone,birthdays:employees.map(e=>{
      const log=logs.find(l=>l.id===mailId(e.id,today.year));
      const interrupted=log?.action==='BIRTHDAY_SENDING' && Date.now()-log.createdAt.getTime()>10*60*1000;
      return {id:e.id,firstName:e.firstName,lastName:e.lastName,emailStatus:!validEmail(e.email)?'MISSING_EMAIL':log?.action==='BIRTHDAY_SENT'?'SENT':log?.action==='BIRTHDAY_REVIEW'||interrupted?'NEEDS_REVIEW':log?.action==='BIRTHDAY_RETRY'?'RETRYING':log?.action==='BIRTHDAY_FAILED'?'FAILED':log?'SENDING':'SCHEDULED'};
    })};
  }

  @Cron('* * * * *')
  async processBirthdays(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      const businesses = await this.db.business.findMany({where:{status:'ACTIVE'},select:{id:true,name:true,ownerId:true,settings:true}});
      for(const business of businesses) {
        try {
          const today = birthdayCalendar(now,business.settings);
          const employees = await this.candidates(business.id,today);
          if(!employees.length) continue;
          const admins = await this.db.employee.findMany({where:{businessId:business.id,status:{in:birthdayEligibleStatuses},user:{role:{in:['BUSINESS_ADMIN','MANAGER']}},userId:{not:null}},select:{userId:true}});
          const recipients = [...new Set([business.ownerId,...admins.map(a=>a.userId!)])];
          for(const employee of employees) {
            for(const userId of recipients) {
              const id='birthday-notice-'+createHash('sha256').update(`${business.id}:${employee.id}:${today.year}:${userId}`).digest('hex');
              const title=`Happy Birthday, ${employee.firstName}!`,message=`Today is ${employee.firstName} ${employee.lastName}’s birthday. Join us in wishing them a wonderful day.`;
              const metadata={kind:'BIRTHDAY',businessId:business.id,employeeId:employee.id,date:today.date,actionUrl:'/dashboard/people'};
              try {
                await this.db.notification.create({data:{id,userId,type:'BIRTHDAY',title,message,metadata:JSON.stringify(metadata)}});
                await this.notifications.sendPush(userId,{type:'BIRTHDAY',title,message,metadata});
              } catch(error:any) { if(error.code!=='P2002') this.logger.warn('Birthday admin notice could not be delivered'); }
            }
            if(!validEmail(employee.email)) continue;
            try { await this.deliver(employee,business,today.year); }
            catch { this.logger.warn(`Birthday email for employee ${employee.id} could not be attempted; will retry`); }
          }
        } catch { this.logger.error(`Birthday automation failed for business ${business.id}; will retry at the next check`); }
      }
    } finally { this.running=false; }
  }

  private async deliver(employee: {id:string;firstName:string;email:string}, business: {id:string;name:string}, year: number) {
    const id=mailId(employee.id,year);
    const existing=await this.db.auditLog.findUnique({where:{id}});
    if(existing && existing.action!=='BIRTHDAY_RETRY') return;
    let attempts=0;
    try { attempts=JSON.parse(existing?.details || '{}').attempts || 0; } catch {}
    if(attempts>=3) return;
    // Verify connection before claiming; temporary connection/configuration failures remain retryable.
    const sender=this.mailer.prepare();
    try {
      await sender.verify();
      const details=JSON.stringify({year,attempts:attempts+1,startedAt:new Date().toISOString()});
      if(existing) {
        const claim=await this.db.auditLog.updateMany({where:{id,action:'BIRTHDAY_RETRY',details:existing.details},data:{action:'BIRTHDAY_SENDING',details}});
        if(!claim.count) return;
      } else {
        try { await this.db.auditLog.create({data:{id,businessId:business.id,resource:'EMPLOYEE',resourceId:employee.id,action:'BIRTHDAY_SENDING',details}}); }
        catch(error:any) { if(error.code==='P2002') return; throw error; }
      }
      // Recheck employment immediately before sending, including changes since this run began.
      const current=await this.db.employee.findUnique({where:{id:employee.id},select:{status:true,email:true}});
      if(!current || !birthdayEligibleStatuses.includes(current.status) || !validEmail(current.email)) {
        await this.db.auditLog.update({where:{id},data:{action:'BIRTHDAY_SKIPPED'}}); return;
      }
      try {
        const result=await sender.send(current.email.trim(),employee.firstName,business.name);
        if(!result.accepted?.length) throw new Error('No confirmed recipient acceptance');
        await this.db.auditLog.update({where:{id},data:{action:'BIRTHDAY_SENT',details:JSON.stringify({year,attempts:attempts+1,sentAt:new Date().toISOString()})}});
      } catch(error:any) {
        // Only an explicit SMTP rejection is safe to resend automatically. An uncertain outcome needs review.
        const rejected=Number(error.responseCode)>=400;
        await this.db.auditLog.update({where:{id},data:{action:rejected?(attempts+1<3?'BIRTHDAY_RETRY':'BIRTHDAY_FAILED'):'BIRTHDAY_REVIEW'}});
        this.logger.warn(`Birthday email ${id} was not confirmed; ${rejected?'SMTP rejected delivery':'administrator review required'}`);
      }
    } finally { sender.close(); }
  }
}
