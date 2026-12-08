-- Webhook Tinopay (BIDV) — dedup + audit giao dịch tiền vào từ admin-app
-- quick-order flow. Windmill flow f/payment/handle_tinopay_webhook__flow nhận
-- event từ Tinopay, INSERT INTO bảng này (ON CONFLICT transaction_id → skip),
-- match code GLT-HD<invoice_code> với kv_invoices rồi tự gạch KV
-- (POST /payments, pattern settle_aty_debt).
CREATE TABLE IF NOT EXISTS public.glt_tinopay_payments (
  id                BIGSERIAL PRIMARY KEY,
  transaction_id    TEXT NOT NULL UNIQUE,      -- dedup — Tinopay retry 3x/5p
  gateway           TEXT,                      -- "BIDV"
  transaction_date  TIMESTAMPTZ,               -- giờ VN từ Tinopay (convert +07:00)
  account_number    TEXT,                      -- BIDV 8941078482
  virtual_account   TEXT,                      -- VA nếu giao dịch đi qua VA
  code              TEXT,                      -- mã thanh toán trích từ content (GLT-HD075843) — NULL nếu không trích được
  content           TEXT,                      -- nội dung CK nguyên văn
  amount            NUMERIC(12,4) NOT NULL,
  reference_code    TEXT,                      -- core reference ngân hàng
  invoice_code      TEXT,                      -- HD match được (strip prefix GLT-)
  match_status      TEXT NOT NULL DEFAULT 'pending',  -- pending | settled | invoice_not_found | amount_mismatch | already_paid | no_code
  kv_payment_id     BIGINT,                    -- paymentId từ POST /payments
  kv_payment_code   TEXT,                      -- TT015xxx
  error             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_glt_tinopay_payments_status ON public.glt_tinopay_payments (match_status);
CREATE INDEX IF NOT EXISTS idx_glt_tinopay_payments_invoice ON public.glt_tinopay_payments (invoice_code);

COMMENT ON TABLE public.glt_tinopay_payments IS 'Giao dịch BIDV/Tinopay (webhook) — match GLT-HD code, tự gạch KV cho đơn quick-order';

ALTER TABLE public.glt_tinopay_payments ENABLE ROW LEVEL SECURITY;

-- Mirror pattern đọc glt_payment: non-staff đọc đủ, staff đọc trừ giao dịch test
CREATE POLICY read_tinopay_payments ON public.glt_tinopay_payments
  FOR SELECT TO authenticated
  USING (
    user_has_permission(auth.uid(), 'payments'::text, 'read'::text)
    AND COALESCE((SELECT glt_users.role FROM glt_users WHERE glt_users.user_id = auth.uid()), ''::text) <> 'staff'::text
  );

CREATE POLICY staff_read_tinopay_payments ON public.glt_tinopay_payments
  FOR SELECT TO authenticated
  USING (
    user_has_permission(auth.uid(), 'payments'::text, 'read'::text)
    AND COALESCE((SELECT glt_users.role FROM glt_users WHERE glt_users.user_id = auth.uid()), ''::text) = 'staff'::text
  );
