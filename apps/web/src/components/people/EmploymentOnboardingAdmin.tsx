'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ClipboardList, Copy, Download, Mail, Plus, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import api from '@/lib/api';
import { useBusiness } from '@/context/business-context';


const packetOptions=[['SPO_ARMED','Armed Special Police Officer'],['SPO_UNARMED','Unarmed Special Police Officer'],['SO','Security Officer']];
const date=(v?:string)=>v?new Date(v).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'—';
const errorMessage=(e:any)=>{const value=e?.response?.data?.message;return Array.isArray(value)?value.join('. '):value||'The request could not be completed. Please try again.';};
const downloadErrorMessage=async(e:any)=>{const data=e?.response?.data;if(data instanceof Blob){try{const parsed=JSON.parse(await data.text());const message=parsed?.message;return Array.isArray(message)?message.join('. '):message||errorMessage(e);}catch{return errorMessage(e);}}return errorMessage(e);};
const input='mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 dark:border-slate-600 dark:bg-slate-800 dark:text-white';


export function EmploymentOnboardingAdmin(){
 const {selectedBusiness}=useBusiness();
 const [rows,setRows]=useState<any[]>([]),[employees,setEmployees]=useState<any[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false),[query,setQuery]=useState(''),[role,setRole]=useState('');
 const [form,setForm]=useState({employeeId:'',firstName:'',lastName:'',middleName:'',phone:'',address:'',city:'',state:'',zip:'',position:'Armed Special Police Officer',desiredSalary:'',personalEmail:'',loginEmail:'',password:'',formType:'SPO_ARMED',workerType:'W2',taxForm:'DC'});
 const [result,setResult]=useState<any>(null),[record,setRecord]=useState<any>(null),[reveal,setReveal]=useState(false),[copied,setCopied]=useState(false);
 const inviteDialog=useRef<HTMLDialogElement>(null),recordDialog=useRef<HTMLDialogElement>(null);
 const emailDialog=useRef<HTMLDialogElement>(null);
 const [emailTarget,setEmailTarget]=useState<any>(null),[recipient,setRecipient]=useState(''),[emailFeedback,setEmailFeedback]=useState('');
 const openEmail=(row:any)=>{setEmailTarget(row);setRecipient(row.personalEmail||'');setEmailFeedback('');setError('');emailDialog.current?.showModal();};
 const emailPdf=async(e:React.FormEvent)=>{e.preventDefault();if(!emailTarget)return;setBusy(true);setError('');try{const {data}=await api.post(`/onboarding/admin/${emailTarget.id}/email-pdf`,{recipient});setEmailFeedback(data.message);}catch(e){setError(errorMessage(e));}finally{setBusy(false);}};
 const linked=!!employees.find(e=>e.id===form.employeeId)?.userId;
 const load=async()=>{if(!selectedBusiness?.id){setLoading(false);return;}setLoading(true);setError('');try{const [r,e]=await Promise.all([api.get('/onboarding/admin'),api.get('/employees')]);setRows(r.data);setEmployees(Array.isArray(e.data)?e.data:e.data?.items||[]);}catch(e){setError(errorMessage(e));}finally{setLoading(false);}};
 useEffect(()=>{void api.get('/auth/profile').then(r=>setRole(r.data.role));},[]);
 useEffect(()=>{setRows([]);setRecord(null);recordDialog.current?.close();inviteDialog.current?.close();void load();},[selectedBusiness?.id]);
 const openInvite=()=>{setError('');setResult(null);setCopied(false);setForm({employeeId:'',firstName:'',lastName:'',middleName:'',phone:'',address:'',city:'',state:'',zip:'',position:'Armed Special Police Officer',desiredSalary:'',personalEmail:'',loginEmail:'',password:'',formType:'SPO_ARMED',workerType:'W2',taxForm:'DC'});inviteDialog.current?.showModal();};
 const chooseEmployee=(id:string)=>{const e=employees.find(e=>e.id===id);setForm(f=>({...f,employeeId:id,firstName:e?.firstName||'',lastName:e?.lastName||'',middleName:e?.middleName||'',phone:e?.phone||'',address:e?.address||'',city:e?.city||'',state:e?.state||'',zip:e?.zip||'',position:e?.officerCategory==='SO'?'Security Officer':e?.officerCategory==='UNARMED_SPO'?'Unarmed Special Police Officer':'Armed Special Police Officer',desiredSalary:String(e?.hourlyRate||e?.salary||''),personalEmail:e?.email||'',loginEmail:e?.officialEmail||e?.user?.email||'',password:'',workerType:e?.workerType||'W2',formType:e?.officerCategory==='SO'?'SO':e?.officerCategory==='UNARMED_SPO'?'SPO_UNARMED':'SPO_ARMED'}));};
 const send=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError('');try{const body:any={...form};if(!body.employeeId)delete body.employeeId;if(!body.password)delete body.password;const {data}=await api.post('/onboarding/admin/invite',body);setResult(data);setForm(f=>({...f,password:''}));await load();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}};
 const reissue=async(row:any)=>{setBusy(true);setError('');try{const {data}=await api.post(`/onboarding/admin/${row.id}/reissue`);setResult(data);inviteDialog.current?.showModal();await load();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}};
 const revoke=async(row:any)=>{if(!window.confirm(`Revoke the invitation for ${row.firstName} ${row.lastName}? The employee will no longer be able to use this link.`))return;setBusy(true);try{await api.post(`/onboarding/admin/${row.id}/revoke`);await load();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}};
 const inspect=async(row:any)=>{setBusy(true);setReveal(false);try{const {data}=await api.get(`/onboarding/admin/${row.id}`);setRecord(data);recordDialog.current?.showModal();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}};
 const download=async(target?:any)=>{const selected=target||record;if(!selected)return;setBusy(true);try{const {data}=await api.get(`/onboarding/admin/${selected.id}/pdf`,{responseType:'blob'});const url=URL.createObjectURL(data);const a=document.createElement('a');a.href=url;a.download=`Employment - ${selected.firstName} ${selected.lastName}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError(await downloadErrorMessage(e));}finally{setBusy(false);}};
 const filtered=rows.filter(r=>`${r.firstName} ${r.lastName} ${r.personalEmail} ${r.packet}`.toLowerCase().includes(query.toLowerCase()));
 const pending=rows.filter(r=>['INVITED','IN_PROGRESS'].includes(r.status)).length;
 if(role&&!['SUPER_ADMIN','BUSINESS_ADMIN'].includes(role))return <p className="p-8">Employment invitations are managed by administrators.</p>;
