import {createReadStream} from 'fs';
import {basename, extname} from 'path';
import {UploadsService} from '../uploads/uploads.service';

const types:Record<string,string>={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.gif':'image/gif','.heic':'image/heic','.heif':'image/heif'};
export async function reportPhotos(report:any,uploads:UploadsService){
 const files=new Map<string,{filename:string;contentType:string}>();
 const add=(file:any)=>{
  const name=String(file.originalName||file.filename||file.url||'');
  if(file.kind!=='IMAGE'&&!String(file.mimeType||'').startsWith('image/')&&!types[extname(name).toLowerCase()])return;
  const raw=String(file.filename||file.url||'');
  const key=raw.startsWith('/uploads/')?raw.slice(9):raw;
  // Read only application-managed objects, never remote URLs or filesystem paths.
  if(!/^incident-[a-zA-Z0-9._-]+$/.test(key)||basename(key)!==key)throw Error('A report photo is unavailable');
  if(files.has(key))return;
  files.set(key,{filename:basename(name).replace(/[\r\n]/g,'')||key,contentType:types[extname(name).toLowerCase()]||'application/octet-stream'});
 };
 for(const file of report.evidence||[])add(file);
 const images=typeof report.images==='string'?JSON.parse(report.images||'[]'):report.images||[];
 for(const url of images)add({url,kind:'IMAGE'});
 const attachments:Array<{filename:string;content:Buffer;contentType:string}>=[];let total=0;
 for(const [key,file] of files){
  const stream=uploads.isS3Enabled()?(await uploads.getStoredFileStream(key)).body:createReadStream(uploads.getLocalFilePath(key));
  const chunks:Buffer[]=[];
  try{for await(const chunk of stream as AsyncIterable<Uint8Array>){const data=Buffer.from(chunk);total+=data.length;if(total>17*1024*1024)throw Error('Report photos exceed the email attachment limit');chunks.push(data);}}
  finally{if(typeof (stream as any).destroy==='function')(stream as any).destroy();}
  const content=Buffer.concat(chunks);if(!content.length)throw Error('A report photo is empty');
  attachments.push({...file,content});
 }
 return attachments;
}
