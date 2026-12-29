import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import {readFileSync} from 'fs';
import {join} from 'path';
import {visibleField} from './onboarding-schema';
import {originalLayout,originalValue,originalStateStatus} from './original-layout';
export async function completedOnboardingPdf(record:any){
 const pdf=await PDFDocument.load(readFileSync(join(__dirname,'assets',record.formType==='SO'?'so-employment-clean.pdf':'spo-employment-clean.pdf')));
 const font=await pdf.embedFont(StandardFonts.Helvetica),signatureFont=await pdf.embedFont(StandardFonts.HelveticaOblique),allowed=new Set((record.sections||[]).flatMap((s:any)=>s.fields.map((f:any)=>f.id)));
 const overflow:Array<{label:string;text:string}> = [];
 const clean=(s:string)=>s.replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/[^\x20-\x7e\n]/g,'?');
 let image:any;if(record.signatureMethod!=='TYPED_NAME'&&record.signatureData)image=await pdf.embedPng(Buffer.from(record.signatureData.split(',')[1],'base64'));
 for(const p of originalLayout(record)){
  if(!p.field.startsWith('@')&&!allowed.has(p.field)||p.ack&&!record.values?.[p.ack])continue;
  const field=(record.sections||[]).flatMap((s:any)=>s.fields).find((f:any)=>f.id===p.field);
  if(field&&!visibleField(field,record.values||{},(record.sections||[]).flatMap((s:any)=>s.fields)))continue;
  if(p.ack==='photoConsent'&&record.values?.photoConsent!=='I consent')continue;
  if(p.when&&record.values?.[p.when.field]!==p.when.value)continue;
  const page=pdf.getPage(p.page-1),height=page.getHeight();
  if(p.field==='@signature'){
   if(record.signatureMethod==='TYPED_NAME'&&record.signatureName){const name=clean(record.signatureName),size=Math.min(12,p.height-1,(p.width-2)/signatureFont.widthOfTextAtSize(name,1));page.drawText(name,{x:p.x+1,y:height-p.y-size,size,font:signatureFont,color:rgb(.05,.16,.28)});}
   else if(image)page.drawImage(image,{x:p.x,y:height-p.y-p.height,width:p.width,height:p.height});
   continue;
  }
  if(p.label)page.drawText(clean(p.label),{x:p.x,y:height-p.y+3,size:7,font,color:rgb(.15,.2,.35)});
  const value=p.field==='stateFilingStatus'?originalStateStatus(record,record.values?.[p.field]):record.values?.[p.field];
  if(p.option){page.drawRectangle({x:p.x,y:height-p.y-p.height,width:p.width,height:p.height,borderWidth:.6,borderColor:rgb(.35,.4,.65),color:rgb(1,1,1)});if(value!==p.option&&!(Array.isArray(value)&&value.includes(p.option)))continue;page.drawText('X',{x:p.x+1,y:height-p.y-p.height+1,size:Math.min(10,p.height-2),font,color:rgb(.05,.16,.28)});continue;}
  let text=clean(originalValue(p.field,record));if(!text)continue;if(p.field==='stateExempt')text=value==='Yes'?'EXEMPT':'';if(!text)continue;
  const wrap=(size:number)=>{const lines:string[]=[];let line='';for(const word of text.split(/\s+/)){const next=line?line+' '+word:word;if(font.widthOfTextAtSize(next,size)>p.width-3&&line){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);return lines;};
  let size=10,lines=wrap(size);while(size>5&&(lines.length*(size+1)>p.height||lines.some(l=>font.widthOfTextAtSize(l,size)>p.width))){size-=.5;lines=wrap(size);}
  if(lines.length*(size+1)>p.height){overflow.push({label:field?.label||p.label||p.field,text});continue;}
  lines.forEach((line,i)=>page.drawText(line,{x:p.x+1,y:height-p.y-size-i*(size+1),size,font,color:rgb(.05,.16,.28)}));
 }
 if(overflow.length){
  const width=612,height=792,margin=48,lineSize=10,lineHeight=14,bodyWidth=width-margin*2;
  let page:any,y=height-margin;
  const addPage=()=>{page=pdf.addPage([width,height]);y=height-margin;page.drawText('UNITED LINK SECURITY AGENCY',{x:margin,y,size:12,font,color:rgb(.05,.16,.28)});y-=28;};
  addPage();page.drawText('Additional employment form responses',{x:margin,y,size:16,font,color:rgb(.05,.16,.28)});y-=26;
  const wrap=(text:string)=>{const lines:string[]=[];let line='';for(const word of text.split(/\s+/)){const next=line?line+' '+word:word;if(font.widthOfTextAtSize(next,lineSize)>bodyWidth&&line){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);return lines;};
  for(const item of overflow){
   if(y<margin+lineHeight*2){addPage();}
   page.drawText(item.label,{x:margin,y,size:10,font,color:rgb(.05,.16,.28)});y-=lineHeight;
   for(const line of wrap(item.text)){if(y<margin+lineHeight){addPage();}page.drawText(line,{x:margin,y,size:lineSize,font,color:rgb(.15,.2,.3)});y-=lineHeight;}
   y-=10;
  }
 }
 pdf.setTitle('Employment record - '+record.firstName+' '+record.lastName);pdf.setAuthor('United Link Security Agency');return Buffer.from(await pdf.save());
}
