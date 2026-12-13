-- CreateTable
CREATE TABLE "ProjectOwner" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "project_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProjectOwner_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- AlterTable
ALTER TABLE "OwnerPayment" ADD COLUMN "owner_id" TEXT;
ALTER TABLE "OwnerDirectPayment" ADD COLUMN "owner_id" TEXT;
ALTER TABLE "SubcontractorPayment" ADD COLUMN "vendor_id" TEXT;
ALTER TABLE "Vendor" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'supplier';

-- CreateIndex
CREATE INDEX "ProjectOwner_project_id_idx" ON "ProjectOwner"("project_id");
CREATE INDEX "OwnerPayment_owner_id_idx" ON "OwnerPayment"("owner_id");
CREATE INDEX "OwnerDirectPayment_owner_id_idx" ON "OwnerDirectPayment"("owner_id");
CREATE INDEX "SubcontractorPayment_vendor_id_idx" ON "SubcontractorPayment"("vendor_id");

-- Foreign keys
ALTER TABLE "OwnerPayment" ADD CONSTRAINT "OwnerPayment_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "ProjectOwner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OwnerDirectPayment" ADD CONSTRAINT "OwnerDirectPayment_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "ProjectOwner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SubcontractorPayment" ADD CONSTRAINT "SubcontractorPayment_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "Vendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
