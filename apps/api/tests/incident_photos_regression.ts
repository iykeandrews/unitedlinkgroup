import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {reportPhotos} from '../src/incident-reports/report-photos';
import {IncidentReportsService} from '../src/incident-reports/incident-reports.service';
async function main(){
 const photo=Buffer.from('synthetic-photo-bytes');let reads=0,sends=0,mail:any;const events:any[]=[];
 const storage:any={isS3Enabled:()=>true,getStoredFileStream:async(key:string)=>{assert.equal(key,'incident-sample.jpg');reads++;return {body:Readable.from([photo])};}};
 const report:any={id:'sample',reportNumber:'IR-SAMPLE',businessId:'business',type:'THEFT',title:'Sample report',description:'Sample only',date:new Date(),location:{name:'Sample location',incidentReportEmails:'["client@example.test","manager@example.test"]',incidentReportCcEmails:'["office@example.test"]'},evidence:[{kind:'IMAGE',filename:'incident-sample.jpg',url:'/uploads/incident-sample.jpg',originalName:'door.jpg',mimeType:'image/jpeg'},{kind:'VIDEO',filename:'incident-video.mp4',originalName:'video.mp4',mimeType:'video/mp4'}],images:'["/uploads/incident-sample.jpg"]'};
 const attachments=await reportPhotos(report,storage);assert.equal(reads,1,'legacy image and evidence must not duplicate');assert.equal(attachments.length,1);assert.deepEqual(attachments[0].content,photo);assert.equal(attachments[0].filename,'door.jpg');
 const db:any={business:{findUnique:async()=>({name:'Sample Agency'})},incidentTimelineEvent:{create:async(v:any)=>events.push(v.data)}};
 const service=new IncidentReportsService(db,{} as any,{send:async(args:any)=>{sends++;mail=args;}} as any,storage);
 service.findOne=async()=>report;
 assert.equal((await service.deliverToClient('sample',{role:'SUPER_ADMIN',userId:'admin'})).status,'SENT');
 assert.equal(mail.to,'client@example.test');for(const recipient of ['manager@example.test','office@example.test','reports@unitedlinksecurity.com','unitedlink2019@gmail.com'])assert.ok(mail.cc.includes(recipient));
 assert.equal(mail.attachments.length,2);assert.equal(mail.attachments[0].contentType,'application/pdf');assert.deepEqual(mail.attachments[1].content,photo);assert.ok(mail.text.includes('1 report photo'));assert.ok(mail.html.includes('1 report photo'));assert.equal(JSON.parse(events[events.length-1].payload).photoCount,1);
 storage.getStoredFileStream=async()=>{throw Error('Missing image');};
 assert.equal((await service.deliverToClient('sample',{userId:'admin'})).status,'FAILED');assert.equal(sends,1,'do not send a report that silently omits a missing photo');
 for(const url of ['https://example.test/private.jpg','../../private.jpg','/uploads/../private.jpg'])await assert.rejects(()=>reportPhotos({images:[url]},storage),/unavailable/);
 assert.deepEqual(await reportPhotos({evidence:[],images:null},storage),[]);
 storage.getStoredFileStream=async()=>({body:Readable.from([Buffer.alloc(18*1024*1024)])});await assert.rejects(()=>reportPhotos(report,storage),/limit/);
 console.log('Incident photo regressions passed: PDF and photo bytes, every recipient, deduplication, failure handling, object key restrictions and size limit. No emails sent.');
}
main().catch(error=>{console.error(error);process.exitCode=1});
