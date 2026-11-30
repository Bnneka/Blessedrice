import { Timestamp } from 'firebase/firestore';
import { PaymentMethod } from '../types/domain';

interface SeedSaleSpec {
  id: string;
  daysAgo: number;
  hour: number;
  itemId: string;
  sku: string;
  itemName: string;
  bagWeightKg: number;
  unitPrice: number;
  quantity: number;
  customerName: string;
  paymentMethod: PaymentMethod;
  salespersonId: string;
  salespersonName: string;
}

interface SeedRestockSpec {
  id: string;
  daysAgo: number;
  itemId: string;
  itemName: string;
  bagsAdded: number;
  note: string;
}

const SALES_REPS = [
  { id: 'rep_amina_bello', name: 'Amina Bello' },
  { id: 'rep_chinedu_eze', name: 'Chinedu Eze' },
  { id: 'rep_tunde_adeyemi', name: 'Tunde Adeyemi' },
];

const HISTORICAL_SALES_SPECS: SeedSaleSpec[] = [
  // Month 1 (61 - 89 days ago)
  { id: 'hist_sale_01', daysAgo: 88, hour: 10, itemId: 'rice-gil-50', sku: 'RICE-GIL-50', itemName: 'Gilaso Rice', bagWeightKg: 50, unitPrice: 86000, quantity: 18, customerName: 'Mile 12 Rice Depot', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[0].id, salespersonName: SALES_REPS[0].name },
  { id: 'hist_sale_02', daysAgo: 85, hour: 14, itemId: 'rice-maf-50', sku: 'RICE-MAF-50', itemName: 'Mama Africa Rice', bagWeightKg: 50, unitPrice: 91000, quantity: 22, customerName: 'Wuse Market Stores', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[1].id, salespersonName: SALES_REPS[1].name },
  { id: 'hist_sale_03', daysAgo: 82, hour: 11, itemId: 'rice-ran-50', sku: 'RICE-RAN-50', itemName: 'Rano Rice', bagWeightKg: 50, unitPrice: 84000, quantity: 15, customerName: 'Dawanau Grain Traders', paymentMethod: 'Cash', salespersonId: SALES_REPS[0].id, salespersonName: SALES_REPS[0].name },
  { id: 'hist_sale_04', daysAgo: 79, hour: 15, itemId: 'rice-swm-25', sku: 'RICE-SWM-25', itemName: 'Sweet Mama Rice', bagWeightKg: 25, unitPrice: 46500, quantity: 25, customerName: 'Oke-Arin Provisions', paymentMethod: 'Cash', salespersonId: SALES_REPS[2].id, salespersonName: SALES_REPS[2].name },
  { id: 'hist_sale_05', daysAgo: 76, hour: 9, itemId: 'rice-alw-50', sku: 'RICE-ALW-50', itemName: 'Al Wabel Rice', bagWeightKg: 50, unitPrice: 88500, quantity: 14, customerName: 'Onitsha Main Mart', paymentMethod: 'Credit', salespersonId: SALES_REPS[1].id, salespersonName: SALES_REPS[1].name },
  { id: 'hist_sale_06', daysAgo: 73, hour: 13, itemId: 'rice-mgd-10', sku: 'RICE-MGD-10', itemName: 'Mama Gold Rice', bagWeightKg: 10, unitPrice: 19500, quantity: 30, customerName: 'Bodija Superstores', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[2].id, salespersonName: SALES_REPS[2].name },
  { id: 'hist_sale_07', daysAgo: 70, hour: 16, itemId: 'rice-gil-50', sku: 'RICE-GIL-50', itemName: 'Gilaso Rice', bagWeightKg: 50, unitPrice: 86000, quantity: 20, customerName: 'Iddo Terminal Distributors', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[0].id, salespersonName: SALES_REPS[0].name },
  { id: 'hist_sale_08', daysAgo: 67, hour: 12, itemId: 'rice-maf-50', sku: 'RICE-MAF-50', itemName: 'Mama Africa Rice', bagWeightKg: 50, unitPrice: 91000, quantity: 16, customerName: 'Ogbete Food Mart', paymentMethod: 'Cash', salespersonId: SALES_REPS[1].id, salespersonName: SALES_REPS[1].name },
  { id: 'hist_sale_09', daysAgo: 64, hour: 10, itemId: 'rice-ran-50', sku: 'RICE-RAN-50', itemName: 'Rano Rice', bagWeightKg: 50, unitPrice: 84000, quantity: 24, customerName: 'Kano Central Traders', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[0].id, salespersonName: SALES_REPS[0].name },
  { id: 'hist_sale_10', daysAgo: 62, hour: 15, itemId: 'rice-alw-50', sku: 'RICE-ALW-50', itemName: 'Al Wabel Rice', bagWeightKg: 50, unitPrice: 88500, quantity: 12, customerName: 'Garki Wholesale Hub', paymentMethod: 'Credit', salespersonId: SALES_REPS[2].id, salespersonName: SALES_REPS[2].name },

  // Month 2 (31 - 60 days ago)
  { id: 'hist_sale_11', daysAgo: 59, hour: 10, itemId: 'rice-maf-50', sku: 'RICE-MAF-50', itemName: 'Mama Africa Rice', bagWeightKg: 50, unitPrice: 91000, quantity: 28, customerName: 'Mile 12 Rice Depot', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[0].id, salespersonName: SALES_REPS[0].name },
  { id: 'hist_sale_12', daysAgo: 56, hour: 11, itemId: 'rice-gil-50', sku: 'RICE-GIL-50', itemName: 'Gilaso Rice', bagWeightKg: 50, unitPrice: 86000, quantity: 25, customerName: 'Onitsha Main Mart', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[1].id, salespersonName: SALES_REPS[1].name },
  { id: 'hist_sale_13', daysAgo: 53, hour: 14, itemId: 'rice-swm-25', sku: 'RICE-SWM-25', itemName: 'Sweet Mama Rice', bagWeightKg: 25, unitPrice: 46500, quantity: 32, customerName: 'Oke-Arin Provisions', paymentMethod: 'Cash', salespersonId: SALES_REPS[2].id, salespersonName: SALES_REPS[2].name },
  { id: 'hist_sale_14', daysAgo: 50, hour: 9, itemId: 'rice-alw-50', sku: 'RICE-ALW-50', itemName: 'Al Wabel Rice', bagWeightKg: 50, unitPrice: 88500, quantity: 20, customerName: 'Wuse Market Stores', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[0].id, salespersonName: SALES_REPS[0].name },
  { id: 'hist_sale_15', daysAgo: 47, hour: 16, itemId: 'rice-ran-50', sku: 'RICE-RAN-50', itemName: 'Rano Rice', bagWeightKg: 50, unitPrice: 84000, quantity: 30, customerName: 'Dawanau Grain Traders', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[0].id, salespersonName: SALES_REPS[0].name },
  { id: 'hist_sale_16', daysAgo: 44, hour: 13, itemId: 'rice-mgd-10', sku: 'RICE-MGD-10', itemName: 'Mama Gold Rice', bagWeightKg: 10, unitPrice: 19500, quantity: 40, customerName: 'Bodija Superstores', paymentMethod: 'Cash', salespersonId: SALES_REPS[2].id, salespersonName: SALES_REPS[2].name },
  { id: 'hist_sale_17', daysAgo: 41, hour: 12, itemId: 'rice-maf-50', sku: 'RICE-MAF-50', itemName: 'Mama Africa Rice', bagWeightKg: 50, unitPrice: 91000, quantity: 26, customerName: 'Iddo Terminal Distributors', paymentMethod: 'Credit', salespersonId: SALES_REPS[1].id, salespersonName: SALES_REPS[1].name },
  { id: 'hist_sale_18', daysAgo: 38, hour: 10, itemId: 'rice-gil-50', sku: 'RICE-GIL-50', itemName: 'Gilaso Rice', bagWeightKg: 50, unitPrice: 86000, quantity: 22, customerName: 'Ogbete Food Mart', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[1].id, salespersonName: SALES_REPS[1].name },
  { id: 'hist_sale_19', daysAgo: 35, hour: 15, itemId: 'rice-alw-50', sku: 'RICE-ALW-50', itemName: 'Al Wabel Rice', bagWeightKg: 50, unitPrice: 88500, quantity: 18, customerName: 'Garki Wholesale Hub', paymentMethod: 'Cash', salespersonId: SALES_REPS[2].id, salespersonName: SALES_REPS[2].name },
  { id: 'hist_sale_20', daysAgo: 32, hour: 11, itemId: 'rice-ran-50', sku: 'RICE-RAN-50', itemName: 'Rano Rice', bagWeightKg: 50, unitPrice: 84000, quantity: 28, customerName: 'Kano Central Traders', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[0].id, salespersonName: SALES_REPS[0].name },

  // Month 3 (1 - 30 days ago)
  { id: 'hist_sale_21', daysAgo: 29, hour: 9, itemId: 'rice-maf-50', sku: 'RICE-MAF-50', itemName: 'Mama Africa Rice', bagWeightKg: 50, unitPrice: 91000, quantity: 35, customerName: 'Mile 12 Rice Depot', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[0].id, salespersonName: SALES_REPS[0].name },
  { id: 'hist_sale_22', daysAgo: 26, hour: 14, itemId: 'rice-gil-50', sku: 'RICE-GIL-50', itemName: 'Gilaso Rice', bagWeightKg: 50, unitPrice: 86000, quantity: 30, customerName: 'Iddo Terminal Distributors', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[1].id, salespersonName: SALES_REPS[1].name },
  { id: 'hist_sale_23', daysAgo: 23, hour: 10, itemId: 'rice-alw-50', sku: 'RICE-ALW-50', itemName: 'Al Wabel Rice', bagWeightKg: 50, unitPrice: 88500, quantity: 24, customerName: 'Wuse Market Stores', paymentMethod: 'Credit', salespersonId: SALES_REPS[1].id, salespersonName: SALES_REPS[1].name },
  { id: 'hist_sale_24', daysAgo: 20, hour: 13, itemId: 'rice-swm-25', sku: 'RICE-SWM-25', itemName: 'Sweet Mama Rice', bagWeightKg: 25, unitPrice: 46500, quantity: 38, customerName: 'Oke-Arin Provisions', paymentMethod: 'Cash', salespersonId: SALES_REPS[2].id, salespersonName: SALES_REPS[2].name },
  { id: 'hist_sale_25', daysAgo: 17, hour: 15, itemId: 'rice-ran-50', sku: 'RICE-RAN-50', itemName: 'Rano Rice', bagWeightKg: 50, unitPrice: 84000, quantity: 34, customerName: 'Dawanau Grain Traders', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[0].id, salespersonName: SALES_REPS[0].name },
  { id: 'hist_sale_26', daysAgo: 14, hour: 11, itemId: 'rice-mgd-10', sku: 'RICE-MGD-10', itemName: 'Mama Gold Rice', bagWeightKg: 10, unitPrice: 19500, quantity: 48, customerName: 'Bodija Superstores', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[2].id, salespersonName: SALES_REPS[2].name },
  { id: 'hist_sale_27', daysAgo: 11, hour: 16, itemId: 'rice-maf-50', sku: 'RICE-MAF-50', itemName: 'Mama Africa Rice', bagWeightKg: 50, unitPrice: 91000, quantity: 32, customerName: 'Onitsha Main Mart', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[1].id, salespersonName: SALES_REPS[1].name },
  { id: 'hist_sale_28', daysAgo: 8, hour: 10, itemId: 'rice-gil-50', sku: 'RICE-GIL-50', itemName: 'Gilaso Rice', bagWeightKg: 50, unitPrice: 86000, quantity: 28, customerName: 'Ogbete Food Mart', paymentMethod: 'Cash', salespersonId: SALES_REPS[0].id, salespersonName: SALES_REPS[0].name },
  { id: 'hist_sale_29', daysAgo: 5, hour: 12, itemId: 'rice-alw-50', sku: 'RICE-ALW-50', itemName: 'Al Wabel Rice', bagWeightKg: 50, unitPrice: 88500, quantity: 22, customerName: 'Garki Wholesale Hub', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[2].id, salespersonName: SALES_REPS[2].name },
  { id: 'hist_sale_30', daysAgo: 2, hour: 14, itemId: 'rice-ran-50', sku: 'RICE-RAN-50', itemName: 'Rano Rice', bagWeightKg: 50, unitPrice: 84000, quantity: 26, customerName: 'Kano Central Traders', paymentMethod: 'Bank Transfer', salespersonId: SALES_REPS[0].id, salespersonName: SALES_REPS[0].name },
];

