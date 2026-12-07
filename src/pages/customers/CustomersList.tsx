/**
 * Customers List Page
 * Sử dụng TanStack Query với pagination
 *
 * @module pages/customers/CustomersList
 */

import { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useCustomers, useToggleCustomerFavorite } from '@/hooks/useCustomers';
import { RepeatOrderDialog } from './components/RepeatOrderDialog';
import type { RepeatOrderCustomer } from './components/RepeatOrderDialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import { ArrowDown, Loader2, Repeat, Search, Star, X } from 'lucide-react';
import { formatTimeAgo } from '@/utils/date';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * Customers List Page Component
 */
export const CustomersList = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const { data: customers = [], isLoading } = useCustomers(debouncedSearch);
  const toggleFavorite = useToggleCustomerFavorite();

  // Dialog đặt lại đơn — KH đang chọn
  const [repeatCustomer, setRepeatCustomer] =
    useState<RepeatOrderCustomer | null>(null);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Lọc KH quen (sort favorites-first đã trong hook)
  const filteredCustomers = useMemo(
    () =>
      favoritesOnly
        ? customers.filter(c => c.glt_is_favorite === true)
        : customers,
    [customers, favoritesOnly]
  );

  // Paginated customers
  const paginatedCustomers = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return filteredCustomers.slice(startIndex, endIndex);
  }, [filteredCustomers, currentPage]);

  // Total pages
  const totalPages = Math.ceil(filteredCustomers.length / itemsPerPage);

  // Reset to page 1 when customers change
  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) {
      setCurrentPage(1);
    }
  }, [currentPage, totalPages]);

  // Debounce search term để auto search khi nhập
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setCurrentPage(1);
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchTerm]);

  const handleToggleFavorite = (customer: {
    kiotviet_id: number;
    glt_is_favorite: boolean | null;
  }) => {
    toggleFavorite.mutate({
      kiotvietId: customer.kiotviet_id,
      newValue: !(customer.glt_is_favorite === true),
    });
  };

  return (
    <div className="container mx-auto py-6 space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Danh sách khách hàng</CardTitle>
            <div className="flex items-center gap-2 w-full max-w-2xl">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Tìm kiếm theo tên, mã hoặc số điện thoại"
                  className="pl-10 pr-10"
                  value={searchTerm}
                  onChange={event => setSearchTerm(event.target.value)}
                  aria-label="Tìm kiếm khách hàng"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    aria-label="Xóa tìm kiếm"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearchTerm('ut dao')}
                title="Tìm kiếm nhanh: ut dao"
              >
                ut dao
              </Button>
              <Button
                variant={favoritesOnly ? 'default' : 'outline'}
                size="sm"
                onClick={() => setFavoritesOnly(prev => !prev)}
                title="Chỉ hiện khách quen (⭐) — KH quen luôn đứng đầu danh sách"
              >
                <Star
                  className={`h-3.5 w-3.5 mr-1 ${
                    favoritesOnly ? 'fill-current' : ''
                  }`}
                />
                KH quen
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          ) : filteredCustomers.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-muted-foreground">
                {favoritesOnly
                  ? 'Chưa có khách quen nào — bấm ⭐ trên từng dòng để đánh dấu'
                  : 'Chưa có khách hàng nào'}
              </p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12" />
                    <TableHead>Mã KH</TableHead>
                    <TableHead>Tên khách hàng</TableHead>
                    <TableHead>Số điện thoại</TableHead>
                    <TableHead>Địa chỉ</TableHead>
                    <TableHead>
                      <div className="flex items-center gap-1">
                        Giao dịch gần nhất
                        <ArrowDown className="h-3 w-3 text-muted-foreground" />
                      </div>
                    </TableHead>
                    <TableHead className="w-20" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedCustomers.map(customer => (
                    <TableRow key={customer.id}>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => handleToggleFavorite(customer)}
                          disabled={toggleFavorite.isPending}
                          title={
                            customer.glt_is_favorite === true
                              ? 'Bỏ đánh dấu KH quen'
                              : 'Đánh dấu KH quen (ghim đầu danh sách)'
                          }
                        >
                          <Star
                            className={`h-4 w-4 ${
                              customer.glt_is_favorite === true
                                ? 'fill-yellow-400 text-yellow-400'
                                : 'text-muted-foreground/40'
                            }`}
                          />
                        </Button>
                      </TableCell>
                      <TableCell className="font-medium">
                        {customer.code || `#${customer.id}`}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/customers/show/${customer.id}`}
                            className="font-medium hover:underline"
                          >
                            {customer.name || '-'}
                          </Link>
                        </div>
                      </TableCell>
                      <TableCell>{customer.contact_number || '-'}</TableCell>
                      <TableCell>
                        <div className="max-w-xs">
                          <p className="truncate">
                            {customer.address || '-'}
                            {customer.ward_name && `, ${customer.ward_name}`}
                            {customer.location_name &&
                              `, ${customer.location_name}`}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        {customer.latest_invoice_datetime
                          ? formatTimeAgo(customer.latest_invoice_datetime)
                          : '-'}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() =>
                            setRepeatCustomer({
                              kiotviet_id: customer.kiotviet_id,
                              code: customer.code,
                              name: customer.name,
                            })
                          }
                          title="Đặt lại đơn như template / đơn lần trước"
                        >
                          <Repeat className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="mt-6 flex justify-center">
                  <Pagination>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          onClick={() =>
                            setCurrentPage(prev => Math.max(1, prev - 1))
                          }
                          className={
                            currentPage === 1
                              ? 'pointer-events-none opacity-50'
                              : 'cursor-pointer'
                          }
                        />
                      </PaginationItem>

                      {/* Tính toán các trang cần hiển thị */}
                      {(() => {
                        const pagesToShow: number[] = [];
                        let showFirstPage = false;
                        let showLastPage = false;
                        let showEllipsisBefore = false;
                        let showEllipsisAfter = false;

                        // Xác định các trang cần hiển thị
                        if (totalPages <= 7) {
                          // Nếu tổng số trang <= 7, hiển thị tất cả
                          for (let i = 1; i <= totalPages; i++) {
                            pagesToShow.push(i);
                          }
                        } else {
                          // Luôn hiển thị trang 1
                          showFirstPage = true;

                          // Luôn hiển thị trang cuối
                          showLastPage = true;

                          // Xác định các trang xung quanh currentPage
                          if (currentPage <= 3) {
                            // Ở đầu: hiển thị 2, 3, 4 (không hiển thị 1 vì đã có showFirstPage)
                            for (let i = 2; i <= 4; i++) {
                              pagesToShow.push(i);
                            }
                            showEllipsisAfter = true;
                          } else if (currentPage >= totalPages - 2) {
                            // Ở cuối: hiển thị các trang cuối (không hiển thị trang cuối vì đã có showLastPage)
                            for (let i = totalPages - 3; i < totalPages; i++) {
                              pagesToShow.push(i);
                            }
                            showEllipsisBefore = true;
                          } else {
                            // Ở giữa: hiển thị currentPage - 1, currentPage, currentPage + 1
                            for (
                              let i = currentPage - 1;
                              i <= currentPage + 1;
                              i++
                            ) {
                              pagesToShow.push(i);
                            }
                            showEllipsisBefore = true;
                            showEllipsisAfter = true;
                          }
                        }

                        return (
                          <>
                            {/* Trang 1 */}
                            {showFirstPage && totalPages > 7 && (
                              <>
                                <PaginationItem>
                                  <PaginationLink
                                    onClick={() => setCurrentPage(1)}
                                    isActive={currentPage === 1}
                                    className="cursor-pointer"
                                  >
                                    1
                                  </PaginationLink>
                                </PaginationItem>
                                {showEllipsisBefore && (
                                  <PaginationItem>
                                    <PaginationEllipsis />
                                  </PaginationItem>
                                )}
                              </>
                            )}

                            {/* Các trang ở giữa */}
                            {pagesToShow.map(page => (
                              <PaginationItem key={page}>
                                <PaginationLink
                                  onClick={() => setCurrentPage(page)}
                                  isActive={currentPage === page}
                                  className="cursor-pointer"
                                >
                                  {page}
                                </PaginationLink>
                              </PaginationItem>
                            ))}

                            {/* Trang cuối */}
                            {showLastPage && totalPages > 7 && (
                              <>
                                {showEllipsisAfter && (
                                  <PaginationItem>
                                    <PaginationEllipsis />
                                  </PaginationItem>
                                )}
                                <PaginationItem>
                                  <PaginationLink
                                    onClick={() => setCurrentPage(totalPages)}
                                    isActive={currentPage === totalPages}
                                    className="cursor-pointer"
                                  >
                                    {totalPages}
                                  </PaginationLink>
                                </PaginationItem>
                              </>
                            )}
                          </>
                        );
                      })()}

                      <PaginationItem>
                        <PaginationNext
                          onClick={() =>
                            setCurrentPage(prev =>
                              Math.min(totalPages, prev + 1)
                            )
                          }
                          className={
                            currentPage === totalPages
                              ? 'pointer-events-none opacity-50'
                              : 'cursor-pointer'
                          }
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <RepeatOrderDialog
        isOpen={repeatCustomer != null}
        onClose={() => setRepeatCustomer(null)}
        customer={repeatCustomer}
      />
    </div>
  );
};

export default CustomersList;
