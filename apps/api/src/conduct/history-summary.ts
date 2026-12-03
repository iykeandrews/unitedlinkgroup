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
  return {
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
