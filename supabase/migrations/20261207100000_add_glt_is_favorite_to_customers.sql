-- Favorite customers cho quick-order flow: admin/staff toggle ⭐ trên list,
-- KH quen ghim đầu + filter. Dùng pattern glt_ trên kv_customers (KV sync
-- không ghi đè glt_ columns). UPDATE đã được policy write_customers
-- (user_has_permission 'customers'/'write') cho phép.

ALTER TABLE public.kv_customers
  ADD COLUMN IF NOT EXISTS glt_is_favorite BOOLEAN NOT NULL DEFAULT false;

-- Expose glt_is_favorite qua view (column mới phải nằm cuối — CREATE OR
-- REPLACE VIEW chỉ cho phép append column ở cuối).
CREATE OR REPLACE VIEW public.v_customers_admin AS
 SELECT c.id,
    c.kiotviet_id,
    c.code,
    c.name,
    c.retailer_id,
    c.branch_id,
    c.location_name,
    c.ward_name,
    c.modified_date,
    c.created_date,
    c.type,
    c.groups,
    c.debt,
    c.contact_number,
    c.comments,
    c.address,
    c.synced_at,
    c.glt_notes,
    c.glt_customer_group_name,
    c.glt_is_active,
    c.search_priority,
    latest.purchase_date AS latest_invoice_datetime,
    COALESCE(( WITH recent_invoices AS (
                 SELECT i.id AS invoice_id
                   FROM kv_invoices i
                  WHERE i.kiotviet_customer_id = c.kiotviet_id AND i.kiotviet_customer_id IS NOT NULL
                  ORDER BY i.purchase_date DESC
                 LIMIT 5
                ), product_summary AS (
                 SELECT id.product_code,
                    id.product_name,
                    sum(id.quantity) AS total_quantity
                   FROM kv_invoice_details id
                     JOIN recent_invoices ri ON id.invoice_id = ri.invoice_id
                  GROUP BY id.product_code, id.product_name
                )
         SELECT jsonb_agg(jsonb_build_object('product_code', ps.product_code, 'product_name', ps.product_name, 'total_quantity', ps.total_quantity) ORDER BY ps.total_quantity DESC) AS jsonb_agg
           FROM product_summary ps), '[]'::jsonb) AS recently_purchased_products,
    c.glt_is_favorite
   FROM kv_customers c
     LEFT JOIN LATERAL ( SELECT i.purchase_date
           FROM kv_invoices i
          WHERE i.kiotviet_customer_id = c.kiotviet_id AND i.kiotviet_customer_id IS NOT NULL
          ORDER BY i.purchase_date DESC
         LIMIT 1) latest ON true;

COMMENT ON COLUMN public.kv_customers.glt_is_favorite IS 'KH quen (quick-order) — admin/staff toggle, sort đầu list';
