import type {
  AttendanceRecord,
  CashRegister,
  ClosingReport,
  DailySummarySheetRow,
  Employee,
  EmployeeCutoffSummary,
  ManpowerSheetRow,
  PayrollCutoff,
  PerformancePeriodMode,
  PerformancePeriodOption,
  PurchaseItem,
  SalesSheetRow,
  Shift,
  ShiftTask,
  ShopPerformanceWorkbook,
} from '../types/shop';

export interface ClockInEligibility {
  allowed: boolean;
  reason?: string;
  shift?: Shift;
  cutoff?: PayrollCutoff;
  lateMinutes?: number;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export const MNL_TIMEZONE = 'Asia/Manila';

export function formatCurrency(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const formatted = Math.abs(amount).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}₱${formatted}`;
}

/**
 * ASCII-safe currency label for PDF generators whose built-in fonts lack U+20B1 (₱).
 */
export function formatCurrencyPdf(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const formatted = Math.abs(amount).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}PHP ${formatted}`;
}

export function getMnlParts(date: Date = new Date()): {
  year: string;
  month: string;
  day: string;
  hour: number;
  minute: number;
  second: string;
  dateISO: string;
  timeHHMM: string;
} {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: MNL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value || '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const rawHour = Number(get('hour'));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(get('minute'));
  const second = get('second');
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateISO: `${year}-${month}-${day}`,
    timeHHMM: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

export function formatTimeShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return getMnlParts(d).timeHHMM;
}

