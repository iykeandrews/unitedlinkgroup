ALTER TABLE "Client" ADD COLUMN "portalEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "IncidentReport" ADD COLUMN "clientVisible" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "IncidentReport" ADD COLUMN "clientVisibleToId" TEXT;
CREATE TABLE "ClientPortalAccount" (
 "id" TEXT NOT NULL,
 "businessId" TEXT NOT NULL,
 "clientId" TEXT NOT NULL,
 "email" TEXT NOT NULL,
 "displayName" TEXT NOT NULL,
 "passwordHash" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'ACTIVE',
 "permissions" TEXT NOT NULL DEFAULT '[]',
 "allLocations" BOOLEAN NOT NULL DEFAULT true,
 "locationIds" TEXT NOT NULL DEFAULT '[]',
 "mustChangePassword" BOOLEAN NOT NULL DEFAULT true,
 "tokenVersion" INTEGER NOT NULL DEFAULT 0,
 "lastLoginAt" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "ClientPortalAccount_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "ClientPortalAccount_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "ClientPortalAccount_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ClientPortalAccount_businessId_email_key" ON "ClientPortalAccount"("businessId","email");
CREATE INDEX "ClientPortalAccount_businessId_clientId_idx" ON "ClientPortalAccount"("businessId","clientId");
