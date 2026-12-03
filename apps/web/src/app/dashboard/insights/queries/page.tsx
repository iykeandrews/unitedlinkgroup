import { Suspense } from "react";
import ConductHistoryWorkspace from "../../../../components/conduct/ConductHistoryWorkspace";
export default function QueriesPage(){return <Suspense fallback={<p>Loading conduct workspace…</p>}><ConductHistoryWorkspace/></Suspense>;}
