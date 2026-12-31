export type UserRole = 'admin' | 'employee';

export interface Employee {
  id: string;
  authUid?: string;
  fullName: string;
  email: string; // Stored in isolated /private/info in Firestore; merged in app state
  phone?: string;
  role: UserRole;
  position: string;
  shopLocation: string;
  hourlyRate: number;
  avatarUrl?: string;
  active: boolean;
  createdAt?: string;
}

export interface PayrollCutoff {
  id: string;
  label: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: 'open' | 'closed';
  dailyOvertimeThreshold: number;
}

export interface Shift {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  shopLocation: string;
  cutoffId: string;
  assignedEmployeeIds: string[];
  handoverInstructions: string;
  status: 'scheduled' | 'active' | 'closed';
  updatedAt?: string;
}

export type AttendanceStatus = 'clocked_in' | 'completed' | 'incomplete' | 'absent';
export type CaptureSource = 'camera' | 'upload' | 'none';

export interface AttendanceRecord {
  id: string;
  shiftId: string;
  cutoffId: string;
  employeeId: string;
  ownerUid: string;
  date: string; // YYYY-MM-DD
  scheduledStart: string; // HH:mm
  scheduledEnd: string; // HH:mm
  clockInAt?: string; // ISO string
  clockOutAt?: string; // ISO string
  clockInPhotoCaptured: boolean;
  clockOutPhotoCaptured: boolean;
  clockInCaptureSource: CaptureSource;
  clockOutCaptureSource: CaptureSource;
  clockInPhotoUrl?: string;
  clockOutPhotoUrl?: string;
  totalHours: number;
  lateMinutes: number;
  overtimeHours: number;
  status: AttendanceStatus;
}

export interface CashTransaction {
  id: string;
  type: 'in' | 'out';
  category: string;
  amount: number;
  note: string;
  recordedBy: string;
  recordedByUid: string;
  createdAt: string;
}

export interface CashRegister {
  id: string;
  shiftId: string;
  date: string;
  startingCash: number;
  openingVarianceNote?: string;
  setBy: string;
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedByUid?: string;
  acknowledgedAt?: string;
  transactions: CashTransaction[];
  actualEndingCash?: number;
  expectedEndingCash: number;
  variance: number;
  discrepancyReason?: string;
  countedBy?: string;
  countedAt?: string;
  status: 'pending_ack' | 'open' | 'submitted' | 'audited';
}

export type TaskPriority = 'normal' | 'high' | 'urgent';
export type TaskStatus = 'pending' | 'completed' | 'not_completed';
export type TaskPhase = 'opening' | 'during' | 'closing';

export interface ShiftTask {
  id: string;
  shiftId: string;
  title: string;
  instructions: string;
  phase: TaskPhase;
  priority: TaskPriority;
  assignedTo: string; // employeeId or 'all'
  deadline: string; // HH:mm
  proofRequired: boolean;
  proofNote?: string;
  proofPhotoUrl?: string;
  status: TaskStatus;
  employeeNote?: string;
  completedBy?: string;
  completedAt?: string;
  carriedOverFromShiftId?: string;
}

export type PurchaseChannel = 'online' | 'in_store';
export type PurchaseStatus = 'pending' | 'ordered' | 'delivered' | 'purchased' | 'not_available';

