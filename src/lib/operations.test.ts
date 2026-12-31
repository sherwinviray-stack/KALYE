import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateCutoffReport,
  buildPayslipEmailPayload,
  buildPerformancePeriods,
  buildScheduleEmailPayload,
  buildShopPerformanceWorkbook,
  calculateAttendanceMetrics,
  calculateCashRegister,
  calculateClosingOvertimePay,
  evaluateClosingReadiness,
  formatCurrency,
  formatTimeShort,
  getYesterdayCashTally,
  validateClockInEligibility,
} from './operations';
import type { AttendanceRecord, CashRegister, ClosingReport, Employee, PayrollCutoff, Shift, ShiftTask } from '../types/shop';

const cutoff: PayrollCutoff = {
  id: 'cut_1',
  label: 'Dec 16–31, 2026',
  startDate: '2026-12-16',
  endDate: '2026-12-31',
  status: 'open',
  dailyOvertimeThreshold: 8,
};

const employees: Employee[] = [
  {
    id: 'emp_1',
    fullName: 'Alex Mercer',
    email: 'alex@shop.local',
    role: 'employee',
    position: 'Shift Lead',
    shopLocation: 'Flagship Downtown',
    hourlyRate: 24,
    active: true,
  },
  {
    id: 'emp_2',
    fullName: 'Hana Sato',
    email: 'hana@shop.local',
    role: 'employee',
    position: 'Sales Associate',
    shopLocation: 'Flagship Downtown',
    hourlyRate: 21,
    active: true,
  },
];

const shift: Shift = {
  id: 'shift_today',
  date: '2026-12-31',
  name: 'Morning Opening',
  startTime: '09:00',
  endTime: '17:00',
  shopLocation: 'Flagship Downtown',
  cutoffId: 'cut_1',
  assignedEmployeeIds: ['emp_1', 'emp_2'],
  handoverInstructions: 'Check coffee beans delivery.',
  status: 'scheduled',
};

test('validateClockInEligibility blocks clocking in for another employee', () => {
  const result = validateClockInEligibility({
    loggedInEmployeeId: 'emp_1',
    targetEmployeeId: 'emp_2',
    now: new Date('2026-12-31T08:55:00+08:00'),
    shifts: [shift],
    cutoffs: [cutoff],
    attendance: [],
  });
  assert.equal(result.allowed, false);
  assert.match(result.reason || '', /own registered account/i);
});

test('validateClockInEligibility prevents duplicate active clock-in', () => {
  const existing: AttendanceRecord = {
    id: 'att_1',
    shiftId: shift.id,
    cutoffId: cutoff.id,
    employeeId: 'emp_1',
    ownerUid: 'uid_1',
    date: '2026-12-31',
    scheduledStart: '09:00',
    scheduledEnd: '17:00',
    clockInAt: '2026-12-31T08:55:00.000Z',
    clockInPhotoCaptured: true,
    clockOutPhotoCaptured: false,
    clockInCaptureSource: 'camera',
    clockOutCaptureSource: 'none',
    totalHours: 0,
    lateMinutes: 0,
    overtimeHours: 0,
    status: 'clocked_in',
  };
  const result = validateClockInEligibility({
    loggedInEmployeeId: 'emp_1',
    targetEmployeeId: 'emp_1',
    now: new Date('2026-12-31T09:05:00+08:00'),
    shifts: [shift],
    cutoffs: [cutoff],
    attendance: [existing],
  });
  assert.equal(result.allowed, false);
  assert.match(result.reason || '', /already clocked in/i);
});

test('validateClockInEligibility allows valid shift window and calculates late minutes', () => {
  const result = validateClockInEligibility({
    loggedInEmployeeId: 'emp_1',
    targetEmployeeId: 'emp_1',
    now: new Date('2026-12-31T09:12:00+08:00'),
    shifts: [shift],
    cutoffs: [cutoff],
    attendance: [],
  });
  assert.equal(result.allowed, true);
  assert.equal(result.lateMinutes, 12);
});

