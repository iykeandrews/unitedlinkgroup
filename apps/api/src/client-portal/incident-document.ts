import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { resolveInvoiceLogo } from '../invoices/invoice-logo';

export async function clientIncidentDocument(business:any, report:any, clientName:string) {
 const doc=new jsPDF(), navy:[number,number,number]=[16,34,57],muted:[number,number,number]=[100,116,139];
 const logo=await resolveInvoiceLogo(business);
 const zone=report.location?.timeZone||'America/New_York';
 const date=(value:any)=>value?new Date(value).toLocaleString('en-US',{timeZone:zone,month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}):'Not recorded';
 const header=()=>{doc.setFillColor(...navy);doc.rect(0,0,210,3,'F');if(logo){const p=doc.getImageProperties(logo.dataUrl),scale=Math.min(70/p.width,18/p.height);doc.addImage(logo.dataUrl,logo.format,16,10,p.width*scale,p.height*scale);}doc.setFont('helvetica','bold');doc.setFontSize(10);doc.setTextColor(...navy);doc.text(doc.splitTextToSize(business.name||'Security service provider',105),16,35);doc.setFontSize(8);doc.setTextColor(...muted);doc.text('CONFIDENTIAL | CLIENT INCIDENT REPORT',194,16,{align:'right'});doc.text(String(report.reportNumber||'Incident report'),194,23,{align:'right'});doc.setDrawColor(225,232,239);doc.line(16,42,194,42);};
 header();doc.setTextColor(...navy);doc.setFont('helvetica','bold');doc.setFontSize(20);const title=doc.splitTextToSize(report.title||'Incident report',178);doc.text(title,16,54);
 autoTable(doc,{startY:59+(title.length-1)*8,body:[['PREPARED FOR',clientName],['SERVICE LOCATION',report.location?.name||'Not recorded'],['AREA',report.buildingArea||'Not recorded'],['INCIDENT TIME',date(report.incidentAt||report.date)],['REPORTED',date(report.reportedAt)],['TIME ZONE',zone],['CLASSIFICATION',String(report.type||'Not recorded')+' / '+String(report.severity||'Not recorded')],['REPORT STATUS',report.status||'Not recorded']],theme:'plain',styles:{fontSize:9,cellPadding:3,textColor:navy},columnStyles:{0:{cellWidth:43,fontStyle:'bold',textColor:muted}},margin:{left:16,right:16,top:49,bottom:25},didDrawPage:()=>{if(doc.getNumberOfPages()>1)header();}});
 for(const [heading,content] of [['Incident summary',report.description||'No summary recorded.'],['Response and actions',report.responseAction||'No additional response recorded.']]){
  autoTable(doc,{startY:(doc as any).lastAutoTable.finalY+8,head:[[heading]],body:[[content]],theme:'plain',headStyles:{fillColor:navy,textColor:255,fontSize:10,fontStyle:'bold',cellPadding:4},styles:{fontSize:10,cellPadding:4,textColor:navy,overflow:'linebreak',minCellHeight:15},margin:{left:16,right:16,top:49,bottom:25},didDrawPage:()=>{if(doc.getNumberOfPages()>1)header();}});
 }
 const pages=doc.getNumberOfPages();for(let page=1;page<=pages;page++){doc.setPage(page);doc.setDrawColor(225,232,239);doc.line(16,277,194,277);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(...muted);doc.text('Shared by your security service provider. Confidential client copy.',16,284);doc.text(page+' / '+pages,194,284,{align:'right'});}
 return Buffer.from(doc.output('arraybuffer'));
}
