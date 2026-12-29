/**
 * Chi phí nhập hàng ở màn tạo đơn:
 * điền sẵn mặc định, sửa riêng cho đơn, chỉ ghi lịch sử,
 * PO test không ghi lịch sử, chặn tạo đơn khi tải chi phí lỗi.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/lib/supabase-session', () => ({
  ensureSessionActive: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/hooks/useAuth', () => ({
  useIsAdmin: () => ({ isAdmin: true, isLoading: false }),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

const createMock = vi.hoisted(() => vi.fn());
vi.mock('../hooks/useCreatePurchaseOrder', () => ({
  useCreatePurchaseOrder: () => ({
    createPurchaseOrder: createMock,
    isSubmitting: false,
    errorMessage: null,
  }),
}));

type Row = Record<string, unknown>;

const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  errors: {} as Record<string, unknown>,
  writes: [] as { table: string; op: string; rows: unknown }[],
}));

const createBuilder = (table: string) => {
  const filters: [string, unknown][] = [];
  const resolve = () =>
    Promise.resolve(
      db.errors[table]
        ? { data: null, error: db.errors[table] }
        : {
            data: (db.tables[table] ?? []).filter(row =>
              filters.every(([k, v]) => row[k] === v)
            ),
            error: null,
          }
    );
  const builder = {
    select: () => builder,
    order: () => builder,
    limit: () => builder,
    single: () => resolve(),
    eq: (k: string, v: unknown) => {
      filters.push([k, v]);
      return builder;
    },
    insert: (rows: unknown) => {
      db.writes.push({ table, op: 'insert', rows });
      return builder;
    },
    upsert: (rows: unknown) => {
      db.writes.push({ table, op: 'upsert', rows });
      return builder;
    },
    then: (
      res: (r: { data: Row[] | null; error: unknown }) => unknown,
      rej?: (e: unknown) => unknown
    ) => resolve().then(res, rej),
  };
  return builder;
};

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (t: string) => createBuilder(t),
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: 'admin-1' } } },
      }),
    },
  },
}));

import { PurchaseOrderCreate } from '../PurchaseOrderCreate';

const renderPage = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <PurchaseOrderCreate />
      </MemoryRouter>
    </QueryClientProvider>
  );

const selectSupplier = async (name = 'NCC Gạo') => {
  fireEvent.click(await screen.findByText(name));
  await screen.findByText('Gạo A');
};

const submitButton = () =>
  screen.getByRole('button', { name: /tạo đơn nhập hàng/i });

const template = (supplierId: number) => ({
  supplier_kiotviet_id: supplierId,
  product_id: 1,
  sort_order: 0,
  created_at: '2026-01-01',
  product_code: 'P1',
  product_name: 'Gạo A (kg)',
  order_template: null,
  images: null,
  child_units: null,
  master_unit: 'kg',
});

describe('PO create — chi phí nhập hàng', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createMock.mockResolvedValue({ po_code: 'PN100' });
    db.errors = {};
    db.writes = [];
    db.tables = {
      v_suppliers_admin: [
        { kiotviet_id: 111, name: 'NCC Gạo', code: 'NCC1' },
        { kiotviet_id: 222, name: 'NCC Nếp', code: 'NCC2' },
        { kiotviet_id: 333, name: 'NCC Tấm', code: 'NCC3' },
      ],
      v_supplier_po_templates: [111, 222, 333].map(template),
      glt_cost_types: [
        { code: 'CHK000002', name: 'Cước xe', sort_order: 1 },
        { code: 'CHK000001', name: 'Xuống gạo', sort_order: 2 },
      ],
      v_supplier_cost_defaults: [
        {
          id: 1,
          supplier_kiotviet_id: 111,
          cost_type_code: 'CHK000002',
          default_value: 200000,
          is_active: true,
          updated_at: '2026-12-01T00:00:00Z',
          note: 'giá cố định',
        },
      ],
    };
  });

  it('sửa riêng cho đơn và chỉ ghi lịch sử', async () => {
    renderPage();
    await selectSupplier();
    const input = await screen.findByLabelText('Cước xe');
    expect(input).toHaveValue('200.000');
    expect(screen.getByText(/giá cố định/)).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Chỉnh sửa chi phí'));
    fireEvent.change(input, { target: { value: '250000' } });
    fireEvent.change(screen.getByPlaceholderText(/Ghi chú chi phí/), {
      target: { value: 'thêm chuyến' },
    });
    fireEvent.click(screen.getByTitle('Áp dụng cho đơn này'));
    fireEvent.click(submitButton());

    await waitFor(() => expect(db.writes).toHaveLength(1));
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        surcharges: [
          expect.objectContaining({ code: 'CHK000002', value: 250000 }),
        ],
      })
    );
    expect(db.writes[0]).toEqual({
      table: 'glt_supplier_surcharge_history',
      op: 'insert',
      rows: [
        expect.objectContaining({
          supplier_kiotviet_id: 111,
          value: 250000,
          note: 'thêm chuyến',
          po_code: 'PN100',
        }),
      ],
    });
  });

  it('hủy sửa thì dùng lại mặc định', async () => {
    renderPage();
    await selectSupplier();
    const input = await screen.findByLabelText('Cước xe');
    fireEvent.click(screen.getByTitle('Chỉnh sửa chi phí'));
    fireEvent.change(input, { target: { value: '1000' } });
    fireEvent.click(screen.getByTitle('Hủy, dùng lại chi phí mặc định'));
    expect(input).toHaveValue('200.000');
  });

  it('không mang chi phí sang NCC khác chưa cấu hình', async () => {
    renderPage();
    await selectSupplier('NCC Nếp');
    const input = await screen.findByLabelText('Cước xe');
    fireEvent.click(screen.getByTitle('Chỉnh sửa chi phí'));
    fireEvent.change(input, { target: { value: '1000' } });
    fireEvent.click(screen.getAllByRole('button', { name: /quay lại/i })[1]);
    await selectSupplier('NCC Tấm');
    expect(await screen.findByLabelText('Cước xe')).toHaveValue('');
  });

  it('PO test không ghi lịch sử', async () => {
    renderPage();
    await selectSupplier();
    await screen.findByLabelText('Cước xe');
    fireEvent.click(screen.getByRole('switch'));
    fireEvent.click(submitButton());
    await waitFor(() => expect(createMock).toHaveBeenCalled());
    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(db.writes).toHaveLength(0);
  });

  it('chặn tạo đơn khi tải chi phí lỗi và cho thử lại', async () => {
    db.errors.v_supplier_cost_defaults = { message: 'boom' };
    renderPage();
    await selectSupplier();
    await screen.findByText('Không tải được chi phí mặc định.');
    expect(submitButton()).toBeDisabled();

    delete db.errors.v_supplier_cost_defaults;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByLabelText('Cước xe')).toHaveValue('200.000');
    expect(submitButton()).toBeEnabled();
  });
});