const HISTORICAL_RESTOCK_SPECS: SeedRestockSpec[] = [
  { id: 'hist_rst_01', daysAgo: 84, itemId: 'rice-gil-50', itemName: 'Gilaso Rice', bagsAdded: 200, note: 'Trailer #04 — Gilaso Mill batch' },
  { id: 'hist_rst_02', daysAgo: 71, itemId: 'rice-maf-50', itemName: 'Mama Africa Rice', bagsAdded: 250, note: 'Lagos Port clearance lot A2' },
  { id: 'hist_rst_03', daysAgo: 54, itemId: 'rice-ran-50', itemName: 'Rano Rice', bagsAdded: 180, note: 'Truck #11 from Kano Mill' },
  { id: 'hist_rst_04', daysAgo: 39, itemId: 'rice-alw-50', itemName: 'Al Wabel Rice', bagsAdded: 150, note: 'Al Wabel direct dispatch' },
  { id: 'hist_rst_05', daysAgo: 22, itemId: 'rice-swm-25', itemName: 'Sweet Mama Rice', bagsAdded: 120, note: 'Sweet Mama batch SM-25' },
  { id: 'hist_rst_06', daysAgo: 9, itemId: 'rice-mgd-10', itemName: 'Mama Gold Rice', bagsAdded: 160, note: 'Olam Agri Lagos warehouse' },
];

