CREATE TABLE "invoice_documents" (
  "id" UUID NOT NULL,
  "invoice_id" UUID NOT NULL,
  "kind" VARCHAR(3) NOT NULL,
  "filename" VARCHAR(180) NOT NULL,
  "data" BYTEA NOT NULL,
  "size" INTEGER NOT NULL,
  "sha256" VARCHAR(64) NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "invoice_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "invoice_documents_kind_check" CHECK ("kind" IN ('pdf', 'xml')),
  CONSTRAINT "invoice_documents_size_check" CHECK ("size" > 0 AND "size" <= 5242880),
  CONSTRAINT "invoice_documents_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "invoice_documents_invoice_id_kind_key" ON "invoice_documents"("invoice_id", "kind");
