-- Add electronic invoice (HDDT) fields to kv_invoices
-- Data source: KiotViet Public API /invoices response fields
--   eInvoiceNumber, eInvoicePublishedDate (already syncing eInvoiceStatus)
ALTER TABLE public.kv_invoices
  ADD COLUMN IF NOT EXISTS einvoice_number text,
  ADD COLUMN IF NOT EXISTS einvoice_published_date timestamptz;

COMMENT ON COLUMN public.kv_invoices.einvoice_number IS 'So hoa don dien tu (eInvoiceNumber) tra ve tu KiotViet Public API';
COMMENT ON COLUMN public.kv_invoices.einvoice_published_date IS 'Thoi diem phat hanh HDDT (eInvoicePublishedDate), UTC';
