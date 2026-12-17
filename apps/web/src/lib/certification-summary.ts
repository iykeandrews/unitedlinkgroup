export const certificationDay = () => new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'});
export function expiryDays(value?:string|null,today=certificationDay()){
 if(!value)return null;
 return Math.round((Date.parse(value.slice(0,10)+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
}
export function certificationStatus(record:{status:string;expiryDate?:string|null},today=certificationDay()){
 const days=expiryDays(record.expiryDate,today);
 return days===null?record.status:days<0?'EXPIRED':'ACTIVE';
}
export function certificationSummary(records:{status:string;expiryDate?:string|null}[],today=certificationDay()){
 const result={total:records.length,active:0,expiringSoon:0,expired:0,pending:0,bands:[0,0,0,0]};
 for(const record of records){
  const status=certificationStatus(record,today),days=expiryDays(record.expiryDate,today);
  if(status==='EXPIRED')result.expired++;
  else if(status==='ACTIVE'){result.active++;if(days!==null&&days>=0){result.bands[days<=30?0:days<=60?1:days<=90?2:3]++;if(days<=90)result.expiringSoon++;}}
  else result.pending++;
 }
 return result;
}
export function certificationPage<T>(rows:T[],page:number,size:number){
 const pages=Math.max(1,Math.ceil(rows.length/size)),current=Math.max(1,Math.min(page,pages));
 return {pages,current,items:rows.slice((current-1)*size,current*size),start:rows.length?(current-1)*size+1:0,end:Math.min(current*size,rows.length)};
}