test('validateClockInEligibility rejects closed payroll cutoff', () => {
  const closedCutoff: PayrollCutoff = { ...cutoff, status: 'closed' };
  const result = validateClockInEligibility({
    loggedInEmployeeId: 'emp_1',
    targetEmployeeId: 'emp_1',
    now: new Date('2026-12-31T09:00:00+08:00'),
    shifts: [shift],
    cutoffs: [closedCutoff],
    attendance: [],
  });
  assert.equal(result.allowed, false);
  assert.match(result.reason || '', /open payroll cutoff/i);
});

test('calculateAttendanceMetrics computes total hours and overtime', () => {
  const metrics = calculateAttendanceMetrics({
    clockInISO: '2026-12-31T09:00:00+08:00',
    clockOutISO: '2026-12-31T18:30:00+08:00',
    scheduledStart: '09:00',
    scheduledEnd: '17:00',
    dailyOvertimeThreshold: 8,
  });
  assert.equal(metrics.totalHours, 9.5);
  assert.equal(metrics.overtimeHours, 1.5);
  assert.equal(metrics.lateMinutes, 0);
});

test('calculateCashRegister flags variance and enforces explanation', () => {
  const summary = calculateCashRegister({
    startingCash: 250,
    transactions: [
      { id: 't1', type: 'in', category: 'Cash Sales', amount: 420.5, note: '', recordedBy: 'Alex', recordedByUid: 'u1', createdAt: '2026-12-31T12:00:00Z' },
      { id: 't2', type: 'out', category: 'Ice Supply', amount: 18.5, note: '', recordedBy: 'Alex', recordedByUid: 'u1', createdAt: '2026-12-31T13:00:00Z' },
    ],
    actualEndingCash: 645,
    discrepancyReason: '',
  });
  assert.equal(summary.expectedEndingCash, 652);
  assert.equal(summary.variance, -7);
  assert.equal(summary.varianceLabel, 'Shortage');
  assert.equal(summary.requiresExplanation, true);
  assert.equal(summary.explanationSatisfied, false);
});

test('evaluateClosingReadiness blocks closing when discrepancy lacks reason', () => {
  const reg: CashRegister = {
    id: 'reg_1',
    shiftId: shift.id,
    date: '2026-12-31',
    startingCash: 200,
    setBy: 'Elena',
    acknowledged: true,
    transactions: [],
    actualEndingCash: 195,
    expectedEndingCash: 200,
    variance: -5,
    discrepancyReason: '',
    status: 'open',
  };
  const tasks: ShiftTask[] = [
    { id: 'tk_1', shiftId: shift.id, title: 'Wipe counter', instructions: '', phase: 'closing', priority: 'normal', assignedTo: 'all', deadline: '16:30', proofRequired: false, status: 'completed' },
  ];
  const readiness = evaluateClosingReadiness({ register: reg, tasks, handoverNotes: 'All quiet.' });
  assert.equal(readiness.canSubmit, false);
  assert.ok(readiness.blockers.some((b) => /shortage/i.test(b)));
});

test('aggregateCutoffReport counts absences, hours, and overtime', () => {
  const pastShift: Shift = { ...shift, id: 'shift_past', date: '2026-12-28' };
  const log: AttendanceRecord = {
    id: 'att_past',
    shiftId: pastShift.id,
    cutoffId: cutoff.id,
    employeeId: 'emp_1',
    ownerUid: 'u1',
    date: '2026-12-28',
    scheduledStart: '09:00',
    scheduledEnd: '17:00',
    clockInAt: '2026-12-28T09:10:00',
    clockOutAt: '2026-12-28T18:10:00',
    clockInPhotoCaptured: true,
    clockOutPhotoCaptured: true,
    clockInCaptureSource: 'camera',
    clockOutCaptureSource: 'camera',
    totalHours: 9,
    lateMinutes: 10,
    overtimeHours: 1,
    status: 'completed',
  };
  const report = aggregateCutoffReport({
    cutoff,
    employees,
    shifts: [pastShift],
    attendance: [log],
    todayISO: '2026-12-31',
  });
  const alex = report.find((r) => r.employeeId === 'emp_1')!;
  const hana = report.find((r) => r.employeeId === 'emp_2')!;
  assert.equal(alex.totalHours, 9);
  assert.equal(alex.overtimeHours, 1);
  assert.equal(alex.lateArrivals, 1);
  assert.equal(alex.absences, 0);
  assert.equal(hana.absences, 1);
});

