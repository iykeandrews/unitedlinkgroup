import "reflect-metadata";
import ExcelJS from "exceljs";
import { financeSummaryExcel } from "../src/reports/finance-summary-excel";
import assert from "node:assert/strict";
import {
  buildFinanceSummary,
  summaryOptions,
} from "../src/reports/finance-summary";
import { financeSummaryPdf } from "../src/reports/finance-summary-pdf";
import { ReportsService } from "../src/reports/reports.service";

async function main() {
  const employee = (id: string, rate: number) => ({
    id,
    firstName: id,
    lastName: "Worker",
    hourlyRate: rate,
    payType: "HOURLY",
    overtimeEligible: false,
    w2Profile: { payType: "HOURLY", rate, overtimeEligible: false },
    contractorProfile: { rate },
  });
  const w2 = employee("W2", 20),
    contractor = employee("1099", 25);
  const sheet = (
    id: string,
    person: any,
    date: string,
    end: string,
    workerType = "W2",
  ) => ({
    id,
    employeeId: person.id,
    employee: person,
    workerType,
    status: "APPROVED",
    startTime: new Date(date),
    endTime: new Date(end),
    locationId: "site",
    location: { name: "Test site", timeZone: "America/New_York" },
    breaks: [],
  });
  const prior = {
    ...sheet("prior", w2, "2026-09-01T10:00Z", "2026-09-01T11:00Z"),
    shiftHourlyRate: 6930,
  };
  const s1 = sheet("w2", w2, "2026-09-20T10:00Z", "2026-09-20T18:00Z"),
    s2 = sheet(
      "contractor",
      contractor,
      "2026-09-20T10:00Z",
      "2026-09-20T14:00Z",
      "CONTRACTOR_1099",
    );
  const invoice = {
    id: "inv",
    invoiceNumber: "INV-TEST",
    status: "SENT",
    locationId: "site",
    issueDate: new Date("2026-09-16"),
    dueDate: new Date("2026-09-30"),
    firstSentAt: new Date("2026-10-01T12:00Z"),
    subtotal: 1000,
    taxAmount: 50,
    total: 1050,
    payments: [],
  };
  const data: any = {
    business: { name: "Test business", currencyCode: "USD" },
    sheets: [prior, s1, s2],
    rateChanges: [],
    invoices: [
      invoice,
      { ...invoice, id: "draft", status: "DRAFT" },
      { ...invoice, id: "partial", issueDate: new Date("2026-09-01") },
    ],
    locations: [{ id: "site", name: "Test site" }],
    shifts: [
      { ...s1, id: "calendar", groupId: "group", breakMinutes: 0 },
      {
        ...s1,
        id: "draft-calendar",
        groupId: "group",
        status: "DRAFT",
        breakMinutes: 0,
      },
    ],
    stubs: [
      {
        employeeId: "W2",
        workerType: "W2",
        employee: w2,
        payrollId: "p",
        payroll: {
          periodStart: new Date("2026-09-16"),
          periodEnd: new Date("2026-09-30"),
        },
        deductions: 20,
        deductionDetails: JSON.stringify({
          loans: [{ loanId: "loan", amount: 20 }],
        }),
      },
    ],
    repayments: [
      {
        id: "repay",
        loanId: "loan",
        payrollId: "p",
        date: new Date("2026-09-30T12:00Z"),
        amount: 20,
        loan: { employeeId: "W2", employee: w2 },
      },
    ],
    loans: [
      {
        id: "loan",
        status: "APPROVED",
        employeeId: "W2",
        employee: w2,
        createdAt: new Date("2026-09-01"),
        balance: 50,
        perPayPeriodDeduction: 15,
      },
    ],
  };
  const query = {
    from: "2026-09-16",
    to: "2026-09-30",
    basis: "SERVICE",
    extraRate: 0,
  };
  const report = buildFinanceSummary(data, query);
  assert.equal(report.totals.invoices, 1);
  assert.equal(report.totals.revenue, 1000);
  assert.equal(report.totals.invoicedTotal, 1050);
  assert.equal(report.totals.grossPay, 260);
  assert.equal(report.totals.approvedHours, 12);
  assert.equal(report.totals.scheduledHours, 8);
  assert.equal(report.totals.deductions, 20);
  const repayment = (id: string, amount: number, payroll?: any) => ({
    id, loanId: id, payrollId: payroll ? id : null, payroll,
    date: new Date("2026-09-25T12:00Z"), amount,
    loan: {employeeId:"W2", employee:w2},
  });
  const priorPeriod = buildFinanceSummary({...data, repayments:[
    ...data.repayments,
    repayment("prior-payroll-paid-late", 500, {periodStart:new Date("2026-09-01"),periodEnd:new Date("2026-09-15")}),
    repayment("standalone", 7),
    repayment("current-payroll", 9, {periodStart:new Date("2026-09-16"),periodEnd:new Date("2026-09-30")}),
  ]}, query);
  assert.equal(priorPeriod.totals.deductions,36);
  assert(!priorPeriod.deductions.some((d:any)=>d.reference==="prior-payroll-paid-late"));
  const worker = report.workers.find((w) => w.employeeId === "W2");
  assert.equal(worker.taxParts.futa, 0.42);
  assert.equal(worker.employerTax, 12.66);
  assert.equal(worker.scheduledDeductions, 15);
  assert.equal(
    report.workers.find((w) => w.workerType === "CONTRACTOR_1099").employerTax,
    0,
  );
  assert.equal(report.totals.margin, 740);
  assert.equal(report.totals.employerCost, report.totals.grossPay + report.totals.employerTaxes);
  assert.deepEqual(report.workerTotals, [
    {
      workerType: "W2",
      approvedHours: 8,
      actualHours: 8,
      grossPay: 160,
      deductions: 20,
      incompleteGross: false,
    },
    {
      workerType: "CONTRACTOR_1099",
      approvedHours: 4,
      actualHours: 4,
      grossPay: 100,
      deductions: 0,
      incompleteGross: false,
    },
  ]);
  assert.equal(report.totals.actualHours, 12);
  assert.equal(report.totals.employerCost, 272.66);
  const locationRateData = structuredClone(data);
  locationRateData.sheets.find((s) => s.id === "w2")!.shiftHourlyRate = 22;
  const actualWorker = buildFinanceSummary(
    locationRateData,
    query,
  ).workers.find((w) => w.employeeId === "W2");
  assert.equal(actualWorker.profileRate, 20);
  assert.equal(actualWorker.gross, 176);
  assert.equal(actualWorker.actualHours, 8.8);
  const orderedData = structuredClone(data);
  for (const s of orderedData.sheets) {
    s.employee.firstName = s.employeeId === "W2" ? "ZOE" : "AMY";
    s.employee.lastName = s.employeeId === "W2" ? "ADAMS" : "ZIMMERMAN";
  }
  assert.deepEqual(
    buildFinanceSummary(orderedData, query).workers.map((w) => w.employeeId),
    ["W2", "1099"],
  );
  const beforeManual = JSON.stringify(data);
  const historicalData = structuredClone(data);
  historicalData.sheets[1].paidExternally = true;
  historicalData.sheets[1].employeeNote =
    "Historical source hourly rate: $24.00. Printed date: 09/20/2026.";
  const historicalReport = buildFinanceSummary(historicalData, query);
  assert(
    historicalReport.workers
      .find((w) => w.employeeId === "W2")
      .rates.includes(24),
  );
  assert(historicalReport.workers.every((w) => w.rates.every(Number.isFinite)));
  const protosData = structuredClone(data);
  (protosData.locations[0] as any).client = { name: "Protos Security" };
  const protosReport = buildFinanceSummary(protosData, query);
  assert.equal(protosReport.totals.revenue, 0);
  assert(protosReport.totals.incomplete);
  assert.equal(
    buildFinanceSummary(protosData, {
      ...query,
      manualAmounts: JSON.stringify({
        site: { amount: 1250, reason: "Verified" },
      }),
    }).totals.revenue,
    1250,
  );
  const manual = buildFinanceSummary(data, {
    ...query,
    manualAmounts: JSON.stringify({
      site: { amount: 1250, reason: "Verified client amount" },
    }),
  });
  assert.equal(manual.totals.revenue, 1250);
  assert.equal(manual.totals.invoicedTotal, 1050);
  assert.equal(manual.totals.margin, 990);
  assert.equal(manual.locations[0].originalRevenue, 1000);
  assert(manual.warnings.some((w) => w.includes("Verified client amount")));
  assert.equal(JSON.stringify(data), beforeManual);
  for (const value of [
    { site: { amount: -1, reason: "Invalid" } },
    { foreign: { amount: 1, reason: "Invalid" } },
    { site: { amount: 1, reason: "" } },
  ])
    assert.throws(() =>
      buildFinanceSummary(data, {
        ...query,
        manualAmounts: JSON.stringify(value),
      }),
    );
  assert(report.warnings.some((w) => w.includes("overlap")));
  assert.equal(
    buildFinanceSummary(data, { ...query, basis: "SENT" }).totals.invoices,
    0,
  );
  const optional = buildFinanceSummary(data, {
    ...query,
    extraRate: 2.7,
    extraCap: 9000,
  });
  assert.equal(
    optional.workers.find((w) => w.employeeId === "W2").taxParts.additional,
    4.32,
  );
  const missing = structuredClone(data);
  missing.sheets[1].employee.hourlyRate = null;
  missing.sheets[1].employee.w2Profile = null;
  assert(buildFinanceSummary(missing, query).totals.incomplete);
  assert.throws(() => summaryOptions({ ...query, extraRate: -1 }));
  assert.throws(() => summaryOptions({ ...query, to: "2027-01-01" }));
  const assigned = structuredClone(data) as any;
  assigned.loans.push({id:"advance", employeeId:"W2", employee:w2, status:"APPROVED", amount:35, balance:35,
    perPayPeriodDeduction:35, createdAt:new Date("2026-11-05"), reason:"Salary advance [2026-09-16 to 2026-09-30]"});
  const assignedReport = buildFinanceSummary(assigned, query);
  assert.equal(assignedReport.workers.find(w=>w.employeeId==="W2").deductions,55);
  assert.equal(assignedReport.totals.deductions,55);
  assigned.loans[1].id="loan";
  assert.equal(buildFinanceSummary(assigned,query).totals.deductions,20);
  const workbook=new ExcelJS.Workbook();
  await workbook.xlsx.load(await financeSummaryExcel(assignedReport) as any);
  assert.equal(workbook.getWorksheet("W-2 employees")!.getCell("F5").value,55);
  assert.equal(workbook.getWorksheet("Summary")!.getCell("B8").value,report.totals.employerCost);
  const hoursOverride=buildFinanceSummary(data,{...query,manualAmounts:JSON.stringify({site:{scheduledHours:100,approvedHours:90,reason:"Verified hours"}})});
  assert.equal(hoursOverride.locations[0].scheduledHours,100);
  assert.equal(hoursOverride.locations[0].approvedHours,90);
  assert.equal(hoursOverride.totals.grossPay,report.totals.grossPay);
  assert.throws(()=>buildFinanceSummary(data,{...query,manualAmounts:JSON.stringify({site:{approvedHours:-1,reason:"Invalid"}})}));
  let saved:any=null;
  const database:any={
    auditLog:{findFirst:async({where}:any)=>saved?.resourceId===where.resourceId?saved:null,findMany:async()=>data.rateChanges,create:async({data}:any)=>{saved={...data,createdAt:new Date()};return saved;}},
    business:{findUniqueOrThrow:async()=>data.business},timesheet:{findMany:async()=>data.sheets},invoice:{findMany:async()=>data.invoices},location:{findMany:async()=>data.locations},shift:{findMany:async()=>data.shifts},payStub:{findMany:async()=>data.stubs},loanRepayment:{findMany:async()=>data.repayments},loan:{findMany:async()=>data.loans}
  };
  const persisted=new ReportsService(database);
  await persisted.saveFinanceSummary("b",{...query,manualAmounts:JSON.stringify({site:{amount:1200,scheduledHours:100,approvedHours:90,reason:"Verified"}})},"admin");
  const restored=(await persisted.getFinanceSummary("b",query)).report;
  assert.equal(restored.locations[0].revenue,1200);
  assert.equal(restored.locations[0].scheduledHours,100);
  assert.equal(restored.locations[0].approvedHours,90);
  assert.equal((await persisted.getFinanceSummary("b",{...query,from:"2026-09-17"})).report.savedAt,null);
  await persisted.saveFinanceSummary("b",{...query,manualAmounts:"{}"},"admin");
  assert.equal((await persisted.getFinanceSummary("b",query)).report.locations[0].revenue,1000);
  const source = JSON.stringify(data);
  const pdf = financeSummaryPdf(report, null);
  assert(pdf.length > 1000);
  assert(pdf.toString("latin1").includes("/MediaBox [0 0 612. 792.]"));
  assert.equal(JSON.stringify(data), source);
  const service = new ReportsService({
    business: { findUnique: async () => ({ id: "b", ownerId: "owner" }) },
    employee: { findFirst: async () => null },
  } as any);
  await assert.rejects(
    () =>
      service.resolveBusiness(
        { userId: "outsider", role: "BUSINESS_ADMIN" },
        "b",
      ),
    /Access denied/,
  );
  const reviewEmployee = {...employee("review-contractor", 0), workerType:"CONTRACTOR_1099"};
  const originalData = JSON.stringify(data);
  const reviewed = buildFinanceSummary({...data,reviewEmployees:[reviewEmployee,{...w2,workerType:"W2"}],reviewAdjustments:[{employeeId:reviewEmployee.id,gross:850,reason:"Fixed pay for review"},{employeeId:w2.id,deductions:30,reason:"One-time deduction for review"}]},query);
  assert.equal(reviewed.workers.find(w=>w.employeeId===reviewEmployee.id).gross,850);
  assert.equal(reviewed.workers.find(w=>w.employeeId===reviewEmployee.id).hours,0);
  assert.equal(reviewed.workers.find(w=>w.employeeId===reviewEmployee.id).actualHours,null);
  assert.equal(reviewed.totals.grossPay,report.totals.grossPay+850);
  assert.equal(reviewed.totals.deductions,report.totals.deductions+30);
  assert.equal(reviewed.workers.find(w=>w.employeeId===w2.id).gross,report.workers.find(w=>w.employeeId===w2.id).gross);
  assert.equal(reviewed.locations.reduce((n,l)=>n+l.gross,0)+reviewed.unallocatedPay.gross,reviewed.totals.grossPay);
  assert.equal(reviewed.deductions.filter(d=>d.status==="REVIEW_ONLY").length,1);
  assert.equal(JSON.stringify(data),originalData);
  assert.throws(()=>buildFinanceSummary({...data,reviewEmployees:[],reviewAdjustments:[{employeeId:"foreign",gross:850,reason:"Foreign"}]},query));
  assert.throws(()=>buildFinanceSummary({...data,reviewEmployees:[reviewEmployee],reviewAdjustments:[{employeeId:reviewEmployee.id,gross:-1,reason:"Invalid"}]},query));
  const approved = buildFinanceSummary({...data,adjustmentApproval:true,reviewEmployees:[reviewEmployee],reviewAdjustments:[{employeeId:reviewEmployee.id,gross:850,hours:45.9,deductions:30,reason:"Approved period adjustment"}]},query);
  assert.equal(approved.workers.find(w=>w.employeeId===reviewEmployee.id).actualHours,45.9);
  assert.equal(approved.workers.find(w=>w.employeeId===reviewEmployee.id).hours,45.9);
  const loanApproved = buildFinanceSummary({...data,stubs:[],repayments:[],loans:[{id:"approved-loan",employeeId:contractor.id,employee:contractor,status:"APPROVED",createdAt:new Date("2026-09-01"),balance:1000,perPayPeriodDeduction:500}],adjustmentApproval:true,reviewEmployees:[{...contractor,workerType:"CONTRACTOR_1099"}],reviewAdjustments:[{employeeId:contractor.id,deductions:500,includedLoanIds:["approved-loan"],reason:"Approved loan deduction"}]},query);
  assert.equal(loanApproved.workers.find(w=>w.employeeId===contractor.id).deductions,500);
  assert.equal(loanApproved.deductions.filter(d=>d.employeeId===contractor.id).length,1);
  assert.equal(loanApproved.totals.deductions,500);
  assert.equal(approved.adjustmentsApproved,true);
  assert.equal(approved.locations.some(l=>l.id === "report-review"),false);
  assert.equal(approved.unallocatedPay.gross,850);
  assert.equal(approved.unallocatedPay.hours,45.9);
  assert.equal(approved.locationTotals.margin,Math.round(approved.locations.reduce((n,l)=>n+l.margin,0)*100)/100);
  assert.equal(approved.locationTotals.gross+approved.unallocatedPay.gross,approved.totals.grossPay);
  assert.equal(approved.locationTotals.margin-approved.unallocatedPay.gross,approved.totals.margin);
  const revisedNet=buildFinanceSummary(data,{...query,manualAmounts:JSON.stringify({site:{amount:2000,reason:"Revenue corrected"}})});
  assert.equal(revisedNet.locationTotals.margin,Math.round((revisedNet.locationTotals.revenue-revisedNet.locationTotals.gross)*100)/100);
  assert.equal(revisedNet.locations.find(l=>l.id==="site").margin,Math.round((2000-revisedNet.locations.find(l=>l.id==="site").gross)*100)/100);
  assert(approved.locations.every(l=>l.margin === Math.round((l.revenue-l.gross)*100)/100));
  assert.equal(approved.deductions.find(d=>d.employeeId===reviewEmployee.id).status,"APPROVED_ADJUSTMENT");
  assert.equal(approved.totals.deductions,report.totals.deductions+30);
  const {fixedPeriodEarnings,applyPeriodDeduction,approvedPeriodAdjustments}=await import("../src/payroll/period-adjustments");
  assert.deepEqual(fixedPeriodEarnings({gross:850,hours:45.9}),{regularHours:45.9,overtimeHours:0,regularPay:850,overtimePay:0,grossPay:850,bonus:0,commission:0,reimbursement:0});
  const auto={totalDeductions:30,deductionDetails:{loans:[{loanId:"existing",amount:30}],flexPay:[]}};
  assert.equal(applyPeriodDeduction(auto,{deductions:30,includedLoanIds:["existing"],reference:"approved"},1000).totalDeductions,30);
  assert.equal(applyPeriodDeduction(auto,{deductions:84,reference:"approved"},1000).totalDeductions,114);
  assert.throws(()=>applyPeriodDeduction(auto,{deductions:84},50));
  const run={businessId:"b",periodStart:new Date("2026-11-16T05:00Z"),periodEnd:new Date("2026-12-01T04:59:59.999Z"),calendarTimeZone:"America/New_York"};
  let where:any;const approvedDb={auditLog:{findFirst:async(args:any)=>{where=args.where;return{id:"entry",details:JSON.stringify({approved:true,scope:"APPROVED_PAYROLL",entries:[{employeeId:"person",gross:850,hours:45.9}]})}}}};
  assert.equal((await approvedPeriodAdjustments(approvedDb,run)).get("person").gross,850);
  assert.equal(where.resourceId,"2026-11-16|2026-11-30");assert.equal(where.businessId,"b");
  assert.equal((await approvedPeriodAdjustments({auditLog:{findFirst:async()=>({details:JSON.stringify({scope:"SUMMARY_REVIEW_ONLY",entries:[{employeeId:"person",gross:850,hours:45.9}]})})}},run)).size,0);
  const reviewWorkbook = new ExcelJS.Workbook();
  await reviewWorkbook.xlsx.load(await financeSummaryExcel(reviewed) as any);
  assert(reviewWorkbook.getWorksheet("Deduction detail")!.getSheetValues().flat(2).includes("REVIEW_ONLY"));
  assert((await financeSummaryPdf(reviewed)).length>100);
  console.log(
    "PASS: service-period revenue, draft exclusions, partial invoice warnings, approved hours, schedule deduplication, historical/shift pay, FUTA annual cap, optional tax, 1099 exclusion, deduction deduplication, incomplete wage warning, tenant access, read-only generation and PDF.",
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
