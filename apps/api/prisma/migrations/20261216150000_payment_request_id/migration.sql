-- Existing payments and clients without request IDs retain their reference-based behavior.
ALTER TABLE "payments" ADD COLUMN "requestId" UUID;
CREATE UNIQUE INDEX "payments_invoiceId_requestId_key" ON "payments"("invoiceId", "requestId");