test('buildScheduleEmailPayload includes coworker names and location', () => {
  const payload = buildScheduleEmailPayload({
    employee: employees[0],
    shifts: [shift],
    allEmployees: employees,
    isUpdate: true,
  });
  assert.match(payload.subject, /Updated Shift Schedule/i);
  assert.match(payload.body, /Flagship Downtown/);
  assert.match(payload.body, /Hana Sato/);
  assert.match(payload.body, /09:00–17:00/);
});

test('buildPerformancePeriods returns weekly and monthly periods sorted newest first', () => {
  const weekly = buildPerformancePeriods('weekly', ['2026-12-10', '2026-12-31'], '2026-12-31');
  assert.ok(weekly.length >= 3);
  assert.equal(weekly[0].startDate, '2026-12-28');
  assert.equal(weekly[0].endDate, '2027-01-03');

  const monthly = buildPerformancePeriods('monthly', ['2026-10-15'], '2026-12-31');
  assert.equal(monthly[0].key, '2026-12');
  assert.equal(monthly[0].startDate, '2026-12-01');
  assert.equal(monthly[0].endDate, '2026-12-31');
  assert.ok(monthly.some((m) => m.key === '2026-10'));
});

test('buildShopPerformanceWorkbook computes sales, manpower, labor %, and operating net', () => {
  const s1: Shift = { ...shift, id: 's1', date: '2026-12-29' };
  const s2: Shift = { ...shift, id: 's2', date: '2026-12-30' };
  const reg: CashRegister = {
    id: 'r1',
    shiftId: 's1',
    date: '2026-12-29',
    startingCash: 200,
    setBy: 'Elena',
    acknowledged: true,
    transactions: [
      { id: 't1', type: 'in', category: 'Cash Sales', amount: 500, note: '', recordedBy: 'Alex', recordedByUid: 'u1', createdAt: '2026-12-29T12:00:00Z' },
      { id: 't2', type: 'out', category: 'Supplies', amount: 50, note: '', recordedBy: 'Alex', recordedByUid: 'u1', createdAt: '2026-12-29T13:00:00Z' },
    ],
    actualEndingCash: 645,
    expectedEndingCash: 650,
    variance: -5,
    status: 'audited',
  };
  const att: AttendanceRecord = {
    id: 'a1',
    shiftId: 's1',
    cutoffId: 'cut_1',
    employeeId: 'emp_1',
    ownerUid: 'u1',
    date: '2026-12-29',
    scheduledStart: '09:00',
    scheduledEnd: '17:00',
    clockInAt: '2026-12-29T09:00:00',
    clockOutAt: '2026-12-29T18:00:00',
    clockInPhotoCaptured: true,
    clockOutPhotoCaptured: true,
    clockInCaptureSource: 'camera',
    clockOutCaptureSource: 'camera',
    totalHours: 9,
    lateMinutes: 0,
    overtimeHours: 1,
    status: 'completed',
  };
  const period = buildPerformancePeriods('weekly', ['2026-12-29'], '2026-12-31')[0];
  const wb = buildShopPerformanceWorkbook({
    mode: 'weekly',
    period,
    employees,
    shifts: [s1, s2],
    attendance: [att],
    cashRegisters: [reg],
    todayISO: '2026-12-31',
  });

  // Sales: 500 in, 50 out, net 450, variance -5
  assert.equal(wb.totals.totalCashSales, 500);
  assert.equal(wb.totals.totalExpenses, 50);
  assert.equal(wb.totals.netCashSales, 450);
  assert.equal(wb.totals.totalVariance, -5);
  // Manpower: Alex 8*24 + 1*24*1.5 = 228
  assert.equal(wb.totals.totalHours, 9);
  assert.equal(wb.totals.totalLaborCost, 228);
  assert.equal(wb.totals.laborPctOfSales, 45.6);
  // Operating net: 450 - 228 = 222
  assert.equal(wb.totals.operatingNet, 222);
  // Hana missed both past shifts (29 & 30), Alex missed 30
  assert.equal(wb.manpowerRows.find((r) => r.employeeId === 'emp_1')?.absences, 1);
  assert.equal(wb.manpowerRows.find((r) => r.employeeId === 'emp_2')?.absences, 2);
});