export function buildHistoricalSamplePayloads(
  adminUid: string,
  adminName: string,
  adminUids: string[]
) {
  const now = new Date();

  const sales = HISTORICAL_SALES_SPECS.map((spec, idx) => {
    const dt = new Date(now);
    dt.setDate(dt.getDate() - spec.daysAgo);
    dt.setHours(spec.hour, (idx * 13) % 60, 0, 0);

    const ymd = dt.toISOString().slice(2, 10).replace(/-/g, '');
    const receiptNumber = `RCP-${ymd}-${String(1100 + idx)}`;

    return {
      id: spec.id,
      data: {
        receiptNumber,
        itemId: spec.itemId,
        sku: spec.sku,
        itemName: spec.itemName,
        bagWeightKg: spec.bagWeightKg,
        quantity: spec.quantity,
        unitPrice: spec.unitPrice,
        totalAmount: Number((spec.quantity * spec.unitPrice).toFixed(2)),
        customerName: spec.customerName,
        paymentMethod: spec.paymentMethod,
        salespersonId: spec.salespersonId,
        salespersonName: spec.salespersonName,
        adminUids,
        status: 'completed' as const,
        soldAt: Timestamp.fromDate(dt),
        entryType: 'historical' as const,
      },
    };
  });

  const restocks = HISTORICAL_RESTOCK_SPECS.map((spec) => {
    const dt = new Date(now);
    dt.setDate(dt.getDate() - spec.daysAgo);
    dt.setHours(8, 30, 0, 0);

    return {
      id: spec.id,
      data: {
        itemId: spec.itemId,
        itemName: spec.itemName,
        bagsAdded: spec.bagsAdded,
        note: spec.note,
        recordedBy: adminUid,
        recordedByName: adminName,
        adminUids,
        restockedAt: Timestamp.fromDate(dt),
      },
    };
  });

  return { sales, restocks };
}
