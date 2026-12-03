"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import ConductWorkspace from "./ConductWorkspace";
import EmployeeHistory from "./EmployeeHistory";
export default function ConductHistoryWorkspace() {
  const query = useSearchParams();
  const [tab, setTab] = useState(
    query.get("caseId") || query.get("sourceCaseId") ? "queries" : "history",
  );
  return (
    <div className="space-y-6">
      <nav
        aria-label="Employee conduct workspace"
        className="flex flex-wrap gap-2 border-b pb-3 dark:border-slate-700"
      >
        {[
          ["history", "Conduct & Performance History"],
          ["register", "Disciplinary Action Register"],
          ["queries", "Officer Queries & Decisions"],
        ].map(([key, label]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === key ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-gray-200"}`}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === "queries" ? (
        <ConductWorkspace kind="QUERY" />
      ) : (
        <EmployeeHistory key={tab} register={tab === "register"} />
      )}
    </div>
  );
}
