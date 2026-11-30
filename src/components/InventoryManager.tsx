import React, { useMemo, useState } from 'react';
import { Plus, Search, PackagePlus, Pencil, Trash2, X } from 'lucide-react';
import {
  RICE_CATEGORIES,
  RiceCategory,
  RiceInventoryItem,
  SCHEMA_LIMITS,
  formatCurrency,
  formatNumber,
} from '../types/domain';

export interface InventoryFormInput {
  sku: string;
  name: string;
  category: RiceCategory;
  bagWeightKg: number;
  unitPrice: number;
  stockBags: number;
  reorderLevel: number;
  supplier: string;
}

interface InventoryManagerProps {
  inventory: RiceInventoryItem[];
  loading: boolean;
  onAddVariety: (input: InventoryFormInput) => Promise<void>;
  onEditVariety: (itemId: string, input: InventoryFormInput) => Promise<void>;
  onRestockItem: (item: RiceInventoryItem, bagsToAdd: number, note: string) => Promise<void>;
  onDeleteVariety: (item: RiceInventoryItem) => Promise<void>;
}

const DEFAULT_FORM: InventoryFormInput = {
  sku: '',
  name: '',
  category: 'Parboiled',
  bagWeightKg: 50,
  unitPrice: 85000,
  stockBags: 100,
  reorderLevel: 25,
  supplier: '',
};

