-- Debt settlement approvals: match ATY per-invoice bank transfers (description contains
-- e-invoice number or invoice code) to kv_invoices, then auto-create KV payment after
-- admin approval (POST /payments via Windmill script f/frontend_admin/settle_aty_debt).
CREATE TABLE IF NOT EXISTS public.glt_debt_settlements (
  id                  BIGSERIAL PRIMARY KEY,
  glt_payment_id      UUID NOT NULL REFERENCES public.glt_payment(id),
  customer_code       TEXT NOT NULL,          -- kv_customers.code: 'aty q12' | 'aty thu khoa huan' | 'KH000001'
  invoice_code        TEXT NOT NULL,          -- kv_invoices.code: 'HD074143'
  einvoice_number     TEXT,                   -- kv_invoices.einvoice_number: '3028'
  kiotviet_invoice_id BIGINT NOT NULL,        -- kv_invoices.kiotviet_id
  amount              NUMERIC(12,4) NOT NULL, -- = CK amount
  status              TEXT NOT NULL DEFAULT 'pending',  -- pending | settled | failed
  matched_by          TEXT NOT NULL,          -- 'einvoice' | 'invoice-code'
  kv_payment_id       BIGINT,                 -- paymentId returned by KV POST /payments
  kv_payment_code     TEXT,                   -- 'TT015xxx'
  is_test             BOOLEAN NOT NULL DEFAULT false,
  matched_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  settled_at          TIMESTAMPTZ,
  error               TEXT,
  UNIQUE (glt_payment_id, invoice_code)       -- dedup: 1 payment settles 1 invoice once
);

CREATE INDEX IF NOT EXISTS idx_glt_debt_settlements_payment ON public.glt_debt_settlements (glt_payment_id);
CREATE INDEX IF NOT EXISTS idx_glt_debt_settlements_status ON public.glt_debt_settlements (status);

COMMENT ON TABLE public.glt_debt_settlements IS 'Gach no ATY theo ma HDDT/HD — admin approve roi Windmill POST /payments len KV';

-- RLS: mirror glt_payment read pattern (payments read permission, exclude staff);
-- writes happen only via Windmill service role.
ALTER TABLE public.glt_debt_settlements ENABLE ROW LEVEL SECURITY;

CREATE POLICY read_debt_settlements ON public.glt_debt_settlements
  FOR SELECT TO authenticated
  USING (
    user_has_permission(auth.uid(), 'payments'::text, 'read'::text)
    AND COALESCE((SELECT glt_users.role FROM glt_users WHERE glt_users.user_id = auth.uid()), ''::text) <> 'staff'::text
  );
