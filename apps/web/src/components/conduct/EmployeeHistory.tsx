"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import HistorySummary from "./HistorySummary";
import api from "../../lib/api";
import { useBusiness } from "../../context/business-context";
export const categories: Record<string, string> = {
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
};
const actions: Record<string, string> = {
  VERBAL_WARNING: "Verbal warning",
  WRITTEN_WARNING: "Written warning",
  FORMAL_QUERY: "Formal query",
  SUSPENSION: "Suspension",
  OTHER: "Other disciplinary action",
};
const field =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white";
const button =
  "rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-50 dark:border-slate-600";
const message = (e: any) => {
  const m = e?.response?.data?.message;
  return Array.isArray(m)
    ? m.join(". ")
    : m || e.message || "Unable to complete this request";
};
const date = (v: any) => (v ? new Date(v).toLocaleString() : "—");
const empty = (employeeId = "") => ({
  employeeId,
  occurredAt: new Date().toISOString().slice(0, 10),
  category: "CONDUCT",
  title: "",
  description: "",
  managementAction: "",
  employeeResponse: "",
  actionType: "",
  status: "PENDING",
  sharedWithEmployee: true,
  sourceType: "",
  sourceId: "",
  reason: "",
});
function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export default function EmployeeHistory({
  employeeId: profileId,
  register = false,
}: {
  employeeId?: string;
  register?: boolean;
}) {
  const { selectedBusiness } = useBusiness();
  const [options, setOptions] = useState<any>({
    employees: [],
    canCreate: false,
    canManage: false,
  });
  const [filters, setFilters] = useState({
    employeeId: profileId || "",
    search: "",
    category: "",
    status: "",
    actionType: "",
    from: "",
    to: "",
    archived: "false",
  });
  const [page, setPage] = useState(1),
    [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [draft, setDraft] = useState<any>(empty(profileId)),
    [editing, setEditing] = useState<any>(null),
    [detail, setDetail] = useState<any>(null),
    [files, setFiles] = useState<File[]>([]);
  const dialog = useRef<HTMLDialogElement>(null),
    viewer = useRef<HTMLDialogElement>(null),
    request = useRef(0);
  const params = useCallback(
    () =>
      Object.fromEntries(
        Object.entries({
          ...filters,
          employeeId: profileId || filters.employeeId,
          register: register ? "true" : "false",
          page,
        }).filter(([, v]) => v !== ""),
      ),
    [filters, profileId, register, page],
  );
  const load = useCallback(async () => {
    const n = ++request.current;
    setLoading(true);
    setError("");
    try {
      const [o, r] = await Promise.all([
        api.get("/employee-history/options"),
        api.get("/employee-history", { params: params() }),
      ]);
      if (n !== request.current) return;
      setOptions(o.data);
      setData(r.data);
    } catch (e) {
      if (n === request.current) {
        setData(null);
        setError(message(e));
      }
    } finally {
      if (n === request.current) setLoading(false);
    }
  }, [params, selectedBusiness?.id]);
  useEffect(() => {
    void load();
    return () => {
      request.current++;
    };
  }, [load]);
  const filter = (key: string, value: string) => {
    setPage(1);
    setFilters((f) => ({ ...f, [key]: value }));
  };
  const start = (row?: any) => {
    setError("");
    setEditing(row || null);
    setFiles([]);
    setDraft(
      row
        ? {
            ...empty(),
            ...Object.fromEntries(
              Object.keys(empty()).map((k) => [
                k,
                row[k] ?? empty()[k as keyof ReturnType<typeof empty>],
              ]),
            ),
            occurredAt: new Date(row.occurredAt).toISOString().slice(0, 10),
            reason: "",
            version: row.version,
          }
        : {
            ...empty(profileId || filters.employeeId),
            ...(register
              ? { category: "DISCIPLINARY", actionType: "WRITTEN_WARNING" }
              : {}),
          },
    );
    dialog.current?.showModal();
  };
  const inspect = async (row: any) => {
    setError("");
    try {
      setDetail(
        row.source === "MANAGEMENT"
          ? (await api.get(`/employee-history/${row.id}`)).data
          : row,
      );
      viewer.current?.showModal();
    } catch (e) {
      setError(message(e));
    }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (
        !window.confirm(
          editing
            ? "Save this correction? The earlier version will remain in the audit history."
            : "Create this management record for the selected employee?",
        )
      )
        return;
      const payload = { ...draft };
      for (const key of ["sourceType", "sourceId", "actionType", "reason"])
        if (!payload[key]) delete payload[key];
      if (!editing) delete payload.version;
      const result = editing
        ? await api.patch(`/employee-history/${editing.id}`, payload)
        : await api.post("/employee-history", payload);
      // Attachments have separate audited writes. Retain the saved record if an upload fails.
      setEditing(result.data);
      setDraft((d: any) => ({ ...d, version: result.data.version }));
      let version = result.data.version;
      for (const file of files) {
        const body = new FormData();
        body.append("file", file);
        const upload = await api.post(
          `/employee-history/${result.data.id}/evidence`,
          body,
          { headers: { "Content-Type": "multipart/form-data" } },
        );
        version = upload.data.version;
        setDraft((d: any) => ({ ...d, version }));
        setFiles((current) => current.filter((f) => f !== file));
      }
      setFiles([]);
      dialog.current?.close();
      await load();
    } catch (e) {
      await load();
      setError(
        message(e) +
          " Any record already saved remains available in the timeline.",
      );
    } finally {
      setBusy(false);
    }
  };
  const archive = async () => {
    const reason = window.prompt(
      "Why is this record being archived? It will remain in the audit history.",
    );
    if (!reason) return;
    if (reason.trim().length < 5) {
      setError("Enter an archive reason of at least five characters");
      return;
    }
    if (
      !window.confirm(
        "Archive this record? It will no longer appear in the active history.",
      )
    )
      return;
    setBusy(true);
    try {
      await api.post(`/employee-history/${detail.id}/archive`, {
        reason,
        version: detail.version,
      });
      viewer.current?.close();
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  const pdf = async (print = false) => {
    setBusy(true);
    setError("");
    let tab: Window | null = null;
    if (print) tab = window.open("about:blank", "_blank");
    try {
      const response = await api.get("/employee-history/report.pdf", {
        params: params(),
        responseType: "blob",
      });
      if (print && tab) {
        const url = URL.createObjectURL(response.data);
        tab.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else download(response.data, "conduct-performance-history.pdf");
    } catch (e) {
      tab?.close();
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  const attachment = async (file: any) => {
    try {
      const r = await api.get(
        `/employee-history/${detail.id}/evidence/${encodeURIComponent(file.id)}`,
        { responseType: "blob" },
      );
      download(r.data, file.name);
    } catch (e) {
      setError(message(e));
    }
  };
  const summary = data?.summary;
  return (
    <section className="space-y-5 text-gray-900 dark:text-gray-100">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">
            {register
              ? "Disciplinary Action Register"
              : "Conduct & Performance History"}
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-gray-500 dark:text-gray-400">
            A balanced employment record of achievements, observations,
            management actions and responses. Observations are not disciplinary
            findings.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {options.canCreate && (
            <button
              className={button + " bg-indigo-600 text-white"}
              onClick={() => start()}
            >
              New record
            </button>
          )}
          <button
            className={button}
            disabled={busy || !data}
            onClick={() => pdf()}
          >
            Export PDF
          </button>
          <button
            className={button}
            disabled={busy || !data}
            onClick={() => pdf(true)}
          >
            Print report
          </button>
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800"
        >
          {error}
        </p>
      )}
      {summary && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["Total records", summary.total],
              ["Commendations", summary.commendations],
              ["Disciplinary records", summary.disciplinary],
              ["Pending matters / observations", summary.pending],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
              >
                <p className="text-sm text-gray-500">{label}</p>
                <p className="mt-1 text-2xl font-semibold">{value}</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-gray-500">
            Most recent occurrence: {date(summary.latest)}
            {summary.employee && (
              <>
                {" "}
                · Employment began: {date(summary.employee.hireDate)} · Status:{" "}
                {summary.employee.status}
              </>
            )}{" "}
            · Scope: {data.scope.replaceAll("_", " ").toLowerCase()}
          </p>
        </>
      )}
      {summary && <HistorySummary summary={summary} register={register} onViewCallouts={(employeeId) => { setFilters(f => ({...f, category: "CALL_OUT", employeeId: employeeId || f.employeeId})); setPage(1); }} />}
      <div className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-700 dark:bg-slate-900">
        {!profileId && (
          <label className="text-sm">
            Employee
            <select
              className={field}
              value={filters.employeeId}
              onChange={(e) => filter("employeeId", e.target.value)}
            >
              <option value="">
                All employees (management records and queries)
              </option>
              {options.employees.map((e: any) => (
                <option value={e.id} key={e.id}>
                  {e.firstName} {e.lastName} · {e.badgeNumber || e.id}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-sm">
          Search employee name or ID
          <input
            className={field}
            maxLength={100}
            value={filters.search}
            onChange={(e) => filter("search", e.target.value)}
          />
        </label>
        {!register && (
          <label className="text-sm">
            Category
            <select
              className={field}
              value={filters.category}
              onChange={(e) => filter("category", e.target.value)}
            >
              <option value="">All categories</option>
              {Object.entries(categories).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-sm">
          Status
          <select
            className={field}
            value={filters.status}
            onChange={(e) => filter("status", e.target.value)}
          >
            <option value="">All statuses</option>
            {["PENDING", "RESOLVED", "CLOSED"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Disciplinary action
          <select
            className={field}
            value={filters.actionType}
            onChange={(e) => filter("actionType", e.target.value)}
          >
            <option value="">All action types</option>
            {Object.entries(actions).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          From
          <input
            className={field}
            type="date"
            value={filters.from}
            onChange={(e) => filter("from", e.target.value)}
          />
        </label>
        <label className="text-sm">
          Through
          <input
            className={field}
            type="date"
            value={filters.to}
            onChange={(e) => filter("to", e.target.value)}
          />
        </label>
        {options.canCreate && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={filters.archived === "true"}
              onChange={(e) => filter("archived", String(e.target.checked))}
            />
            Include archived records
          </label>
        )}
      </div>
      {!profileId && !filters.employeeId && (
        <p className="text-sm text-gray-500">
          Select an employee to include their live attendance, schedule,
          assessments, reporting activity and employment history.
        </p>
      )}
      {loading ? (
        <p role="status">Loading history…</p>
      ) : data?.items.length === 0 ? (
        <div className="rounded-xl border p-8 text-center text-gray-500">
          No records match these filters.
        </div>
      ) : (
        <ol className="space-y-3">
          {data?.items.map((r: any) => (
            <li
              key={r.id}
              className={`rounded-xl border-l-4 bg-white p-5 shadow-sm dark:bg-slate-900 ${r.category === "COMMENDATION" ? "border-emerald-500" : r.category === "DISCIPLINARY" ? "border-amber-500" : "border-indigo-400"}`}
            >
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-gray-500">
                    {date(r.occurredAt)} · {categories[r.category]}
                  </p>
                  <h2 className="mt-1 font-semibold">{r.title}</h2>
                  <p className="text-sm">
                    {r.employee?.firstName} {r.employee?.lastName} ·{" "}
                    {r.employee?.badgeNumber || r.employeeId}
                  </p>
                </div>
                <span className="h-fit rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700 dark:bg-slate-700 dark:text-gray-200">
                  {r.status}
                  {r.archivedAt ? " · Archived" : ""}
                </span>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm text-gray-600 dark:text-gray-300">
                {r.description.length > 350
                  ? r.description.slice(0, 350) + "…"
                  : r.description}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-gray-500">
                <span>
                  Source: {r.source} · {date(r.sourceDate)}
                </span>
                {r.observation && (
                  <span className="font-medium">
                    Documented observation · requires context
                  </span>
                )}
                <button
                  className="text-indigo-600 dark:text-indigo-300"
                  onClick={() => inspect(r)}
                >
                  View details
                  {r.source === "MANAGEMENT" ? " & audit history" : ""}
                </button>
                {r.sourceUrl && (
                  <Link
                    className="text-indigo-600 dark:text-indigo-300"
                    href={r.sourceUrl}
                  >
                    Open source →
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {data && (
        <div className="flex items-center justify-between text-sm">
          <span>
            {data.total} matching records · Page {page} of{" "}
            {Math.max(1, Math.ceil(data.total / 50))}
          </span>
          <div className="flex gap-2">
            <button
              className={button}
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </button>
            <button
              className={button}
              disabled={page * 50 >= data.total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
      <dialog
        ref={dialog}
        className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl overflow-auto rounded-xl bg-white p-6 text-gray-900 backdrop:bg-black/50 dark:bg-slate-900 dark:text-white"
      >
        <form onSubmit={save} className="space-y-4">
          <div className="flex justify-between">
            <h2 className="text-xl font-semibold">
              {editing ? "Correct management record" : "New management record"}
            </h2>
            <button
              type="button"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              Close
            </button>
          </div>
          {error && (
            <p role="alert" className="text-red-600">
              {error}
            </p>
          )}
          <label className="block text-sm">
            Employee
            <select
              required
              disabled={!!editing || !!profileId}
              className={field}
              value={draft.employeeId}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  employeeId: e.target.value,
                  sourceType: "",
                  sourceId: "",
                })
              }
            >
              <option value="">Choose employee</option>
              {options.employees.map((e: any) => (
                <option key={e.id} value={e.id}>
                  {e.firstName} {e.lastName} · {e.badgeNumber || e.id}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm">
              Date of occurrence
              <input
                required
                type="date"
                className={field}
                value={draft.occurredAt}
                onChange={(e) =>
                  setDraft({ ...draft, occurredAt: e.target.value })
                }
              />
            </label>
            <label className="text-sm">
              Category
              <select
                required
                className={field}
                value={draft.category}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    category: e.target.value,
                    actionType:
                      e.target.value === "DISCIPLINARY"
                        ? "WRITTEN_WARNING"
                        : "",
                  })
                }
              >
                {Object.entries(categories).filter(([key]) => key !== "CALL_OUT").map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {draft.category === "DISCIPLINARY" && (
            <label className="block text-sm">
              Action type
              <select
                required
                className={field}
                value={draft.actionType}
                onChange={(e) =>
                  setDraft({ ...draft, actionType: e.target.value })
                }
              >
                {Object.entries(actions)
                  .filter(([k]) => k !== "FORMAL_QUERY")
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
              </select>
              <span className="text-xs text-gray-500">
                Existing formal queries are already included. Use the Officer
                Queries workflow to issue a query and obtain the officer’s
                response.
              </span>
            </label>
          )}
          <label className="block text-sm">
            Title / subject
            <input
              required
              minLength={3}
              maxLength={200}
              className={field}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          {[
            ["description", "Detailed description", true],
            ["managementAction", "Management action taken", false],
            ["employeeResponse", "Employee response / explanation", false],
          ].map(([k, label, required]) => (
            <label className="block text-sm" key={String(k)}>
              {label}
              <textarea
                required={!!required}
                minLength={required ? 5 : undefined}
                maxLength={15000}
                rows={4}
                className={field}
                value={draft[String(k)]}
                onChange={(e) =>
                  setDraft({ ...draft, [String(k)]: e.target.value })
                }
              />
            </label>
          ))}
          <SourcePicker
            employeeId={draft.employeeId}
            disabled={!!editing}
            selected={
              draft.sourceId ? `${draft.sourceType}:${draft.sourceId}` : ""
            }
            onChange={(r: any) =>
              setDraft({
                ...draft,
                sourceType: r?.source || "",
                sourceId: r?.sourceId || "",
              })
            }
          />
          <label className="block text-sm">
            Status
            <select
              className={field}
              value={draft.status}
              onChange={(e) => setDraft({ ...draft, status: e.target.value })}
            >
              {["PENDING", "RESOLVED", "CLOSED"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.sharedWithEmployee}
              onChange={(e) =>
                setDraft({ ...draft, sharedWithEmployee: e.target.checked })
              }
            />
            Share with employee: appears first after login until marked as read
          </label>
          <label className="block text-sm">
            Supporting evidence (PDF, PNG, JPEG; up to 10 MB each)
            <input
              type="file"
              multiple
              accept="application/pdf,image/png,image/jpeg"
              className={field}
              onChange={(e) => {
                const next = Array.from(e.target.files || []);
                if (
                  next.length > 10 ||
                  next.some((f) => f.size > 10 * 1024 * 1024)
                ) {
                  setError("Choose up to ten files, no larger than 10 MB each");
                  e.target.value = "";
                  return;
                }
                setFiles(next);
              }}
            />
          </label>
          {editing && (
            <label className="block text-sm">
              Reason for correction
              <input
                required
                minLength={5}
                maxLength={1000}
                className={field}
                value={draft.reason}
                onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
              />
            </label>
          )}
          <p className="text-xs text-gray-500">
            Recorded under your signed-in name. Changes and status updates are
            audited. This does not automatically change employment status or
            pay.
          </p>
          <button
            disabled={busy}
            className={button + " bg-indigo-600 text-white"}
          >
            {busy ? "Saving…" : "Save record"}
          </button>
        </form>
      </dialog>
      <dialog
        ref={viewer}
        className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl overflow-auto rounded-xl bg-white p-6 text-gray-900 backdrop:bg-black/50 dark:bg-slate-900 dark:text-white"
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex justify-between">
              <h2 className="text-xl font-semibold">{detail.title}</h2>
              <button onClick={() => viewer.current?.close()}>Close</button>
            </div>
            {error && (
              <p role="alert" className="text-red-600">
                {error}
              </p>
            )}
            <p className="text-sm">
              {date(detail.occurredAt)} · {categories[detail.category]} ·{" "}
              {detail.status} · {actions[detail.actionType] || ""}
            </p>
            {[
              ["Description", detail.description],
              ["Management action", detail.managementAction],
              ["Employee response", detail.employeeResponse],
              ["Recorded by", detail.actorName],
              ["Created", date(detail.createdAt)],
            ].map(([label, value]) => (
              <div key={label}>
                <h3 className="text-sm font-semibold">{label}</h3>
                <p className="whitespace-pre-wrap text-sm">
                  {value || "Not recorded"}
                </p>
              </div>
            ))}
            {detail.linkedSource && (
              <div className="rounded-lg border p-3">
                <h3 className="font-medium">
                  Current linked source · {date(detail.linkedSource.sourceDate)}
                </h3>
                <p className="whitespace-pre-wrap text-sm">
                  {detail.linkedSource.description}
                </p>
                {detail.linkedSource.sourceUrl && (
                  <Link href={detail.linkedSource.sourceUrl}>
                    Open original record →
                  </Link>
                )}
              </div>
            )}
            {detail.evidence?.length > 0 && (
              <div>
                <h3 className="font-semibold">Supporting evidence</h3>
                {detail.evidence.map((f: any) => (
                  <button
                    key={f.id}
                    className="block text-sm text-indigo-600"
                    onClick={() => attachment(f)}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            )}
            {detail.source === "MANAGEMENT" &&
              options.canCreate &&
              !detail.archivedAt && (
                <div className="flex gap-3">
                  <button
                    className={button}
                    disabled={busy}
                    onClick={() => {
                      viewer.current?.close();
                      start(detail);
                    }}
                  >
                    Edit / change status
                  </button>
                  {options.canManage && (
                    <button
                      disabled={busy}
                      className={button}
                      onClick={archive}
                    >
                      Archive with reason
                    </button>
                  )}
                </div>
              )}
            {detail.sourceUrl && (
              <Link className="block text-indigo-600" href={detail.sourceUrl}>
                Manage in source module →
              </Link>
            )}
            {detail.readReceipts?.length > 0 && (
              <div className="rounded-lg border p-3 text-sm">
                <h3 className="font-semibold">Employee read confirmation</h3>
                {detail.readReceipts.map((r: any, i: number) => (
                  <p key={i}>
                    Viewed {date(r.readAt)} · version {r.recordVersion}. Viewing
                    does not imply agreement.
                  </p>
                ))}
              </div>
            )}
            {detail.revisions && (
              <div className="space-y-3 border-t pt-4">
                <h3 className="font-semibold">Audit history</h3>
                {detail.revisions.map((r: any) => (
                  <details key={r.id} className="rounded-lg border p-3">
                    <summary>
                      {date(r.createdAt)} · {r.actorName} · {r.action}
                    </summary>
                    <p className="mt-2 text-sm">{r.reason}</p>
                    <pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs">
                      {JSON.stringify(JSON.parse(r.snapshot), null, 2)}
                    </pre>
                  </details>
                ))}
              </div>
            )}
          </div>
        )}
      </dialog>
    </section>
  );
}
function SourcePicker({
  employeeId,
  selected,
  disabled,
  onChange,
}: {
  employeeId: string;
  selected: string;
  disabled: boolean;
  onChange: (r: any) => void;
}) {
  const [rows, setRows] = useState<any[]>([]),
    [error, setError] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    let live = true;
    setRows([]);
    setError("");
    if (!employeeId) return;
    api
      .get("/employee-history/references", { params: { employeeId, search } })
      .then((r) => {
        if (live)
          setRows(
            r.data.items.filter(
              (s: any) => s.source !== "MANAGEMENT" && s.source !== "QUERY",
            ),
          );
      })
      .catch((e) => {
        if (live) setError(message(e));
      });
    return () => {
      live = false;
    };
  }, [employeeId, search]);
  return (
    <div className="space-y-2">
      <label className="block text-sm">
        Find existing source record
        <input
          disabled={disabled || !employeeId}
          className={field}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search a source title, or select below"
        />
      </label>
      <label className="block text-sm">
        Reference existing record (optional)
        <select
          disabled={disabled || !employeeId}
          className={field}
          value={selected}
          onChange={(e) =>
            onChange(
              rows.find((r) => `${r.source}:${r.sourceId}` === e.target.value),
            )
          }
        >
          <option value="">No linked source</option>
          {selected &&
            !rows.some((r) => `${r.source}:${r.sourceId}` === selected) && (
              <option value={selected}>{selected}</option>
            )}
          {rows.map((r) => (
            <option key={r.id} value={`${r.source}:${r.sourceId}`}>
              {date(r.occurredAt)} · {r.title} · {r.source}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-gray-500">
        Shows the first 50 matching entries. Linking keeps the latest source
        visible without creating a second timeline entry. Formal queries remain
        in their existing workflow.
      </p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