export const InventoryManager: React.FC<InventoryManagerProps> = ({
  inventory,
  loading,
  onAddVariety,
  onEditVariety,
  onRestockItem,
  onDeleteVariety,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | RiceCategory>('All');

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RiceInventoryItem | null>(null);
  const [formState, setFormState] = useState<InventoryFormInput>(DEFAULT_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [restockTarget, setRestockTarget] = useState<RiceInventoryItem | null>(null);
  const [bagsToAdd, setBagsToAdd] = useState('50');
  const [restockNote, setRestockNote] = useState('');
  const [restockError, setRestockError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<RiceInventoryItem | null>(null);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inventory.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.supplier.toLowerCase().includes(q)
      );
    });
  }, [inventory, searchQuery, categoryFilter]);

  const openAddModal = () => {
    setEditingItem(null);
    setFormState(DEFAULT_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (item: RiceInventoryItem) => {
    setEditingItem(item);
    setFormState({
      sku: item.sku,
      name: item.name,
      category: item.category,
      bagWeightKg: item.bagWeightKg,
      unitPrice: item.unitPrice,
      stockBags: item.stockBags,
      reorderLevel: item.reorderLevel,
      supplier: item.supplier,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const sku = formState.sku.trim();
    const name = formState.name.trim();
    const supplier = formState.supplier.trim();

    if (
      sku.length < SCHEMA_LIMITS.SKU_MIN ||
      sku.length > SCHEMA_LIMITS.SKU_MAX ||
      !SCHEMA_LIMITS.ID_PATTERN.test(sku)
    ) {
      setFormError('SKU must be 2–32 alphanumeric characters, hyphens, or underscores.');
      return;
    }
    if (name.length < SCHEMA_LIMITS.NAME_MIN || name.length > SCHEMA_LIMITS.NAME_MAX) {
      setFormError('Variety name must be between 2 and 80 characters.');
      return;
    }
    if (supplier.length < SCHEMA_LIMITS.SUPPLIER_MIN || supplier.length > SCHEMA_LIMITS.SUPPLIER_MAX) {
      setFormError('Supplier name is required (max 80 characters).');
      return;
    }
    if (formState.bagWeightKg <= 0 || formState.bagWeightKg > SCHEMA_LIMITS.MAX_BAG_WEIGHT_KG) {
      setFormError('Bag weight must be between 1 and 500 kg.');
      return;
    }
    if (formState.unitPrice <= 0 || formState.unitPrice > SCHEMA_LIMITS.MAX_UNIT_PRICE) {
      setFormError('Unit price must be greater than ₦0.');
      return;
    }
    if (formState.stockBags < 0 || formState.stockBags > SCHEMA_LIMITS.MAX_STOCK_BAGS) {
      setFormError('Stock bags cannot be negative.');
      return;
    }
    if (formState.reorderLevel < 0 || formState.reorderLevel > SCHEMA_LIMITS.MAX_REORDER_LEVEL) {
      setFormError('Reorder level cannot be negative.');
      return;
    }

    setSaving(true);
    try {
      const cleaned: InventoryFormInput = {
        ...formState,
        sku,
        name,
        supplier,
      };
      if (editingItem) {
        await onEditVariety(editingItem.id, cleaned);
      } else {
        await onAddVariety(cleaned);
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save rice variety.');
    } finally {
      setSaving(false);
    }
  };

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    setRestockError(null);

    const qty = Number(bagsToAdd);
    if (!Number.isFinite(qty) || qty <= 0 || qty > SCHEMA_LIMITS.MAX_RESTOCK_BAGS) {
      setRestockError('Enter a valid positive number of bags.');
      return;
    }
    if (restockNote.trim().length > SCHEMA_LIMITS.NOTE_MAX) {
      setRestockError('Note cannot exceed 160 characters.');
      return;
    }

    setSaving(true);
    try {
      await onRestockItem(restockTarget, Math.floor(qty), restockNote.trim());
      setRestockTarget(null);
      setRestockNote('');
      setBagsToAdd('50');
    } catch (err) {
      setRestockError(err instanceof Error ? err.message : 'Restock failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await onDeleteVariety(deleteTarget);
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Rice Inventory</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Manage stocked rice varieties, bag sizes, unit prices, and incoming mill deliveries.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Rice Variety</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search variety, SKU, or supplier..."
            className="pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700 w-full sm:w-72"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['All', ...RICE_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">SKU</th>
                <th className="py-2.5 px-4">Variety</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4 text-right">Bag Size</th>
                <th className="py-2.5 px-4 text-right">Unit Price</th>
                <th className="py-2.5 px-4 text-right">In Stock</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={8} className="py-3 px-4">
                      <div className="h-4 bg-slate-100 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center text-sm text-slate-500">
                    No rice varieties found. Add a new SKU to start tracking stock.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isOut = item.stockBags === 0;
                  const isLow = item.stockBags > 0 && item.stockBags <= item.reorderLevel;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {item.sku}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{item.name}</div>
                        <div className="text-xs text-slate-500">{item.supplier}</div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{item.category}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {item.bagWeightKg} kg
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="font-mono font-semibold tabular-nums text-slate-900">
                          {formatNumber(item.stockBags)} bags
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {formatNumber(item.stockBags * item.bagWeightKg)} kg
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {isOut ? (
                          <span className="text-xs font-medium text-red-700">Out of Stock</span>
                        ) : isLow ? (
                          <span className="text-xs font-medium text-amber-700">
                            Low Stock (≤{item.reorderLevel})
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-emerald-700">In Stock</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setRestockTarget(item);
                              setBagsToAdd('50');
                              setRestockNote('');
                              setRestockError(null);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
                          >
                            <PackagePlus className="w-3.5 h-3.5" />
                            <span>Restock</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                {editingItem ? 'Edit Rice Variety' : 'Add Rice Variety'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="mt-5 space-y-4">
              {formError && (
                <div className="border border-red-200 bg-red-50 rounded-lg px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">SKU Code</label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.SKU_MAX}
                    value={formState.sku}
                    onChange={(e) => setFormState({ ...formState, sku: e.target.value })}
                    placeholder="RICE-GIL-50"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={formState.category}
                    onChange={(e) =>
                      setFormState({ ...formState, category: e.target.value as RiceCategory })
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                  >
                    {RICE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Rice Variety Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.NAME_MAX}
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  placeholder="Gilaso Parboiled Rice"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mill / Supplier
                </label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.SUPPLIER_MAX}
                  value={formState.supplier}
                  onChange={(e) => setFormState({ ...formState, supplier: e.target.value })}
                  placeholder="Rano Rice Mills Kano"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Bag (kg)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={SCHEMA_LIMITS.MAX_BAG_WEIGHT_KG}
                    step="1"
                    value={formState.bagWeightKg}
                    onChange={(e) =>
                      setFormState({ ...formState, bagWeightKg: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Price (₦)
                  </label>
                  <input
                    type="number"
                    required
                    min={0.01}
                    max={SCHEMA_LIMITS.MAX_UNIT_PRICE}
                    step="0.01"
                    value={formState.unitPrice}
                    onChange={(e) =>
                      setFormState({ ...formState, unitPrice: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Stock (bags)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={SCHEMA_LIMITS.MAX_STOCK_BAGS}
                    step="1"
                    value={formState.stockBags}
                    onChange={(e) =>
                      setFormState({ ...formState, stockBags: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Alert At
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={SCHEMA_LIMITS.MAX_REORDER_LEVEL}
                    step="1"
                    value={formState.reorderLevel}
                    onChange={(e) =>
                      setFormState({ ...formState, reorderLevel: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Variety'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Restock {restockTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRestockSubmit} className="mt-4 space-y-4">
              {restockError && (
                <div className="border border-red-200 bg-red-50 rounded-lg px-3 py-2 text-xs text-red-700">
                  {restockError}
                </div>
              )}

              <div className="text-xs text-slate-600">
                Current Stock:{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {formatNumber(restockTarget.stockBags)} bags
                </span>{' '}
                ({restockTarget.bagWeightKg} kg each)
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Incoming Bags to Add
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={SCHEMA_LIMITS.MAX_RESTOCK_BAGS}
                  value={bagsToAdd}
                  onChange={(e) => setBagsToAdd(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Delivery / Batch Note (optional)
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.NOTE_MAX}
                  value={restockNote}
                  onChange={(e) => setRestockNote(e.target.value)}
                  placeholder="Truck #14 from Kano Mill"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setRestockTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
                >
                  {saving ? 'Updating...' : 'Confirm Restock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Delete {deleteTarget.name}?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              This removes <span className="font-mono">{deleteTarget.sku}</span> from active warehouse inventory. Past sales records remain preserved.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60"
              >
                {saving ? 'Deleting...' : 'Delete Variety'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
