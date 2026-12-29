-- Migration: chi phí nhập hàng mặc định của NCC là cấu hình cố định, chỉ admin sửa
-- Trước đây frontend tự ghi đè mỗi khi tạo PO nên quyền ghi mở cho mọi authenticated.
-- Nay chi phí mặc định chỉ sửa ở trang /purchase-orders/supplier-costs;
-- tạo PO chỉ ghi vào glt_supplier_surcharge_history (giữ nguyên quyền).
--
-- Thứ tự triển khai: deploy frontend mới TRƯỚC khi áp dụng migration này.
-- Nếu áp dụng trước, bản frontend cũ của nhân viên sẽ báo lỗi khi tự ghi chi phí.

COMMENT ON COLUMN glt_supplier_cost_defaults.default_value IS
  'Chi phí nhập mặc định của supplier (admin cấu hình, điền sẵn khi tạo PO)';

ALTER TABLE glt_supplier_cost_defaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE glt_supplier_cost_defaults FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "write_supplier_cost_defaults" ON glt_supplier_cost_defaults;
DROP POLICY IF EXISTS "update_supplier_cost_defaults" ON glt_supplier_cost_defaults;

-- Upsert cần cả quyền INSERT và UPDATE; quyền đọc giữ policy read_supplier_cost_defaults
DROP POLICY IF EXISTS "admin_insert_supplier_cost_defaults" ON glt_supplier_cost_defaults;
CREATE POLICY "admin_insert_supplier_cost_defaults" ON glt_supplier_cost_defaults
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM glt_users gu
      WHERE gu.user_id::text = (SELECT auth.uid())::text
        AND lower(gu.role) = 'admin'
    )
  );

DROP POLICY IF EXISTS "admin_update_supplier_cost_defaults" ON glt_supplier_cost_defaults;
CREATE POLICY "admin_update_supplier_cost_defaults" ON glt_supplier_cost_defaults
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM glt_users gu
      WHERE gu.user_id::text = (SELECT auth.uid())::text
        AND lower(gu.role) = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM glt_users gu
      WHERE gu.user_id::text = (SELECT auth.uid())::text
        AND lower(gu.role) = 'admin'
    )
  );
