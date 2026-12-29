/**
 * Trang cấu hình chi phí nhập hàng theo NCC:
 * hiển thị, sửa/lưu/hủy, lọc, điền từ lịch sử và báo lỗi khi lưu.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/lib/supabase-session', () => ({
  ensureSessionActive: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

type Row = Record<string, unknown>;

const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  upsertError: null as unknown,
  upserts: [] as Record<string, unknown>[][],
}));

const createBuilder = (table: string) => {
  const filters: [string, unknown][] = [];
  let result: { data: Row[] | null; error: unknown } | null = null;
  const resolve = () =>
    Promise.resolve(
      result ?? {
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
    eq: (k: string, v: unknown) => {
      filters.push([k, v]);
      return builder;
    },
    upsert: (rows: Row[]) => {
      db.upserts.push(rows);
      if (db.upsertError) {
        result = { data: null, error: db.upsertError };
      } else {
        const supplierId = rows[0].supplier_kiotviet_id;
        db.tables.v_supplier_cost_defaults = [
          ...db.tables.v_supplier_cost_defaults.filter(
            r => r.supplier_kiotviet_id !== supplierId
          ),
          ...rows.map((r, i) => ({
            ...r,
            id: 100 + i,
            updated_at: '2026-12-29T00:00:00Z',
          })),
        ];
        result = { data: rows.map((_, i) => ({ id: i })), error: null };
      }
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

import { toast } from 'sonner';
import { SupplierCosts } from '../SupplierCosts';

const renderPage = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <SupplierCosts />
      </MemoryRouter>
    </QueryClientProvider>
  );

const findRow = async (name = 'NCC Gạo') =>
  within(await screen.findByRole('group', { name }));

describe('SupplierCosts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.upsertError = null;
    db.upserts = [];
    db.tables = {
      v_suppliers_admin: [
        { kiotviet_id: 111, name: 'NCC Gạo', code: 'NCC1' },
        { kiotviet_id: 222, name: 'NCC Nếp', code: 'NCC2' },
      ],
      kv_suppliers: [{ kiotviet_id: 111, favorite: true }],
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
          note: 'cũ',
        },
      ],
      glt_supplier_surcharge_history: [
        {
          id: 9,
          supplier_kiotviet_id: 111,
          cost_type_code: 'CHK000001',
          value: 50000,
          note: null,
          po_code: 'PN001',
          created_at: '2026-11-01T00:00:00Z',
        },
      ],
    };
  });

  it('hiển thị chi phí và lưu cả hai loại trong một lần', async () => {
    renderPage();
    const row = await findRow();
    expect(row.getByLabelText('Cước xe')).toHaveValue('200.000');
    expect(row.getByRole('button', { name: 'Lưu' })).toBeDisabled();

    fireEvent.change(row.getByLabelText('Xuống gạo'), {
      target: { value: '30000' },
    });
    expect(row.getByText('230.000đ')).toBeInTheDocument();
    fireEvent.click(row.getByRole('button', { name: 'Lưu' }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Đã lưu chi phí cho NCC Gạo')
    );
    expect(db.upserts).toHaveLength(1);
    expect(db.upserts[0]).toEqual([
      expect.objectContaining({
        cost_type_code: 'CHK000002',
        default_value: 200000,
        note: 'cũ',
        updated_by: 'admin-1',
      }),
      expect.objectContaining({
        cost_type_code: 'CHK000001',
        default_value: 30000,
        note: 'cũ',
      }),
    ]);
    expect(row.getByLabelText('Xuống gạo')).toHaveValue('30.000');
    expect(row.getByRole('button', { name: 'Lưu' })).toBeDisabled();
  });

  it('hủy thì trả về giá trị đã lưu', async () => {
    renderPage();
    const row = await findRow();
    fireEvent.change(row.getByLabelText('Cước xe'), {
      target: { value: '1000' },
    });
    fireEvent.click(row.getByRole('button', { name: 'Hủy' }));
    expect(row.getByLabelText('Cước xe')).toHaveValue('200.000');
    expect(db.upserts).toHaveLength(0);
  });

  it('lưu lỗi thì báo lỗi và giữ bản nháp', async () => {
    db.upsertError = { message: 'permission denied' };
    renderPage();
    const row = await findRow();
    fireEvent.change(row.getByLabelText('Cước xe'), {
      target: { value: '1000' },
    });
    fireEvent.click(row.getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Lưu chi phí thất bại', {
        description: 'permission denied',
      })
    );
    expect(row.getByLabelText('Cước xe')).toHaveValue('1.000');
  });

  it('lọc yêu thích và tìm kiếm không dấu', async () => {
    renderPage();
    await findRow();
    const fav = screen.getByRole('button', { name: 'Yêu thích' });
    await waitFor(() => expect(fav).toBeEnabled());
    expect(screen.queryByRole('group', { name: 'NCC Nếp' })).toBeNull();

    fireEvent.click(fav);
    expect(await findRow('NCC Nếp')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Tìm nhà cung cấp'), {
      target: { value: 'nep' },
    });
    expect(screen.queryByRole('group', { name: 'NCC Gạo' })).toBeNull();
    expect(screen.getByRole('group', { name: 'NCC Nếp' })).toBeInTheDocument();
  });

  it('điền giá trị từ lịch sử vào bản nháp', async () => {
    renderPage();
    const row = await findRow();
    fireEvent.click(row.getByTitle('Xem lịch sử chi phí'));
    fireEvent.click(await screen.findByText('PN001'));
    await waitFor(() =>
      expect(row.getByLabelText('Xuống gạo')).toHaveValue('50.000')
    );
    expect(db.upserts).toHaveLength(0);
  });
});
