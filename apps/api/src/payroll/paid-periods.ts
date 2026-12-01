export function payrollCalendarDay(value: Date | string, timeZone: string): string {
  const parts=new Intl.DateTimeFormat('en-US',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value));
  const get=(type:string)=>parts.find(part=>part.type===type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
