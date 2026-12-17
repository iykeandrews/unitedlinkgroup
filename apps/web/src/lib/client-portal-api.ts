import axios from 'axios';
const clientPortalApi=axios.create({baseURL:'/api/client-portal',withCredentials:true,headers:{'Content-Type':'application/json'}});
export const portalError=(error:any,fallback='Unable to complete this request. Please try again.')=>{
 const message=error?.response?.data?.message;
 return Array.isArray(message)?message.join('. '):typeof message==='string'?message:fallback;
};
export async function downloadClientDocument(path:string,filename:string){
 const response=await clientPortalApi.get(path,{responseType:'blob'});
 const url=URL.createObjectURL(response.data),anchor=document.createElement('a');anchor.href=url;anchor.download=filename;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export default clientPortalApi;
