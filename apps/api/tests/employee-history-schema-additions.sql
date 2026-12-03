-- CreateTable
CREATE TABLE "EmployeeHistoryRecord" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "managementAction" TEXT NOT NULL DEFAULT '',
    "employeeResponse" TEXT NOT NULL DEFAULT '',
    "actionType" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "sharedWithEmployee" BOOLEAN NOT NULL DEFAULT false,
    "sourceType" TEXT,
    "sourceId" TEXT,
    "createdById" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "evidence" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeHistoryRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeHistoryRevision" (
    "id" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "snapshot" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeHistoryRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeHistoryReadReceipt" (
    "id" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "recordVersion" INTEGER NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeHistoryReadReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmployeeHistoryRecord_businessId_employeeId_occurredAt_idx" ON "EmployeeHistoryRecord"("businessId", "employeeId", "occurredAt");

-- CreateIndex
CREATE INDEX "EmployeeHistoryRecord_businessId_category_status_idx" ON "EmployeeHistoryRecord"("businessId", "category", "status");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeHistoryRecord_businessId_employeeId_sourceType_sour_key" ON "EmployeeHistoryRecord"("businessId", "employeeId", "sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "EmployeeHistoryRevision_recordId_createdAt_idx" ON "EmployeeHistoryRevision"("recordId", "createdAt");

-- CreateIndex
CREATE INDEX "EmployeeHistoryReadReceipt_userId_readAt_idx" ON "EmployeeHistoryReadReceipt"("userId", "readAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeHistoryReadReceipt_recordId_userId_key" ON "EmployeeHistoryReadReceipt"("recordId", "userId");

-- AddForeignKey
ALTER TABLE "EmployeeHistoryRecord" ADD CONSTRAINT "EmployeeHistoryRecord_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeHistoryRecord" ADD CONSTRAINT "EmployeeHistoryRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeHistoryRevision" ADD CONSTRAINT "EmployeeHistoryRevision_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "EmployeeHistoryRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeHistoryReadReceipt" ADD CONSTRAINT "EmployeeHistoryReadReceipt_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "EmployeeHistoryRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeHistoryReadReceipt" ADD CONSTRAINT "EmployeeHistoryReadReceipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

