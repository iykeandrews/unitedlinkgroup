import type { Metadata } from 'next';
import { EmploymentPacketForm } from '@/components/people/EmploymentPacketForm';
export const metadata:Metadata={title:'Employment forms | United Link Security Agency',robots:{index:false,follow:false},referrer:'no-referrer'};
export default function Page(){return <EmploymentPacketForm/>;}
