import {BadRequestException,ForbiddenException} from '@nestjs/common';
import {createHash} from 'crypto';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
export const portalSecret=()=>{if(!process.env.JWT_SECRET)throw Error('Client portal authentication is not configured');return createHash('sha256').update('client-portal:'+process.env.JWT_SECRET).digest('hex');};
export function jsonArray(value:unknown):string[]{try{const data=typeof value==='string'?JSON.parse(value):value;return Array.isArray(data)?data.filter(v=>typeof v==='string'):[];}catch{return [];}}
export function requirePortalPermission(account:any,permission:string){if(!jsonArray(account.permissions).includes(permission))throw new ForbiddenException('Your service provider has not enabled this section.');}
export function portalPage(query:any){const page=Number(query.page||1),size=Number(query.pageSize||25);if(!Number.isInteger(page)||page<1||page>100000||![10,25,50].includes(size))throw new BadRequestException('Choose a valid page and page size.');return {page,pageSize:size,skip:(page-1)*size,take:size};}
function boundary(day:string,zone:string){
 const desired=Date.parse(day+'T00:00:00Z');let instant=desired;
 for(let i=0;i<3;i++){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(instant));const n=(type:string)=>Number(parts.find(p=>p.type===type)?.value);instant+=desired-Date.UTC(n('year'),n('month')-1,n('day'),n('hour'),n('minute'),n('second'));}
 return new Date(instant);
}
export function portalDates(query:any,required=false){
 const zone=String(query.timeZone||'America/New_York');
 try{new Intl.DateTimeFormat('en-US',{timeZone:zone});}catch{throw new BadRequestException('Choose a valid report time zone.');}
 if(!query.from&&!query.to){if(required)throw new BadRequestException('Choose a report date range.');return undefined;}
 const day=(v:any)=>{const s=String(v||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)throw new BadRequestException('Enter valid report dates.');return s;};
 const from=day(query.from),to=day(query.to),span=(Date.parse(to)-Date.parse(from))/86400000;
 if(span<0||span>366)throw new BadRequestException('Choose a report period of no more than one year.');
 return {gte:boundary(from,zone),lt:boundary(new Date(Date.parse(to)+86400000).toISOString().slice(0,10),zone)};
}
export function portalCsv(rows:any[][]){return '\uFEFF'+rows.map(row=>row.map(value=>{let s=value==null?'':String(value);if(/^(?:\s*[=+@\-]|[\t\r\n])/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}).join(',')).join('\r\n');}
export function portalReportPdf(provider:string,title:string,fields:[string,string][]){
 const doc=new jsPDF();doc.setFillColor(15,23,42);doc.rect(0,0,210,43,'F');doc.setTextColor(255);doc.setFontSize(18);doc.text(provider.slice(0,70),16,18);doc.setFontSize(11);doc.text('CLIENT SERVICES · CONFIDENTIAL',16,29);doc.setTextColor(15,23,42);doc.setFontSize(19);doc.text(title,16,58);
 autoTable(doc,{startY:68,head:[['Field','Details']],body:fields,theme:'striped',headStyles:{fillColor:[30,58,95]},styles:{fontSize:10,cellPadding:4},columnStyles:{0:{cellWidth:43}},margin:{left:16,right:16}});
 return Buffer.from(doc.output('arraybuffer'));
}
