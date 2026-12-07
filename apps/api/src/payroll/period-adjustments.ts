import { BadRequestException } from "@nestjs/common";
export function payrollPeriodKey(payroll: any) {
  const fmt = new Intl.DateTimeFormat("en-CA", {timeZone: payroll.calendarTimeZone || "UTC",year:"numeric",month:"2-digit",day:"2-digit"});
  return fmt.format(new Date(payroll.periodStart))+"|"+fmt.format(new Date(payroll.periodEnd));
}
export async function approvedPeriodAdjustments(db: any, payroll: any) {
  const record = await db.auditLog.findFirst({where:{businessId:payroll.businessId,resource:"FINANCE_SUMMARY_WORKER_REVIEW",resourceId:payrollPeriodKey(payroll),action:"SAVE"},orderBy:[{createdAt:"desc"},{id:"desc"}]});
  if (!record?.details) return new Map<string, any>();
  const details=JSON.parse(record.details);
  if (details.approved !== true || details.scope !== "APPROVED_PAYROLL") return new Map<string, any>();
  const entries=new Map<string,any>();
  for (const entry of details.entries || []) {
    if (!entry.employeeId || entries.has(entry.employeeId) || [entry.gross,entry.hours,entry.deductions].some(v=>v !== undefined && (typeof v !== "number" || !Number.isFinite(v) || v<0))) throw new BadRequestException("Invalid approved period adjustment.");
    entries.set(entry.employeeId,{...entry,reference:record.id});
  }
  return entries;
}
export function fixedPeriodEarnings(entry: any) {
  if (entry?.gross === undefined) return null;
  if (entry.hours === undefined || entry.hours <= 0) throw new BadRequestException("Approved fixed pay requires the approved hours for this period.");
  return {regularHours:entry.hours,overtimeHours:0,regularPay:entry.gross,overtimePay:0,grossPay:entry.gross,bonus:0,commission:0,reimbursement:0};
}
export function applyPeriodDeduction(auto: any, entry: any, available: number) {
  if (entry?.deductions === undefined) return auto;
  const included=(auto.deductionDetails.loans || []).filter((r:any)=>(entry.includedLoanIds || []).includes(r.loanId)).reduce((n:number,r:any)=>n+r.amount,0);
  const extra=Math.max(0,entry.deductions-included),total=Math.round((auto.totalDeductions+extra)*100)/100;
  if (total>available) throw new BadRequestException("Approved period deductions exceed available wages.");
  return {totalDeductions:total,deductionDetails:{...auto.deductionDetails,otherPostTax:extra,periodAdjustment:{reference:entry.reference,approved:true,amount:entry.deductions,additionalAmount:extra,includedLoanIds:entry.includedLoanIds || []}}};
}
