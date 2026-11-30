import React, { useMemo, useState } from 'react';
import {
  PAYMENT_METHODS,
  RiceInventoryItem,
  SaleRecord,
  formatCompactNaira,
  formatCurrency,
  formatNumber,
  getSaleDate,
} from '../types/domain';
import { AnalyticsChatbot, AnalyticsContextPayload } from './AnalyticsChatbot';

export type AnalyticsRange = '30d' | '90d' | 'all';

interface SalesAnalyticsProps {
  sales: SaleRecord[];
  inventory: RiceInventoryItem[];
  range: AnalyticsRange;
  onRangeChange: (range: AnalyticsRange) => void;
  hasHistoricalSampleData: boolean;
  onSeedSampleData: () => Promise<void>;
  onNavigateInventory: () => void;
}

interface ChartBucket {
  key: string;
  label: string;
  revenue: number;
  bags: number;
  orders: number;
}

export const SalesAnalytics: React.FC<SalesAnalyticsProps> = ({
  sales,
  inventory,
  range,
  onRangeChange,
  hasHistoricalSampleData,
  onSeedSampleData,
  onNavigateInventory,
}) => {
  const [granularity, setGranularity] = useState<'monthly' | 'weekly'>('monthly');
  const [activeBucketKey, setActiveBucketKey] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const completedInRange = useMemo(() => {
    const now = Date.now();
    const cutoffMs =
      range === '30d'
        ? now - 30 * 86400_000
        : range === '90d'
        ? now - 90 * 86400_000
        : 0;

    return sales.filter((s) => {
      if (s.status !== 'completed') return false;
      if (cutoffMs === 0) return true;
      return getSaleDate(s).getTime() >= cutoffMs;
    });
  }, [sales, range]);

  const kpis = useMemo(() => {
    const revenue = completedInRange.reduce((sum, s) => sum + s.totalAmount, 0);
    const bagsSold = completedInRange.reduce((sum, s) => sum + s.quantity, 0);
    const kgSold = completedInRange.reduce((sum, s) => sum + s.quantity * s.bagWeightKg, 0);
    const avgOrder = completedInRange.length > 0 ? revenue / completedInRange.length : 0;

    const totalStockBags = inventory.reduce((sum, i) => sum + i.stockBags, 0);
    const totalStockValue = inventory.reduce((sum, i) => sum + i.stockBags * i.unitPrice, 0);
    const lowStockCount = inventory.filter((i) => i.stockBags <= i.reorderLevel).length;

    return {
      revenue,
      bagsSold,
      kgSold,
      orderCount: completedInRange.length,
      avgOrder,
      totalStockBags,
      totalStockValue,
      lowStockCount,
    };
  }, [completedInRange, inventory]);

  // Build time-series buckets (Monthly or Weekly)
  const buckets = useMemo<ChartBucket[]>(() => {
    const now = new Date();
    if (granularity === 'monthly') {
      const monthCount = range === '30d' ? 2 : 3;
      const list: ChartBucket[] = [];
      for (let i = monthCount - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        list.push({ key, label, revenue: 0, bags: 0, orders: 0 });
      }
      const map = new Map(list.map((b) => [b.key, b]));
      for (const s of completedInRange) {
        const sd = getSaleDate(s);
        const k = `${sd.getFullYear()}-${String(sd.getMonth() + 1).padStart(2, '0')}`;
        const bucket = map.get(k);
        if (bucket) {
          bucket.revenue += s.totalAmount;
          bucket.bags += s.quantity;
          bucket.orders += 1;
        } else if (range === 'all') {
          const label = sd.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
          const created = { key: k, label, revenue: s.totalAmount, bags: s.quantity, orders: 1 };
          map.set(k, created);
          list.unshift(created);
        }
      }
      return list.sort((a, b) => a.key.localeCompare(b.key));
    }

    // Weekly buckets (last 12 weeks for 90d/all, last 5 weeks for 30d)
    const weeksCount = range === '30d' ? 5 : 12;
    const msPerWeek = 7 * 86400_000;
    const endMs = now.getTime();
    const list: ChartBucket[] = [];
    for (let i = weeksCount - 1; i >= 0; i--) {
      const start = new Date(endMs - (i + 1) * msPerWeek);
      const label = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      list.push({ key: `w_${i}`, label, revenue: 0, bags: 0, orders: 0 });
    }
    for (const s of completedInRange) {
      const ageMs = endMs - getSaleDate(s).getTime();
      if (ageMs < 0) continue;
      const weekIdxFromEnd = Math.floor(ageMs / msPerWeek);
      if (weekIdxFromEnd < weeksCount) {
        const target = list[weeksCount - 1 - weekIdxFromEnd];
        if (target) {
          target.revenue += s.totalAmount;
          target.bags += s.quantity;
          target.orders += 1;
        }
      }
    }
    return list;
  }, [completedInRange, granularity, range]);

  const maxBucketRevenue = useMemo(() => {
    const maxVal = Math.max(...buckets.map((b) => b.revenue), 0);
    return maxVal > 0 ? maxVal : 100000;
  }, [buckets]);

  const activeBucket = useMemo(() => {
    if (activeBucketKey) {
      return buckets.find((b) => b.key === activeBucketKey) || buckets[buckets.length - 1] || null;
    }
    return buckets[buckets.length - 1] || null;
  }, [buckets, activeBucketKey]);

  // Top Rice Varieties Breakdown
  const varietyBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; sku: string; bags: number; revenue: number }>();
    for (const s of completedInRange) {
      const prev = map.get(s.itemName) || {
        name: s.itemName,
        sku: s.sku,
        bags: 0,
        revenue: 0,
      };
      prev.bags += s.quantity;
      prev.revenue += s.totalAmount;
      map.set(s.itemName, prev);
    }
    const items = Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
    const totalRev = items.reduce((sum, i) => sum + i.revenue, 0) || 1;
    return items.map((item) => ({
      ...item,
      sharePct: (item.revenue / totalRev) * 100,
    }));
  }, [completedInRange]);

  // Payment Method Mix
  const paymentMix = useMemo(() => {
    const map = new Map<string, { method: string; orders: number; revenue: number }>();
    for (const m of PAYMENT_METHODS) {
      map.set(m, { method: m, orders: 0, revenue: 0 });
    }
    for (const s of completedInRange) {
      const prev = map.get(s.paymentMethod) || { method: s.paymentMethod, orders: 0, revenue: 0 };
      prev.orders += 1;
      prev.revenue += s.totalAmount;
      map.set(s.paymentMethod, prev);
    }
    const total = completedInRange.reduce((sum, s) => sum + s.totalAmount, 0) || 1;
    return Array.from(map.values()).map((entry) => ({
      ...entry,
      pct: (entry.revenue / total) * 100,
    }));
  }, [completedInRange]);

  // Salesperson Leaderboard
  const salespersonStats = useMemo(() => {
    const map = new Map<string, { name: string; orders: number; bags: number; revenue: number }>();
    for (const s of completedInRange) {
      const prev = map.get(s.salespersonName) || {
        name: s.salespersonName,
        orders: 0,
        bags: 0,
        revenue: 0,
      };
      prev.orders += 1;
      prev.bags += s.quantity;
      prev.revenue += s.totalAmount;
      map.set(s.salespersonName, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [completedInRange]);

  const timeframeLabel =
    range === '30d' ? 'Last 30 Days' : range === '90d' ? 'Last 3 Months' : 'All Time';

  const analyticsContext = useMemo<AnalyticsContextPayload>(
    () => ({
      timeframe: timeframeLabel,
      orderCount: kpis.orderCount,
      totalRevenueNaira: kpis.revenue,
      averageOrderValueNaira: Math.round(kpis.avgOrder),
      totalBagsSold: kpis.bagsSold,
      totalMetricTonnesSold: Number((kpis.kgSold / 1000).toFixed(2)),
      warehouseStockBags: kpis.totalStockBags,
      warehouseStockValueNaira: kpis.totalStockValue,
      lowStockItems: inventory
        .filter((i) => i.stockBags <= i.reorderLevel)
        .map((i) => ({
          name: i.name,
          sku: i.sku,
          stockBags: i.stockBags,
          reorderLevel: i.reorderLevel,
          unitPriceNaira: i.unitPrice,
        })),
      topVarieties: varietyBreakdown.map((v) => ({
        name: v.name,
        bagsSold: v.bags,
        revenueNaira: v.revenue,
        sharePercent: Number(v.sharePct.toFixed(1)),
      })),
      paymentMix: paymentMix.map((p) => ({
        method: p.method,
        orders: p.orders,
        revenueNaira: p.revenue,
        sharePercent: Number(p.pct.toFixed(1)),
      })),
      salespersonPerformance: salespersonStats.map((s) => ({
        name: s.name,
        orders: s.orders,
        bagsSold: s.bags,
        revenueNaira: s.revenue,
      })),
      trendBuckets: buckets.map((b) => ({
        period: b.label,
        revenueNaira: b.revenue,
        bagsSold: b.bags,
        orders: b.orders,
      })),
    }),
    [timeframeLabel, kpis, inventory, varietyBreakdown, paymentMix, salespersonStats, buckets]
  );

  const handleSeedClick = async () => {
    setSeeding(true);
    try {
      await onSeedSampleData();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Analytics Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Sales & Inventory Analytics
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Track rice distribution revenue, bag volume, and warehouse valuation across time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!hasHistoricalSampleData && (
            <button
              type="button"
              onClick={handleSeedClick}
              disabled={seeding}
              className="px-3.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {seeding ? 'Loading Sample Data...' : 'Load 3-Month Sample Data'}
            </button>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: '30d', label: '30 Days' },
                { id: '90d', label: '3 Months' },
                { id: 'all', label: 'All Time' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onRangeChange(opt.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  range === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Period Sales Revenue</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(kpis.revenue)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {formatNumber(kpis.orderCount)} orders · Avg {formatCompactNaira(kpis.avgOrder)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Bags Dispatched</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatNumber(kpis.bagsSold)} bags
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {(kpis.kgSold / 1000).toFixed(1)} metric tonnes sold
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Warehouse Stock Value</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(kpis.totalStockValue)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {formatNumber(kpis.totalStockBags)} bags currently on hand
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Reorder Alerts</div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              kpis.lowStockCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {kpis.lowStockCount} {kpis.lowStockCount === 1 ? 'variety' : 'varieties'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {kpis.lowStockCount > 0 ? (
              <button
                type="button"
                onClick={onNavigateInventory}
                className="text-amber-700 hover:underline font-medium"
              >
                Review low stock items
              </button>
            ) : (
              'All stock levels healthy'
            )}
          </div>
        </div>
      </section>

      {/* Primary Charts Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Revenue Trend Bar Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Revenue Trend
              </h2>
              {activeBucket && (
                <div className="mt-1 text-xs text-slate-600 tabular-nums">
                  <span className="font-medium text-slate-900">{activeBucket.label}:</span>{' '}
                  <span className="font-mono font-semibold text-emerald-700">
                    {formatCurrency(activeBucket.revenue)}
                  </span>{' '}
                  · {formatNumber(activeBucket.bags)} bags ({activeBucket.orders} orders)
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              {(['monthly', 'weekly'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setGranularity(g);
                    setActiveBucketKey(null);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                    granularity === g
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6">
            <div className="h-56 flex items-end gap-2 sm:gap-3 pt-4">
              {/* Y-Axis reference column */}
              <div className="h-full flex flex-col justify-between text-[11px] font-mono text-slate-400 tabular-nums pr-2 shrink-0 pb-6">
                <span>{formatCompactNaira(maxBucketRevenue)}</span>
                <span>{formatCompactNaira(maxBucketRevenue * 0.5)}</span>
                <span>₦0</span>
              </div>

              {/* Bars */}
              <div className="flex-1 h-full flex items-end gap-2 sm:gap-3 border-b border-slate-200 pb-0">
                {buckets.map((bucket) => {
                  const heightPct =
                    maxBucketRevenue > 0 ? Math.max(2, (bucket.revenue / maxBucketRevenue) * 100) : 2;
                  const isActive = activeBucket?.key === bucket.key;

                  return (
                    <button
                      key={bucket.key}
                      type="button"
                      onMouseEnter={() => setActiveBucketKey(bucket.key)}
                      onFocus={() => setActiveBucketKey(bucket.key)}
                      onClick={() => setActiveBucketKey(bucket.key)}
                      className="flex-1 h-full flex flex-col justify-end items-center group focus:outline-none"
                    >
                      <div className="w-full flex-1 flex items-end justify-center px-0.5 sm:px-1.5">
                        <div
                          style={{ height: `${bucket.revenue === 0 ? 2 : heightPct}%` }}
                          className={`w-full max-w-[52px] rounded-t-md transition-colors ${
                            bucket.revenue === 0
                              ? 'bg-slate-100'
                              : isActive
                              ? 'bg-emerald-700'
                              : 'bg-emerald-600/80 group-hover:bg-emerald-700'
                          }`}
                        />
                      </div>
                      <span className="mt-2 pb-1 text-[11px] font-mono text-slate-500 whitespace-nowrap truncate max-w-full">
                        {bucket.label.replace(', 2026', '')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Top Rice Varieties Breakdown */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Top Rice Varieties
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Revenue and bag volume share for selected period
          </p>

          <div className="mt-5 space-y-4">
            {varietyBreakdown.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                No sales recorded in this period.
              </div>
            ) : (
              varietyBreakdown.map((item) => (
                <div key={item.name} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-slate-900 truncate">{item.name}</span>
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                      {formatCurrency(item.revenue)}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-700 rounded-full"
                      style={{ width: `${Math.max(3, item.sharePct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                    <span>{formatNumber(item.bags)} bags sold</span>
                    <span className="font-mono">{item.sharePct.toFixed(1)}%</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Secondary Analytics Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Payment Method Breakdown */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Payment Method Mix
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Collections split across transfer, cash, and credit
          </p>

          <div className="mt-5 h-3 w-full bg-slate-100 rounded-full overflow-hidden flex">
            {paymentMix.map((entry) => {
              const colorClass =
                entry.method === 'Bank Transfer'
                  ? 'bg-emerald-700'
                  : entry.method === 'Cash'
                  ? 'bg-slate-700'
                  : 'bg-amber-600';
              return (
                <div
                  key={entry.method}
                  className={colorClass}
                  style={{ width: `${entry.pct}%` }}
                  title={`${entry.method}: ${entry.pct.toFixed(1)}%`}
                />
              );
            })}
          </div>

          <div className="mt-5 divide-y divide-slate-100">
            {paymentMix.map((entry) => (
              <div key={entry.method} className="py-2.5 flex items-center justify-between text-sm">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-xs shrink-0 ${
                      entry.method === 'Bank Transfer'
                        ? 'bg-emerald-700'
                        : entry.method === 'Cash'
                        ? 'bg-slate-700'
                        : 'bg-amber-600'
                    }`}
                  />
                  <span className="font-medium text-slate-800">{entry.method}</span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    ({entry.orders})
                  </span>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <span className="text-xs font-semibold text-slate-900">
                    {formatCurrency(entry.revenue)}
                  </span>
                  <span className="ml-2 text-xs text-slate-500">{entry.pct.toFixed(0)}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Salesperson Performance */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Salesperson Performance
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Total bags dispatched and revenue closed per team member
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Salesperson</th>
                  <th className="py-2.5 px-4 text-right">Orders</th>
                  <th className="py-2.5 px-4 text-right">Bags Sold</th>
                  <th className="py-2.5 px-4 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {salespersonStats.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center text-sm text-slate-500">
                      No completed sales in this timeframe.
                    </td>
                  </tr>
                ) : (
                  salespersonStats.map((rep) => (
                    <tr key={rep.name} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{rep.name}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                        {formatNumber(rep.orders)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        {formatNumber(rep.bags)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {formatCurrency(rep.revenue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Gemini Analytics & Growth Advisor Chatbot */}
      <AnalyticsChatbot
        range={range}
        timeframeLabel={timeframeLabel}
        analyticsContext={analyticsContext}
      />
    </div>
  );
};