export interface PurchaseItem {
  id: string;
  channel: PurchaseChannel;
  productName: string;
  description: string;
  quantity: number;
  estimatedPrice: number;
  purchaseLink?: string;
  assignedEmployeeId?: string;
  shiftId?: string;
  status: PurchaseStatus;
  receiptRef?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface ClosingReport {
  id: string;
  shiftId: string;
  date: string;
  submittedBy: string;
  submittedByUid: string;
  submittedAt: string;
  completedTaskCount: number;
  pendingTaskCount: number;
  notCompletedTaskCount: number;
  onlineUpdatesSummary: string;
  inStoreUpdatesSummary: string;
  startingCash: number;
  totalCashIn: number;
  totalCashOut: number;
  actualEndingCash: number;
  variance: number;
  discrepancyReason?: string;
  handoverNotes: string;
  clockOutVerifiedCount: number;
  isUndertime?: boolean;
  isHalfDay?: boolean;
  isOvertime?: boolean;
  overtimeHours?: number;
  computedOvertimePay?: number;
  approvalStatus: 'pending_review' | 'approved' | 'flagged';
  reviewedBy?: string;
}

export interface EmailLog {
  id: string;
  recipientName: string;
  recipientEmail: string;
  subject: string;
  body: string;
  deliveryMode: 'smtp_sent' | 'queued_local';
  shiftId?: string;
  sentAt: string;
}

export interface WorkspaceData {
  employees: Employee[];
  cutoffs: PayrollCutoff[];
  shifts: Shift[];
  attendance: AttendanceRecord[];
  cashRegisters: CashRegister[];
  tasks: ShiftTask[];
  purchases: PurchaseItem[];
  closingReports: ClosingReport[];
  emailLogs: EmailLog[];
  activeLocation: string;
}

export type AppSection =
  | 'overview'
  | 'performance'
  | 'schedule'
  | 'attendance'
  | 'payroll'
  | 'cash'
  | 'tasks'
  | 'purchasing'
  | 'closing'
  | 'next-shift'
  | 'team';

export interface EmployeeCutoffSummary {
  employeeId: string;
  employeeName: string;
  position: string;
  hourlyRate: number;
  dailyRate: number;
  scheduledShifts: number;
  completedShifts: number;
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  closingOvertimeHours?: number;
  closingOvertimePay?: number;
  halfDayCount?: number;
  undertimeCount?: number;
  lateArrivals: number;
  totalLateMinutes: number;
  absences: number;
  incompleteLogs: number;
  estimatedPay: number;
}

export type PerformancePeriodMode = 'weekly' | 'monthly';

export interface PerformancePeriodOption {
  key: string;
  label: string;
  startDate: string;
  endDate: string;
}

export interface SalesSheetRow {
  registerId: string;
  shiftId: string;
  date: string;
  shiftName: string;
  location: string;
  startingCash: number;
  cashSales: number;
  expenses: number;
  netCashFlow: number;
  expectedEndingCash: number;
  actualEndingCash: number | null;
  variance: number;
  status: string;
}

export interface ManpowerSheetRow {
  employeeId: string;
  employeeName: string;
  position: string;
  location: string;
  hourlyRate: number;
  scheduledShifts: number;
  completedShifts: number;
  attendanceRate: number;
  regularHours: number;
  overtimeHours: number;
  totalHours: number;
  lateArrivals: number;
  lateMinutes: number;
  absences: number;
  estLaborCost: number;
}

export interface DailySummarySheetRow {
  date: string;
  shiftsCount: number;
  staffScheduled: number;
  staffWorked: number;
  cashSales: number;
  expenses: number;
  netSales: number;
  totalHours: number;
  estLaborCost: number;
  laborPctOfSales: number;
  variance: number;
}

export interface ShopPerformanceWorkbook {
  mode: PerformancePeriodMode;
  period: PerformancePeriodOption;
  salesRows: SalesSheetRow[];
  manpowerRows: ManpowerSheetRow[];
  summaryRows: DailySummarySheetRow[];
  totals: {
    totalCashSales: number;
    totalExpenses: number;
    netCashSales: number;
    totalVariance: number;
    totalScheduledShifts: number;
    totalCompletedShifts: number;
    totalHours: number;
    regularHours: number;
    overtimeHours: number;
    totalLateMinutes: number;
    totalAbsences: number;
    totalLaborCost: number;
    laborPctOfSales: number;
    operatingNet: number;
    avgAttendanceRate: number;
  };
}
