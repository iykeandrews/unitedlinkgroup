import { disciplinaryTypes, historyCategories } from "./history.constants";
export function summarizeHistory(rows: any[], employee: any) {
  const group = (key: string, field: string) => {
    const entries = rows.filter((r) => r[field] === key);
    return {
      key,
      total: entries.length,
      pending: entries.filter((r) => r.status === "PENDING").length,
      resolved: entries.filter((r) => r.status === "RESOLVED").length,
      closed: entries.filter((r) => r.status === "CLOSED").length,
      observations: entries.filter((r) => r.observation).length,
    };
  };
  const callouts = [...new Map(rows.map(r => r.source === "CALL_OUT" ? r : r.linkedSource?.source === "CALL_OUT" ? r.linkedSource : null).filter(Boolean).map(r => [r.sourceId, r])).values()];
  const officers = new Map<string, any>();
  for (const r of callouts) {
    const officer = officers.get(r.employeeId) || { employeeId: r.employeeId, name: [r.employee?.firstName, r.employee?.lastName].filter(Boolean).join(" "), total: 0 };
    officer.total++; officers.set(r.employeeId, officer);
  }
  return {
    callouts: {
      total: callouts.length,
      pending: callouts.filter(r => r.calloutStatus === "PENDING").length,
      approved: callouts.filter(r => r.calloutStatus === "APPROVED").length,
      covered: callouts.filter(r => r.calloutStatus === "COVERED").length,
      rejected: callouts.filter(r => r.calloutStatus === "REJECTED").length,
      officers: [...officers.values()].sort((a,b) => b.total-a.total || a.name.localeCompare(b.name)),
    },
    total: rows.length,
    commendations: rows.filter((r) => r.category === "COMMENDATION").length,
    disciplinary: rows.filter((r) => r.category === "DISCIPLINARY").length,
    pending: rows.filter((r) => r.status === "PENDING").length,
    latest:
      rows.reduce(
        (latest, r) => Math.max(latest, +new Date(r.occurredAt)),
        0,
      ) || null,
    employee,
    sections: historyCategories.map((key) => group(key, "category")),
    actions: disciplinaryTypes.map((key) => group(key, "actionType")),
  };
}
