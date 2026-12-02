import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { readFileSync } from 'fs';
import { join } from 'path';
export async function completedOnboardingPdf(record:any){
 const pdf=await PDFDocument.create();const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 let page:any,y=0;
 const printable=(s:string)=>s.replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/[^\x20-\x7e\n]/g,'?');
 const newPage=()=>{page=pdf.addPage([612,792]);y=735;page.drawText('UNITED LINK SECURITY AGENCY',{x:45,y,size:12,font:bold,color:rgb(.06,.11,.21)});y-=24;};
 const text=(value:string,size=10,strong=false)=>{const font=strong?bold:regular;for(const paragraph of printable(value).split('\n')){let line='';for(const word of paragraph.split(/\s+/)){const next=line?`${line} ${word}`:word;if(font.widthOfTextAtSize(next,size)>520&&line){if(y<55)newPage();page.drawText(line,{x:45,y,size,font});y-=size+5;line=word;}else line=next;}if(y<55)newPage();page.drawText(line,{x:45,y,size,font});y-=size+5;}};
 newPage();text('COMPLETED EMPLOYMENT RECORD',20,true);text(record.packet,13,true);text(`Employee: ${record.firstName} ${record.lastName}`);text(`Record: ${record.id}`);text(`Submitted: ${new Date(record.submittedAt).toISOString()}`);text(`Packet version: ${record.schemaVersion||'2026-12-02'}`);text('This signed digital record contains the employee responses and section acknowledgements. The original source packet follows as a reference; employer-only sections remain for administrative completion.');y-=12;
 for(const section of record.sections){if(y<110)newPage();text(section.title,13,true);for(const f of section.fields){const answer=record.values?.[f.id];if(answer===undefined||answer==='')continue;text(`${f.label}: ${Array.isArray(answer)?answer.join(', '):answer===true?'Acknowledged':String(answer)}`);}y-=12;}
 if(y<180)newPage();text('ELECTRONIC SIGNATURE',13,true);text(`Signed by: ${record.signatureName}`);text(`Signed at: ${new Date(record.submittedAt).toISOString()}`);
 if(record.signatureData){const image=await pdf.embedPng(Buffer.from(record.signatureData.split(',')[1],'base64'));page.drawImage(image,{x:45,y:y-75,width:230,height:70});y-=90;}
 const source=await PDFDocument.load(readFileSync(join(__dirname,'assets',record.formType==='SO'?'so-employment.pdf':'spo-employment.pdf')));
 for(const original of await pdf.copyPages(source,source.getPageIndices()))pdf.addPage(original);
 pdf.setTitle(`Employment record - ${record.firstName} ${record.lastName}`);pdf.setAuthor('United Link Security Agency');
 return Buffer.from(await pdf.save());
}
