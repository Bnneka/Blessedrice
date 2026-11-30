import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  sanitizeId,
  sha256Hex,
} from './lib/firebase';
import { buildHistoricalSamplePayloads } from './lib/sampleData';
import {
  AccessRequest,
  BOOTSTRAPPED_ADMIN_EMAIL,
  RestockLog,
  RiceInventoryItem,
  SaleRecord,
  StaffMember,
  TeamInvite,
  UserRole,
  WarehouseIndex,
  getSaleDate,
} from './types/domain';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { AdminOverview } from './components/AdminOverview';
import { InventoryFormInput, InventoryManager } from './components/InventoryManager';
import { TeamAccessManager } from './components/TeamAccessManager';
import { NewSaleInput, SalespersonWorkspace } from './components/SalespersonWorkspace';

type AdminTab = 'overview' | 'inventory' | 'team';
type SalesTab = 'pos' | 'my-sales';

const LEGACY_SAMPLE_IDS = [
  'rice-jas-50',
  'rice-bas-25',
  'rice-par-50',
  'rice-wht-50',
  'rice-brn-10',
  'rice-brk-25',
];

const INITIAL_RICE_STOCK: Array<Omit<RiceInventoryItem, 'id' | 'updatedBy' | 'createdAt' | 'updatedAt'>> = [
  {
    sku: 'RICE-GIL-50',
    name: 'Gilaso Rice',
    category: 'Parboiled',
    bagWeightKg: 50,
    unitPrice: 86000,
    stockBags: 140,
    reorderLevel: 30,
    supplier: 'Gilaso Agro Commodities',
  },
  {
    sku: 'RICE-ALW-50',
    name: 'Al Wabel Rice',
    category: 'Parboiled',
    bagWeightKg: 50,
    unitPrice: 88500,
    stockBags: 95,
    reorderLevel: 25,
    supplier: 'Al Wabel Mills Nigeria',
  },
  {
    sku: 'RICE-MAF-50',
    name: 'Mama Africa Rice',
    category: 'Parboiled',
    bagWeightKg: 50,
    unitPrice: 91000,
    stockBags: 210,
    reorderLevel: 40,
    supplier: 'Mama Africa Foods Ltd.',
  },
  {
    sku: 'RICE-SWM-25',
    name: 'Sweet Mama Rice',
    category: 'White Rice',
    bagWeightKg: 25,
    unitPrice: 46500,
    stockBags: 18,
    reorderLevel: 30,
    supplier: 'Sweet Mama Milling',
  },
  {
    sku: 'RICE-RAN-50',
    name: 'Rano Rice',
    category: 'Parboiled',
    bagWeightKg: 50,
    unitPrice: 84000,
    stockBags: 120,
    reorderLevel: 25,
    supplier: 'Rano Rice Mills Kano',
  },
  {
    sku: 'RICE-MGD-10',
    name: 'Mama Gold Rice',
    category: 'Parboiled',
    bagWeightKg: 10,
    unitPrice: 19500,
    stockBags: 75,
    reorderLevel: 20,
    supplier: 'Olam Agri Nigeria',
  },
];