export function formatDateTimeMnl(iso?: string | Date): string {
  const d = iso instanceof Date ? iso : iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '—';
  const datePart = new Intl.DateTimeFormat('en-PH', {
    timeZone: MNL_TIMEZONE,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(d);
  const timePart = getMnlParts(d).timeHHMM;
  return `${datePart.toUpperCase()} · ${timePart} MNL`;
}

export function getDateISO(date: Date = new Date()): string {
  return getMnlParts(date).dateISO;
}

export function addDaysISO(baseDateISO: string, days: number): string {
  const [y, m, d] = baseDateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return getDateISO(dt);
}

export function getWeekDates(anchorDateISO: string): string[] {
  const [y, m, d] = anchorDateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMon);
  return Array.from({ length: 7 }, (_, i) => {
    const next = new Date(dt);
    next.setDate(dt.getDate() + i);
    return getDateISO(next);
  });
}

/**
 * Validates whether an employee is strictly authorized to clock in.
 */
export function validateClockInEligibility(params: {
  loggedInEmployeeId: string;
  targetEmployeeId: string;
  now: Date;
  shifts: Shift[];
  cutoffs: PayrollCutoff[];
  attendance: AttendanceRecord[];
  earlyWindowMinutes?: number;
}): ClockInEligibility {
  const {
    loggedInEmployeeId,
    targetEmployeeId,
    now,
    shifts,
    cutoffs,
    attendance,
    earlyWindowMinutes = 45,
  } = params;

  if (!loggedInEmployeeId || loggedInEmployeeId !== targetEmployeeId) {
    return {
      allowed: false,
      reason: 'Employees can only submit attendance for their own registered account.',
    };
  }

  const nowMnl = getMnlParts(now);
  const todayISO = nowMnl.dateISO;
  const nowMinutes = nowMnl.hour * 60 + nowMnl.minute;

  // Prevent duplicate active clock-in
  const activeLog = attendance.find(
    (a) => a.employeeId === targetEmployeeId && a.status === 'clocked_in'
  );
  if (activeLog) {
    return {
      allowed: false,
      reason: `You are already clocked in for your ${activeLog.date} shift (${activeLog.scheduledStart}–${activeLog.scheduledEnd}). Please clock out first.`,
    };
  }

  const assignedToday = shifts.filter(
    (s) => s.date === todayISO && s.assignedEmployeeIds.includes(targetEmployeeId) && s.status !== 'closed'
  );

  if (assignedToday.length === 0) {
    return {
      allowed: false,
      reason: 'No active shift is assigned to your account today.',
    };
  }

  // Pick a shift whose window covers now, or fallback to the first assigned shift today for clear feedback
  const matchingShift = assignedToday.find((s) => {
    const start = timeToMinutes(s.startTime) - earlyWindowMinutes;
    const end = timeToMinutes(s.endTime);
    const alreadyDone = attendance.some(
      (a) => a.shiftId === s.id && a.employeeId === targetEmployeeId && a.status === 'completed'
    );
    return !alreadyDone && nowMinutes >= start && nowMinutes <= end;
  });

  if (!matchingShift) {
    const next = assignedToday[0];
    const done = attendance.some(
      (a) => a.shiftId === next.id && a.employeeId === targetEmployeeId && a.status === 'completed'
    );
    if (done) {
      return {
        allowed: false,
        reason: 'Attendance for today’s assigned shift has already been completed.',
      };
    }
    return {
      allowed: false,
      reason: `Clock-in is only available ${earlyWindowMinutes} min before through the end of your scheduled shift (${next.startTime}–${next.endTime}).`,
    };
  }

  const cutoff = cutoffs.find((c) => c.id === matchingShift.cutoffId);
  if (!cutoff || cutoff.status !== 'open') {
    return {
      allowed: false,
      reason: 'This shift is not linked to an open payroll cutoff period.',
    };
  }

  if (todayISO < cutoff.startDate || todayISO > cutoff.endDate) {
    return {
      allowed: false,
      reason: `Shift date ${todayISO} falls outside cutoff period ${cutoff.startDate} to ${cutoff.endDate}.`,
    };
  }

  const startMin = timeToMinutes(matchingShift.startTime);
  const lateMinutes = Math.max(0, nowMinutes - startMin);

  return {
    allowed: true,
    shift: matchingShift,
    cutoff,
    lateMinutes,
  };
}

export function calculateAttendanceMetrics(params: {
  clockInISO: string;
  clockOutISO: string;
  scheduledStart: string;
  scheduledEnd: string;
  dailyOvertimeThreshold?: number;
}): {
  totalHours: number;
  overtimeHours: number;
  lateMinutes: number;
} {
  const {
    clockInISO,
    clockOutISO,
    scheduledStart,
    dailyOvertimeThreshold = 8,
  } = params;
  const inDate = new Date(clockInISO);
  const outDate = new Date(clockOutISO);
  const diffMs = Math.max(0, outDate.getTime() - inDate.getTime());
  const totalHours = round2(diffMs / 3600000);
  const overtimeHours = round2(Math.max(0, totalHours - dailyOvertimeThreshold));
  const inMnl = getMnlParts(inDate);
  const inMinutes = inMnl.hour * 60 + inMnl.minute;
  const lateMinutes = Math.max(0, inMinutes - timeToMinutes(scheduledStart));
  return { totalHours, overtimeHours, lateMinutes };
}

export function calculateClosingOvertimePay(hourlyRate: number, overtimeHours: number): number {
  const safeRate = Math.max(0, Number(hourlyRate) || 0);
  const safeHrs = Math.max(0, Number(overtimeHours) || 0);
  return round2(safeHrs * safeRate * 1.5);
}

export function getYesterdayCashTally(
  registers: CashRegister[],
  currentRegister?: Pick<CashRegister, 'id' | 'date'> | null
): {
  tally: number;
  date: string;
  shiftId: string;
  diff: number;
  registerId: string;
  status: CashRegister['status'];
} | null {
  if (!currentRegister) return null;
  const currentFull = registers.find((r) => r.id === currentRegister.id);
  const startingCash = currentFull?.startingCash ?? 0;

  const priorRegisters = registers
    .filter((r) => r.id !== currentRegister.id && r.date < currentRegister.date)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (priorRegisters.length === 0) return null;

  const preferredDate = addDaysISO(currentRegister.date, -1);
  const chosen =
    priorRegisters.find((r) => r.date === preferredDate) || priorRegisters[0];

  const calc = calculateCashRegister(chosen);
  const tally =
    typeof chosen.actualEndingCash === 'number'
      ? round2(chosen.actualEndingCash)
      : calc.expectedEndingCash;
  const diff = round2(startingCash - tally);

  return {
    tally,
    date: chosen.date,
    shiftId: chosen.shiftId,
    diff,
    registerId: chosen.id,
    status: chosen.status,
  };
}

export function aggregateCutoffReport(params: {
  cutoff: PayrollCutoff;
  employees: Employee[];
  shifts: Shift[];
  attendance: AttendanceRecord[];
  todayISO: string;
  closingReports?: ClosingReport[];
}): EmployeeCutoffSummary[] {
  const { cutoff, employees, shifts, attendance, todayISO, closingReports = [] } = params;
  const cutoffShifts = shifts.filter((s) => s.cutoffId === cutoff.id);
  const cutoffShiftIds = new Set(cutoffShifts.map((s) => s.id));
  const dailyThreshold = cutoff.dailyOvertimeThreshold || 8;

  return employees
    .filter((e) => e.active)
    .map((emp) => {
      const empShifts = cutoffShifts.filter((s) => s.assignedEmployeeIds.includes(emp.id));
      const empLogs = attendance.filter(
        (a) => a.employeeId === emp.id && a.cutoffId === cutoff.id
      );

      const empClosingReports = closingReports.filter(
        (r) =>
          cutoffShiftIds.has(r.shiftId) &&
          r.approvalStatus !== 'flagged' &&
          (r.submittedBy.trim().toLowerCase() === emp.fullName.trim().toLowerCase() ||
            (emp.authUid && r.submittedByUid === emp.authUid))
      );

      const totalHours = round2(empLogs.reduce((sum, a) => sum + (a.totalHours || 0), 0));
      const overtimeHours = round2(empLogs.reduce((sum, a) => sum + (a.overtimeHours || 0), 0));
      const regularHours = round2(Math.max(0, totalHours - overtimeHours));
      const lateArrivals = empLogs.filter((a) => a.lateMinutes > 0).length;
      const totalLateMinutes = empLogs.reduce((sum, a) => sum + (a.lateMinutes || 0), 0);
      const incompleteLogs = empLogs.filter(
        (a) => a.status === 'incomplete' || (a.status === 'clocked_in' && a.date < todayISO)
      ).length;
      const completedShifts = empLogs.filter((a) => a.status === 'completed').length;

      // Absence: past assigned shift with no clock-in record (or explicit absent record)
      const explicitAbsences = empLogs.filter((a) => a.status === 'absent').length;
      const missedPastShifts = empShifts.filter((s) => {
        if (s.date >= todayISO) return false;
        return !empLogs.some((a) => a.shiftId === s.id);
      }).length;
      const absences = explicitAbsences + missedPastShifts;

      const closingOvertimeHours = round2(
        empClosingReports.reduce((sum, r) => sum + (r.isOvertime ? r.overtimeHours || 0 : 0), 0)
      );
      const closingOvertimePay = round2(
        empClosingReports.reduce(
          (sum, r) =>
            sum +
            (r.isOvertime
              ? typeof r.computedOvertimePay === 'number'
                ? r.computedOvertimePay
                : calculateClosingOvertimePay(emp.hourlyRate, r.overtimeHours || 0)
              : 0),
          0
        )
      );
      const halfDayCount = empClosingReports.filter((r) => r.isHalfDay).length;
      const undertimeCount = empClosingReports.filter((r) => r.isUndertime).length;

      const dailyRate = round2(emp.hourlyRate * dailyThreshold);
      const estimatedPay = round2(
        regularHours * emp.hourlyRate +
          overtimeHours * emp.hourlyRate * 1.5 +
          closingOvertimePay
      );

      return {
        employeeId: emp.id,
        employeeName: emp.fullName,
        position: emp.position,
        hourlyRate: emp.hourlyRate,
        dailyRate,
        scheduledShifts: empShifts.length,
        completedShifts,
        totalHours,
        regularHours,
        overtimeHours,
        closingOvertimeHours,
        closingOvertimePay,
        halfDayCount,
        undertimeCount,
        lateArrivals,
        totalLateMinutes,
        absences,
        incompleteLogs,
        estimatedPay,
      };
    });
}

export function calculateCashRegister(
  register: Pick<CashRegister, 'startingCash' | 'transactions' | 'actualEndingCash' | 'discrepancyReason'>
): {
  totalCashIn: number;
  totalCashOut: number;
  expectedEndingCash: number;
  variance: number;
  varianceLabel: 'Balanced' | 'Shortage' | 'Overage' | 'Awaiting Count';
  requiresExplanation: boolean;
  explanationSatisfied: boolean;
} {
  const totalCashIn = round2(
    register.transactions
      .filter((t) => t.type === 'in')
      .reduce((sum, t) => sum + t.amount, 0)
  );
  const totalCashOut = round2(
    register.transactions
      .filter((t) => t.type === 'out')
      .reduce((sum, t) => sum + t.amount, 0)
  );
  const expectedEndingCash = round2(register.startingCash + totalCashIn - totalCashOut);

  if (typeof register.actualEndingCash !== 'number' || Number.isNaN(register.actualEndingCash)) {
    return {
      totalCashIn,
      totalCashOut,
      expectedEndingCash,
      variance: 0,
      varianceLabel: 'Awaiting Count',
      requiresExplanation: false,
      explanationSatisfied: true,
    };
  }

  const variance = round2(register.actualEndingCash - expectedEndingCash);
  const requiresExplanation = Math.abs(variance) >= 0.01;
  const explanationSatisfied = !requiresExplanation || Boolean(register.discrepancyReason?.trim());

  let varianceLabel: 'Balanced' | 'Shortage' | 'Overage' = 'Balanced';
  if (variance <= -0.01) varianceLabel = 'Shortage';
  if (variance >= 0.01) varianceLabel = 'Overage';

  return {
    totalCashIn,
    totalCashOut,
    expectedEndingCash,
    variance,
    varianceLabel,
    requiresExplanation,
    explanationSatisfied,
  };
}

export function evaluateClosingReadiness(params: {
  register?: CashRegister;
  tasks: ShiftTask[];
  handoverNotes: string;
}): {
  canSubmit: boolean;
  blockers: string[];
  completedCount: number;
  pendingCount: number;
  notCompletedCount: number;
} {
  const { register, tasks, handoverNotes } = params;
  const blockers: string[] = [];

  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const pendingCount = tasks.filter((t) => t.status === 'pending').length;
  const notCompletedCount = tasks.filter((t) => t.status === 'not_completed').length;

  const unfinishedWithoutNotes = tasks.filter(
    (t) => t.status === 'not_completed' && !t.employeeNote?.trim()
  );
  if (unfinishedWithoutNotes.length > 0) {
    blockers.push(
      `Add an explanation note for ${unfinishedWithoutNotes.length} unfinished task(s).`
    );
  }

  if (!register) {
    blockers.push('Starting cash register record is missing for this shift.');
  } else {
    if (!register.acknowledged) {
      blockers.push('Incoming employee must acknowledge the starting cash balance first.');
    }
    const calc = calculateCashRegister(register);
    if (typeof register.actualEndingCash !== 'number') {
      blockers.push('Submit the counted ending cash register balance before closing.');
    } else if (calc.requiresExplanation && !calc.explanationSatisfied) {
      blockers.push(
        `Explain the ${calc.varianceLabel.toLowerCase()} of ${formatCurrency(calc.variance)}.`
      );
    }
  }

  if (!handoverNotes.trim()) {
    blockers.push('Enter handover notes or concerns for the incoming shift.');
  }

  return {
    canSubmit: blockers.length === 0,
    blockers,
    completedCount,
    pendingCount,
    notCompletedCount,
  };
}

export function buildScheduleEmailPayload(params: {
  employee: Employee;
  shifts: Shift[];
  allEmployees: Employee[];
  isUpdate: boolean;
}): { subject: string; body: string } {
  const { employee, shifts, allEmployees, isUpdate } = params;
  const sorted = [...shifts].sort((a, b) =>
    `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
  );

  const lines = sorted.map((shift) => {
    const coworkers = shift.assignedEmployeeIds
      .filter((id) => id !== employee.id)
      .map((id) => allEmployees.find((e) => e.id === id)?.fullName || id);
    const coworkerText = coworkers.length > 0 ? coworkers.join(', ') : 'Solo shift';
    return `- ${shift.date} · ${shift.name} (${shift.startTime}–${shift.endTime}) @ ${shift.shopLocation} | Coworkers: ${coworkerText}`;
  });

  const subject = isUpdate
    ? `Updated Shift Schedule — ${employee.fullName} (${employee.shopLocation})`
    : `Your Weekly Shift Schedule — ${employee.shopLocation}`;

  const body = [
    `Hello ${employee.fullName},`,
    '',
    isUpdate
      ? 'Your assigned work schedule has been updated. Please review the details below:'
      : 'Here is your assigned weekly work schedule:',
    '',
    ...lines,
    '',
    'Reminders:',
    '- Live photo clock-in opens 45 minutes prior to your scheduled start time.',
    '- Please acknowledge the shift starting cash balance upon opening.',
    '',
    '— Kalye Luma Workspace Operations',
  ].join('\n');

  return { subject, body };
}

export function buildPayslipEmailPayload(params: {
  summary: EmployeeCutoffSummary;
  cutoff: PayrollCutoff;
  logs: AttendanceRecord[];
  shopLocation: string;
}): { subject: string; body: string } {
  const { summary, cutoff, logs, shopLocation } = params;
  const regPay = round2(summary.regularHours * summary.hourlyRate);
  const otPay = round2(summary.overtimeHours * summary.hourlyRate * 1.5);
  const closingOtPay = round2(summary.closingOvertimePay || 0);
  const closingOtHrs = round2(summary.closingOvertimeHours || 0);

  const logLines = logs.length
    ? logs.map(
        (a) =>
          `- ${a.date} | ${a.scheduledStart}-${a.scheduledEnd} | IN ${formatTimeShort(a.clockInAt)} / OUT ${formatTimeShort(a.clockOutAt)} MNL | ${a.totalHours.toFixed(2)}H${a.lateMinutes > 0 ? ` (LATE ${a.lateMinutes}M)` : ''}`
      )
    : ['- NO COMPLETED ATTENDANCE LOGS IN THIS PERIOD.'];

  const subject = `KALYE LUMA PAYSLIP — ${summary.employeeName.toUpperCase()} (${cutoff.label.toUpperCase()})`;
  const body = [
    'KALYE LUMA WORKSPACE — OFFICIAL PAYSLIP COMPUTATION',
    '"To build Kalye Luma, aligned with everyone."',
    `LOCATION: ${shopLocation.toUpperCase()}`,
    `CUTOFF PERIOD: ${cutoff.label.toUpperCase()} (${cutoff.startDate} TO ${cutoff.endDate})`,
    `GENERATED: ${formatDateTimeMnl()}`,
    '',
    `EMPLOYEE: ${summary.employeeName.toUpperCase()}`,
    `POSITION: ${summary.position.toUpperCase()}`,
    `HOURLY RATE: ${formatCurrencyPdf(summary.hourlyRate)} / HR`,
    `DAILY RATE (${cutoff.dailyOvertimeThreshold}H): ${formatCurrencyPdf(summary.dailyRate)} / DAY`,
    '',
    'EARNINGS COMPUTATION:',
    `- REGULAR HOURS: ${summary.regularHours.toFixed(2)}H × ${formatCurrencyPdf(summary.hourlyRate)} = ${formatCurrencyPdf(regPay)}`,
    `- ATTENDANCE OT (1.5X): ${summary.overtimeHours.toFixed(2)}H × ${formatCurrencyPdf(summary.hourlyRate * 1.5)} = ${formatCurrencyPdf(otPay)}`,
    ...(closingOtHrs > 0 || closingOtPay > 0
      ? [`- CLOSING REPORT OT (1.5X): ${closingOtHrs.toFixed(2)}H = ${formatCurrencyPdf(closingOtPay)}`]
      : []),
    `ESTIMATED GROSS / NET PAY: ${formatCurrencyPdf(summary.estimatedPay)}`,
    '',
    'ATTENDANCE SUMMARY:',
    `- COMPLETED SHIFTS: ${summary.completedShifts} / ${summary.scheduledShifts}`,
    `- LATE ARRIVALS: ${summary.lateArrivals} (${summary.totalLateMinutes} MIN)`,
    `- ABSENCES: ${summary.absences} | INCOMPLETE: ${summary.incompleteLogs}`,
    ...(summary.halfDayCount ? [`- HALF-DAY REPORTS: ${summary.halfDayCount}`] : []),
    ...(summary.undertimeCount ? [`- UNDERTIME REPORTS: ${summary.undertimeCount}`] : []),
    '',
    'DAILY TIME RECORD (MNL):',
    ...logLines,
    '',
    '— KALYE LUMA WORKSPACE PAYROLL DESK',
  ].join('\n');

  return { subject, body };
}

export function summarizePurchasesByChannel(purchases: PurchaseItem[]) {
  const online = purchases.filter((p) => p.channel === 'online');
  const inStore = purchases.filter((p) => p.channel === 'in_store');
  const onlineSummary = `Pending: ${online.filter((p) => p.status === 'pending').length}, Ordered: ${online.filter((p) => p.status === 'ordered').length}, Delivered: ${online.filter((p) => p.status === 'delivered').length}`;
  const inStoreSummary = `Pending: ${inStore.filter((p) => p.status === 'pending').length}, Purchased: ${inStore.filter((p) => p.status === 'purchased').length}, Unavailable: ${inStore.filter((p) => p.status === 'not_available').length}`;
  return { online, inStore, onlineSummary, inStoreSummary };
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatShortDateLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${MONTH_SHORT[m - 1]} ${d}`;
}

function getMonthPeriodOption(anchorISO: string): PerformancePeriodOption {
  const [y, m] = anchorISO.split('-').map(Number);
  const year = y || new Date().getFullYear();
  const monthIdx = Math.max(0, Math.min(11, (m || 1) - 1));
  const lastDay = new Date(year, monthIdx + 1, 0).getDate();
  const mm = String(monthIdx + 1).padStart(2, '0');
  const startDate = `${year}-${mm}-01`;
  const endDate = `${year}-${mm}-${String(lastDay).padStart(2, '0')}`;
  return {
    key: `${year}-${mm}`,
    label: `${MONTH_LONG[monthIdx]} ${year}`,
    startDate,
    endDate,
  };
}

function getWeekPeriodOption(anchorISO: string): PerformancePeriodOption {
  const week = getWeekDates(anchorISO);
  const startDate = week[0];
  const endDate = week[6];
  const endYear = endDate.split('-')[0];
  return {
    key: `${startDate}_${endDate}`,
    label: `${formatShortDateLabel(startDate)} – ${formatShortDateLabel(endDate)}, ${endYear}`,
    startDate,
    endDate,
  };
}

/**
 * Generates sorted weekly (Mon–Sun) or monthly period options covering today,
 * the prior period, and every date present in shop activity logs.
 */
export function buildPerformancePeriods(
  mode: PerformancePeriodMode,
  activityDates: string[],
  todayISO: string = getDateISO(new Date())
): PerformancePeriodOption[] {
  const map = new Map<string, PerformancePeriodOption>();
  const seeds = [todayISO, addDaysISO(todayISO, mode === 'weekly' ? -7 : -31), ...activityDates];

  for (const iso of seeds) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
    const option = mode === 'weekly' ? getWeekPeriodOption(iso) : getMonthPeriodOption(iso);
    if (!map.has(option.key)) map.set(option.key, option);
  }

  return Array.from(map.values()).sort((a, b) => b.startDate.localeCompare(a.startDate));
}

/**
 * Builds the multi-sheet Weekly/Monthly shop performance workbook
 * from real shifts, cash registers, and verified attendance logs.
 */
export function buildShopPerformanceWorkbook(params: {
  mode: PerformancePeriodMode;
  period: PerformancePeriodOption;
  employees: Employee[];
  shifts: Shift[];
  attendance: AttendanceRecord[];
  cashRegisters: CashRegister[];
  todayISO?: string;
}): ShopPerformanceWorkbook {
  const { mode, period, employees, shifts, attendance, cashRegisters } = params;
  const todayISO = params.todayISO || getDateISO(new Date());
  const inRange = (d: string) => d >= period.startDate && d <= period.endDate;

  const periodShifts = shifts.filter((s) => inRange(s.date));
  const periodAttendance = attendance.filter((a) => inRange(a.date));
  const periodRegisters = cashRegisters.filter((r) => inRange(r.date));
  const empById = new Map(employees.map((e) => [e.id, e]));

  // Sheet 1: Sales Sheet (per shift cash register)
  const salesRows: SalesSheetRow[] = periodRegisters
    .map((reg) => {
      const shift = shifts.find((s) => s.id === reg.shiftId);
      const calc = calculateCashRegister(reg);
      return {
        registerId: reg.id,
        shiftId: reg.shiftId,
        date: reg.date,
        shiftName: shift?.name || reg.shiftId,
        location: shift?.shopLocation || 'Shop',
        startingCash: round2(reg.startingCash),
        cashSales: calc.totalCashIn,
        expenses: calc.totalCashOut,
        netCashFlow: round2(calc.totalCashIn - calc.totalCashOut),
        expectedEndingCash: calc.expectedEndingCash,
        actualEndingCash: typeof reg.actualEndingCash === 'number' ? round2(reg.actualEndingCash) : null,
        variance: typeof reg.actualEndingCash === 'number' ? calc.variance : 0,
        status: reg.status.replace('_', ' '),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.shiftName.localeCompare(b.shiftName));

  // Sheet 2: Manpower Sheet (per employee)
  const manpowerRows: ManpowerSheetRow[] = employees
    .filter((e) => e.active)
    .map((emp) => {
      const empShifts = periodShifts.filter((s) => s.assignedEmployeeIds.includes(emp.id));
      const empLogs = periodAttendance.filter((a) => a.employeeId === emp.id);
      const totalHours = round2(empLogs.reduce((sum, a) => sum + (a.totalHours || 0), 0));
      const overtimeHours = round2(empLogs.reduce((sum, a) => sum + (a.overtimeHours || 0), 0));
      const regularHours = round2(Math.max(0, totalHours - overtimeHours));
      const completedShifts = empLogs.filter((a) => a.status === 'completed').length;
      const attendedCount = empLogs.filter((a) => a.status !== 'absent').length;
      const lateArrivals = empLogs.filter((a) => a.lateMinutes > 0).length;
      const lateMinutes = empLogs.reduce((sum, a) => sum + (a.lateMinutes || 0), 0);

      const explicitAbsences = empLogs.filter((a) => a.status === 'absent').length;
      const missedPastShifts = empShifts.filter((s) => {
        if (s.date >= todayISO) return false;
        return !empLogs.some((a) => a.shiftId === s.id);
      }).length;
      const absences = explicitAbsences + missedPastShifts;

      const attendanceRate =
        empShifts.length > 0 ? round2(Math.min(100, (attendedCount / empShifts.length) * 100)) : 0;

      const estLaborCost = round2(
        regularHours * emp.hourlyRate + overtimeHours * emp.hourlyRate * 1.5
      );

      return {
        employeeId: emp.id,
        employeeName: emp.fullName,
        position: emp.position,
        location: emp.shopLocation,
        hourlyRate: emp.hourlyRate,
        scheduledShifts: empShifts.length,
        completedShifts,
        attendanceRate,
        regularHours,
        overtimeHours,
        totalHours,
        lateArrivals,
        lateMinutes,
        absences,
        estLaborCost,
      };
    });

  // Sheet 3: Daily Summary Sheet (joining sales + manpower per date)
  const dateSet = new Set<string>([
    ...periodShifts.map((s) => s.date),
    ...periodAttendance.map((a) => a.date),
    ...periodRegisters.map((r) => r.date),
  ]);

  const summaryRows: DailySummarySheetRow[] = Array.from(dateSet)
    .sort((a, b) => a.localeCompare(b))
    .map((date) => {
      const dayShifts = periodShifts.filter((s) => s.date === date);
      const dayLogs = periodAttendance.filter((a) => a.date === date);
      const daySales = salesRows.filter((s) => s.date === date);

      const scheduledSet = new Set<string>();
      for (const s of dayShifts) {
        for (const id of s.assignedEmployeeIds) scheduledSet.add(id);
      }
      const workedSet = new Set(dayLogs.filter((a) => a.status !== 'absent').map((a) => a.employeeId));

      const cashSales = round2(daySales.reduce((sum, s) => sum + s.cashSales, 0));
      const expenses = round2(daySales.reduce((sum, s) => sum + s.expenses, 0));
      const netSales = round2(cashSales - expenses);
      const variance = round2(daySales.reduce((sum, s) => sum + s.variance, 0));

      const totalHours = round2(dayLogs.reduce((sum, a) => sum + (a.totalHours || 0), 0));
      const estLaborCost = round2(
        dayLogs.reduce((sum, a) => {
          const rate = empById.get(a.employeeId)?.hourlyRate || 0;
          const ot = a.overtimeHours || 0;
          const reg = Math.max(0, (a.totalHours || 0) - ot);
          return sum + reg * rate + ot * rate * 1.5;
        }, 0)
      );
      const laborPctOfSales = cashSales > 0 ? round2((estLaborCost / cashSales) * 100) : 0;

      return {
        date,
        shiftsCount: dayShifts.length,
        staffScheduled: scheduledSet.size,
        staffWorked: workedSet.size,
        cashSales,
        expenses,
        netSales,
        totalHours,
        estLaborCost,
        laborPctOfSales,
        variance,
      };
    });

  // Workbook Totals
  const totalCashSales = round2(salesRows.reduce((sum, s) => sum + s.cashSales, 0));
  const totalExpenses = round2(salesRows.reduce((sum, s) => sum + s.expenses, 0));
  const netCashSales = round2(totalCashSales - totalExpenses);
  const totalVariance = round2(salesRows.reduce((sum, s) => sum + s.variance, 0));
  const totalScheduledShifts = manpowerRows.reduce((sum, m) => sum + m.scheduledShifts, 0);
  const totalCompletedShifts = manpowerRows.reduce((sum, m) => sum + m.completedShifts, 0);
  const totalHours = round2(manpowerRows.reduce((sum, m) => sum + m.totalHours, 0));
  const regularHours = round2(manpowerRows.reduce((sum, m) => sum + m.regularHours, 0));
  const overtimeHours = round2(manpowerRows.reduce((sum, m) => sum + m.overtimeHours, 0));
  const totalLateMinutes = manpowerRows.reduce((sum, m) => sum + m.lateMinutes, 0);
  const totalAbsences = manpowerRows.reduce((sum, m) => sum + m.absences, 0);
  const totalLaborCost = round2(manpowerRows.reduce((sum, m) => sum + m.estLaborCost, 0));
  const laborPctOfSales = totalCashSales > 0 ? round2((totalLaborCost / totalCashSales) * 100) : 0;
  const operatingNet = round2(netCashSales - totalLaborCost);
  const scheduledEmps = manpowerRows.filter((m) => m.scheduledShifts > 0);
  const avgAttendanceRate =
    scheduledEmps.length > 0
      ? round2(scheduledEmps.reduce((sum, m) => sum + m.attendanceRate, 0) / scheduledEmps.length)
      : 0;

  return {
    mode,
    period,
    salesRows,
    manpowerRows,
    summaryRows,
    totals: {
      totalCashSales,
      totalExpenses,
      netCashSales,
      totalVariance,
      totalScheduledShifts,
      totalCompletedShifts,
      totalHours,
      regularHours,
      overtimeHours,
      totalLateMinutes,
      totalAbsences,
      totalLaborCost,
      laborPctOfSales,
      operatingNet,
      avgAttendanceRate,
    },
  };
}
