import React, { useMemo, useState } from 'react';
import { Download, Search, RotateCcw, AlertTriangle, Trash2 } from 'lucide-react';
import {
  RestockLog,
  RiceInventoryItem,
  SaleRecord,
  formatCurrency,
  formatNumber,
  formatTimestamp,
  getSaleDate,
} from '../types/domain';
import { AnalyticsRange, SalesAnalytics } from './SalesAnalytics';

interface AdminOverviewProps {
  inventory: RiceInventoryItem[];
  sales: SaleRecord[];
  restockLogs: RestockLog[];
  loading: boolean;
  onVoidSale: (sale: SaleRecord) => Promise<void>;
  onDeleteHistoricalSale: (sale: SaleRecord) => Promise<void>;
  onSeedSampleData: () => Promise<void>;
  onNavigateInventory: () => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  inventory,
  sales,
  restockLogs,
  loading,
  onVoidSale,
  onDeleteHistoricalSale,
  onSeedSampleData,
  onNavigateInventory,
}) => {
  const [range, setRange] = useState<AnalyticsRange>('90d');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'voided'>('all');
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [confirmVoidSale, setConfirmVoidSale] = useState<SaleRecord | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const hasHistoricalSampleData = useMemo(
    () => sales.some((s) => s.entryType === 'historical'),
    [sales]
  );

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    const cutoffMs =
      range === '30d'
        ? now - 30 * 86400_000
        : range === '90d'
        ? now - 90 * 86400_000
        : 0;

    return sales.filter((sale) => {
      if (cutoffMs > 0 && getSaleDate(sale).getTime() < cutoffMs) return false;
      if (statusFilter !== 'all' && sale.status !== statusFilter) return false;
      if (!q) return true;
      return (
        sale.customerName.toLowerCase().includes(q) ||
        sale.receiptNumber.toLowerCase().includes(q) ||
        sale.itemName.toLowerCase().includes(q) ||
        sale.salespersonName.toLowerCase().includes(q)
      );
    });
  }, [sales, searchQuery, statusFilter, range]);

  const handleExportCsv = () => {
    const headers = [
      'Receipt Number',
      'Sale Date',
      'SKU',
      'Rice Variety',
      'Bag Weight (kg)',
      'Quantity (bags)',
      'Unit Price (NGN)',
      'Total Amount (NGN)',
      'Customer',
      'Payment Method',
      'Salesperson',
      'Status',
    ];
    const rows = filteredSales.map((s) => [
      s.receiptNumber,
      getSaleDate(s).toISOString(),
      s.sku,
      `"${s.itemName.replace(/"/g, '""')}"`,
      s.bagWeightKg,
      s.quantity,
      s.unitPrice.toFixed(2),
      s.totalAmount.toFixed(2),
      `"${s.customerName.replace(/"/g, '""')}"`,
      s.paymentMethod,
      `"${s.salespersonName.replace(/"/g, '""')}"`,
      s.status,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `harvestledger-sales-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const executeVoid = async () => {
    if (!confirmVoidSale) return;
    setActionError(null);
    setVoidingId(confirmVoidSale.id);
    try {
      await onVoidSale(confirmVoidSale);
      setConfirmVoidSale(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not void sale.');
    } finally {
      setVoidingId(null);
    }
  };

  const handleRemoveSample = async (sale: SaleRecord) => {
    setActionError(null);
    setVoidingId(sale.id);
    try {
      await onDeleteHistoricalSale(sale);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not remove sample entry.');
    } finally {
      setVoidingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <SalesAnalytics
        sales={sales}
        inventory={inventory}
        range={range}
        onRangeChange={setRange}
        hasHistoricalSampleData={hasHistoricalSampleData}
        onSeedSampleData={onSeedSampleData}
        onNavigateInventory={onNavigateInventory}
      />

      {actionError && (
        <div className="border border-red-200 bg-red-50 rounded-lg px-4 py-3 text-sm text-red-700">
          {actionError}
        </div>
      )}

      {/* Sales Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">Sales Ledger</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatNumber(filteredSales.length)} orders in selected timeframe
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer, receipt, variety..."
                className="pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700 w-64"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'completed', 'voided'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap shrink-0 ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredSales.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Receipt</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Rice Variety</th>
                <th className="py-2.5 px-4">Customer</th>
                <th className="py-2.5 px-4">Salesperson</th>
                <th className="py-2.5 px-4 text-right">Qty</th>
                <th className="py-2.5 px-4 text-right">Total</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={9} className="py-3 px-4">
                      <div className="h-4 bg-slate-100 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : filteredSales.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 px-4 text-center text-sm text-slate-500">
                    No sales match the current filter.
                  </td>
                </tr>
              ) : (
                filteredSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {sale.receiptNumber}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {formatTimestamp(sale.soldAt || sale.createdAt)}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{sale.itemName}</div>
                      <div className="text-xs text-slate-500">
                        {sale.bagWeightKg} kg · {sale.paymentMethod}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-800">{sale.customerName}</td>
                    <td className="py-2.5 px-4 text-slate-600">{sale.salespersonName}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatNumber(sale.quantity)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-medium tabular-nums text-slate-900">
                      {formatCurrency(sale.totalAmount)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      {sale.status === 'completed' ? (
                        <span className="text-xs font-medium text-emerald-700">Completed</span>
                      ) : (
                        <span className="text-xs font-medium text-red-700">Voided</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {sale.entryType === 'historical' ? (
                        <button
                          type="button"
                          onClick={() => handleRemoveSample(sale)}
                          disabled={voidingId === sale.id}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-700 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      ) : sale.status === 'completed' ? (
                        <button
                          type="button"
                          onClick={() => setConfirmVoidSale(sale)}
                          disabled={voidingId === sale.id}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-red-700 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Void</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Restored</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Restock Shipments */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Recent Warehouse Restocks
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Incoming mill deliveries added to inventory
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Rice Variety</th>
                <th className="py-2.5 px-4 text-right">Bags Added</th>
                <th className="py-2.5 px-4">Recorded By</th>
                <th className="py-2.5 px-4">Supplier / Batch Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {restockLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center text-sm text-slate-500">
                    No restock shipments recorded yet.
                  </td>
                </tr>
              ) : (
                restockLogs.slice(0, 10).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {formatTimestamp(log.restockedAt || log.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{log.itemName}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-medium text-emerald-700 tabular-nums">
                      +{formatNumber(log.bagsAdded)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{log.recordedByName}</td>
                    <td className="py-2.5 px-4 text-slate-600">{log.note || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Void Confirmation Modal */}
      {confirmVoidSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Void Sale {confirmVoidSale.receiptNumber}?
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Voiding this order for <span className="font-medium">{confirmVoidSale.customerName}</span> will mark it voided and return{' '}
                  <span className="font-mono font-medium text-slate-900">
                    {confirmVoidSale.quantity} bags
                  </span>{' '}
                  of {confirmVoidSale.itemName} back to warehouse stock.
                </p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmVoidSale(null)}
                disabled={Boolean(voidingId)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeVoid}
                disabled={Boolean(voidingId)}
                className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 transition-colors"
              >
                {voidingId ? 'Voiding...' : 'Void & Restore Stock'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
