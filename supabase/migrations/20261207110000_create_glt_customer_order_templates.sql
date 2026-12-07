-- Template đặt hàng cho khách quen: giỏ SP cố định lặp lại (đơn gần như
-- giống nhau mỗi lần). 1 template / KH. Fallback của frontend: nếu KH chưa
-- có template thì dùng items của HĐ hoàn thành gần nhất.
-- Write qua Supabase (admin/staff có customers:write), read qua customers:read.
CREATE TABLE IF NOT EXISTS public.glt_customer_order_templates (
  id                    BIGSERIAL PRIMARY KEY,
  kiotviet_customer_id  BIGINT NOT NULL UNIQUE REFERENCES public.kv_customers(kiotviet_id),
  customer_code         TEXT,                   -- kv_customers.code — tiện debug/hiển thị
  items                 JSONB NOT NULL,         -- [{product_code, product_name, quantity, price, discount?}]
  note                  TEXT,
  created_by            UUID REFERENCES auth.users(id),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_glt_customer_order_templates_customer
  ON public.glt_customer_order_templates (kiotviet_customer_id);

COMMENT ON TABLE public.glt_customer_order_templates IS 'Template giỏ đặt hàng của KH quen — dùng cho quick-order, fallback là HĐ gần nhất';

ALTER TABLE public.glt_customer_order_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY read_customer_order_templates ON public.glt_customer_order_templates
  FOR SELECT TO authenticated
  USING (user_has_permission(auth.uid(), 'customers'::text, 'read'::text));

CREATE POLICY insert_customer_order_templates ON public.glt_customer_order_templates
  FOR INSERT TO authenticated
  WITH CHECK (user_has_permission(auth.uid(), 'customers'::text, 'write'::text));

CREATE POLICY update_customer_order_templates ON public.glt_customer_order_templates
  FOR UPDATE TO authenticated
  USING (user_has_permission(auth.uid(), 'customers'::text, 'write'::text))
  WITH CHECK (user_has_permission(auth.uid(), 'customers'::text, 'write'::text));

CREATE POLICY delete_customer_order_templates ON public.glt_customer_order_templates
  FOR DELETE TO authenticated
  USING (user_has_permission(auth.uid(), 'customers'::text, 'write'::text));
