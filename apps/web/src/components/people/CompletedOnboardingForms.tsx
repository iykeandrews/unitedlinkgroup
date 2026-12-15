'use client';
import { useEffect, useState } from 'react';
import api from '../../lib/api';
type Packet = {id:string;packet:string;submittedAt:string};
export function CompletedOnboardingForms(){
 const [items,setItems]=useState<Packet[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState<string|null>(null);
 const load=async()=>{setLoading(true);setError('');try{const res=await api.get('/onboarding/my-completed');setItems(res.data);}catch(e:any){if(e?.response?.status!==404)setError('Unable to load completed onboarding forms. Please retry.');}finally{setLoading(false);}};
 useEffect(()=>{load();},[]);
 const download=async(item:Packet)=>{setBusy(item.id);setError('');try{const res=await api.get(`/onboarding/my-completed/${item.id}/pdf`,{responseType:'blob'});const url=URL.createObjectURL(new Blob([res.data],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=`completed-onboarding-${item.id}.pdf`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}catch{setError('Unable to download your completed form. Please retry.');}finally{setBusy(null);}};
 return <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-6">
 <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Completed onboarding forms</h2>
 <p className="mt-1 text-sm text-slate-500">Download your submitted employment packet, including your answers and signature. Your copy remains available after the invitation expires.</p>
 {loading?<p className="mt-4 text-slate-500">Loading completed forms…</p>:!items.length&&!error?<p className="mt-4 text-slate-500">Your completed packet will appear here after you submit it.</p>:null}
 {!!error&&<p role="alert" className="mt-4 text-red-600">{error} <button onClick={load} className="underline">Retry</button></p>}
 <div className="divide-y divide-slate-200 dark:divide-slate-700">{items.map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-4 py-4"><div><p className="font-medium text-slate-900 dark:text-white">{item.packet}</p><p className="text-sm text-slate-500">Submitted {new Date(item.submittedAt).toLocaleDateString('en-US',{timeZone:'America/New_York'})}</p></div><button disabled={busy!==null} onClick={()=>download(item)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy===item.id?'Downloading…':'Download completed PDF'}</button></div>)}</div>
 </section>;
}
