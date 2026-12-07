"use client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
const labels: Record<string, string> = {
  ATTENDANCE: "Attendance & Punctuality",
  CALL_OUT: "Call-outs",
  CONDUCT: "Professional Conduct",
  PERFORMANCE: "Job Performance",
  COMPLIANCE: "Policy Compliance",
  DISCIPLINARY: "Disciplinary Records",
  INCIDENT: "Incident Reports",
  COMMENDATION: "Commendations & Achievements",
  CORRECTIVE: "Corrective Actions",
  EMPLOYMENT: "Employment History",
  VERBAL_WARNING: "Verbal warning",
  WRITTEN_WARNING: "Written warning",
  FORMAL_QUERY: "Formal query",
  SUSPENSION: "Suspension",
  OTHER: "Other disciplinary action",
};
const short: Record<string, string> = {
  ATTENDANCE: "Attendance",
  CALL_OUT: "Call-outs",
  CONDUCT: "Conduct",
  PERFORMANCE: "Performance",
  COMPLIANCE: "Compliance",
  DISCIPLINARY: "Disciplinary",
  INCIDENT: "Incidents",
  COMMENDATION: "Commendations",
  CORRECTIVE: "Corrective actions",
  EMPLOYMENT: "Employment",
};
const colors: Record<string, string> = {
  ATTENDANCE: "#6366f1",
  CALL_OUT: "#f97316",
  CONDUCT: "#8b5cf6",
  PERFORMANCE: "#0ea5e9",
  COMPLIANCE: "#14b8a6",
  DISCIPLINARY: "#d97706",
  INCIDENT: "#64748b",
  COMMENDATION: "#10b981",
  CORRECTIVE: "#3b82f6",
  EMPLOYMENT: "#a855f7",
};
export default function HistorySummary({
  summary,
  register = false,
  onViewCallouts,
}: {
  summary: any;
  register?: boolean;
  onViewCallouts?: (employeeId?: string) => void;
}) {
  const rows = (register ? summary.actions : summary.sections) || [];
  const chart = rows.map((r: any) => ({
    ...r,
    label: labels[r.key] || r.key,
    short: short[r.key] || labels[r.key],
    color: colors[r.key] || (register ? "#d97706" : "#6366f1"),
  }));
  return (
    <section
      aria-label={
        register
          ? "Disciplinary action summaries"
          : "Conduct and performance section summaries"
      }
      className="space-y-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">
            {register ? "Action type overview" : "Section overview"}
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Summaries reflect the current employee and record filters, across
            all result pages.
          </p>
        </div>
        <span className="text-sm text-gray-500">
          {summary.total} matching {summary.total === 1 ? "record" : "records"}
        </span>
      </div>
      {!register&&!summary.employee&&<p className="text-sm text-gray-500 dark:text-gray-400">Workforce totals include management records, formal queries and recorded call-outs. Select an employee below to include their live operational history.</p>}
      {!register && summary.callouts && (
        <section aria-label="Officer call-out summary" className="rounded-xl border bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="text-lg font-semibold">Officer call-outs</h3><p className="mt-2 text-3xl font-semibold">{summary.callouts.total}</p></div>
            <button type="button" className="rounded-lg border px-4 py-2 text-sm font-medium" onClick={() => onViewCallouts?.()}>View call-out records</button>
          </div>
          <p className="mt-3 text-sm text-gray-500">{summary.callouts.pending} pending · {summary.callouts.approved} approved · {summary.callouts.covered} covered · {summary.callouts.rejected} rejected</p>
          <p className="mt-2 text-xs text-gray-500">Recorded call-outs for the selected officer and filters, counted once per shift. Rejected requests are included in the recorded total and shown separately. These counts do not determine misconduct.</p>
          {summary.callouts.officers.length > 0 ? <div className="mt-4 max-h-64 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th className="py-2">Officer</th><th className="py-2 text-right">Recorded call-outs</th></tr></thead><tbody>{summary.callouts.officers.map((officer: any) => <tr key={officer.employeeId} className="border-t dark:border-slate-700"><td className="py-2"><button type="button" className="text-indigo-600 underline dark:text-indigo-300" onClick={() => onViewCallouts?.(officer.employeeId)}>{officer.name}</button></td><td className="py-2 text-right tabular-nums">{officer.total}</td></tr>)}</tbody></table></div> : <p className="mt-4 text-sm text-gray-500">No recorded call-outs match these filters.</p>}
        </section>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[1.2fr_1fr]">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3">
          {chart.map((r: any) => (
            <article
              key={r.key}
              className="rounded-xl border bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: r.color }}
                />
                <h3 className="text-sm font-medium leading-5">{r.label}</h3>
              </div>
              <p className="mt-3 text-3xl font-semibold tabular-nums">
                {r.total}
              </p>
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                {r.pending} pending · {r.resolved} resolved · {r.closed} closed
              </p>
              {r.observations > 0 && (
                <p className="mt-1 text-xs text-gray-500">
                  Includes {r.observations}{" "}
                  {r.observations === 1 ? "observation" : "observations"}
                </p>
              )}
            </article>
          ))}
        </div>
        <div className="rounded-xl border bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <h3 className="font-semibold">
            Records by {register ? "action type" : "section"}
          </h3>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Record counts are documentation, not an employee rating.
          </p>
          {summary.total > 0 ? (
            <div
              className="mt-4 h-[350px] min-w-0 w-full"
              role="img"
              aria-label={chart
                .map((r: any) => `${r.label}: ${r.total}`)
                .join("; ")}
            >
              <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{width:400,height:350}}>
                <BarChart
                  data={chart}
                  layout="vertical"
                  margin={{ left: 0, right: 30, top: 8, bottom: 8 }}
                  accessibilityLayer
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    opacity={0.2}
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="short"
                    width={125}
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,.12)" }}
                    content={({ active, payload }) =>
                      active && payload?.length ? (
                        <div className="rounded-lg border bg-white p-3 text-sm text-slate-900 shadow-lg dark:border-slate-600 dark:bg-slate-800 dark:text-white">
                          <p className="font-semibold">
                            {payload[0].payload.label}
                          </p>
                          <p>{payload[0].payload.total} records</p>
                          <p className="text-xs">
                            {payload[0].payload.pending} pending ·{" "}
                            {payload[0].payload.resolved} resolved ·{" "}
                            {payload[0].payload.closed} closed
                          </p>
                        </div>
                      ) : null
                    }
                  />
                  <Bar dataKey="total" maxBarSize={22} radius={[0, 5, 5, 0]}>
                    {chart.map((r: any) => (
                      <Cell key={r.key} fill={r.color} />
                    ))}
                    <LabelList
                      dataKey="total"
                      position="right"
                      style={{ fontSize: 11, fill: "#94a3b8" }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-4 flex h-52 items-center justify-center rounded-lg bg-gray-50 text-sm text-gray-500 dark:bg-slate-800">
              No records match the current filters.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