test('formatCurrency outputs PHP peso symbol and formatTimeShort outputs Asia/Manila time', () => {
  assert.equal(formatCurrency(1490), '₱1,490.00');
  assert.equal(formatCurrency(-25.5), '-₱25.50');
  // 00:30 UTC == 08:30 Asia/Manila (UTC+8)
  assert.equal(formatTimeShort('2026-12-31T00:30:00.000Z'), '08:30');
});

test('getYesterdayCashTally computes diff between today starting cash and yesterday ending tally', () => {
  const yesterdayReg: CashRegister = {
    id: 'reg_prev',
    shiftId: 'shift_prev',
    date: '2026-12-30',
    startingCash: 300,
    setBy: 'Elena',
    acknowledged: true,
    transactions: [],
    expectedEndingCash: 914.5,
    actualEndingCash: 914.5,
    variance: 0,
    status: 'audited',
  };
  const todayReg: CashRegister = {
    id: 'reg_today',
    shiftId: 'shift_today',
    date: '2026-12-31',
    startingCash: 300,
    setBy: 'Elena',
    acknowledged: false,
    transactions: [],
    expectedEndingCash: 300,
    variance: 0,
    status: 'pending_ack',
  };
  const tally = getYesterdayCashTally([yesterdayReg, todayReg], todayReg);
  assert.ok(tally);
  assert.equal(tally.tally, 914.5);
  assert.equal(tally.diff, -614.5);
  assert.equal(tally.date, '2026-12-30');
});

test('calculateClosingOvertimePay and aggregateCutoffReport include dailyRate and closing OT', () => {
  assert.equal(calculateClosingOvertimePay(100, 2), 300);

  const rep: ClosingReport = {
    id: 'rep_1',
    shiftId: shift.id,
    date: '2026-12-31',
    submittedBy: 'Alex Mercer',
    submittedByUid: 'uid_1',
    submittedAt: '2026-12-31T10:00:00.000Z',
    completedTaskCount: 4,
    pendingTaskCount: 0,
    notCompletedTaskCount: 0,
    onlineUpdatesSummary: '',
    inStoreUpdatesSummary: '',
    startingCash: 300,
    totalCashIn: 500,
    totalCashOut: 0,
    actualEndingCash: 800,
    variance: 0,
    handoverNotes: 'Smooth shift',
    clockOutVerifiedCount: 1,
    isOvertime: true,
    isHalfDay: false,
    isUndertime: false,
    overtimeHours: 2,
    computedOvertimePay: 72,
    approvalStatus: 'approved',
  };

  const report = aggregateCutoffReport({
    cutoff,
    employees,
    shifts: [shift],
    attendance: [],
    todayISO: '2026-12-31',
    closingReports: [rep],
  });

  const alex = report.find((r) => r.employeeId === 'emp_1')!;
  assert.equal(alex.dailyRate, 192);
  assert.equal(alex.closingOvertimeHours, 2);
  assert.equal(alex.closingOvertimePay, 72);
  assert.equal(alex.estimatedPay, 72);

  const email = buildPayslipEmailPayload({
    summary: alex,
    cutoff,
    logs: [],
    shopLocation: 'Flagship Downtown',
  });
  assert.match(email.subject, /PAYSLIP/i);
  assert.match(email.body, /DAILY RATE/i);
  assert.match(email.body, /CLOSING REPORT OT/i);
});
