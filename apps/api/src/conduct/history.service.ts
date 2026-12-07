import { summarizeHistory } from "./history-summary";
import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../prisma.service";
import { ConductService } from "./conduct.service";
import { MobileOperationsService } from "../time-tracking/mobile-operations.service";
import { UploadsService } from "../uploads/uploads.service";
import { HistoryWriteDto, HistoryFilterDto } from "./history.dto";
const employeeSelect = {
  id: true,
  firstName: true,
  lastName: true,
  badgeNumber: true,
  hireDate: true,
  status: true,
  role: true,
};
const name = (e: any) => [e.firstName, e.lastName].join(" ");
const sourceStatus = (s: string) =>
  s === "CLOSED"
    ? "CLOSED"
    : ["RESOLVED", "DECIDED", "COMPLETED", "APPROVED"].includes(s)
      ? "RESOLVED"
      : "PENDING";
@Injectable()
export class EmployeeHistoryService {
  constructor(
    private db: PrismaService,
    private conduct: ConductService,
    private operations: MobileOperationsService,
    private uploads: UploadsService,
  ) {}
  async access(user: any, header?: string) {
    const businessId = await this.conduct.scope(user, header);
    const access = await this.operations.access({ ...user, businessId });
    const userId = user.userId || user.sub || user.id;
    const account = await this.db.user.findUnique({
      where: { id: userId },
      select: { firstName: true, lastName: true, role: true },
    });
    const ownEmployeeId =
      access.employeeId ||
      (
        await this.db.employee.findFirst({
          where: { businessId, userId },
          select: { id: true },
        })
      )?.id;
    const full =
      access.canManage ||
      (access.canClockOfficers && account?.role === "MANAGER");
    return {
      ...access,
      employeeId: ownEmployeeId,
      full,
      userId,
      actorName: account ? name(account) : "Management",
      canCreate: access.canView,
    };
  }
  private visibility(a: any) {
    return {
      businessId: a.businessId,
      ...(a.full
        ? {}
        : a.canCreate
          ? { createdById: a.userId }
          : {
              employeeId: a.employeeId || "none",
              sharedWithEmployee: true,
              archivedAt: null,
            }),
    };
  }
  async options(user: any, header?: string) {
    const a = await this.access(user, header);
    const employees = await this.db.employee.findMany({
      where: {
        businessId: a.businessId,
        ...(!a.canCreate ? { id: a.employeeId || "none" } : {}),
      },
      select: employeeSelect,
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    });
    return {
      employees,
      canCreate: a.canCreate,
      canManage: a.full,
      scope: a.full
        ? "BUSINESS"
        : a.canCreate
          ? "CREATED_RECORDS"
          : "OWN_SHARED_RECORDS",
    };
  }
  private async target(a: any, id: string) {
    if (!a.canCreate && id !== a.employeeId)
      throw new ForbiddenException("Only your own shared history is available");
    const employee = await this.db.employee.findFirst({
      where: { id, businessId: a.businessId },
      select: employeeSelect,
    });
    if (!employee) throw new NotFoundException("Employee not found");
    return employee;
  }
  async references(user: any, header: string | undefined, q: HistoryFilterDto) {
    if (!q.employeeId) throw new BadRequestException("Choose an employee");
    const a = await this.access(user, header);
    if (!a.canCreate)
      throw new ForbiddenException("Management access required");
    const employee = await this.target(a, q.employeeId);
    let rows = (await this.sources(a, employee)).filter(
      (r) => r.source !== "QUERY",
    );
    if (a.full) {
      const incidents = await this.db.incidentReport.findMany({
        where: {
          businessId: a.businessId,
          ...(q.search
            ? { title: { contains: q.search, mode: "insensitive" as const } }
            : {}),
        },
        select: { id: true, title: true, incidentAt: true, date: true },
        orderBy: { date: "desc" },
        take: 50,
      });
      for (const r of incidents)
        if (!rows.some((s) => s.source === "INCIDENT" && s.sourceId === r.id))
          rows.push({
            id: `INCIDENT:${r.id}`,
            source: "INCIDENT",
            sourceId: r.id,
            occurredAt: r.incidentAt || r.date,
            title: `Reference incident: ${r.title}`,
          });
    }
    return {
      items: rows
        .filter(
          (r) =>
            !q.search || r.title.toLowerCase().includes(q.search.toLowerCase()),
        )
        .sort((x, y) => +new Date(y.occurredAt) - +new Date(x.occurredAt))
        .slice(0, 50),
    };
  }
  private project(row: any, a: any) {
    const { revisions, evidence, readReceipts, ...rest } = row;
    return {
      ...rest,
      id: row.id,
      source: "MANAGEMENT",
      sourceDate: row.createdAt,
      sourceUrl: null,
      evidence: JSON.parse(evidence || "[]").map((e: any) => ({
        id: e.id,
        name: e.name,
        size: e.size,
      })),
      ...(a.canCreate ? { revisions, readReceipts } : {}),
    };
  }
  private async sources(a: any, employee: any) {
    const employeeId = employee?.id;
    // Supervisors retain their existing created-query scope. Other operational modules are not exposed through a role upgrade.
    const queries = await this.db.conductCase.findMany({
      where: {
        businessId: a.businessId,
        kind: "QUERY",
        ...(employeeId ? { employeeId } : { employeeId: { not: null } }),
        ...(!a.full
          ? a.canCreate
            ? { createdById: a.userId }
            : { employeeId: a.employeeId || "none", issuedAt: { not: null } }
          : {}),
      },
      include: {
        employee: { select: employeeSelect },
        events: { orderBy: { createdAt: "asc" } },
      },
    });
    let rows: any[] = queries.map((q) => ({
      id: `QUERY:${q.id}`,
      employee: q.employee,
      employeeId: q.employeeId,
      occurredAt: q.issuedAt || q.createdAt,
      createdAt: q.createdAt,
      sourceDate: q.updatedAt,
      category: "DISCIPLINARY",
      actionType:
        q.outcome === "WRITTEN_WARNING" ? "WRITTEN_WARNING" : "FORMAL_QUERY",
      title: q.title,
      description: q.description,
      managementAction: [
        q.outcome ? `Recorded finding: ${q.outcome.replace(/_/g, " ")}` : "",
        q.resolution,
        q.correctiveAction,
        q.preventiveAction,
      ]
        .filter(Boolean)
        .join("\n"),
      employeeResponse: q.events
        .filter(
          (e) =>
            e.type === "RESPOND" && (a.full || e.visibility === "EMPLOYEE"),
        )
        .map((e) => e.message)
        .join("\n"),
      actorName: q.ownerName || q.events[0]?.actorName || "Management",
      status: sourceStatus(q.status),
      source: "QUERY",
      sourceId: q.id,
      sourceUrl: `/dashboard/insights/queries?caseId=${q.id}`,
      observation: false,
      evidence: [],
      version: q.version,
    }));
    // Call-outs are attributed to the absent officer, never the replacement officer.
    // Keep operational reasons and documentation within the existing management scope.
    if (a.full) {
      const callouts = await this.db.shiftCallout.findMany({
        where: { businessId: a.businessId, ...(employeeId ? { absentEmployeeId: employeeId } : {}) },
        include: { absentEmployee: { select: employeeSelect }, shift: { include: { location: { select: { name: true } } } } },
      });
      rows.push(...callouts.map((c) => ({
        id: `CALL_OUT:${c.id}`, employee: c.absentEmployee, employeeId: c.absentEmployeeId,
        source: "CALL_OUT", sourceId: c.id, sourceDate: c.updatedAt,
        category: "CALL_OUT", occurredAt: c.shift.startTime, createdAt: c.createdAt,
        title: `Call-out · ${c.shift.location?.name || "Assigned shift"}`,
        description: [
          `Shift: ${c.shift.startTime.toISOString()} – ${c.shift.endTime.toISOString()}`,
          `Notice received: ${c.noticeAt.toISOString()}`,
          `Type: ${c.type}. Reason: ${c.reasonCode}`,
          c.reasonNote,
          `Call-out status: ${c.status}`,
          c.rejectionReason ? `Review note: ${c.rejectionReason}` : null,
        ].filter(Boolean).join("\n"),
        status: c.status === "PENDING" ? "PENDING" : c.status === "APPROVED" || c.status === "COVERED" ? "RESOLVED" : "CLOSED",
        calloutStatus: c.status, calloutType: c.type,
        managementAction: "", employeeResponse: "", actorName: "Scheduling",
        sourceUrl: `/dashboard/scheduling?employeeId=${c.absentEmployeeId}`,
        observation: true, evidence: [],
      })));
    }
    if (!employeeId) return rows;
    if (a.full) {
      const complaints = await this.db.conductCase.findMany({
        where: { businessId: a.businessId, employeeId, kind: "COMPLAINT" },
      });
      rows.push(
        ...complaints.map((c) => ({
          id: `COMPLAINT:${c.id}`,
          employee,
          employeeId,
          occurredAt: c.createdAt,
          createdAt: c.createdAt,
          sourceDate: c.updatedAt,
          category: "INCIDENT",
          title: `Complaint documentation: ${c.title}`,
          description: c.description,
          managementAction: [c.outcome, c.resolution, c.correctiveAction]
            .filter(Boolean)
            .join("\n"),
          employeeResponse: "",
          actorName: c.ownerName || "Source module",
          status: sourceStatus(c.status),
          source: "COMPLAINT",
          sourceId: c.id,
          sourceUrl: `/dashboard/insights/complaints?caseId=${c.id}`,
          observation: true,
          evidence: [],
        })),
      );
    }
    // Assessments already allow leaders to read team assessments, and employees to read their own.
    const assessments = await this.db.officerAssessment.findMany({
      where: { businessId: a.businessId, employeeId },
      include: { evaluator: { select: { firstName: true, lastName: true } } },
    });
    rows.push(
      ...assessments.map((r) => ({
        id: `ASSESSMENT:${r.id}`,
        employee,
        employeeId,
        occurredAt: r.observedAt,
        createdAt: r.createdAt,
        sourceDate: r.createdAt,
        category: "PERFORMANCE",
        title: "Supervisor assessment",
        description: r.notes,
        managementAction: r.action,
        employeeResponse: "",
        actorName: name(r.evaluator),
        status: r.followUpAt ? "PENDING" : "RESOLVED",
        source: "ASSESSMENT",
        sourceId: r.id,
        sourceUrl: "/dashboard/insights/officer-assessments",
        observation: true,
        evidence: [],
      })),
    );
    if (!a.full) return rows;
    const linkedIncidents = await this.db.employeeHistoryRecord.findMany({
      where: { businessId: a.businessId, employeeId, sourceType: "INCIDENT" },
      select: { sourceId: true },
    });
    const [sheets, shifts, incidents, changes] = await Promise.all([
      this.db.timesheet.findMany({
        where: { employeeId, employee: { businessId: a.businessId } },
        include: { location: { select: { name: true } } },
      }),
      this.db.shift.findMany({
        where: {
          employeeId,
          businessId: a.businessId,
          status: { in: ["PUBLISHED", "COMPLETED", "ARCHIVED"] },
        },
        include: { location: { select: { name: true } } },
      }),
      // A reporting officer is a reporter, not an accused employee. Preserve that distinction explicitly.
      this.db.incidentReport.findMany({
        where: {
          businessId: a.businessId,
          OR: [
            { reportingOfficerEmployeeId: employeeId },
            {
              id: {
                in: linkedIncidents.map((r) => r.sourceId!).filter(Boolean),
              },
            },
          ],
        },
        select: {
          id: true,
          title: true,
          description: true,
          incidentAt: true,
          date: true,
          createdAt: true,
          updatedAt: true,
          status: true,
          responseAction: true,
          reportingOfficerEmployeeId: true,
        },
      }),
      this.db.auditLog.findMany({
        where: {
          businessId: a.businessId,
          resource: "EMPLOYEE_STATUS",
          resourceId: employeeId,
        },
        select: { id: true, createdAt: true, userId: true },
      }),
    ]);
    const base = (
      source: string,
      r: any,
      category: string,
      occurredAt: Date,
      title: string,
      description: string,
      status = "CLOSED",
    ) => ({
      id: `${source}:${r.id}`,
      employee,
      employeeId,
      source,
      sourceId: r.id,
      sourceDate: r.updatedAt || r.createdAt,
      occurredAt,
      createdAt: r.createdAt,
      category,
      title,
      description,
      status,
      managementAction: "",
      employeeResponse: "",
      actorName: "Source module",
      observation: true,
      evidence: [],
    });
    rows.push(
      ...sheets.map((s) => ({
        ...base(
          "ATTENDANCE",
          s,
          "ATTENDANCE",
          s.startTime,
          "Recorded attendance",
          `Clock-in: ${s.startTime.toISOString()}\nClock-out: ${s.endTime?.toISOString() || "Still open"}\nSite: ${s.location?.name || "Unassigned"}\nAttendance status: ${s.status}`,
          s.endTime ? "CLOSED" : "PENDING",
        ),
        sourceUrl: `/dashboard/time?employeeId=${employeeId}`,
      })),
    );
    rows.push(
      ...shifts.map((s) => {
        const matches = sheets.filter(
          (t) =>
            t.locationId === s.locationId &&
            t.startTime < s.endTime &&
            (t.endTime || new Date()) > s.startTime,
        );
        const past = s.endTime < new Date();
        const first = matches.sort((a, b) => +a.startTime - +b.startTime)[0];
        const last = matches.reduce(
          (v, t) => Math.max(v, +(t.endTime || new Date())),
          0,
        );
        const notes =
          !first && past
            ? "No overlapping attendance found — requires management verification."
            : first
              ? [
                  first.startTime > s.startTime
                    ? "Attendance begins after scheduled start — observation only."
                    : "",
                  last < +s.endTime && past
                    ? "Attendance ends before scheduled end — observation only."
                    : "",
                ]
                  .filter(Boolean)
                  .join("\n")
              : "";
        return {
          ...base(
            "SHIFT",
            s,
            "ATTENDANCE",
            s.startTime,
            notes ? "Attendance / schedule observation" : "Assigned shift",
            `Scheduled: ${s.startTime.toISOString()} – ${s.endTime.toISOString()}\nSite: ${s.location?.name || "Unassigned"}\n${notes}`,
            notes ? "PENDING" : "CLOSED",
          ),
          sourceUrl: `/dashboard/scheduling?employeeId=${employeeId}`,
        };
      }),
    );
    rows.push(
      ...incidents.map((r) => ({
        ...base(
          "INCIDENT",
          r,
          "INCIDENT",
          r.incidentAt || r.date,
          `${r.reportingOfficerEmployeeId === employeeId ? "Reported by employee" : "Referenced incident"}: ${r.title}`,
          r.description,
          sourceStatus(r.status),
        ),
        managementAction: r.responseAction || "",
        sourceUrl: `/dashboard/security/incidents?reportId=${r.id}`,
      })),
    );
    rows.push(
      ...changes.map((r) => ({
        ...base(
          "EMPLOYMENT",
          r,
          "EMPLOYMENT",
          r.createdAt,
          "Employment status changed",
          "See the original employment status history for the recorded change.",
        ),
        sourceUrl: `/dashboard/people/employment-status?employeeId=${employeeId}`,
      })),
    );
    if (employee.hireDate)
      rows.push({
        ...base(
          "EMPLOYMENT",
          { id: employee.id, createdAt: employee.hireDate },
          "EMPLOYMENT",
          employee.hireDate,
          "Employment began",
          `Employment start date recorded in employee profile. Current status: ${employee.status}`,
        ),
        sourceUrl: "/dashboard/people",
      });
    return rows;
  }
  async list(
    user: any,
    header: string | undefined,
    q: HistoryFilterDto,
    all = false,
    own = false,
  ) {
    let a = await this.access(user, header);
    if (own) {
      if (!a.employeeId)
        throw new ForbiddenException("An employee profile is required");
      a = { ...a, full: false, canCreate: false };
      q = { ...q, employeeId: a.employeeId, archived: "false" };
    }
    if (q.from && q.to && new Date(q.from) > new Date(q.to))
      throw new BadRequestException("Date range is reversed");
    const employee = q.employeeId ? await this.target(a, q.employeeId) : null;
    const records = await this.db.employeeHistoryRecord.findMany({
      where: {
        ...this.visibility(a),
        ...(q.employeeId ? { employeeId: q.employeeId } : {}),
        ...(a.canCreate && q.archived === "true" ? {} : { archivedAt: null }),
      },
      include: { employee: { select: employeeSelect } },
    });
    const referenced = new Set(
      records
        .filter((r) => r.sourceType && r.sourceId)
        .map((r) => `${r.sourceType}:${r.sourceId}`),
    );
    const sources = await this.sources(a, employee);
    let rows = [
      ...records.map((r) => ({
        ...this.project(r, a),
        linkedSource:
          sources.find((s) => s.id === `${r.sourceType}:${r.sourceId}`) || null,
      })),
      ...sources.filter((r) => !referenced.has(r.id)),
    ];
    rows = rows
      .filter(
        (r) =>
          (!q.category || r.category === q.category) &&
          (!q.actionType || r.actionType === q.actionType) &&
          (!q.status || r.status === q.status) &&
          (!q.from || new Date(r.occurredAt) >= new Date(q.from)) &&
          (!q.to ||
            new Date(r.occurredAt) < new Date(+new Date(q.to) + 86400000)) &&
          (q.register !== "true" || r.category === "DISCIPLINARY") &&
          (!q.search ||
            `${r.employee?.firstName} ${r.employee?.lastName} ${r.employee?.badgeNumber || ""} ${r.employeeId} ${r.title}`
              .toLowerCase()
              .includes(q.search.toLowerCase())),
      )
      .sort(
        (x, y) =>
          +new Date(y.occurredAt) - +new Date(x.occurredAt) ||
          x.id.localeCompare(y.id),
      );
    const summary: any = summarizeHistory(rows, employee);
    if (!a.full) summary.callouts = null;
    const page = q.page || 1;
    return {
      items: all ? rows : rows.slice((page - 1) * 50, page * 50),
      total: rows.length,
      page,
      pageSize: 50,
      summary,
      canCreate: a.canCreate,
      canManage: a.full,
      scope: a.full
        ? "BUSINESS"
        : a.canCreate
          ? "CREATED_RECORDS"
          : "OWN_SHARED_RECORDS",
    };
  }
  async mine(user: any, header: string | undefined, q: HistoryFilterDto) {
    return this.list(user, header, q, false, true);
  }
  async unread(user: any, header?: string) {
    const a = await this.access(user, header);
    if (!a.employeeId) return { items: [], total: 0 };
    const rows = await this.db.employeeHistoryRecord.findMany({
      where: {
        businessId: a.businessId,
        employeeId: a.employeeId,
        sharedWithEmployee: true,
        archivedAt: null,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const receipts = await this.db.employeeHistoryReadReceipt.findMany({
      where: {
        userId: a.userId,
        record: { businessId: a.businessId, employeeId: a.employeeId },
      },
      select: { recordId: true },
    });
    const read = new Set(receipts.map((r) => r.recordId));
    const pending = rows.filter((r) => !read.has(r.id));
    return {
      items: pending
        .slice(0, 50)
        .map((r) => this.project(r, { ...a, canCreate: false })),
      total: pending.length,
    };
  }
  async mineDetail(user: any, header: string | undefined, id: string) {
    const access = await this.access(user, header);
    if (!access.employeeId)
      throw new ForbiddenException("An employee profile is required");
    return this.project(
      await this.get({ ...access, full: false, canCreate: false }, id),
      { canCreate: false },
    );
  }
  async markRead(
    user: any,
    header: string | undefined,
    id: string,
    version: number,
  ) {
    const a = await this.access(user, header);
    if (!a.employeeId)
      throw new ForbiddenException("An employee profile is required");
    return this.db.$transaction(async (tx) => {
      // Lock the record against concurrent correction/unsharing while the receipt is saved.
      const row = await tx.employeeHistoryRecord.findFirst({
        where: {
          id,
          businessId: a.businessId,
          employeeId: a.employeeId,
          sharedWithEmployee: true,
          archivedAt: null,
        },
      });
      if (!row) throw new NotFoundException("Record not found");
      const existing = await tx.employeeHistoryReadReceipt.findUnique({
        where: { recordId_userId: { recordId: id, userId: a.userId } },
      });
      if (existing) return { readAt: existing.readAt, alreadyRead: true };
      const changed = await tx.employeeHistoryRecord.updateMany({
        where: {
          id,
          businessId: a.businessId,
          employeeId: a.employeeId,
          version,
          sharedWithEmployee: true,
          archivedAt: null,
        },
        data: { version: { increment: 0 }, updatedAt: row.updatedAt },
      });
      if (!changed.count)
        throw new ConflictException(
          "This record changed. Open the latest version before marking it read.",
        );
      const receipt = await tx.employeeHistoryReadReceipt.upsert({
        where: { recordId_userId: { recordId: id, userId: a.userId } },
        create: { recordId: id, userId: a.userId, recordVersion: version },
        update: {},
      });
      await tx.auditLog.create({
        data: {
          businessId: a.businessId,
          userId: a.userId,
          resource: "EMPLOYEE_HISTORY",
          resourceId: id,
          action: "READ",
          details: JSON.stringify({
            employeeId: a.employeeId,
            recordVersion: version,
            meaning: "Viewed only; not agreement",
          }),
        },
      });
      return { readAt: receipt.readAt, alreadyRead: false };
    });
  }
  private async get(a: any, id: string) {
    const row = await this.db.employeeHistoryRecord.findFirst({
      where: { ...this.visibility(a), id },
      include: {
        employee: { select: employeeSelect },
        revisions: { orderBy: { createdAt: "desc" } },
        readReceipts: { select: { readAt: true, recordVersion: true } },
      },
    });
    if (!row) throw new NotFoundException("Record not found");
    return row;
  }
  async detail(user: any, header: string | undefined, id: string) {
    const a = await this.access(user, header);
    const row = await this.get(a, id);
    const employee = await this.target(a, row.employeeId);
    const linkedSource =
      (await this.sources(a, employee)).find(
        (s) => s.id === `${row.sourceType}:${row.sourceId}`,
      ) || null;
    return { ...this.project(row, a), linkedSource };
  }
  private async revision(
    tx: any,
    row: any,
    a: any,
    action: string,
    reason: string,
  ) {
    const { employee, revisions, ...snapshot } = row;
    await tx.employeeHistoryRevision.create({
      data: {
        recordId: row.id,
        actorUserId: a.userId,
        actorName: a.actorName,
        action,
        reason,
        snapshot: JSON.stringify(snapshot),
      },
    });
    await tx.auditLog.create({
      data: {
        businessId: a.businessId,
        userId: a.userId,
        resource: "EMPLOYEE_HISTORY",
        resourceId: row.id,
        action,
        details: JSON.stringify({
          employeeId: row.employeeId,
          version: row.version,
          reason,
        }),
      },
    });
  }
  async save(
    user: any,
    header: string | undefined,
    d: HistoryWriteDto,
    id?: string,
  ) {
    const a = await this.access(user, header);
    if (!a.canCreate)
      throw new ForbiddenException("Management records are read-only");
    await this.target(a, d.employeeId);
    if (!d.title.trim() || !d.description.trim())
      throw new BadRequestException("Title and description required");
    if (d.actionType === "FORMAL_QUERY")
      throw new BadRequestException(
        "Issue formal queries in the existing Officer Queries workflow",
      );
    if (d.category === "DISCIPLINARY" && !d.actionType)
      throw new BadRequestException("Choose a disciplinary action type");
    if (d.category !== "DISCIPLINARY" && d.actionType)
      throw new BadRequestException(
        "Action type applies only to disciplinary entries",
      );
    if (!!d.sourceId !== !!d.sourceType)
      throw new BadRequestException("Choose both source and source ID");
    if (d.sourceId) {
      const sources = await this.sources(a, await this.target(a, d.employeeId));
      const permittedIncident =
        d.sourceType === "INCIDENT" && a.full
          ? await this.db.incidentReport.findFirst({
              where: { id: d.sourceId, businessId: a.businessId },
              select: { id: true },
            })
          : null;
      if (
        !permittedIncident &&
        !sources.some(
          (s) => s.source === d.sourceType && s.sourceId === d.sourceId,
        )
      )
        throw new ForbiddenException(
          "Source is unavailable or does not belong to this employee",
        );
      if (d.sourceType === "QUERY")
        throw new BadRequestException(
          "Manage formal queries in Officer Queries & Decisions to avoid duplicate disciplinary records",
        );
    }
    const existing = id ? await this.get(a, id) : null;
    if (
      existing &&
      (existing.employeeId !== d.employeeId ||
        existing.sourceType !== (d.sourceType || null) ||
        existing.sourceId !== (d.sourceId || null))
    )
      throw new BadRequestException(
        "Employee and source links cannot be reassigned",
      );
    if (existing?.archivedAt)
      throw new BadRequestException("Archived records cannot be edited");
    if (existing && (!d.reason?.trim() || d.version === undefined))
      throw new BadRequestException("Correction reason and version required");
    const data = {
      employeeId: d.employeeId,
      occurredAt: new Date(d.occurredAt),
      category: d.category,
      title: d.title.trim(),
      description: d.description.trim(),
      managementAction: d.managementAction,
      employeeResponse: d.employeeResponse,
      actionType: d.actionType || null,
      status: d.status,
      sharedWithEmployee: d.sharedWithEmployee,
      sourceType: d.sourceType || null,
      sourceId: d.sourceId || null,
    };
    try {
      return await this.db.$transaction(async (tx) => {
        let row: any;
        if (existing) {
          const changed = await tx.employeeHistoryRecord.updateMany({
            where: {
              id,
              businessId: a.businessId,
              version: d.version,
              archivedAt: null,
            },
            data: { ...data, version: { increment: 1 } },
          });
          if (!changed.count)
            throw new ConflictException(
              "Record changed; refresh before editing",
            );
          row = await tx.employeeHistoryRecord.findUnique({ where: { id } });
        } else
          row = await tx.employeeHistoryRecord.create({
            data: {
              ...data,
              businessId: a.businessId,
              createdById: a.userId,
              actorName: a.actorName,
            },
          });
        await this.revision(
          tx,
          row,
          a,
          existing ? "CORRECT" : "CREATE",
          d.reason || "Initial management record",
        );
        return this.project(row, a);
      });
    } catch (e: any) {
      if (e.code === "P2002")
        throw new ConflictException(
          "A record already references this source for this employee",
        );
      throw e;
    }
  }
  async archive(
    user: any,
    header: string | undefined,
    id: string,
    d: { version: number; reason: string },
  ) {
    const a = await this.access(user, header);
    if (d.reason.trim().length < 5)
      throw new BadRequestException(
        "Archive reason must contain at least five characters",
      );
    if (!a.full)
      throw new ForbiddenException(
        "Only administrators and authorized managers can archive records",
      );
    await this.get(a, id);
    return this.db.$transaction(async (tx) => {
      const changed = await tx.employeeHistoryRecord.updateMany({
        where: {
          id,
          businessId: a.businessId,
          version: d.version,
          archivedAt: null,
        },
        data: { archivedAt: new Date(), version: { increment: 1 } },
      });
      if (!changed.count)
        throw new ConflictException("Record changed or already archived");
      const row = await tx.employeeHistoryRecord.findUnique({ where: { id } });
      await this.revision(tx, row, a, "ARCHIVE", d.reason);
      return { archived: true };
    });
  }
  async attach(user: any, header: string | undefined, id: string, file: any) {
    const a = await this.access(user, header);
    if (!a.canCreate)
      throw new ForbiddenException("Management access required");
    const row = await this.get(a, id);
    if (row.archivedAt) throw new BadRequestException("Record is archived");
    const b = file?.buffer;
    const pdf = b?.subarray(0, 5).toString() === "%PDF-";
    const png = b
      ?.subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const jpg = b?.[0] === 255 && b?.[1] === 216 && b?.[2] === 255;
    if (
      !b ||
      !b.length ||
      b.length > 10 * 1024 * 1024 ||
      (!pdf && !png && !jpg)
    )
      throw new BadRequestException("Upload a PDF, PNG or JPEG up to 10 MB");
    const evidence = JSON.parse(row.evidence);
    if (evidence.length >= 10)
      throw new BadRequestException("Maximum ten attachments per record");
    const type = pdf ? "application/pdf" : png ? "image/png" : "image/jpeg";
    const uploaded = await this.uploads.uploadBuffer({
      buffer: b,
      originalName: pdf
        ? "evidence.pdf"
        : png
          ? "evidence.png"
          : "evidence.jpg",
      mimeType: type,
      prefix: "conduct-private",
    });
    evidence.push({
      id: uploaded.key,
      key: uploaded.key,
      name: String(file.originalname || "Evidence")
        .replace(/[\r\n]/g, "")
        .slice(0, 150),
      size: b.length,
      type,
    });
    return this.db.$transaction(async (tx) => {
      const updated = await tx.employeeHistoryRecord.updateMany({
        where: { id, version: row.version, archivedAt: null },
        data: { evidence: JSON.stringify(evidence), version: { increment: 1 } },
      });
      if (!updated.count)
        throw new ConflictException("Record changed; reload before uploading");
      const next = await tx.employeeHistoryRecord.findUnique({ where: { id } });
      await this.revision(tx, next, a, "ATTACH", "Supporting evidence added");
      return this.project(next, a);
    });
  }
  async attachment(
    user: any,
    header: string | undefined,
    id: string,
    key: string,
  ) {
    const a = await this.access(user, header);
    const row = await this.get(a, id);
    const file = JSON.parse(row.evidence).find((f: any) => f.id === key);
    if (!file) throw new NotFoundException("Attachment not found");
    return { file, uploads: this.uploads };
  }
}
