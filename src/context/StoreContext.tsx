import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import { buildStarterWorkspace } from '../lib/seedData';
import { buildScheduleEmailPayload, calculateAttendanceMetrics, calculateCashRegister, formatCurrency, getDateISO } from '../lib/operations';
import type {
  AttendanceRecord,
  CaptureSource,
  CashRegister,
  CashTransaction,
  ClosingReport,
  EmailLog,
  Employee,
  PayrollCutoff,
  PurchaseItem,
  PurchaseStatus,
  Shift,
  ShiftTask,
  TaskStatus,
  UserRole,
  WorkspaceData,
} from '../types/shop';

const DEMO_STORAGE_KEY = 'shiftledger_demo_workspace_v2';

type SessionMode = 'signed_out' | 'demo' | 'firebase';

interface StoreContextValue {
  mode: SessionMode;
  authReady: boolean;
  firebaseUser: User | null;
  data: WorkspaceData;
  currentUser: Employee | null;
  isAdmin: boolean;
  isMainAdmin: boolean;
  loadingCloud: boolean;
  cloudEmpty: boolean;
  toast: string | null;
  showToast: (msg: string) => void;
  // Auth
  signInWithGoogle: () => Promise<void>;
  enterDemoMode: (employeeId?: string) => void;
  switchDemoUser: (employeeId: string) => void;
  logout: () => Promise<void>;
  seedCloudStarterData: () => Promise<void>;
  // Schedule & Email
  saveShift: (shift: Omit<Shift, 'id'> & { id?: string }) => Promise<void>;
  deleteShift: (shiftId: string) => Promise<void>;
  sendScheduleNotificationsForShift: (shift: Shift, isUpdate: boolean) => Promise<void>;
  // Attendance
  clockIn: (shift: Shift, cutoff: PayrollCutoff, photoDataUrl: string, source: CaptureSource, lateMinutes: number) => Promise<void>;
  clockOut: (attendanceId: string, photoDataUrl: string, source: CaptureSource) => Promise<void>;
  fetchAttendancePhoto: (attendanceId: string, kind: 'clock_in' | 'clock_out') => Promise<string | null>;
  // Payroll Cutoffs
  saveCutoff: (cutoff: Omit<PayrollCutoff, 'id'> & { id?: string }) => Promise<void>;
  toggleCutoffStatus: (cutoffId: string) => Promise<void>;
  // Cash Register
  setStartingCash: (shiftId: string, date: string, amount: number) => Promise<void>;
  acknowledgeStartingCash: (registerId: string) => Promise<void>;
  updateOpeningVarianceNote: (registerId: string, note: string) => Promise<void>;
  addCashTransaction: (registerId: string, tx: Omit<CashTransaction, 'id' | 'recordedBy' | 'recordedByUid' | 'createdAt'>) => Promise<void>;
  submitEndingCashCount: (registerId: string, actualEndingCash: number, discrepancyReason: string) => Promise<void>;
  markRegisterAudited: (registerId: string) => Promise<void>;
  sendPayslipEmail: (params: { recipientEmail: string; recipientName: string; subject: string; body: string }) => Promise<{ ok: boolean; deliveryMode: 'smtp_sent' | 'queued_local' }>;
  // Tasks
  saveTask: (task: Omit<ShiftTask, 'id'> & { id?: string }) => Promise<void>;
  toggleTaskStatus: (taskId: string, status: TaskStatus, employeeNote?: string, proofPhotoUrl?: string, proofNote?: string) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  carryOverTaskToShift: (task: ShiftTask, targetShiftId: string) => Promise<void>;
  // Purchasing
  savePurchase: (item: Omit<PurchaseItem, 'id'> & { id?: string }) => Promise<void>;
  updatePurchaseStatus: (purchaseId: string, status: PurchaseStatus, receiptRef?: string) => Promise<void>;
  deletePurchase: (purchaseId: string) => Promise<void>;
  // Closing Reports
  submitClosingReport: (report: Omit<ClosingReport, 'id' | 'submittedBy' | 'submittedByUid' | 'submittedAt' | 'approvalStatus'>) => Promise<void>;
  reviewClosingReport: (reportId: string, approvalStatus: 'approved' | 'flagged') => Promise<void>;
  // Employees
  saveEmployee: (emp: Omit<Employee, 'id'> & { id?: string }) => Promise<{ ok: boolean; error?: string }>;
  deleteEmployee: (employeeId: string) => Promise<boolean>;
  resetDemoData: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function loadDemoFromStorage(): WorkspaceData {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceData;
      if (parsed && Array.isArray(parsed.employees) && parsed.employees.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupt localStorage
  }
  return buildStarterWorkspace();
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [mode, setMode] = useState<SessionMode>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'demo';
      if (localStorage.getItem('shiftledger_mode') === 'demo') return 'demo';
    } catch {
      // ignore
    }
    return 'signed_out';
  });

  const [demoData, setDemoData] = useState<WorkspaceData>(() => loadDemoFromStorage());
  const [demoUserId, setDemoUserId] = useState<string>(() => {
    try {
      return localStorage.getItem('shiftledger_demo_user') || 'emp_elena';
    } catch {
      return 'emp_elena';
    }
  });

  const [cloudData, setCloudData] = useState<WorkspaceData>({
    employees: [],
    cutoffs: [],
    shifts: [],
    attendance: [],
    cashRegisters: [],
    tasks: [],
    purchases: [],
    closingReports: [],
    emailLogs: [],
    activeLocation: 'Flagship Downtown',
  });
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  // Persist demo workspace to localStorage whenever changed
  useEffect(() => {
    if (mode !== 'demo') return;
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoData));
      localStorage.setItem('shiftledger_mode', 'demo');
      localStorage.setItem('shiftledger_demo_user', demoUserId);
    } catch {
      // ignore storage quota errors
    }
  }, [demoData, demoUserId, mode]);

  const [adminDocVerified, setAdminDocVerified] = useState(false);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setMode('firebase');
        testFirestoreConnection();
        if (user.emailVerified && user.email !== ADMIN_BOOTSTRAP_EMAIL) {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', user.uid));
            setAdminDocVerified(adminSnap.exists());
          } catch {
            setAdminDocVerified(false);
          }
        } else {
          setAdminDocVerified(false);
        }
      } else {
        setAdminDocVerified(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const isFirebaseAdmin = useMemo(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return false;
    return firebaseUser.email === ADMIN_BOOTSTRAP_EMAIL || adminDocVerified;
  }, [firebaseUser, adminDocVerified]);

  // Live Firestore subscriptions (strictly gated on authReady && mode === 'firebase' && firebaseUser)
  useEffect(() => {
    if (!authReady || mode !== 'firebase' || !firebaseUser) return;
    setLoadingCloud(true);

    const uid = firebaseUser.uid;
    const unsubs: Array<() => void> = [];

    const subscribeCol = <T,>(
      path: string,
      q: ReturnType<typeof query>,
      onData: (items: T[]) => void
    ) => {
      const unsub = onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((d) => d.data() as T);
          onData(items);
          setLoadingCloud(false);
        },
        (error) => {
          setLoadingCloud(false);
          handleFirestoreError(error, OperationType.LIST, path);
        }
      );
      unsubs.push(unsub);
    };

    subscribeCol<Employee>(
      'employees',
      isFirebaseAdmin
        ? query(collection(db, 'employees'), limit(100))
        : query(collection(db, 'employees'), where('active', '==', true), limit(100)),
      async (items) => {
        // Hydrate email from /private/info when allowed
        const enriched = await Promise.all(
          items.map(async (emp) => {
            if (emp.email) return emp;
            if (isFirebaseAdmin || emp.authUid === uid) {
              try {
                const priv = await getDoc(doc(db, 'employees', emp.id, 'private', 'info'));
                if (priv.exists()) {
                  return { ...emp, email: String(priv.data().email || ''), phone: String(priv.data().phone || '') };
                }
              } catch {
                // ignore if missing
              }
            }
            return { ...emp, email: emp.email || '' };
          })
        );
        setCloudData((prev) => ({
          ...prev,
          employees: enriched,
          activeLocation: enriched[0]?.shopLocation || 'Flagship Downtown',
        }));
      }
    );

    subscribeCol<PayrollCutoff>(
      'cutoffs',
      query(collection(db, 'cutoffs'), where('status', 'in', ['open', 'closed']), limit(50)),
      (items) => setCloudData((prev) => ({ ...prev, cutoffs: items }))
    );

    subscribeCol<Shift>(
      'shifts',
      query(collection(db, 'shifts'), where('status', 'in', ['scheduled', 'active', 'closed']), limit(200)),
      (items) => setCloudData((prev) => ({ ...prev, shifts: items }))
    );

    subscribeCol<AttendanceRecord>(
      'attendance',
      isFirebaseAdmin
        ? query(collection(db, 'attendance'), limit(250))
        : query(collection(db, 'attendance'), where('ownerUid', '==', uid), limit(150)),
      (items) => setCloudData((prev) => ({ ...prev, attendance: items }))
    );

    subscribeCol<Omit<CashRegister, 'transactions'>>(
      'cashRegisters',
      query(collection(db, 'cashRegisters'), where('status', 'in', ['pending_ack', 'open', 'submitted', 'audited']), limit(100)),
      async (items) => {
        const hydrated: CashRegister[] = await Promise.all(
          items.map(async (reg) => {
            try {
              const txSnap = await getDocs(
                query(collection(db, 'cashRegisters', reg.id, 'transactions'), where('type', 'in', ['in', 'out']), limit(100))
              );
              const txs = txSnap.docs.map((d) => d.data() as CashTransaction);
              return { ...reg, transactions: txs };
            } catch {
              return { ...reg, transactions: [] };
            }
          })
        );
        setCloudData((prev) => ({ ...prev, cashRegisters: hydrated }));
      }
    );

    subscribeCol<ShiftTask>(
      'tasks',
      query(collection(db, 'tasks'), where('status', 'in', ['pending', 'completed', 'not_completed']), limit(250)),
      (items) => setCloudData((prev) => ({ ...prev, tasks: items }))
    );

    subscribeCol<PurchaseItem>(
      'purchases',
      query(collection(db, 'purchases'), where('channel', 'in', ['online', 'in_store']), limit(200)),
      (items) => setCloudData((prev) => ({ ...prev, purchases: items }))
    );

    subscribeCol<ClosingReport>(
      'closingReports',
      isFirebaseAdmin
        ? query(collection(db, 'closingReports'), limit(100))
        : query(collection(db, 'closingReports'), where('submittedByUid', '==', uid), limit(50)),
      (items) => setCloudData((prev) => ({ ...prev, closingReports: items }))
    );

    if (isFirebaseAdmin) {
      subscribeCol<EmailLog>(
        'emailLogs',
        query(collection(db, 'emailLogs'), where('deliveryMode', 'in', ['smtp_sent', 'queued_local']), limit(100)),
        (items) => setCloudData((prev) => ({ ...prev, emailLogs: items }))
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, mode, firebaseUser, isFirebaseAdmin]);

  const data = mode === 'firebase' ? cloudData : demoData;

  const currentUser = useMemo<Employee | null>(() => {
    if (mode === 'demo') {
      return demoData.employees.find((e) => e.id === demoUserId) || demoData.employees[0] || null;
    }
    if (mode === 'firebase' && firebaseUser) {
      const matched = cloudData.employees.find(
        (e) =>
          e.authUid === firebaseUser.uid ||
          (e.email &&
            firebaseUser.email &&
            e.email.toLowerCase() === firebaseUser.email.toLowerCase())
      );
      if (matched) return matched;
      return {
        id: `usr_${firebaseUser.uid.slice(0, 12)}`,
        authUid: firebaseUser.uid,
        fullName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Shop User',
        email: firebaseUser.email || '',
        role: isFirebaseAdmin ? 'admin' : 'employee',
        position: isFirebaseAdmin ? 'Shop Manager' : 'Associate',
        shopLocation: cloudData.activeLocation || 'Flagship Downtown',
        hourlyRate: isFirebaseAdmin ? 34 : 20,
        avatarUrl: firebaseUser.photoURL || undefined,
        active: true,
      };
    }
    return null;
  }, [mode, demoData.employees, demoUserId, firebaseUser, cloudData.employees, cloudData.activeLocation, isFirebaseAdmin]);

  const isAdmin = currentUser?.role === 'admin' || (mode === 'firebase' && isFirebaseAdmin);
  const isMainAdmin =
    mode === 'firebase'
      ? Boolean(
          firebaseUser?.email &&
            firebaseUser.email.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase()
        )
      : currentUser?.id === 'emp_elena' ||
        currentUser?.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
  const cloudEmpty = mode === 'firebase' && !loadingCloud && cloudData.employees.length === 0;

  // Auth actions
  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      localStorage.removeItem('shiftledger_mode');
      setMode('firebase');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google sign-in was cancelled.');
    }
  };

  const enterDemoMode = (employeeId = 'emp_elena') => {
    setDemoUserId(employeeId);
    setMode('demo');
    localStorage.setItem('shiftledger_mode', 'demo');
    localStorage.setItem('shiftledger_demo_user', employeeId);
  };

  const switchDemoUser = (employeeId: string) => {
    setDemoUserId(employeeId);
    const target = demoData.employees.find((e) => e.id === employeeId);
    if (target) {
      showToast(`Switched view to ${target.fullName} (${target.role === 'admin' ? 'Admin' : 'Employee'})`);
    }
  };

  const logout = async () => {
    if (mode === 'firebase') {
      await signOut(auth);
    }
    localStorage.removeItem('shiftledger_mode');
    setMode('signed_out');
  };

  const resetDemoData = () => {
    const fresh = buildStarterWorkspace();
    setDemoData(fresh);
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(fresh));
    showToast('Sample workspace reset to starter defaults.');
  };

  // Seed Cloud Firestore (only triggered by Admin click, <= 10 docs per collection)
  const seedCloudStarterData = async () => {
    if (mode !== 'firebase' || !firebaseUser || !isFirebaseAdmin) return;
    const starter = buildStarterWorkspace();
    try {
      // Seed Employees + Private PII
      for (const emp of starter.employees) {
        const isSelfAdmin = emp.role === 'admin';
        const empDoc = {
          id: emp.id,
          authUid: isSelfAdmin ? firebaseUser.uid : `pending_${emp.id}`,
          fullName: isSelfAdmin && firebaseUser.displayName ? firebaseUser.displayName : emp.fullName,
          role: emp.role as UserRole,
          position: emp.position,
          shopLocation: emp.shopLocation,
          hourlyRate: emp.hourlyRate,
          avatarUrl: emp.avatarUrl || '',
          active: emp.active,
          createdAt: emp.createdAt || new Date().toISOString(),
        };
        await setDoc(doc(db, 'employees', emp.id), empDoc);
        await setDoc(doc(db, 'employees', emp.id, 'private', 'info'), {
          email: isSelfAdmin && firebaseUser.email ? firebaseUser.email : emp.email,
          phone: emp.phone || '',
          updatedAt: new Date().toISOString(),
        });
      }
      for (const c of starter.cutoffs) {
        await setDoc(doc(db, 'cutoffs', c.id), { ...c, createdBy: firebaseUser.uid });
      }
      for (const s of starter.shifts) {
        await setDoc(doc(db, 'shifts', s.id), { ...s, createdBy: firebaseUser.uid, updatedAt: new Date().toISOString() });
      }
      for (const r of starter.cashRegisters) {
        const { transactions, ...base } = r;
        await setDoc(doc(db, 'cashRegisters', r.id), base);
        for (const tx of transactions) {
          await setDoc(doc(db, 'cashRegisters', r.id, 'transactions', tx.id), {
            ...tx,
            recordedByUid: firebaseUser.uid,
          });
        }
      }
      for (const t of starter.tasks) {
        await setDoc(doc(db, 'tasks', t.id), t);
      }
      for (const p of starter.purchases) {
        await setDoc(doc(db, 'purchases', p.id), p);
      }
      showToast('Starter shop data seeded to Cloud Firestore.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'starter-seed');
    }
  };

  // Automatic Email Notifications
  const sendScheduleNotificationsForShift = async (shift: Shift, isUpdate: boolean) => {
    const affected = data.employees.filter((e) => shift.assignedEmployeeIds.includes(e.id));
    if (affected.length === 0) return;

    const newLogs: EmailLog[] = [];
    for (const emp of affected) {
      const empShifts = data.shifts
        .filter((s) => s.id !== shift.id && s.assignedEmployeeIds.includes(emp.id))
        .concat(shift);
      const { subject, body } = buildScheduleEmailPayload({
        employee: emp,
        shifts: empShifts,
        allEmployees: data.employees,
        isUpdate,
      });

      let deliveryMode: 'smtp_sent' | 'queued_local' = 'queued_local';
      try {
        const resp = await fetch('/api/notifications/schedule-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipientName: emp.fullName,
            recipientEmail: emp.email || `${emp.id}@kalyeluma.shop`,
            subject,
            body,
          }),
        });
        if (resp.ok) {
          const json = await resp.json();
          if (json.deliveryMode === 'smtp_sent') deliveryMode = 'smtp_sent';
        }
      } catch {
        deliveryMode = 'queued_local';
      }

      const log: EmailLog = {
        id: makeId('email'),
        recipientName: emp.fullName,
        recipientEmail: emp.email || `${emp.id}@kalyeluma.shop`,
        subject,
        body,
        deliveryMode,
        shiftId: shift.id,
        sentAt: new Date().toISOString(),
      };
      newLogs.push(log);

      if (mode === 'firebase' && isAdmin) {
        try {
          await setDoc(doc(db, 'emailLogs', log.id), log);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `emailLogs/${log.id}`);
        }
      }
    }

    if (mode === 'demo') {
      setDemoData((prev) => ({ ...prev, emailLogs: [...newLogs, ...prev.emailLogs] }));
    }
    showToast(`Schedule email ${newLogs.some((l) => l.deliveryMode === 'smtp_sent') ? 'sent' : 'logged'} for ${affected.length} employee(s).`);
  };

  // Shift mutations
  const saveShift = async (input: Omit<Shift, 'id'> & { id?: string }) => {
    const isUpdate = Boolean(input.id);
    const shift: Shift = {
      ...input,
      id: input.id || makeId('shift'),
      updatedAt: new Date().toISOString(),
    };

    if (mode === 'demo') {
      setDemoData((prev) => {
        const exists = prev.shifts.some((s) => s.id === shift.id);
        return {
          ...prev,
          shifts: exists ? prev.shifts.map((s) => (s.id === shift.id ? shift : s)) : [...prev.shifts, shift],
        };
      });
    } else if (firebaseUser) {
      try {
        await setDoc(doc(db, 'shifts', shift.id), { ...shift, createdBy: firebaseUser.uid });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `shifts/${shift.id}`);
      }
    }

    await sendScheduleNotificationsForShift(shift, isUpdate);
  };

  const deleteShift = async (shiftId: string) => {
    if (mode === 'demo') {
      setDemoData((prev) => ({ ...prev, shifts: prev.shifts.filter((s) => s.id !== shiftId) }));
      showToast('Shift removed.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'shifts', shiftId));
      showToast('Shift removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `shifts/${shiftId}`);
    }
  };

  // Attendance mutations
  const clockIn = async (
    shift: Shift,
    cutoff: PayrollCutoff,
    photoDataUrl: string,
    source: CaptureSource,
    lateMinutes: number
  ) => {
    if (!currentUser) return;
    const nowISO = new Date().toISOString();
    const id = makeId('att');
    const ownerUid = mode === 'firebase' && firebaseUser ? firebaseUser.uid : `demo_${currentUser.id}`;

    const record: AttendanceRecord = {
      id,
      shiftId: shift.id,
      cutoffId: cutoff.id,
      employeeId: currentUser.id,
      ownerUid,
      date: getDateISO(new Date()),
      scheduledStart: shift.startTime,
      scheduledEnd: shift.endTime,
      clockInAt: nowISO,
      clockInPhotoCaptured: Boolean(photoDataUrl),
      clockOutPhotoCaptured: false,
      clockInCaptureSource: source,
      clockOutCaptureSource: 'none',
      totalHours: 0,
      lateMinutes,
      overtimeHours: 0,
      status: 'clocked_in',
    };

    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        attendance: [{ ...record, clockInPhotoUrl: photoDataUrl }, ...prev.attendance],
      }));
      showToast('Clocked in with photo verification.');
      return;
    }

    try {
      await setDoc(doc(db, 'attendance', id), record);
      if (photoDataUrl && photoDataUrl.length <= 90000) {
        await setDoc(doc(db, 'attendancePhotos', `${id}_in`), {
          attendanceId: id,
          ownerUid,
          kind: 'clock_in',
          dataUrl: photoDataUrl,
          capturedAt: nowISO,
        });
      }
      showToast('Clocked in with photo verification.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `attendance/${id}`);
    }
  };

  const clockOut = async (attendanceId: string, photoDataUrl: string, source: CaptureSource) => {
    const existing = data.attendance.find((a) => a.id === attendanceId);
    if (!existing || !existing.clockInAt) return;
    const cutoff = data.cutoffs.find((c) => c.id === existing.cutoffId);
    const nowISO = new Date().toISOString();
    const { totalHours, overtimeHours } = calculateAttendanceMetrics({
      clockInISO: existing.clockInAt,
      clockOutISO: nowISO,
      scheduledStart: existing.scheduledStart,
      scheduledEnd: existing.scheduledEnd,
      dailyOvertimeThreshold: cutoff?.dailyOvertimeThreshold || 8,
    });

    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        attendance: prev.attendance.map((a) =>
          a.id === attendanceId
            ? {
                ...a,
                clockOutAt: nowISO,
                clockOutPhotoCaptured: Boolean(photoDataUrl),
                clockOutCaptureSource: source,
                clockOutPhotoUrl: photoDataUrl,
                totalHours,
                overtimeHours,
                status: 'completed',
              }
            : a
        ),
      }));
      showToast(`Clocked out. Logged ${totalHours.toFixed(2)} hrs.`);
      return;
    }

    try {
      await updateDoc(doc(db, 'attendance', attendanceId), {
        clockOutAt: nowISO,
        clockOutPhotoCaptured: Boolean(photoDataUrl),
        clockOutCaptureSource: source,
        totalHours,
        overtimeHours,
        status: 'completed',
      });
      if (photoDataUrl && photoDataUrl.length <= 90000 && firebaseUser) {
        await setDoc(doc(db, 'attendancePhotos', `${attendanceId}_out`), {
          attendanceId,
          ownerUid: firebaseUser.uid,
          kind: 'clock_out',
          dataUrl: photoDataUrl,
          capturedAt: nowISO,
        });
      }
      showToast(`Clocked out. Logged ${totalHours.toFixed(2)} hrs.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `attendance/${attendanceId}`);
    }
  };

  const fetchAttendancePhoto = async (
    attendanceId: string,
    kind: 'clock_in' | 'clock_out'
  ): Promise<string | null> => {
    const rec = data.attendance.find((a) => a.id === attendanceId);
    if (!rec) return null;
    if (kind === 'clock_in' && rec.clockInPhotoUrl) return rec.clockInPhotoUrl;
    if (kind === 'clock_out' && rec.clockOutPhotoUrl) return rec.clockOutPhotoUrl;

    if (mode === 'firebase' && firebaseUser) {
      const photoId = `${attendanceId}_${kind === 'clock_in' ? 'in' : 'out'}`;
      try {
        const snap = await getDoc(doc(db, 'attendancePhotos', photoId));
        if (snap.exists()) {
          return String(snap.data().dataUrl || '') || null;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `attendancePhotos/${photoId}`);
      }
    }
    return null;
  };

  // Cutoff mutations
  const saveCutoff = async (input: Omit<PayrollCutoff, 'id'> & { id?: string }) => {
    if (!isAdmin) {
      showToast('Admin permission required to configure payroll cutoffs.');
      return;
    }
    const cutoff: PayrollCutoff = { ...input, id: input.id || makeId('cut') };
    if (mode === 'demo') {
      setDemoData((prev) => {
        const exists = prev.cutoffs.some((c) => c.id === cutoff.id);
        return {
          ...prev,
          cutoffs: exists ? prev.cutoffs.map((c) => (c.id === cutoff.id ? cutoff : c)) : [cutoff, ...prev.cutoffs],
        };
      });
      showToast(`Payroll cutoff "${cutoff.label}" saved.`);
      return;
    }
    try {
      await setDoc(doc(db, 'cutoffs', cutoff.id), { ...cutoff, createdBy: firebaseUser?.uid || '' });
      showToast(`Payroll cutoff "${cutoff.label}" saved.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cutoffs/${cutoff.id}`);
    }
  };

  const toggleCutoffStatus = async (cutoffId: string) => {
    const target = data.cutoffs.find((c) => c.id === cutoffId);
    if (!target) return;
    const next = target.status === 'open' ? 'closed' : 'open';
    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        cutoffs: prev.cutoffs.map((c) => (c.id === cutoffId ? { ...c, status: next } : c)),
      }));
      showToast(`Cutoff marked as ${next}.`);
      return;
    }
    try {
      await updateDoc(doc(db, 'cutoffs', cutoffId), { status: next });
      showToast(`Cutoff marked as ${next}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cutoffs/${cutoffId}`);
    }
  };

  // Cash Register mutations
  const setStartingCash = async (shiftId: string, date: string, amount: number) => {
    if (!currentUser) return;
    const existing = data.cashRegisters.find((r) => r.shiftId === shiftId);
    const id = existing?.id || `reg_${shiftId}`;
    const transactions = existing?.transactions || [];
    const calc = calculateCashRegister({ startingCash: amount, transactions, actualEndingCash: existing?.actualEndingCash, discrepancyReason: existing?.discrepancyReason });

    const nextReg: CashRegister = {
      id,
      shiftId,
      date,
      startingCash: amount,
      setBy: currentUser.fullName,
      acknowledged: false,
      transactions,
      expectedEndingCash: calc.expectedEndingCash,
      variance: calc.variance,
      status: 'pending_ack',
    };

    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        cashRegisters: existing
          ? prev.cashRegisters.map((r) => (r.id === id ? nextReg : r))
          : [nextReg, ...prev.cashRegisters],
      }));
      showToast('Starting cash balance recorded. Awaiting incoming acknowledgement.');
      return;
    }

    const { transactions: _, ...cloudDoc } = nextReg;
    try {
      await setDoc(doc(db, 'cashRegisters', id), cloudDoc);
      showToast('Starting cash balance recorded.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cashRegisters/${id}`);
    }
  };

  const acknowledgeStartingCash = async (registerId: string) => {
    if (!currentUser) return;
    const nowISO = new Date().toISOString();
    const uid = mode === 'firebase' && firebaseUser ? firebaseUser.uid : `demo_${currentUser.id}`;

    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        cashRegisters: prev.cashRegisters.map((r) =>
          r.id === registerId
            ? { ...r, acknowledged: true, acknowledgedBy: currentUser.fullName, acknowledgedByUid: uid, acknowledgedAt: nowISO, status: 'open' }
            : r
        ),
      }));
      showToast('Starting cash acknowledged.');
      return;
    }
    try {
      await updateDoc(doc(db, 'cashRegisters', registerId), {
        acknowledged: true,
        acknowledgedBy: currentUser.fullName,
        acknowledgedByUid: uid,
        acknowledgedAt: nowISO,
        status: 'open',
      });
      showToast('Starting cash acknowledged.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cashRegisters/${registerId}`);
    }
  };

  const updateOpeningVarianceNote = async (registerId: string, note: string) => {
    const trimmed = note.trim().slice(0, 600);
    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        cashRegisters: prev.cashRegisters.map((r) =>
          r.id === registerId ? { ...r, openingVarianceNote: trimmed } : r
        ),
      }));
      showToast('Starting cash variance note saved.');
      return;
    }
    try {
      await updateDoc(doc(db, 'cashRegisters', registerId), {
        openingVarianceNote: trimmed,
      });
      showToast('Starting cash variance note saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cashRegisters/${registerId}`);
    }
  };

  const addCashTransaction = async (
    registerId: string,
    txInput: Omit<CashTransaction, 'id' | 'recordedBy' | 'recordedByUid' | 'createdAt'>
  ) => {
    if (!currentUser) return;
    const reg = data.cashRegisters.find((r) => r.id === registerId);
    if (!reg) return;
    const uid = mode === 'firebase' && firebaseUser ? firebaseUser.uid : `demo_${currentUser.id}`;
    const tx: CashTransaction = {
      ...txInput,
      id: makeId('tx'),
      recordedBy: currentUser.fullName,
      recordedByUid: uid,
      createdAt: new Date().toISOString(),
    };
    const nextTxs = [...reg.transactions, tx];
    const calc = calculateCashRegister({
      startingCash: reg.startingCash,
      transactions: nextTxs,
      actualEndingCash: reg.actualEndingCash,
      discrepancyReason: reg.discrepancyReason,
    });

    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        cashRegisters: prev.cashRegisters.map((r) =>
          r.id === registerId
            ? { ...r, transactions: nextTxs, expectedEndingCash: calc.expectedEndingCash, variance: calc.variance }
            : r
        ),
      }));
      showToast(`Recorded ${tx.type === 'in' ? 'cash inflow' : 'expense'} of ${formatCurrency(tx.amount)}.`);
      return;
    }
    try {
      await setDoc(doc(db, 'cashRegisters', registerId, 'transactions', tx.id), tx);
      await updateDoc(doc(db, 'cashRegisters', registerId), {
        expectedEndingCash: calc.expectedEndingCash,
        variance: calc.variance,
      });
      setCloudData((prev) => ({
        ...prev,
        cashRegisters: prev.cashRegisters.map((r) =>
          r.id === registerId
            ? { ...r, transactions: nextTxs, expectedEndingCash: calc.expectedEndingCash, variance: calc.variance }
            : r
        ),
      }));
      showToast(`Recorded ${tx.type === 'in' ? 'cash inflow' : 'expense'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cashRegisters/${registerId}/transactions/${tx.id}`);
    }
  };

  const submitEndingCashCount = async (registerId: string, actualEndingCash: number, discrepancyReason: string) => {
    if (!currentUser) return;
    const reg = data.cashRegisters.find((r) => r.id === registerId);
    if (!reg) return;
    const calc = calculateCashRegister({
      startingCash: reg.startingCash,
      transactions: reg.transactions,
      actualEndingCash,
      discrepancyReason,
    });
    const nowISO = new Date().toISOString();

    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        cashRegisters: prev.cashRegisters.map((r) =>
          r.id === registerId
            ? {
                ...r,
                actualEndingCash,
                expectedEndingCash: calc.expectedEndingCash,
                variance: calc.variance,
                discrepancyReason: discrepancyReason.trim(),
                countedBy: currentUser.fullName,
                countedAt: nowISO,
                status: 'submitted',
              }
            : r
        ),
      }));
      showToast('Ending cash balance submitted.');
      return;
    }
    try {
      await updateDoc(doc(db, 'cashRegisters', registerId), {
        actualEndingCash,
        expectedEndingCash: calc.expectedEndingCash,
        variance: calc.variance,
        discrepancyReason: discrepancyReason.trim(),
        countedBy: currentUser.fullName,
        countedAt: nowISO,
        status: 'submitted',
      });
      showToast('Ending cash balance submitted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cashRegisters/${registerId}`);
    }
  };

  const markRegisterAudited = async (registerId: string) => {
    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        cashRegisters: prev.cashRegisters.map((r) => (r.id === registerId ? { ...r, status: 'audited' } : r)),
      }));
      showToast('Cash register marked as audited.');
      return;
    }
    try {
      await updateDoc(doc(db, 'cashRegisters', registerId), { status: 'audited' });
      showToast('Cash register marked as audited.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cashRegisters/${registerId}`);
    }
  };

  // Tasks mutations
  const saveTask = async (input: Omit<ShiftTask, 'id'> & { id?: string }) => {
    const task: ShiftTask = { ...input, id: input.id || makeId('task') };
    if (mode === 'demo') {
      setDemoData((prev) => {
        const exists = prev.tasks.some((t) => t.id === task.id);
        return {
          ...prev,
          tasks: exists ? prev.tasks.map((t) => (t.id === task.id ? task : t)) : [task, ...prev.tasks],
        };
      });
      showToast('Shift task saved.');
      return;
    }
    const { proofPhotoUrl: _p, ...cloudTask } = task;
    try {
      await setDoc(doc(db, 'tasks', task.id), cloudTask);
      showToast('Shift task saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `tasks/${task.id}`);
    }
  };

  const toggleTaskStatus = async (
    taskId: string,
    status: TaskStatus,
    employeeNote?: string,
    proofPhotoUrl?: string,
    proofNote?: string
  ) => {
    if (!currentUser) return;
    const nowISO = new Date().toISOString();
    const updates: Partial<ShiftTask> = {
      status,
      ...(employeeNote !== undefined ? { employeeNote } : {}),
      ...(proofNote !== undefined ? { proofNote } : {}),
      ...(status === 'completed' ? { completedBy: currentUser.fullName, completedAt: nowISO } : {}),
    };

    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId ? { ...t, ...updates, ...(proofPhotoUrl ? { proofPhotoUrl } : {}) } : t
        ),
      }));
      return;
    }
    try {
      await updateDoc(doc(db, 'tasks', taskId), updates);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
    }
  };

  const deleteTask = async (taskId: string) => {
    if (mode === 'demo') {
      setDemoData((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) }));
      return;
    }
    try {
      await deleteDoc(doc(db, 'tasks', taskId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tasks/${taskId}`);
    }
  };

  const carryOverTaskToShift = async (task: ShiftTask, targetShiftId: string) => {
    await saveTask({
      shiftId: targetShiftId,
      title: task.title,
      instructions: task.instructions,
      phase: task.phase || 'opening',
      priority: 'urgent',
      assignedTo: task.assignedTo,
      deadline: task.deadline,
      proofRequired: task.proofRequired,
      status: 'pending',
      carriedOverFromShiftId: task.shiftId,
      employeeNote: task.employeeNote,
    });
  };

  // Purchases mutations
  const savePurchase = async (input: Omit<PurchaseItem, 'id'> & { id?: string }) => {
    const item: PurchaseItem = {
      ...input,
      id: input.id || makeId('pur'),
      updatedBy: currentUser?.fullName,
      updatedAt: getDateISO(new Date()),
    };
    if (mode === 'demo') {
      setDemoData((prev) => {
        const exists = prev.purchases.some((p) => p.id === item.id);
        return {
          ...prev,
          purchases: exists ? prev.purchases.map((p) => (p.id === item.id ? item : p)) : [item, ...prev.purchases],
        };
      });
      showToast('Purchasing item saved.');
      return;
    }
    try {
      await setDoc(doc(db, 'purchases', item.id), item);
      showToast('Purchasing item saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `purchases/${item.id}`);
    }
  };

  const updatePurchaseStatus = async (purchaseId: string, status: PurchaseStatus, receiptRef?: string) => {
    if (!currentUser) return;
    const updates = {
      status,
      ...(receiptRef !== undefined ? { receiptRef } : {}),
      updatedBy: currentUser.fullName,
      updatedAt: getDateISO(new Date()),
    };
    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        purchases: prev.purchases.map((p) => (p.id === purchaseId ? { ...p, ...updates } : p)),
      }));
      showToast(`Purchase status updated to ${status.replace('_', ' ')}.`);
      return;
    }
    try {
      await updateDoc(doc(db, 'purchases', purchaseId), updates);
      showToast(`Purchase status updated.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `purchases/${purchaseId}`);
    }
  };

  const deletePurchase = async (purchaseId: string) => {
    if (mode === 'demo') {
      setDemoData((prev) => ({ ...prev, purchases: prev.purchases.filter((p) => p.id !== purchaseId) }));
      return;
    }
    try {
      await deleteDoc(doc(db, 'purchases', purchaseId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `purchases/${purchaseId}`);
    }
  };

  // Closing Reports mutations
  const submitClosingReport = async (
    input: Omit<ClosingReport, 'id' | 'submittedBy' | 'submittedByUid' | 'submittedAt' | 'approvalStatus'>
  ) => {
    if (!currentUser) return;
    const uid = mode === 'firebase' && firebaseUser ? firebaseUser.uid : `demo_${currentUser.id}`;
    const report: ClosingReport = {
      ...input,
      id: makeId('rep'),
      submittedBy: currentUser.fullName,
      submittedByUid: uid,
      submittedAt: new Date().toISOString(),
      approvalStatus: 'pending_review',
    };

    const cleanReport = Object.fromEntries(
      Object.entries(report).filter(([, value]) => value !== undefined)
    ) as ClosingReport;

    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        closingReports: [cleanReport, ...prev.closingReports],
        shifts: prev.shifts.map((s) => (s.id === input.shiftId ? { ...s, status: 'closed' } : s)),
      }));
      showToast('End-of-shift closing report submitted.');
      return;
    }
    try {
      await setDoc(doc(db, 'closingReports', cleanReport.id), cleanReport);
      showToast('End-of-shift closing report submitted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `closingReports/${cleanReport.id}`);
    }
  };

  const sendPayslipEmail = async (params: {
    recipientEmail: string;
    recipientName: string;
    subject: string;
    body: string;
  }): Promise<{ ok: boolean; deliveryMode: 'smtp_sent' | 'queued_local' }> => {
    const email = params.recipientEmail.trim();
    if (!email || !email.includes('@')) {
      showToast('Enter a valid recipient email address.');
      return { ok: false, deliveryMode: 'queued_local' };
    }

    let deliveryMode: 'smtp_sent' | 'queued_local' = 'queued_local';
    try {
      const resp = await fetch('/api/notifications/schedule-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientName: params.recipientName,
          recipientEmail: email,
          subject: params.subject,
          body: params.body,
        }),
      });
      if (resp.ok) {
        const json = await resp.json();
        if (json.deliveryMode === 'smtp_sent') deliveryMode = 'smtp_sent';
      }
    } catch {
      deliveryMode = 'queued_local';
    }

    const log: EmailLog = {
      id: makeId('email'),
      recipientName: params.recipientName,
      recipientEmail: email,
      subject: params.subject,
      body: params.body,
      deliveryMode,
      sentAt: new Date().toISOString(),
    };

    if (mode === 'demo') {
      setDemoData((prev) => ({ ...prev, emailLogs: [log, ...prev.emailLogs] }));
    } else if (isAdmin) {
      try {
        await setDoc(doc(db, 'emailLogs', log.id), log);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `emailLogs/${log.id}`);
      }
    }

    showToast(
      deliveryMode === 'smtp_sent'
        ? `Payslip emailed to ${email}.`
        : `Payslip queued for ${email} (saved in email log).`
    );
    return { ok: true, deliveryMode };
  };

  const reviewClosingReport = async (reportId: string, approvalStatus: 'approved' | 'flagged') => {
    if (!currentUser) return;
    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        closingReports: prev.closingReports.map((r) =>
          r.id === reportId ? { ...r, approvalStatus, reviewedBy: currentUser.fullName } : r
        ),
      }));
      showToast(`Report marked as ${approvalStatus}.`);
      return;
    }
    try {
      await updateDoc(doc(db, 'closingReports', reportId), {
        approvalStatus,
        reviewedBy: currentUser.fullName,
      });
      showToast(`Report marked as ${approvalStatus}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `closingReports/${reportId}`);
    }
  };

  // Employees mutations (Main Admin only)
  const saveEmployee = async (
    input: Omit<Employee, 'id'> & { id?: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isMainAdmin) {
      const msg = 'Only the Main Admin can register or edit employee profiles.';
      showToast(msg);
      return { ok: false, error: msg };
    }
    const cleanEmail = (input.email || '').trim().toLowerCase();
    const cleanName = (input.fullName || '').trim();
    if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
      return { ok: false, error: 'Enter a valid full name and email address.' };
    }
    const targetId = input.id || makeId('emp');
    const duplicate = data.employees.find(
      (e) => e.id !== targetId && e.email?.toLowerCase() === cleanEmail
    );
    if (duplicate) {
      return { ok: false, error: `Email "${cleanEmail}" is already assigned to ${duplicate.fullName}.` };
    }

    const emp: Employee = {
      ...input,
      id: targetId,
      fullName: cleanName,
      email: cleanEmail,
      phone: (input.phone || '').trim(),
      position: (input.position || 'Associate').trim(),
      shopLocation: (input.shopLocation || data.activeLocation).trim(),
      createdAt: input.createdAt || new Date().toISOString(),
    };
    if (mode === 'demo') {
      setDemoData((prev) => {
        const exists = prev.employees.some((e) => e.id === emp.id);
        return {
          ...prev,
          employees: exists ? prev.employees.map((e) => (e.id === emp.id ? emp : e)) : [...prev.employees, emp],
        };
      });
      showToast(`Employee profile "${emp.fullName}" saved.`);
      return { ok: true };
    }
    try {
      const { email, phone, ...pub } = emp;
      await setDoc(doc(db, 'employees', emp.id), pub);
      await setDoc(doc(db, 'employees', emp.id, 'private', 'info'), {
        email,
        phone: phone || '',
        updatedAt: new Date().toISOString(),
      });
      showToast(`Employee profile "${emp.fullName}" saved.`);
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save employee.';
      try {
        handleFirestoreError(err, OperationType.WRITE, `employees/${emp.id}`);
      } catch {
        // Structured error logged; surface inline error message to caller.
      }
      return { ok: false, error: message };
    }
  };

  const deleteEmployee = async (employeeId: string): Promise<boolean> => {
    if (!isMainAdmin) {
      showToast('Only the Main Admin can remove employee profiles.');
      return false;
    }
    const target = data.employees.find((e) => e.id === employeeId);
    if (!target) return false;
    if (
      currentUser?.id === employeeId ||
      target.id === 'emp_elena' ||
      target.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase()
    ) {
      showToast('The Main Admin profile cannot be removed.');
      return false;
    }
    if (mode === 'demo') {
      setDemoData((prev) => ({
        ...prev,
        employees: prev.employees.filter((e) => e.id !== employeeId),
        shifts: prev.shifts.map((s) => ({
          ...s,
          assignedEmployeeIds: s.assignedEmployeeIds.filter((id) => id !== employeeId),
        })),
      }));
      showToast(`Removed "${target.fullName}" from staff directory.`);
      return true;
    }
    try {
      // Remove private PII doc first, then public profile doc
      try {
        await deleteDoc(doc(db, 'employees', employeeId, 'private', 'info'));
      } catch {
        // private doc may not exist
      }
      await deleteDoc(doc(db, 'employees', employeeId));
      // Unassign from any shifts containing this employee
      const affected = cloudData.shifts.filter((s) => s.assignedEmployeeIds.includes(employeeId));
      for (const s of affected) {
        await updateDoc(doc(db, 'shifts', s.id), {
          assignedEmployeeIds: s.assignedEmployeeIds.filter((id) => id !== employeeId),
          updatedAt: new Date().toISOString(),
        });
      }
      showToast(`Removed "${target.fullName}" from staff directory.`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `employees/${employeeId}`);
      return false;
    }
  };

  return (
    <StoreContext.Provider
      value={{
        mode,
        authReady,
        firebaseUser,
        data,
        currentUser,
        isAdmin,
        isMainAdmin,
        loadingCloud,
        cloudEmpty,
        toast,
        showToast,
        signInWithGoogle,
        enterDemoMode,
        switchDemoUser,
        logout,
        seedCloudStarterData,
        saveShift,
        deleteShift,
        sendScheduleNotificationsForShift,
        clockIn,
        clockOut,
        fetchAttendancePhoto,
        saveCutoff,
        toggleCutoffStatus,
        setStartingCash,
        acknowledgeStartingCash,
        updateOpeningVarianceNote,
        addCashTransaction,
        submitEndingCashCount,
        markRegisterAudited,
        sendPayslipEmail,
        saveTask,
        toggleTaskStatus,
        deleteTask,
        carryOverTaskToShift,
        savePurchase,
        updatePurchaseStatus,
        deletePurchase,
        submitClosingReport,
        reviewClosingReport,
        saveEmployee,
        deleteEmployee,
        resetDemoData,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
