import assert from "node:assert/strict";
import { randomUUID } from "crypto";
import { EmployeeHistoryService } from "../src/conduct/history.service";
import { ConductService } from "../src/conduct/conduct.service";
import { MobileOperationsService } from "../src/time-tracking/mobile-operations.service";
import { EmployeeHistoryController } from "../src/conduct/history.controller";
import { HistoryWriteDto, HistoryFilterDto } from "../src/conduct/history.dto";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { PDFDocument } from "pdf-lib";

async function main() {
  const businessId = randomUUID(),
    otherBusiness = randomUUID();
  const employees: any[] = [
    ["admin", "BUSINESS_ADMIN"],
    ["manager", "MANAGER"],
    ["supervisor", "EMPLOYEE"],
    ["officer", "EMPLOYEE"],
    ["other", "EMPLOYEE"],
  ].map(([userId, role]) => ({
    id: randomUUID(),
    businessId,
    userId,
    role,
    status: "ACTIVE",
    firstName: userId,
    lastName: "Officer",
    badgeNumber: userId,
    hireDate: new Date("2020-01-01"),
    customRole: userId === "supervisor" ? { name: "Supervisor" } : null,
  }));
  const foreign = {
    id: randomUUID(),
    businessId: otherBusiness,
    userId: "foreign",
    status: "ACTIVE",
    role: "EMPLOYEE",
    firstName: "Foreign",
    lastName: "Employee",
  };
  employees.push(foreign);
  const target = employees.find((e) => e.userId === "officer");
  const users = employees.map((e) => ({
    id: e.userId,
    firstName: e.firstName,
    lastName: e.lastName,
    role: e.role,
  }));
  const records: any[] = [],
    revisions: any[] = [],
    audits: any[] = [];
  const receipts: any[] = [];
  const now = new Date();
  const sheets: any[] = [
    {
      id: randomUUID(),
      employeeId: target.id,
      locationId: "site",
      startTime: new Date("2025-01-01T06:30Z"),
      endTime: new Date("2025-01-01T14:00Z"),
      status: "APPROVED",
      createdAt: now,
      updatedAt: now,
      location: { name: "Test site" },
    },
  ];
  const shifts: any[] = [
    {
      id: randomUUID(),
      businessId,
      employeeId: target.id,
      locationId: "site",
      startTime: new Date("2025-01-01T06:00Z"),
      endTime: new Date("2025-01-01T14:00Z"),
      status: "PUBLISHED",
      createdAt: now,
      location: { name: "Test site" },
    },
  ];
  const queries: any[] = [
    {
      id: randomUUID(),
      businessId,
      employeeId: target.id,
      kind: "QUERY",
      issuedAt: now,
      createdAt: now,
      updatedAt: now,
      status: "UNDER_REVIEW",
      title: "Existing issued query",
      description: "Preserved allegations",
      createdById: "admin",
      events: [
        {
          type: "RESPOND",
          visibility: "EMPLOYEE",
          message: "Employee explanation",
          actorName: "Officer",
        },
      ],
      employee: target,
    },
  ];
  const assessments: any[] = [
    {
      id: randomUUID(),
      businessId,
      employeeId: target.id,
      observedAt: now,
      createdAt: now,
      notes: "Good work",
      action: "Continue",
      evaluator: { firstName: "Test", lastName: "Supervisor" },
    },
  ];
  const matches = (row: any, where: any): boolean =>
    Object.entries(where || {}).every(([k, v]: any) => {
      if (k === "OR") return v.some((w: any) => matches(row, w));
      if (k === "employee")
        return matches(
          employees.find((e) => e.id === row.employeeId),
          v,
        );
      if (v && typeof v === "object" && !(v instanceof Date)) {
        if ("not" in v) return row[k] !== v.not;
        if ("in" in v) return v.in.includes(row[k]);
      }
      return row?.[k] === v;
    });
  const decorate = (r: any) =>
    r
      ? {
          ...r,
          employee: employees.find((e) => e.id === r.employeeId),
          revisions: revisions.filter((v) => v.recordId === r.id),
          readReceipts:receipts.filter(v=>v.recordId===r.id).map(v=>({readAt:v.readAt,recordVersion:v.recordVersion})),
        }
      : null;
  const read = (rows: any[]) => ({
    findFirst: async ({ where }: any) =>
      rows.find((r) => matches(r, where)) || null,
    findUnique: async ({ where }: any) =>
      rows.find((r) => matches(r, where)) || null,
    findMany: async ({ where }: any) => rows.filter((r) => matches(r, where)),
  });
  let failAudit = false;
  const callouts: any[] = [];
  const db: any = {
    business: read([
      { id: businessId, ownerId: "admin", status: "ACTIVE" },
      { id: otherBusiness, ownerId: "other-owner", status: "ACTIVE" },
    ]),
    employee: read(employees),
    user: read(users),
    conductCase: read(queries),
    officerAssessment: read(assessments),
    timesheet: read(sheets),
    shift: read(shifts),
    shiftCallout: read(callouts),
    incidentReport: read([]),
    auditLog: {
      ...read(audits),
      create: async ({ data }: any) => {
        if (failAudit) throw Error("Audit unavailable");
        audits.push({ ...data, id: randomUUID(), createdAt: now });
      },
    },
    employeeHistoryRevision: {
      create: async ({ data }: any) =>
        revisions.push({ ...data, id: randomUUID(), createdAt: now }),
    },
  };
  db.employeeHistoryRecord = {
    findMany: async ({ where }: any) =>
      records.filter((r) => matches(r, where)).map(decorate),
    findFirst: async ({ where }: any) =>
      decorate(records.find((r) => matches(r, where))),
    findUnique: async ({ where }: any) =>
      records.find((r) => matches(r, where)),
    create: async ({ data }: any) => {
      const row = {
        id: randomUUID(),
        version: 0,
        archivedAt: null,
        evidence: "[]",
        createdAt: now,
        updatedAt: now,
        ...data,
      };
      records.push(row);
      return row;
    },
    updateMany: async ({ where, data }: any) => {
      const row = records.find((r) => matches(r, where));
      if (!row) return { count: 0 };
      for (const [k, v] of Object.entries(data) as any)
        row[k] =
          v && typeof v === "object" && "increment" in v
            ? row[k] + v.increment
            : v;
      return { count: 1 };
    },
  };
  db.employeeHistoryReadReceipt = {
    findMany: async ({ where }: any) =>
      receipts.filter(
        (r) =>
          r.userId === where.userId &&
          matches(
            records.find((m) => m.id === r.recordId),
            where.record,
          ),
      ),
    findUnique: async ({ where }: any) =>
      receipts.find(
        (r) =>
          r.recordId === where.recordId_userId.recordId &&
          r.userId === where.recordId_userId.userId,
      ),
    upsert: async ({ where, create }: any) => {
      let r = receipts.find(
        (r) =>
          r.recordId === where.recordId_userId.recordId &&
          r.userId === where.recordId_userId.userId,
      );
      if (!r) {
        r = { ...create, id: randomUUID(), readAt: new Date() };
        receipts.push(r);
      }
      return r;
    },
  };
  db.$transaction = async (fn: any) => {
    const before = structuredClone({ records, revisions, audits, receipts });
    try {
      return await fn(db);
    } catch (e) {
      records.splice(0, records.length, ...before.records);
      revisions.splice(0, revisions.length, ...before.revisions);
      audits.splice(0, audits.length, ...before.audits);
      receipts.splice(0, receipts.length, ...before.receipts);
      throw e;
    }
  };
  const conduct = new ConductService(db, {} as any, {} as any),
    operations = new MobileOperationsService(db, {} as any, {} as any);
  const uploads: any = {
    uploadBuffer: async () => ({ key: "conduct-private-test.pdf" }),
  };
  const service = new EmployeeHistoryService(db, conduct, operations, uploads);
  const user = (id: string) => ({
    userId: id,
    role: users.find((u) => u.id === id)?.role,
  });
  const admin = user("admin"),
    worker = user("officer"),
    manager = user("manager"),
    supervisor = user("supervisor");
  const write = (extra: any = {}) => ({
    employeeId: target.id,
    occurredAt: "2026-01-01",
    category: "COMMENDATION",
    title: "Client recognition",
    description: "Recognized for excellent service",
    managementAction: "Thanked employee",
    employeeResponse: "Thank you",
    status: "CLOSED",
    sharedWithEmployee: false,
    ...extra,
  });
  assert.equal((await service.options(admin, businessId)).canManage, true);
  assert.equal((await service.options(manager, businessId)).canManage, true);
  assert.equal(
    (await service.options(supervisor, businessId)).scope,
    "CREATED_RECORDS",
  );
  assert.equal((await service.options(worker, businessId)).canCreate, false);
  await assert.rejects(service.options(manager, otherBusiness));
  await assert.rejects(service.save(worker, businessId, write()));
  await assert.rejects(
    service.save(admin, businessId, write({ employeeId: foreign.id })),
  );
  let row = await service.save(admin, businessId, write());
  assert.equal(revisions.length, 1);
  assert.equal(audits.length, 1);
  await assert.rejects(service.detail(worker, businessId, row.id));
  await assert.rejects(service.detail(supervisor, businessId, row.id));
  const disciplinary = await service.save(
    manager,
    businessId,
    write({
      category: "DISCIPLINARY",
      actionType: "WRITTEN_WARNING",
      title: "Reviewed warning",
      status: "PENDING",
    }),
  );
  const register = await service.list(admin, businessId, { register: "true" });
  assert.equal(register.total, 2);
  assert(register.items.some((r) => r.id === disciplinary.id));
  assert(
    register.items.some(
      (r) =>
        r.source === "QUERY" && r.employeeResponse === "Employee explanation",
    ),
  );
  queries.push({
    ...queries[0],
    id: randomUUID(),
    kind: "COMPLAINT",
    title: "Customer concern",
    customerContact: "private contact",
  });
  const complete = await service.list(admin, businessId, {
    employeeId: target.id,
  });
  assert.equal(complete.summary.commendations, 1);
  assert.equal(complete.summary.sections.length,10);
  assert.equal(complete.summary.sections.reduce((n,r)=>n+r.total,0),complete.total);
  assert.equal(complete.summary.sections.find(r=>r.key==="COMMENDATION")?.total,1);
  assert.equal(complete.summary.sections.find(r=>r.key==="ATTENDANCE")?.observations,2);
  assert.equal(register.summary.actions.reduce((n,r)=>n+r.total,0),register.total);
  assert(complete.items.some((r) => r.source === "COMPLAINT"));
  callouts.push(...["PENDING", "APPROVED", "REJECTED", "COVERED"].map((status, i) => ({
    id: randomUUID(), businessId, absentEmployeeId: target.id, absentEmployee: target,
    status, type: "EXCUSED", reasonCode: "OTHER", reasonNote: "Management-only call-out note",
    noticeAt: new Date("2026-01-02T05:00Z"), createdAt: now, updatedAt: now,
    shift: { startTime: new Date("2026-01-02T06:00Z"), endTime: new Date("2026-01-02T14:00Z"), location: {name: "Test site"}, employeeId: employees[0].id },
  })));
  callouts.push({...callouts[0], id: randomUUID(), businessId: otherBusiness});
  const calloutHistory = await service.list(admin, businessId, {employeeId: target.id, category: "CALL_OUT"});
  assert.equal(calloutHistory.total, 4);
  assert.equal(calloutHistory.summary.callouts.total, 4);
  const {summarizeHistory} = await import("../src/conduct/history-summary");
  const original = calloutHistory.items[0];
  assert.equal(summarizeHistory([original, {source: "MANAGEMENT", linkedSource: original, occurredAt: original.occurredAt}],target).callouts.total,1);
  assert((await validate(plainToInstance(HistoryWriteDto,{category:"CALL_OUT"}))).some(e=>e.property==="category"));
  for (const key of ["pending", "approved", "covered", "rejected"]) assert.equal(calloutHistory.summary.callouts[key], 1);
  assert.equal(calloutHistory.summary.callouts.officers[0].employeeId, target.id);
  assert(calloutHistory.items.every(r => r.employeeId === target.id));
  assert.equal((await service.list(admin,businessId,{category:"CALL_OUT",from:"2026-01-03"})).total,0);
  assert.equal((await service.list(admin,businessId,{category:"CALL_OUT"})).total,4);
  assert.equal((await service.list({userId:"officer",role:"EMPLOYEE"},businessId,{employeeId:target.id},false,true)).summary.callouts,null);
  callouts.length = 0;
  queries[0].outcome = "NO_MISCONDUCT";
  assert(
    (await service.list(admin, businessId, { employeeId: target.id })).items
      .find((r) => r.source === "QUERY")
      ?.managementAction.includes("NO MISCONDUCT"),
  );
  assert(
    complete.items.some(
      (r) =>
        r.source === "SHIFT" &&
        r.observation &&
        r.title.includes("observation"),
    ),
  );
  assert(complete.items.some((r) => r.source === "ASSESSMENT"));
  const filtered = await service.list(admin, businessId, {
    employeeId: target.id,
    search: "officer",
    category: "COMMENDATION",
    status: "CLOSED",
    from: "2026-01-01",
    to: "2026-01-01",
  });
  assert.equal(filtered.total, 1);
  assert.equal(filtered.summary.total,1);
  assert.equal(filtered.summary.sections.filter(r=>r.total>0).length,1);
  const emptySummary=await service.list(admin,businessId,{employeeId:target.id,search:"no-match-this-is-a-test"});
  assert.equal(emptySummary.summary.sections.length,10);assert(emptySummary.summary.sections.every(r=>r.total===0));
  await assert.rejects(
    service.list(admin, businessId, { from: "2026-02-01", to: "2026-01-01" }),
  );
  const linked = await service.save(
    admin,
    businessId,
    write({
      category: "CORRECTIVE",
      title: "Attendance follow-up",
      sourceType: "ATTENDANCE",
      sourceId: sheets[0].id,
    }),
  );
  await assert.rejects(
    service.save(
      admin,
      businessId,
      write({ sourceType: "ATTENDANCE", sourceId: randomUUID() }),
    ),
  );
  await assert.rejects(
    service.save(
      admin,
      businessId,
      write({ sourceType: "QUERY", sourceId: queries[0].id }),
    ),
  );
  let timeline = await service.list(admin, businessId, {
    employeeId: target.id,
  });
  assert(!timeline.items.some((r) => r.id === `ATTENDANCE:${sheets[0].id}`));
  assert(timeline.items.some((r) => r.id === linked.id && r.linkedSource));
  sheets[0].status = "REJECTED";
  timeline = await service.list(admin, businessId, { employeeId: target.id });
  assert(
    timeline.items
      .find((r) => r.id === linked.id)
      ?.linkedSource.description.includes("REJECTED"),
  );
  row = await service.save(
    admin,
    businessId,
    write({
      version: 0,
      reason: "Share verified record",
      sharedWithEmployee: true,
    }),
    row.id,
  );
  assert.equal(row.version, 1);
  assert.equal(
    (await service.detail(worker, businessId, row.id)).revisions,
    undefined,
  );
  await assert.rejects(
    service.save(
      admin,
      businessId,
      write({ version: 0, reason: "Stale correction" }),
      row.id,
    ),
  );
  await assert.rejects(
    service.save(admin, businessId, write({ version: 1 }), row.id),
  );
  const own = await service.list(worker, businessId, { employeeId: target.id });
  assert(
    !own.items.some(
      (r) =>
        r.source === "SHIFT" ||
        r.source === "INCIDENT" ||
        r.source === "COMPLAINT",
    ),
  );
  assert(own.items.some((r) => r.id === row.id));
  await assert.rejects(
    service.list(worker, businessId, {
      employeeId: employees.find((e) => e.userId === "other").id,
    }),
  );
  const ownSupervisor = await service.save(
    supervisor,
    businessId,
    write({ title: "Supervisor observation" }),
  );
  assert.equal(
    (
      await service.list(supervisor, businessId, { employeeId: target.id })
    ).items.filter((r) => r.source === "MANAGEMENT").length,
    1,
  );
  await assert.rejects(
    service.archive(supervisor, businessId, ownSupervisor.id, {
      version: 0,
      reason: "Archive reason",
    }),
  );
  await assert.rejects(
    service.attach(worker, businessId, row.id, {
      buffer: Buffer.from("%PDF-1.7"),
    }),
  );
  await assert.rejects(
    service.attach(admin, businessId, row.id, {
      buffer: Buffer.from("<script>bad</script>"),
    }),
  );
  const attached = await service.attach(admin, businessId, row.id, {
    buffer: Buffer.from("%PDF-1.7"),
    originalname: "evidence.pdf",
  });
  assert.equal(attached.evidence.length, 1);
  const initialUnread = await service.unread(worker, businessId);
  assert(initialUnread.items.some((r) => r.id === row.id));
  assert.equal(receipts.length, 0);
  assert(
    (
      await service.mine(worker, businessId, { employeeId: foreign.id })
    ).items.every((r) => r.employeeId === target.id),
  );
  await assert.rejects(
    service.markRead(user("other"), businessId, row.id, attached.version),
  );
  await assert.rejects(service.markRead(worker, businessId, row.id, 0));
  assert(
    (await service.unread(worker, businessId)).items.some(
      (r) => r.id === row.id,
    ),
  );
  target.status = "ON_LEAVE";
  await service.markRead(worker, businessId, row.id, attached.version);
  target.status = "ACTIVE";
  assert.equal(receipts.length, 1);
  assert.equal((await service.detail(admin,businessId,row.id)).readReceipts.length,1);
  assert.equal((await service.mineDetail(worker,businessId,row.id)).readReceipts,undefined);
  const originalRead = receipts[0].readAt;
  assert.equal(
    (await service.markRead(worker, businessId, row.id, attached.version))
      .alreadyRead,
    true,
  );
  assert.equal(receipts[0].readAt, originalRead);
  assert(
    !(await service.unread(worker, businessId)).items.some(
      (r) => r.id === row.id,
    ),
  );
  assert(
    (await service.mine(worker, businessId, {})).items.some(
      (r) => r.id === row.id,
    ),
  );
  const newShared = await service.save(
    admin,
    businessId,
    write({ title: "New shared entry", sharedWithEmployee: true }),
  );
  assert(
    (await service.unread(worker, businessId)).items.some(
      (r) => r.id === newShared.id,
    ),
  );
  const relogin = new EmployeeHistoryService(db, conduct, operations, uploads);
  assert(
    !(await relogin.unread(worker, businessId)).items.some(
      (r) => r.id === row.id,
    ),
  );
  failAudit = true;
  await assert.rejects(
    service.markRead(worker, businessId, newShared.id, newShared.version),
  );
  failAudit = false;
  assert(
    (await service.unread(worker, businessId)).items.some(
      (r) => r.id === newShared.id,
    ),
  );
  await service.archive(admin, businessId, newShared.id, {
    version: 0,
    reason: "Archive test visibility",
  });
  assert(
    !(await service.unread(worker, businessId)).items.some(
      (r) => r.id === newShared.id,
    ),
  );
  await assert.rejects(service.markRead(worker, businessId, newShared.id, 0));
  assert(audits.some((a) => a.action === "READ"));

  assert.equal(
    (
      await service.attachment(
        worker,
        businessId,
        row.id,
        "conduct-private-test.pdf",
      )
    ).file.name,
    "evidence.pdf",
  );
  await assert.rejects(
    service.attachment(
      user("other"),
      businessId,
      row.id,
      "conduct-private-test.pdf",
    ),
  );
  failAudit = true;
  const count = records.length;
  await assert.rejects(service.save(admin, businessId, write()));
  assert.equal(records.length, count);
  failAudit = false;
  await service.archive(admin, businessId, disciplinary.id, {
    version: 0,
    reason: "Superseded by corrected finding",
  });
  assert(
    !(await service.list(admin, businessId, { register: "true" })).items.some(
      (r) => r.id === disciplinary.id,
    ),
  );
  assert(
    (
      await service.list(admin, businessId, {
        register: "true",
        archived: "true",
      })
    ).items.some((r) => r.id === disciplinary.id),
  );
  assert(revisions.some((r) => r.action === "ARCHIVE"));
  assert(revisions.some((r) => r.action === "CORRECT"));
  assert(revisions.some((r) => r.action === "ATTACH"));
  const invalid = plainToInstance(
    HistoryWriteDto,
    write({
      employeeId: "wrong",
      category: "INVALID",
      title: "",
      occurredAt: "not-a-date",
    }),
  );
  assert((await validate(invalid)).length >= 4);
  assert(
    (
      await validate(
        plainToInstance(HistoryFilterDto, { category: "INVALID", page: -1 }),
      )
    ).length >= 2,
  );
  const controller = new EmployeeHistoryController(service);
  let bytes: Buffer | undefined;
  const response: any = {
    setHeader() {},
    type() {
      return this;
    },
    send(v: Buffer) {
      bytes = v;
    },
  };
  await controller.report(
    { user: admin },
    businessId,
    { employeeId: target.id },
    response,
  );
  if (process.env.HISTORY_SAMPLE_PDF)
    require("fs").writeFileSync(process.env.HISTORY_SAMPLE_PDF, bytes);
  const pdf = await PDFDocument.load(bytes!);
  assert(pdf.getPageCount() >= 1);
  console.log(
    "Employee history passed: management and supervisor permissions, tenant isolation, employee read-only sharing, unified register, live sources, filtering, corrections, concurrency, archive, attachments, audit atomicity, validation and PDF generation. No production data used.",
  );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
