'use client';
import { useEffect, useRef, useState } from 'react';
import { Cake, X } from 'lucide-react';
import api from '@/lib/api';

type Birthday = {id:string;firstName:string;lastName:string;emailStatus:string};
type BirthdayData = {date:string;timeZone:string;birthdays:Birthday[]};
const statusLabel:Record<string,string> = {SENT:'Birthday email sent',SCHEDULED:'Birthday email scheduled from midnight',MISSING_EMAIL:'Personal email missing or invalid',SENDING:'Delivery being confirmed',RETRYING:'Email delivery will retry',FAILED:'Email delivery failed — review required',NEEDS_REVIEW:'Email delivery needs review'};

export function BirthdayNotice({businessId,role}:{businessId?:string;role:string|null}) {
  const [data,setData]=useState<BirthdayData|null>(null);
  const [failed,setFailed]=useState(false);
  const [revision,setRevision]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const shown=useRef(new Set<string>());
  const eligible=['SUPER_ADMIN','BUSINESS_ADMIN','MANAGER'].includes(role||'');
  const key=(date:string,id:string)=>`birthday-notice:${businessId}:${date}:${id}`;
  useEffect(()=>{
    setData(null);setFailed(false);
    if(!businessId||!eligible)return;
    let active=true;
    const load=async()=>{try{
      const {data:result}=await api.get<BirthdayData>('/birthdays/today',{headers:{'x-business-id':businessId}});
      if(active){setData(result);setFailed(false);}
    }catch{if(active)setFailed(true);}};
    void load();const timer=setInterval(()=>void load(),60000);
    const focus=()=>{if(document.visibilityState==='visible')void load();};
    document.addEventListener('visibilitychange',focus);
    return()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',focus);dialog.current?.close();};
  },[businessId,eligible,revision]);
  useEffect(()=>{
    if(!data?.birthdays.length||!eligible)return;
    const unseen=data.birthdays.some(b=>{const k=key(data.date,b.id);try{return !shown.current.has(k)&&sessionStorage.getItem(k)!=='seen';}catch{return !shown.current.has(k);}});
    if(unseen&&!dialog.current?.open)dialog.current?.showModal();
  },[data,eligible,businessId]);
  const dismiss=()=>{for(const b of data?.birthdays||[]){const k=key(data!.date,b.id);shown.current.add(k);try{sessionStorage.setItem(k,'seen');}catch{}}dialog.current?.close();};
  if(!eligible||!businessId)return null;
  if(failed&&!data)return <div className="mb-4 rounded-lg border p-3 text-sm" role="status">Birthday notices could not be loaded. <button className="underline" onClick={()=>setRevision(v=>v+1)}>Try again</button></div>;
  if(!data?.birthdays.length)return null;
  const list=<ul className="mt-4 space-y-3">{data.birthdays.map(b=><li key={b.id} className="rounded-xl border border-amber-200 bg-white p-4 text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white"><p className="font-semibold">{b.firstName} {b.lastName}</p><p className={`mt-1 text-sm ${['FAILED','NEEDS_REVIEW','MISSING_EMAIL'].includes(b.emailStatus)?'text-amber-700 dark:text-amber-300':'text-slate-600 dark:text-slate-300'}`}>{statusLabel[b.emailStatus]||'Email status unavailable'}</p></li>)}</ul>;
  return <>
    <section className="mb-5 flex items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-slate-900 dark:border-amber-900 dark:bg-slate-900 dark:text-white" aria-label="Today's birthdays">
      <div className="flex items-center gap-3"><Cake className="h-6 w-6 text-amber-600" aria-hidden="true"/><div><p className="font-semibold">Celebrating today’s birthdays</p><p className="text-sm">{data.birthdays.map(b=>`${b.firstName} ${b.lastName}`).join(', ')}</p></div></div>
      <button className="rounded-lg border border-amber-400 px-3 py-2 text-sm font-semibold" onClick={()=>dialog.current?.showModal()}>View birthdays</button>
    </section>
    <dialog ref={dialog} onCancel={e=>{e.preventDefault();dismiss();}} aria-labelledby="birthday-title" className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50 dark:bg-slate-900 dark:text-white">
      <div className="relative bg-slate-950 px-7 py-8 text-center text-white"><button autoFocus onClick={dismiss} aria-label="Close birthday notice" className="absolute right-3 top-3 rounded p-2 focus:outline focus:outline-2 focus:outline-amber-300"><X className="h-5 w-5"/></button><Cake className="mx-auto mb-3 h-10 w-10 text-amber-300" aria-hidden="true"/><p className="mb-2 text-xs font-semibold tracking-[0.2em] text-amber-200">CELEBRATING OUR TEAM</p><h2 id="birthday-title" className="text-2xl font-bold">Happy Birthday!</h2><p className="mt-2 text-sm text-slate-300">Join us in wishing our colleagues a wonderful day.</p></div>
      <div className="max-h-[50vh] overflow-y-auto px-6 pb-6">{list}<p className="mt-4 text-xs text-slate-500">Birthday emails are sent to the personal email addresses of active employees and employees on leave.</p><button onClick={dismiss} className="mt-5 w-full rounded-lg bg-slate-900 px-4 py-3 font-semibold text-white dark:bg-slate-700">Done</button></div>
    </dialog>
  </>;
}
