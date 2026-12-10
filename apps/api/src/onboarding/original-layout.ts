import {readFileSync} from 'fs';
import {join} from 'path';
import {onboardingSections, Packet} from './onboarding-schema';
export type Placement={field:string;page:number;x:number;y:number;width:number;height:number;option?:string;label?:string;ack?:string;when?:{field:string;value:string}};
const layouts=JSON.parse(readFileSync(join(__dirname,'assets','original-layout.json'),'utf8'));
export const marylandMarriedRate='Married / surviving spouse / unmarried head of household';
export function originalStateStatus(packet:Packet,value:unknown){return packet.taxForm==='MD'&&['Married filing jointly','Head of household'].includes(String(value))?marylandMarriedRate:value;}
export function originalLayout(packet:Packet):Placement[]{const start=packet.formType==='SO'?18:24;return layouts[packet.formType==='SO'?'so':'spo'].filter((p:Placement)=>p.page<start||p.page>start+13||(packet.workerType==='CONTRACTOR_1099'?p.page>=start+8:p.page<start+4||packet.taxForm==='DC'&&p.page>=start+4&&p.page<start+6||packet.taxForm==='MD'&&p.page>=start+6&&p.page<start+8)).map((p:Placement)=>packet.taxForm==='MD'&&p.field==='stateFilingStatus'&&p.option==='Married filing jointly'?{...p,option:marylandMarriedRate}:p);}
export function originalSections(packet:Packet){return onboardingSections(packet).map(s=>({...s,fields:s.fields.filter(f=>new Set(originalLayout(packet).map(p=>p.field)).has(f.id)||f.type==='acknowledgement').map(f=>{if(packet.taxForm==='MD'&&f.id==='stateFilingStatus')return {...f,options:['Single',marylandMarriedRate,'Married filing separately']};if(f.id==='w9ForeignOwners')return {...f,required:false,hint:'Leave line 3b unchecked when it does not apply.'};if(f.id==='w4MultipleJobs')return {...f,required:false,hint:'Leave the Step 2(c) box unchecked when it does not apply.'};if(f.id==='desiredSalary')return {...f,readOnly:true,label:'Offered salary / rate (set by administrator)'};if(f.type==='ssn')return {...f,type:'ssnLast4',label:f.id==='w9Tin'?'Taxpayer ID — last 4 digits only':'SSN — last 4 digits only',hint:'Enter only the final four digits. Do not enter the full number.'};if(f.id==='driversLicense'){const {when,...rest}=f;return rest;}if(f.id.startsWith('job')){const {when,...rest}=f;return {...rest,required:false};}return f;})}));}
export function originalValue(field:string,record:any):string{
 const v=record.values||{};
 if(field==='@signature')return record.signatureData||'';
 if(field==='@fullName')return [v.firstName,v.middleName,v.lastName].filter(Boolean).join(' ');
 if(field==='@fullAddress')return [v.address,v.city,v.state,v.zip].filter(Boolean).join(', ');
 if(field==='@cityStateZip')return [v.city,v.state,v.zip].filter(Boolean).join(', ');
 if(field==='@date')return record.submittedAt?new Date(record.submittedAt).toLocaleDateString('en-US',{timeZone:'America/New_York'}):'';
 if(field==='ssn'||field==='w9Tin'){const last=String(v[field]||'').replace(/\D/g,'').slice(-4);return last?'***-**-'+last:'';}
 const answer=v[field];return answer===undefined?'':Array.isArray(answer)?answer.join(', '):answer===true?'Acknowledged':String(answer);
}

export function lastFourValues(values:any){const out={...(values||{})};for(const id of ['ssn','w9Tin'])if(out[id])out[id]=String(out[id]).replace(/\D/g,'').slice(-4);return out;}

export function originalValues(packet:Packet,values:any){const ids=new Set(originalSections(packet).flatMap(s=>s.fields.map(f=>f.id)));return Object.fromEntries(Object.entries(values).filter(([id])=>ids.has(id)).map(([id,value])=>[id,id==='stateFilingStatus'?originalStateStatus(packet,value):value]));}