function WorkspaceApp() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [staffProfile, setStaffProfile] = useState<StaffMember | null>(null);
  const [uninvitedUser, setUninvitedUser] = useState<{
    uid: string;
    displayName: string;
    email: string;
  } | null>(null);
  const [myAccessRequest, setMyAccessRequest] = useState<AccessRequest | null>(null);

  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const [salesTab, setSalesTab] = useState<SalesTab>('pos');
  const [adminPreviewAsSalesperson, setAdminPreviewAsSalesperson] = useState(false);

  const [warehouseIndex, setWarehouseIndex] = useState<WarehouseIndex | null>(null);
  const [inventoryMap, setInventoryMap] = useState<Record<string, RiceInventoryItem>>({});
  const [inventoryLoading, setInventoryLoading] = useState(true);

  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [salesLoading, setSalesLoading] = useState(true);
  const [restockLogs, setRestockLogs] = useState<RestockLog[]>([]);

  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [staffEmails, setStaffEmails] = useState<Record<string, string>>({});
  const [invites, setInvites] = useState<TeamInvite[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);

  const isBootstrappedOwner = useMemo(() => {
    return (
      Boolean(firebaseUser?.emailVerified) &&
      firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
    );
  }, [firebaseUser]);

  const inventoryList = useMemo(() => {
    if (!warehouseIndex) return [];
    return warehouseIndex.itemIds
      .map((id) => inventoryMap[id])
      .filter((item): item is RiceInventoryItem => Boolean(item));
  }, [warehouseIndex, inventoryMap]);

  const seedHistoricalDataBatch = useCallback(
    async (uid: string, displayName: string, adminUids: string[]) => {
      const { sales: histSales, restocks: histRestocks } = buildHistoricalSamplePayloads(
        uid,
        displayName,
        adminUids
      );

      const batch = writeBatch(db);
      for (const s of histSales) {
        batch.set(doc(db, 'sales', s.id), {
          ...s.data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const r of histRestocks) {
        batch.set(doc(db, 'restock_logs', r.id), {
          ...r.data,
          createdAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'sales');
      }
    },
    []
  );

  const seedInitialWarehouse = useCallback(
    async (uid: string, displayName: string) => {
      const indexRef = doc(db, 'warehouse', 'index');
      let existingIndex;
      try {
        existingIndex = await getDoc(indexRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, 'warehouse/index');
      }

      const batch = writeBatch(db);
      let adminUids = [uid];

      if (existingIndex.exists()) {
        const data = existingIndex.data() as WarehouseIndex;
        const existingIds = data.itemIds || [];
        adminUids = data.adminUids?.length ? data.adminUids : [uid];
        const hasLegacySamples = existingIds.some((id) => LEGACY_SAMPLE_IDS.includes(id));
        const alreadyHasNigerianCatalog = existingIds.includes('rice-gil-50');

        if (hasLegacySamples && !alreadyHasNigerianCatalog) {
          for (const legacyId of LEGACY_SAMPLE_IDS) {
            if (existingIds.includes(legacyId)) {
              batch.delete(doc(db, 'inventory', legacyId));
            }
          }

          const customIds = existingIds.filter((id) => !LEGACY_SAMPLE_IDS.includes(id));
          const newIds: string[] = [];

          for (const item of INITIAL_RICE_STOCK) {
            const id = sanitizeId(item.sku.toLowerCase());
            newIds.push(id);
            batch.set(doc(db, 'inventory', id), {
              ...item,
              updatedBy: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          batch.update(indexRef, {
            itemIds: [...newIds, ...customIds].slice(0, 100),
            adminUids,
            updatedAt: serverTimestamp(),
          });

          try {
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, 'warehouse/index');
          }
        }
      } else {
        const itemIds: string[] = [];

        for (const item of INITIAL_RICE_STOCK) {
          const id = sanitizeId(item.sku.toLowerCase());
          itemIds.push(id);
          batch.set(doc(db, 'inventory', id), {
            ...item,
            updatedBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        batch.set(indexRef, {
          itemIds,
          adminUids,
          updatedAt: serverTimestamp(),
        });

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'warehouse/index');
        }
      }

      // Auto-seed 3 months of historical Nigerian rice sales if none exist yet
      try {
        const sampleCheck = await getDoc(doc(db, 'sales', 'hist_sale_01'));
        if (!sampleCheck.exists()) {
          const existingSalesSnap = await getDocs(query(collection(db, 'sales'), limit(5)));
          const hasAnyHistorical = existingSalesSnap.docs.some(
            (d) => (d.data() as SaleRecord).entryType === 'historical'
          );
          if (!hasAnyHistorical) {
            await seedHistoricalDataBatch(uid, displayName, adminUids);
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, 'sales/hist_sale_01');
      }
    },
    [seedHistoricalDataBatch]
  );

  // Resolve authentication and staff role
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      setStaffProfile(null);
      setUninvitedUser(null);
      setMyAccessRequest(null);

      if (!user) {
        setAuthReady(true);
        return;
      }

      if (!user.email || !user.emailVerified) {
        setAuthError('Please sign in with a verified Google account.');
        setAuthReady(true);
        return;
      }

      const emailLower = user.email.toLowerCase();
      const displayName = (user.displayName || emailLower.split('@')[0] || 'Team Member').slice(0, 80);

      try {
        const staffRef = doc(db, 'staff', user.uid);
        let staffSnap;
        try {
          staffSnap = await getDoc(staffRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `staff/${user.uid}`);
        }

        if (staffSnap.exists()) {
          const data = staffSnap.data() as Omit<StaffMember, 'id'>;
          if (!data.active) {
            setAuthError('Your account access has been suspended by an administrator.');
            setAuthReady(true);
            return;
          }
          if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL && data.role !== 'admin') {
            await updateDoc(staffRef, { role: 'admin', updatedAt: serverTimestamp() });
            setStaffProfile({ id: staffSnap.id, ...data, role: 'admin' });
          } else {
            setStaffProfile({ id: staffSnap.id, ...data });
          }

          if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL) {
            await seedInitialWarehouse(user.uid, displayName);
          }
          setAuthReady(true);
          return;
        }

        // First-time sign-in: check if Bootstrapped Admin
        if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL) {
          const batch = writeBatch(db);
          batch.set(doc(db, 'admins', user.uid), {
            uid: user.uid,
            grantedBy: user.uid,
            createdAt: serverTimestamp(),
          });
          batch.set(staffRef, {
            uid: user.uid,
            displayName,
            role: 'admin',
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'staff_private', user.uid), {
            uid: user.uid,
            email: emailLower,
            createdAt: serverTimestamp(),
          });
          await batch.commit();

          const createdSnap = await getDoc(staffRef);
          if (createdSnap.exists()) {
            setStaffProfile({
              id: createdSnap.id,
              ...(createdSnap.data() as Omit<StaffMember, 'id'>),
            });
          }
          await seedInitialWarehouse(user.uid, displayName);
          setAuthReady(true);
          return;
        }

        // Check if invited by email hash
        const inviteId = await sha256Hex(emailLower);
        let inviteSnap;
        try {
          inviteSnap = await getDoc(doc(db, 'invites', inviteId));
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `invites/${inviteId}`);
        }

        if (inviteSnap.exists()) {
          const inviteData = inviteSnap.data() as Omit<TeamInvite, 'id'>;
          const batch = writeBatch(db);
          batch.set(staffRef, {
            uid: user.uid,
            displayName: inviteData.displayName || displayName,
            role: inviteData.role,
            active: true,
            inviteId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'staff_private', user.uid), {
            uid: user.uid,
            email: emailLower,
            createdAt: serverTimestamp(),
          });
          await batch.commit();

          const createdSnap = await getDoc(staffRef);
          if (createdSnap.exists()) {
            setStaffProfile({
              id: createdSnap.id,
              ...(createdSnap.data() as Omit<StaffMember, 'id'>),
            });
          }
          setAuthReady(true);
          return;
        }

        // Uninvited user: check if they already sent an access request
        let reqSnap;
        try {
          reqSnap = await getDoc(doc(db, 'access_requests', user.uid));
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `access_requests/${user.uid}`);
        }
        if (reqSnap.exists()) {
          setMyAccessRequest({
            id: reqSnap.id,
            ...(reqSnap.data() as Omit<AccessRequest, 'id'>),
          });
        }
        setUninvitedUser({ uid: user.uid, displayName, email: emailLower });
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Authentication error.');
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, [seedInitialWarehouse]);

  // Listen to warehouse/index when active staff is authenticated
  useEffect(() => {
    if (!authReady || !staffProfile || !staffProfile.active) return;

    setInventoryLoading(true);
    const unsubIndex = onSnapshot(
      doc(db, 'warehouse', 'index'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as WarehouseIndex;
          setWarehouseIndex(data);
        } else {
          setWarehouseIndex({ itemIds: [], adminUids: [], updatedAt: null });
          setInventoryLoading(false);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'warehouse/index');
      }
    );

    return () => unsubIndex();
  }, [authReady, staffProfile]);

  // Listen to individual inventory items in warehouseIndex.itemIds
  useEffect(() => {
    if (!authReady || !staffProfile || !staffProfile.active || !warehouseIndex) return;

    const itemIds = warehouseIndex.itemIds;
    if (itemIds.length === 0) {
      setInventoryMap({});
      setInventoryLoading(false);
      return;
    }

    const unsubs = itemIds.map((itemId) =>
      onSnapshot(
        doc(db, 'inventory', itemId),
        (snap) => {
          setInventoryMap((prev) => {
            const next = { ...prev };
            if (snap.exists()) {
              next[itemId] = {
                id: snap.id,
                ...(snap.data() as Omit<RiceInventoryItem, 'id'>),
              };
            } else {
              delete next[itemId];
            }
            return next;
          });
          setInventoryLoading(false);
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `inventory/${itemId}`);
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, staffProfile, warehouseIndex]);

  // Listen to sales & admin collections
  useEffect(() => {
    if (!authReady || !staffProfile || !staffProfile.active) return;

    setSalesLoading(true);
    const salesQuery =
      staffProfile.role === 'admin'
        ? query(collection(db, 'sales'), orderBy('createdAt', 'desc'), limit(500))
        : query(
            collection(db, 'sales'),
            where('salespersonId', '==', staffProfile.uid),
            limit(500)
          );

    const unsubSales = onSnapshot(
      salesQuery,
      (snap) => {
        const list: SaleRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SaleRecord, 'id'>),
        }));
        list.sort((a, b) => getSaleDate(b).getTime() - getSaleDate(a).getTime());
        setSales(list);
        setSalesLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'sales');
      }
    );

    const extraUnsubs: Array<() => void> = [];

    if (staffProfile.role === 'admin') {
      const restockQuery = query(
        collection(db, 'restock_logs'),
        orderBy('createdAt', 'desc'),
        limit(100)
      );
      extraUnsubs.push(
        onSnapshot(
          restockQuery,
          (snap) => {
            const logs = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<RestockLog, 'id'>),
            }));
            logs.sort((a, b) => {
              const ta = (a.restockedAt || a.createdAt)?.toMillis() ?? Date.now();
              const tb = (b.restockedAt || b.createdAt)?.toMillis() ?? Date.now();
              return tb - ta;
            });
            setRestockLogs(logs);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'restock_logs')
        )
      );

      if (isBootstrappedOwner) {
        extraUnsubs.push(
          onSnapshot(
            collection(db, 'staff'),
            (snap) => {
              setStaffList(
                snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<StaffMember, 'id'>),
                }))
              );
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'staff')
          )
        );
        extraUnsubs.push(
          onSnapshot(
            collection(db, 'staff_private'),
            (snap) => {
              const map: Record<string, string> = {};
              snap.docs.forEach((d) => {
                const data = d.data() as { uid: string; email: string };
                map[data.uid] = data.email;
              });
              setStaffEmails(map);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'staff_private')
          )
        );
        extraUnsubs.push(
          onSnapshot(
            collection(db, 'invites'),
            (snap) => {
              setInvites(
                snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<TeamInvite, 'id'>),
                }))
              );
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'invites')
          )
        );
        extraUnsubs.push(
          onSnapshot(
            collection(db, 'access_requests'),
            (snap) => {
              setAccessRequests(
                snap.docs.map((d) => ({
                  id: d.id,
                  ...(d.data() as Omit<AccessRequest, 'id'>),
                }))
              );
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'access_requests')
          )
        );
      }
    }

    return () => {
      unsubSales();
      extraUnsubs.forEach((u) => u());
    };
  }, [authReady, staffProfile, isBootstrappedOwner]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleSignOut = async () => {
    setAdminPreviewAsSalesperson(false);
    await signOut(auth);
  };

  const handleSubmitAccessRequest = async () => {
    if (!uninvitedUser) return;
    const reqRef = doc(db, 'access_requests', uninvitedUser.uid);
    const payload = {
      uid: uninvitedUser.uid,
      displayName: uninvitedUser.displayName,
      email: uninvitedUser.email,
      status: 'pending' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(reqRef, payload);
      const snap = await getDoc(reqRef);
      if (snap.exists()) {
        setMyAccessRequest({
          id: snap.id,
          ...(snap.data() as Omit<AccessRequest, 'id'>),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `access_requests/${uninvitedUser.uid}`);
    }
  };

  // Admin: Add rice variety
  const handleAddVariety = async (input: InventoryFormInput) => {
    if (!staffProfile) return;
    const itemId = sanitizeId(`${input.sku.toLowerCase()}_${Date.now().toString(36)}`);
    const currentIds = warehouseIndex?.itemIds || [];
    const currentAdmins = warehouseIndex?.adminUids?.length
      ? warehouseIndex.adminUids
      : [staffProfile.uid];

    try {
      await runTransaction(db, async (tx) => {
        const indexRef = doc(db, 'warehouse', 'index');
        const indexSnap = await tx.get(indexRef);
        const nextIds = indexSnap.exists()
          ? [...((indexSnap.data() as WarehouseIndex).itemIds || []), itemId]
          : [...currentIds, itemId];
        const nextAdmins = indexSnap.exists()
          ? (indexSnap.data() as WarehouseIndex).adminUids || currentAdmins
          : currentAdmins;

        tx.set(doc(db, 'inventory', itemId), {
          ...input,
          updatedBy: staffProfile.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(indexRef, {
          itemIds: nextIds.slice(0, 100),
          adminUids: nextAdmins.slice(0, 20),
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `inventory/${itemId}`);
    }
  };

  // Admin: Edit rice variety
  const handleEditVariety = async (itemId: string, input: InventoryFormInput) => {
    if (!staffProfile) return;
    try {
      await updateDoc(doc(db, 'inventory', itemId), {
        sku: input.sku,
        name: input.name,
        category: input.category,
        bagWeightKg: input.bagWeightKg,
        unitPrice: input.unitPrice,
        stockBags: input.stockBags,
        reorderLevel: input.reorderLevel,
        supplier: input.supplier,
        updatedBy: staffProfile.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `inventory/${itemId}`);
    }
  };

  // Admin: Restock rice variety
  const handleRestockItem = async (
    item: RiceInventoryItem,
    bagsToAdd: number,
    note: string
  ) => {
    if (!staffProfile) return;
    const logId = `rst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const adminUids = warehouseIndex?.adminUids?.length
      ? warehouseIndex.adminUids
      : [staffProfile.uid];

    try {
      await runTransaction(db, async (tx) => {
        const invRef = doc(db, 'inventory', item.id);
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists()) {
          throw new Error('Rice variety no longer exists.');
        }
        const currentStock = (invSnap.data() as RiceInventoryItem).stockBags;
        tx.update(invRef, {
          stockBags: currentStock + bagsToAdd,
          updatedBy: staffProfile.uid,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'restock_logs', logId), {
          itemId: item.id,
          itemName: item.name,
          bagsAdded: bagsToAdd,
          note: note || '',
          recordedBy: staffProfile.uid,
          recordedByName: staffProfile.displayName,
          adminUids,
          createdAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `restock_logs/${logId}`);
    }
  };

  // Admin: Delete rice variety
  const handleDeleteVariety = async (item: RiceInventoryItem) => {
    if (!staffProfile) return;
    try {
      await runTransaction(db, async (tx) => {
        const indexRef = doc(db, 'warehouse', 'index');
        const indexSnap = await tx.get(indexRef);
        if (indexSnap.exists()) {
          const data = indexSnap.data() as WarehouseIndex;
          tx.update(indexRef, {
            itemIds: data.itemIds.filter((id) => id !== item.id),
            adminUids: data.adminUids,
            updatedAt: serverTimestamp(),
          });
        }
        tx.delete(doc(db, 'inventory', item.id));
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `inventory/${item.id}`);
    }
  };

  // Both Roles: Complete Sale atomically (supports single or multi-variety rice orders)
  const handleCompleteSale = async (input: NewSaleInput): Promise<SaleRecord[]> => {
    if (!staffProfile) throw new Error('Not authenticated.');

    // Consolidate any duplicate item IDs cleanly
    const consolidatedMap = new Map<string, { item: RiceInventoryItem; quantity: number }>();
    for (const line of input.items) {
      if (!line.item?.id || line.quantity <= 0) continue;
      const existingLine = consolidatedMap.get(line.item.id);
      if (existingLine) {
        existingLine.quantity += line.quantity;
      } else {
        consolidatedMap.set(line.item.id, { item: line.item, quantity: line.quantity });
      }
    }
    const lines = Array.from(consolidatedMap.values());
    if (lines.length === 0) {
      throw new Error('Select at least one in-stock rice variety.');
    }

    const baseTs = Date.now();
    const receiptNumber = `RCP-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(
      1000 + Math.random() * 9000
    )}`;
    const adminUids = warehouseIndex?.adminUids?.length
      ? warehouseIndex.adminUids
      : [staffProfile.uid];

    try {
      const createdRecords = await runTransaction(db, async (tx) => {
        // Firestore transactions require all reads before any writes
        const invRefs = lines.map((line) => doc(db, 'inventory', line.item.id));
        const invSnaps = await Promise.all(invRefs.map((ref) => tx.get(ref)));

        const validatedLines: Array<{
          invRef: ReturnType<typeof doc>;
          liveItem: RiceInventoryItem;
          itemId: string;
          quantity: number;
          saleId: string;
          totalAmount: number;
        }> = [];

        for (let idx = 0; idx < lines.length; idx++) {
          const line = lines[idx];
          const invSnap = invSnaps[idx];
          if (!invSnap.exists()) {
            throw new Error(`"${line.item.name}" is no longer available in inventory.`);
          }
          const liveItem = invSnap.data() as RiceInventoryItem;
          if (liveItem.stockBags < line.quantity) {
            throw new Error(
              `Only ${liveItem.stockBags} bags remaining for ${liveItem.name}.`
            );
          }

          const saleId = `sale_${baseTs}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
          const totalAmount = Number((line.quantity * liveItem.unitPrice).toFixed(2));
          validatedLines.push({
            invRef: invRefs[idx],
            liveItem,
            itemId: line.item.id,
            quantity: line.quantity,
            saleId,
            totalAmount,
          });
        }

        const results: SaleRecord[] = [];
        for (const entry of validatedLines) {
          tx.update(entry.invRef, {
            stockBags: entry.liveItem.stockBags - entry.quantity,
            updatedBy: staffProfile.uid,
            updatedAt: serverTimestamp(),
          });

          tx.set(doc(db, 'sales', entry.saleId), {
            receiptNumber,
            itemId: entry.itemId,
            sku: entry.liveItem.sku,
            itemName: entry.liveItem.name,
            bagWeightKg: entry.liveItem.bagWeightKg,
            quantity: entry.quantity,
            unitPrice: entry.liveItem.unitPrice,
            totalAmount: entry.totalAmount,
            customerName: input.customerName,
            paymentMethod: input.paymentMethod,
            salespersonId: staffProfile.uid,
            salespersonName: staffProfile.displayName,
            adminUids,
            status: 'completed',
            soldAt: serverTimestamp(),
            entryType: 'live',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          results.push({
            id: entry.saleId,
            receiptNumber,
            itemId: entry.itemId,
            sku: entry.liveItem.sku,
            itemName: entry.liveItem.name,
            bagWeightKg: entry.liveItem.bagWeightKg,
            quantity: entry.quantity,
            unitPrice: entry.liveItem.unitPrice,
            totalAmount: entry.totalAmount,
            customerName: input.customerName,
            paymentMethod: input.paymentMethod,
            salespersonId: staffProfile.uid,
            salespersonName: staffProfile.displayName,
            adminUids,
            status: 'completed',
            soldAt: null,
            entryType: 'live',
            createdAt: null,
            updatedAt: null,
          });
        }

        return results;
      });

      return createdRecords;
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('bags remaining') ||
          err.message.includes('no longer available') ||
          err.message.includes('Select at least one'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, `sales/${receiptNumber}`);
    }
  };

  // Admin: Void sale & restore stock atomically
  const handleVoidSale = async (sale: SaleRecord) => {
    if (!staffProfile || staffProfile.role !== 'admin') return;
    try {
      await runTransaction(db, async (tx) => {
        const saleRef = doc(db, 'sales', sale.id);
        const invRef = doc(db, 'inventory', sale.itemId);
        const [saleSnap, invSnap] = await Promise.all([tx.get(saleRef), tx.get(invRef)]);

        if (!saleSnap.exists()) throw new Error('Sale record not found.');
        if ((saleSnap.data() as SaleRecord).status !== 'completed') {
          throw new Error('Sale is already voided.');
        }
        if (!invSnap.exists()) {
          throw new Error('Original inventory item no longer exists.');
        }
        const currentStock = (invSnap.data() as RiceInventoryItem).stockBags;

        tx.update(invRef, {
          stockBags: currentStock + sale.quantity,
          updatedBy: staffProfile.uid,
          updatedAt: serverTimestamp(),
        });
        tx.update(saleRef, {
          status: 'voided',
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `sales/${sale.id}`);
    }
  };

  const handleDeleteHistoricalSale = async (sale: SaleRecord) => {
    if (!staffProfile || staffProfile.role !== 'admin') return;
    try {
      await deleteDoc(doc(db, 'sales', sale.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `sales/${sale.id}`);
    }
  };

  const handleManualSeedSampleData = async () => {
    if (!staffProfile || staffProfile.role !== 'admin') return;
    const adminUids = warehouseIndex?.adminUids?.length
      ? warehouseIndex.adminUids
      : [staffProfile.uid];

    // Ensure all 6 Nigerian rice SKUs exist before writing sales referencing them
    const missingItems = INITIAL_RICE_STOCK.filter(
      (item) => !inventoryMap[sanitizeId(item.sku.toLowerCase())]
    );
    if (missingItems.length > 0) {
      const invBatch = writeBatch(db);
      const nextIds = [...(warehouseIndex?.itemIds || [])];
      for (const item of missingItems) {
        const id = sanitizeId(item.sku.toLowerCase());
        if (!nextIds.includes(id)) nextIds.push(id);
        invBatch.set(doc(db, 'inventory', id), {
          ...item,
          updatedBy: staffProfile.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      invBatch.set(doc(db, 'warehouse', 'index'), {
        itemIds: nextIds.slice(0, 100),
        adminUids,
        updatedAt: serverTimestamp(),
      });
      await invBatch.commit();
    }

    await seedHistoricalDataBatch(staffProfile.uid, staffProfile.displayName, adminUids);
  };

  // Admin: Team access handlers
  const handleInviteMember = async (email: string, displayName: string, role: UserRole) => {
    if (!staffProfile) return;
    const inviteId = await sha256Hex(email);
    try {
      await setDoc(doc(db, 'invites', inviteId), {
        email,
        displayName,
        role,
        invitedBy: staffProfile.uid,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `invites/${inviteId}`);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    try {
      await deleteDoc(doc(db, 'invites', inviteId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `invites/${inviteId}`);
    }
  };

  const handleUpdateStaffRole = async (member: StaffMember, newRole: UserRole) => {
    if (!staffProfile) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'staff', member.uid), {
        role: newRole,
        updatedAt: serverTimestamp(),
      });
      if (newRole === 'admin') {
        batch.set(doc(db, 'admins', member.uid), {
          uid: member.uid,
          grantedBy: staffProfile.uid,
          createdAt: serverTimestamp(),
        });
        if (warehouseIndex && !warehouseIndex.adminUids.includes(member.uid)) {
          batch.update(doc(db, 'warehouse', 'index'), {
            itemIds: warehouseIndex.itemIds,
            adminUids: [...warehouseIndex.adminUids, member.uid].slice(0, 20),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        batch.delete(doc(db, 'admins', member.uid));
        if (warehouseIndex && warehouseIndex.adminUids.includes(member.uid)) {
          batch.update(doc(db, 'warehouse', 'index'), {
            itemIds: warehouseIndex.itemIds,
            adminUids: warehouseIndex.adminUids.filter((id) => id !== member.uid),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `staff/${member.uid}`);
    }
  };

  const handleToggleStaffActive = async (member: StaffMember) => {
    try {
      await updateDoc(doc(db, 'staff', member.uid), {
        active: !member.active,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `staff/${member.uid}`);
    }
  };

  const handleApproveRequest = async (req: AccessRequest, role: UserRole) => {
    if (!staffProfile) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'access_requests', req.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'staff', req.uid), {
        uid: req.uid,
        displayName: req.displayName,
        role,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'staff_private', req.uid), {
        uid: req.uid,
        email: req.email,
        createdAt: serverTimestamp(),
      });
      if (role === 'admin') {
        batch.set(doc(db, 'admins', req.uid), {
          uid: req.uid,
          grantedBy: staffProfile.uid,
          createdAt: serverTimestamp(),
        });
        if (warehouseIndex && !warehouseIndex.adminUids.includes(req.uid)) {
          batch.update(doc(db, 'warehouse', 'index'), {
            itemIds: warehouseIndex.itemIds,
            adminUids: [...warehouseIndex.adminUids, req.uid].slice(0, 20),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `access_requests/${req.id}`);
    }
  };

  const handleDeclineRequest = async (req: AccessRequest) => {
    try {
      await updateDoc(doc(db, 'access_requests', req.id), {
        status: 'declined',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `access_requests/${req.id}`);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">Loading HarvestLedger...</div>
      </div>
    );
  }

  if (!firebaseUser || !staffProfile || !staffProfile.active) {
    return (
      <LoginView
        onSignIn={handleSignIn}
        authError={authError}
        uninvitedUser={uninvitedUser}
        existingRequest={myAccessRequest}
        onSubmitAccessRequest={handleSubmitAccessRequest}
        onSignOut={handleSignOut}
      />
    );
  }

  const effectiveRole: UserRole =
    staffProfile.role === 'admin' && !adminPreviewAsSalesperson ? 'admin' : 'salesperson';

  const mySalesOnly = sales.filter((s) => s.salespersonId === staffProfile.uid);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="w-full bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            HarvestLedger
          </span>

          <nav className="flex items-center gap-6 text-sm font-medium">
            {effectiveRole === 'admin' ? (
              <>
                <button
                  type="button"
                  onClick={() => setAdminTab('overview')}
                  className={`whitespace-nowrap shrink-0 transition-colors ${
                    adminTab === 'overview'
                      ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-emerald-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Overview
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('inventory')}
                  className={`whitespace-nowrap shrink-0 transition-colors ${
                    adminTab === 'inventory'
                      ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-emerald-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Inventory
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('team')}
                  className={`whitespace-nowrap shrink-0 transition-colors ${
                    adminTab === 'team'
                      ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-emerald-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Team Access
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setSalesTab('pos')}
                  className={`whitespace-nowrap shrink-0 transition-colors ${
                    salesTab === 'pos'
                      ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-emerald-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Record Sale
                </button>
                <button
                  type="button"
                  onClick={() => setSalesTab('my-sales')}
                  className={`whitespace-nowrap shrink-0 transition-colors ${
                    salesTab === 'my-sales'
                      ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-emerald-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  My Sales
                </button>
              </>
            )}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleSignOut}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Sub-header Toolbar */}
      <div className="w-full bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="font-medium text-slate-900">{staffProfile.displayName}</span>
            <span aria-hidden="true">·</span>
            <span>
              {effectiveRole === 'admin' ? 'Admin Access' : 'Salesperson Access'}
            </span>
          </div>

          {staffProfile.role === 'admin' && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setAdminPreviewAsSalesperson(false)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  !adminPreviewAsSalesperson
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Admin Console
              </button>
              <button
                type="button"
                onClick={() => setAdminPreviewAsSalesperson(true)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  adminPreviewAsSalesperson
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Salesperson View
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
        {effectiveRole === 'admin' ? (
          adminTab === 'overview' ? (
            <AdminOverview
              inventory={inventoryList}
              sales={sales}
              restockLogs={restockLogs}
              loading={inventoryLoading || salesLoading}
              onVoidSale={handleVoidSale}
              onDeleteHistoricalSale={handleDeleteHistoricalSale}
              onSeedSampleData={handleManualSeedSampleData}
              onNavigateInventory={() => setAdminTab('inventory')}
            />
          ) : adminTab === 'inventory' ? (
            <InventoryManager
              inventory={inventoryList}
              loading={inventoryLoading}
              onAddVariety={handleAddVariety}
              onEditVariety={handleEditVariety}
              onRestockItem={handleRestockItem}
              onDeleteVariety={handleDeleteVariety}
            />
          ) : (
            <TeamAccessManager
              currentUserUid={staffProfile.uid}
              staff={staffList}
              staffEmails={staffEmails}
              invites={invites}
              accessRequests={accessRequests}
              onInviteMember={handleInviteMember}
              onRevokeInvite={handleRevokeInvite}
              onUpdateStaffRole={handleUpdateStaffRole}
              onToggleStaffActive={handleToggleStaffActive}
              onApproveRequest={handleApproveRequest}
              onDeclineRequest={handleDeclineRequest}
            />
          )
        ) : (
          <SalespersonWorkspace
            activeTab={salesTab}
            inventory={inventoryList}
            mySales={mySalesOnly}
            loading={inventoryLoading || salesLoading}
            onCompleteSale={handleCompleteSale}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
