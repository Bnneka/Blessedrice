import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Minus, Plus, Receipt, Search, X } from 'lucide-react';
import {
  PAYMENT_METHODS,
  PaymentMethod,
  RiceInventoryItem,
  SCHEMA_LIMITS,
  SaleRecord,
  formatCurrency,
  formatNumber,
  formatTimestamp,
} from '../types/domain';

export interface NewSaleLineItem {
  item: RiceInventoryItem;
  quantity: number;
}

export interface NewSaleInput {
  items: NewSaleLineItem[];
  customerName: string;
  paymentMethod: PaymentMethod;
}

interface SalespersonWorkspaceProps {
  activeTab: 'pos' | 'my-sales';
  inventory: RiceInventoryItem[];
  mySales: SaleRecord[];
  loading: boolean;
  onCompleteSale: (input: NewSaleInput) => Promise<SaleRecord[]>;
}

export const SalespersonWorkspace: React.FC<SalespersonWorkspaceProps> = ({
  activeTab,
  inventory,
  mySales,
  loading,
  onCompleteSale,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastReceiptItems, setLastReceiptItems] = useState<SaleRecord[] | null>(null);
  const [viewingReceiptItems, setViewingReceiptItems] = useState<SaleRecord[] | null>(null);
  const [salesSearch, setSalesSearch] = useState('');

  const filteredStock = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inventory.filter((item) => {
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [inventory, searchQuery]);

  const selectedLines = useMemo(() => {
    const lines: Array<{ item: RiceInventoryItem; quantity: number }> = [];
    for (const [itemId, qty] of Object.entries(cart)) {
      const item = inventory.find((entry) => entry.id === itemId);
      if (!item || item.stockBags <= 0) continue;
      lines.push({
        item,
        quantity: Math.max(1, Math.min(item.stockBags, qty)),
      });
    }
    return lines;
  }, [cart, inventory]);

  const totalBags = useMemo(
    () => selectedLines.reduce((sum, line) => sum + line.quantity, 0),
    [selectedLines]
  );

  const grandTotal = useMemo(
    () => selectedLines.reduce((sum, line) => sum + line.item.unitPrice * line.quantity, 0),
    [selectedLines]
  );

  const filteredMySales = useMemo(() => {
    const q = salesSearch.trim().toLowerCase();
    return mySales.filter((sale) => {
      if (!q) return true;
      return (
        sale.customerName.toLowerCase().includes(q) ||
        sale.receiptNumber.toLowerCase().includes(q) ||
        sale.itemName.toLowerCase().includes(q)
      );
    });
  }, [mySales, salesSearch]);

  const salesSummary = useMemo(() => {
    const completed = mySales.filter((s) => s.status === 'completed');
    const uniqueReceipts = new Set(completed.map((s) => s.receiptNumber));
    return {
      orderCount: uniqueReceipts.size,
      bagsSold: completed.reduce((sum, s) => sum + s.quantity, 0),
      revenue: completed.reduce((sum, s) => sum + s.totalAmount, 0),
    };
  }, [mySales]);

  const handleToggleItem = (item: RiceInventoryItem) => {
    if (item.stockBags <= 0) return;
    setError(null);
    setLastReceiptItems(null);
    setCart((prev) => {
      const next = { ...prev };
      if (next[item.id] !== undefined) {
        delete next[item.id];
      } else {
        next[item.id] = 1;
      }
      return next;
    });
  };

  const handleRemoveItem = (itemId: string) => {
    setError(null);
    setCart((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  const handleClearSelection = () => {
    setCart({});
    setError(null);
  };

  const handleSetItemQty = (item: RiceInventoryItem, nextQty: number) => {
    const clamped = Math.max(
      1,
      Math.min(item.stockBags, SCHEMA_LIMITS.MAX_SALE_QUANTITY, Math.floor(nextQty) || 1)
    );
    setError(null);
    setCart((prev) => ({
      ...prev,
      [item.id]: clamped,
    }));
  };

  const handleQuickQty = (item: RiceInventoryItem, delta: number) => {
    const current = cart[item.id] ?? 1;
    handleSetItemQty(item, current + delta);
  };

  const handleOpenReceiptForSale = (sale: SaleRecord) => {
    const matching = mySales.filter((s) => s.receiptNumber === sale.receiptNumber);
    setViewingReceiptItems(matching.length > 0 ? matching : [sale]);
  };

  const handleSaleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLastReceiptItems(null);

    if (selectedLines.length === 0) {
      setError('Select at least one in-stock rice variety first.');
      return;
    }

    const trimmedCustomer = customerName.trim();
    if (
      trimmedCustomer.length < SCHEMA_LIMITS.CUSTOMER_MIN ||
      trimmedCustomer.length > SCHEMA_LIMITS.CUSTOMER_MAX
    ) {
      setError('Enter a customer or retailer name (2–80 characters).');
      return;
    }

    for (const line of selectedLines) {
      if (
        !Number.isInteger(line.quantity) ||
        line.quantity <= 0 ||
        line.quantity > SCHEMA_LIMITS.MAX_SALE_QUANTITY
      ) {
        setError(`Quantity for ${line.item.name} must be between 1 and 10,000 bags.`);
        return;
      }
      if (line.quantity > line.item.stockBags) {
        setError(`Only ${line.item.stockBags} bags available for ${line.item.name}.`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const createdSales = await onCompleteSale({
        items: selectedLines,
        customerName: trimmedCustomer,
        paymentMethod,
      });
      setLastReceiptItems(createdSales);
      setCart({});
      setCustomerName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete sale.');
    } finally {
      setSubmitting(false);
    }
  };

  if (activeTab === 'my-sales') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">Completed Orders</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatNumber(salesSummary.orderCount)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">Total Bags Sold</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatNumber(salesSummary.bagsSold)} bags
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">Total Sales Value</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {formatCurrency(salesSummary.revenue)}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">My Sales History</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Orders you have logged with automatic inventory deductions
              </p>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={salesSearch}
                onChange={(e) => setSalesSearch(e.target.value)}
                placeholder="Search receipt or customer..."
                className="pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg w-full sm:w-64"
              />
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
                  <th className="py-2.5 px-4 text-right">Qty</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {loading ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <tr key={idx}>
                      <td colSpan={8} className="py-3 px-4">
                        <div className="h-4 bg-slate-100 rounded animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : filteredMySales.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 px-4 text-center text-sm text-slate-500">
                      No recorded sales yet. Use the Record Sale tab to log your first order.
                    </td>
                  </tr>
                ) : (
                  filteredMySales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {sale.receiptNumber}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {formatTimestamp(sale.createdAt)}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{sale.itemName}</div>
                        <div className="text-xs text-slate-500">
                          {sale.bagWeightKg} kg · {sale.paymentMethod}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">{sale.customerName}</td>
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
                        <button
                          type="button"
                          onClick={() => handleOpenReceiptForSale(sale)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {viewingReceiptItems && (
          <ReceiptModal
            items={viewingReceiptItems}
            onClose={() => setViewingReceiptItems(null)}
          />
        )}
      </div>
    );
  }

  const lastReceiptTotal = lastReceiptItems
    ? lastReceiptItems.reduce((sum, row) => sum + row.totalAmount, 0)
    : 0;
  const lastReceiptBags = lastReceiptItems
    ? lastReceiptItems.reduce((sum, row) => sum + row.quantity, 0)
    : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Available Rice Stock (Multi-Select) */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Select Rice Varieties
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select one or more rice varieties to include in this order
            </p>
          </div>
          <div className="flex items-center gap-3">
            {selectedLines.length > 0 && (
              <button
                type="button"
                onClick={handleClearSelection}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 underline whitespace-nowrap shrink-0"
              >
                Clear ({selectedLines.length})
              </button>
            )}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search variety or SKU..."
                className="pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg w-full sm:w-56"
              />
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {loading ? (
            Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="p-4">
                <div className="h-5 bg-slate-100 rounded animate-pulse" />
              </div>
            ))
          ) : filteredStock.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No rice varieties available.
            </div>
          ) : (
            filteredStock.map((item) => {
              const outOfStock = item.stockBags <= 0;
              const isSelected = !outOfStock && cart[item.id] !== undefined;
              const selectedQty = cart[item.id] ?? 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={outOfStock}
                  aria-pressed={isSelected}
                  onClick={() => handleToggleItem(item)}
                  className={`w-full text-left p-4 flex items-center justify-between gap-4 transition-colors ${
                    outOfStock
                      ? 'opacity-50 cursor-not-allowed bg-slate-50'
                      : isSelected
                      ? 'bg-emerald-50/70'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        outOfStock
                          ? 'border-slate-200 bg-slate-100'
                          : isSelected
                          ? 'border-emerald-700 bg-emerald-700 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-900 truncate">{item.name}</span>
                        {isSelected && (
                          <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">
                            {formatNumber(selectedQty)} {selectedQty === 1 ? 'bag' : 'bags'} in order
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        <span className="font-mono">{item.sku}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{item.category}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{item.bagWeightKg} kg bag</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(item.unitPrice)}
                    </div>
                    <div
                      className={`text-xs font-mono tabular-nums mt-0.5 ${
                        outOfStock
                          ? 'text-red-700 font-medium'
                          : item.stockBags <= item.reorderLevel
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-600'
                      }`}
                    >
                      {outOfStock ? 'Out of Stock' : `${formatNumber(item.stockBags)} bags left`}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Multi-Item Order Cart & Checkout */}
      <div className="lg:col-span-5 space-y-4">
        {lastReceiptItems && lastReceiptItems.length > 0 && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-emerald-950">
                  Sale Recorded ({lastReceiptItems[0].receiptNumber})
                </div>
                <p className="text-xs text-emerald-800 mt-1">
                  {lastReceiptItems.length === 1
                    ? `${lastReceiptItems[0].quantity} × ${lastReceiptItems[0].itemName}`
                    : `${lastReceiptItems.length} varieties · ${formatNumber(lastReceiptBags)} bags`}{' '}
                  for {lastReceiptItems[0].customerName} —{' '}
                  <span className="font-mono font-semibold">
                    {formatCurrency(lastReceiptTotal)}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setViewingReceiptItems(lastReceiptItems)}
                  className="mt-2.5 text-xs font-medium text-emerald-800 underline hover:text-emerald-950"
                >
                  View Receipt
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">Record Sale</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Stock deducts immediately when you submit an order.
              </p>
            </div>
            {selectedLines.length > 0 && (
              <span className="text-xs font-mono text-emerald-700 font-medium whitespace-nowrap">
                {selectedLines.length} selected
              </span>
            )}
          </div>

          <form onSubmit={handleSaleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="border border-red-200 bg-red-50 rounded-lg px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-slate-700">Selected Rice Order</span>
                {selectedLines.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="text-xs text-slate-500 hover:text-slate-800 underline"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {selectedLines.length === 0 ? (
                <div className="border border-dashed border-slate-300 rounded-lg p-4 bg-slate-50 text-xs text-slate-500">
                  Select one or more rice varieties from the list on the left to set bag quantities.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 bg-slate-50/50 max-h-80 overflow-y-auto">
                  {selectedLines.map(({ item, quantity }) => (
                    <div key={item.id} className="p-3 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {item.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {item.bagWeightKg} kg · {formatCurrency(item.unitPrice)}/bag ·{' '}
                            {formatNumber(item.stockBags)} left
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          aria-label={`Remove ${item.name}`}
                          className="p-1 text-slate-400 hover:text-red-600 rounded shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleQuickQty(item, -1)}
                            disabled={quantity <= 1}
                            aria-label={`Decrease ${item.name} quantity`}
                            className="p-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-md disabled:opacity-40"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={item.stockBags}
                            step="1"
                            value={quantity}
                            onChange={(e) =>
                              handleSetItemQty(item, Math.floor(Number(e.target.value) || 1))
                            }
                            aria-label={`${item.name} quantity in bags`}
                            className="w-16 px-2 py-1 text-center text-xs font-mono bg-white border border-slate-300 rounded-md tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => handleQuickQty(item, 1)}
                            disabled={quantity >= item.stockBags}
                            aria-label={`Increase ${item.name} quantity`}
                            className="p-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-md disabled:opacity-40"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickQty(item, 5)}
                            disabled={quantity >= item.stockBags}
                            className="px-2 py-1 text-xs font-mono font-medium bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-md disabled:opacity-40"
                          >
                            +5
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickQty(item, 10)}
                            disabled={quantity >= item.stockBags}
                            className="px-2 py-1 text-xs font-mono font-medium bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-md disabled:opacity-40"
                          >
                            +10
                          </button>
                        </div>

                        <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                          {formatCurrency(item.unitPrice * quantity)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Customer / Retailer Name
              </label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.CUSTOMER_MAX}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Balogun Market Stores"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Method
              </label>
              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_METHODS.map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      paymentMethod === method
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-slate-600">Total Due</div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {selectedLines.length} {selectedLines.length === 1 ? 'variety' : 'varieties'} ·{' '}
                  {formatNumber(totalBags)} {totalBags === 1 ? 'bag' : 'bags'}
                </div>
              </div>
              <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(grandTotal)}
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting || selectedLines.length === 0}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors"
            >
              {submitting
                ? 'Recording Sale...'
                : selectedLines.length > 1
                ? `Complete Sale (${selectedLines.length} Varieties)`
                : 'Complete Sale'}
            </button>
          </form>
        </div>
      </div>

      {viewingReceiptItems && (
        <ReceiptModal
          items={viewingReceiptItems}
          onClose={() => setViewingReceiptItems(null)}
        />
      )}
    </div>
  );
};

const ReceiptModal: React.FC<{ items: SaleRecord[]; onClose: () => void }> = ({
  items,
  onClose,
}) => {
  if (items.length === 0) return null;
  const primary = items[0];
  const totalAmount = items.reduce((sum, item) => sum + item.totalAmount, 0);
  const totalBags = items.reduce((sum, item) => sum + item.quantity, 0);
  const allCompleted = items.every((item) => item.status === 'completed');
  const allVoided = items.every((item) => item.status === 'voided');

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200">
          <div>
            <div className="font-display text-lg font-bold text-slate-900">HarvestLedger Receipt</div>
            <div className="font-mono text-xs text-slate-500 mt-0.5">{primary.receiptNumber}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded"
            aria-label="Close receipt"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-4 space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Date</span>
            <span className="text-slate-900 tabular-nums">{formatTimestamp(primary.createdAt)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Customer</span>
            <span className="font-medium text-slate-900">{primary.customerName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Salesperson</span>
            <span className="text-slate-900">{primary.salespersonName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Payment</span>
            <span className="text-slate-900">{primary.paymentMethod}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Status</span>
            <span
              className={
                allCompleted
                  ? 'text-emerald-700 font-medium'
                  : allVoided
                  ? 'text-red-700 font-medium'
                  : 'text-amber-700 font-medium'
              }
            >
              {allCompleted ? 'Completed' : allVoided ? 'Voided' : 'Partially Voided'}
            </span>
          </div>
        </div>

        <div className="py-4 border-t border-b border-slate-200 space-y-3">
          {items.map((item) => (
            <div key={item.id} className="flex justify-between text-sm gap-3">
              <div className="min-w-0">
                <div className="font-medium text-slate-900">
                  {item.itemName}
                  {item.status === 'voided' && (
                    <span className="ml-2 text-xs text-red-700">(Voided)</span>
                  )}
                </div>
                <div className="text-xs text-slate-500">
                  {item.quantity} × {item.bagWeightKg} kg @ {formatCurrency(item.unitPrice)}
                </div>
              </div>
              <div className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                {formatCurrency(item.totalAmount)}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-4 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-slate-900">Total Paid</div>
            <div className="text-xs text-slate-500 tabular-nums">
              {items.length} {items.length === 1 ? 'variety' : 'varieties'} ·{' '}
              {formatNumber(totalBags)} {totalBags === 1 ? 'bag' : 'bags'}
            </div>
          </div>
          <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatCurrency(totalAmount)}
          </span>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Print
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
