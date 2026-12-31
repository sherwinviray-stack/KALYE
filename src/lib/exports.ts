import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AttendanceRecord,
  Employee,
  EmployeeCutoffSummary,
  PayrollCutoff,
  Shift,
  ShopPerformanceWorkbook,
} from '../types/shop';
import { formatCurrencyPdf, formatDateTimeMnl, formatTimeShort, round2 } from './operations';

export function exportCutoffExcel(params: {
  cutoff: PayrollCutoff;
  summaries: EmployeeCutoffSummary[];
  attendance: AttendanceRecord[];
  shifts: Shift[];
}): void {
  const { cutoff, summaries, attendance, shifts } = params;
  const wb = XLSX.utils.book_new();

  const summaryRows = summaries.map((s) => ({
    Employee: s.employeeName,
    Position: s.position,
    'Hourly Rate (PHP)': s.hourlyRate,
    'Scheduled Shifts': s.scheduledShifts,
    'Completed Shifts': s.completedShifts,
    'Regular Hours': s.regularHours,
    'Overtime Hours': s.overtimeHours,
    'Total Hours': s.totalHours,
    'Late Arrivals': s.lateArrivals,
    'Late Minutes': s.totalLateMinutes,
    Absences: s.absences,
    'Incomplete Logs': s.incompleteLogs,
    'Estimated Pay (PHP)': s.estimatedPay,
  }));

  const detailRows = attendance
    .filter((a) => a.cutoffId === cutoff.id)
    .map((a) => {
      const emp = summaries.find((s) => s.employeeId === a.employeeId);
      const shift = shifts.find((s) => s.id === a.shiftId);
      return {
        Date: a.date,
        Employee: emp?.employeeName || a.employeeId,
        Shift: shift?.name || a.shiftId,
        'Scheduled Window': `${a.scheduledStart}-${a.scheduledEnd}`,
        'Clock In (MNL)': formatTimeShort(a.clockInAt),
        'Clock Out (MNL)': formatTimeShort(a.clockOutAt),
        'Total Hours': a.totalHours,
        'Overtime Hours': a.overtimeHours,
        'Late (min)': a.lateMinutes,
        Status: a.status,
      };
    });

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  const wsDetail = XLSX.utils.json_to_sheet(detailRows.length ? detailRows : [{ Notice: 'No logs in this cutoff' }]);

  XLSX.utils.book_append_sheet(wb, wsSummary, 'Cutoff Summary');
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Attendance Logs');

  const safeLabel = cutoff.label.replace(/[^a-zA-Z0-9_-]+/g, '_');
  XLSX.writeFile(wb, `Kalye_Luma_Workspace_Payroll_${safeLabel}.xlsx`);
}

export function exportCutoffPdf(params: {
  cutoff: PayrollCutoff;
  summaries: EmployeeCutoffSummary[];
  shopLocation: string;
}): void {
  const { cutoff, summaries, shopLocation } = params;
  const doc = new jsPDF({ orientation: 'landscape' });

  doc.setFontSize(16);
  doc.text('Kalye Luma Workspace — Payroll Cutoff Report', 14, 18);
  doc.setFontSize(10);
  doc.setTextColor(80, 90, 105);
  doc.text(`Location: ${shopLocation}  |  Period: ${cutoff.label} (${cutoff.startDate} to ${cutoff.endDate})  |  Status: ${cutoff.status.toUpperCase()}`, 14, 25);

  const totalHours = summaries.reduce((acc, s) => acc + s.totalHours, 0);
  const totalPay = summaries.reduce((acc, s) => acc + s.estimatedPay, 0);

  autoTable(doc, {
    startY: 32,
    head: [[
      'Employee',
      'Position',
      'Shifts',
      'Regular (h)',
      'Overtime (h)',
      'Total (h)',
      'Late',
      'Absent',
      'Incomplete',
      'Est. Pay',
    ]],
    body: summaries.map((s) => [
      s.employeeName,
      s.position,
      `${s.completedShifts}/${s.scheduledShifts}`,
      s.regularHours.toFixed(2),
      s.overtimeHours.toFixed(2),
      s.totalHours.toFixed(2),
      `${s.lateArrivals} (${s.totalLateMinutes}m)`,
      String(s.absences),
      String(s.incompleteLogs),
      formatCurrencyPdf(s.estimatedPay),
    ]),
    foot: [[
      'TOTAL',
      '',
      '',
      '',
      '',
      totalHours.toFixed(2),
      '',
      '',
      '',
      formatCurrencyPdf(totalPay),
    ]],
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [15, 23, 42] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
  });

  const safeLabel = cutoff.label.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Kalye_Luma_Workspace_Payroll_${safeLabel}.pdf`);
}

export function exportPerformanceSheetsExcel(workbook: ShopPerformanceWorkbook): void {
  const wb = XLSX.utils.book_new();
  const { period, mode, summaryRows, salesRows, manpowerRows, totals } = workbook;

  const summarySheetData = [
    ...summaryRows.map((r) => ({
      Date: r.date,
      Shifts: r.shiftsCount,
      'Staff Scheduled': r.staffScheduled,
      'Staff Worked': r.staffWorked,
      'Cash Sales (PHP)': r.cashSales,
      'Expenses (PHP)': r.expenses,
      'Net Sales (PHP)': r.netSales,
      'Hours Worked': r.totalHours,
      'Est. Labor Cost (PHP)': r.estLaborCost,
      'Labor % of Sales': `${r.laborPctOfSales.toFixed(1)}%`,
      'Cash Variance (PHP)': r.variance,
    })),
    {
      Date: 'TOTAL',
      Shifts: summaryRows.reduce((s, r) => s + r.shiftsCount, 0),
      'Staff Scheduled': totals.totalScheduledShifts,
      'Staff Worked': totals.totalCompletedShifts,
      'Cash Sales (PHP)': totals.totalCashSales,
      'Expenses (PHP)': totals.totalExpenses,
      'Net Sales (PHP)': totals.netCashSales,
      'Hours Worked': totals.totalHours,
      'Est. Labor Cost (PHP)': totals.totalLaborCost,
      'Labor % of Sales': `${totals.laborPctOfSales.toFixed(1)}%`,
      'Cash Variance (PHP)': totals.totalVariance,
    },
  ];

  const salesSheetData = [
    ...salesRows.map((r) => ({
      Date: r.date,
      Shift: r.shiftName,
      Location: r.location,
      'Opening Float (PHP)': r.startingCash,
      'Cash Sales (PHP)': r.cashSales,
      'Expenses (PHP)': r.expenses,
      'Net Cash Flow (PHP)': r.netCashFlow,
      'Expected End (PHP)': r.expectedEndingCash,
      'Actual Count (PHP)': r.actualEndingCash ?? 'Pending',
      'Variance (PHP)': r.variance,
      Status: r.status,
    })),
    {
      Date: 'TOTAL',
      Shift: `${salesRows.length} registers`,
      Location: '',
      'Opening Float (PHP)': '',
      'Cash Sales (PHP)': totals.totalCashSales,
      'Expenses (PHP)': totals.totalExpenses,
      'Net Cash Flow (PHP)': totals.netCashSales,
      'Expected End (PHP)': '',
      'Actual Count (PHP)': '',
      'Variance (PHP)': totals.totalVariance,
      Status: '',
    },
  ];

  const manpowerSheetData = [
    ...manpowerRows.map((r) => ({
      Employee: r.employeeName,
      Position: r.position,
      Location: r.location,
      'Hourly Rate (PHP)': r.hourlyRate,
      'Scheduled Shifts': r.scheduledShifts,
      'Completed Shifts': r.completedShifts,
      'Attendance %': `${r.attendanceRate.toFixed(1)}%`,
      'Regular Hrs': r.regularHours,
      'Overtime Hrs': r.overtimeHours,
      'Total Hrs': r.totalHours,
      'Late (count)': r.lateArrivals,
      'Late (min)': r.lateMinutes,
      Absences: r.absences,
      'Est. Labor Cost (PHP)': r.estLaborCost,
    })),
    {
      Employee: 'TOTAL',
      Position: '',
      Location: '',
      'Hourly Rate (PHP)': '',
      'Scheduled Shifts': totals.totalScheduledShifts,
      'Completed Shifts': totals.totalCompletedShifts,
      'Attendance %': `${totals.avgAttendanceRate.toFixed(1)}%`,
      'Regular Hrs': totals.regularHours,
      'Overtime Hrs': totals.overtimeHours,
      'Total Hrs': totals.totalHours,
      'Late (count)': manpowerRows.reduce((s, r) => s + r.lateArrivals, 0),
      'Late (min)': totals.totalLateMinutes,
      Absences: totals.totalAbsences,
      'Est. Labor Cost (PHP)': totals.totalLaborCost,
    },
  ];

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summarySheetData), 'Summary Sheet');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salesSheetData), 'Sales Sheet');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(manpowerSheetData), 'Manpower Sheet');

  const safePeriod = period.key.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const tag = mode === 'weekly' ? 'Weekly' : 'Monthly';
  XLSX.writeFile(wb, `Kalye_Luma_Performance_${tag}_${safePeriod}.xlsx`);
}

export function exportWeeklySchedulePdf(params: {
  weekDates: string[];
  shifts: Shift[];
  employees: Employee[];
  shopLocation: string;
  title?: string;
}): void {
  const { weekDates, shifts, employees, shopLocation, title = 'Weekly Staff Schedule' } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const empById = new Map(employees.map((e) => [e.id, e]));

  // Header band (deep forest moss #222923 + saddle leather rule #A3704C)
  doc.setFillColor(34, 41, 35);
  doc.rect(0, 0, 297, 26, 'F');
  doc.setFillColor(163, 112, 76);
  doc.rect(0, 26, 297, 1.5, 'F');

  doc.setTextColor(242, 233, 220);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`Kalye Luma Workspace — ${title}`, 14, 12);

  doc.setTextColor(226, 181, 136);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Week: ${weekDates[0]} to ${weekDates[6]}   |   Location: ${shopLocation}   |   "To build Kalye Luma, aligned with everyone."`,
    14,
    19.5
  );

  // Build 7-day calendar matrix
  const weekShifts = shifts
    .filter((s) => weekDates.includes(s.date))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));

  const calendarColumns = weekDates.map((d, i) => `${dayNames[i]}\n${d.slice(5)}`);
  const calendarRow = weekDates.map((dateISO) => {
    const dayItems = weekShifts.filter((s) => s.date === dateISO);
    if (dayItems.length === 0) return '— No shifts —';
    return dayItems
      .map((s) => {
        const staffNames = s.assignedEmployeeIds
          .map((id) => empById.get(id)?.fullName || id)
          .join(', ');
        return `${s.name}\n${s.startTime}–${s.endTime}\n${staffNames || 'Unassigned'}`;
      })
      .join('\n\n');
  });

  autoTable(doc, {
    startY: 33,
    head: [calendarColumns],
    body: [calendarRow],
    styles: {
      fontSize: 7.5,
      cellPadding: 3,
      valign: 'top',
      lineColor: [217, 206, 191],
      lineWidth: 0.25,
      textColor: [38, 31, 26],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [45, 62, 48],
      textColor: [242, 233, 220],
      fontStyle: 'bold',
      halign: 'center',
    },
    bodyStyles: {
      fillColor: [249, 245, 238],
      minCellHeight: 42,
    },
  });

  // Shift Roster Details table below the calendar grid
  const afterCalendarY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 82;

  doc.setTextColor(34, 41, 35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Shift Roster & Handover Details', 14, afterCalendarY + 10);

  autoTable(doc, {
    startY: afterCalendarY + 13,
    head: [['Date', 'Shift', 'Time', 'Location', 'Assigned Staff', 'Headcount', 'Status', 'Handover Notes']],
    body: weekShifts.length
      ? weekShifts.map((s) => [
          s.date,
          s.name,
          `${s.startTime}–${s.endTime}`,
          s.shopLocation,
          s.assignedEmployeeIds.map((id) => empById.get(id)?.fullName || id).join(', ') || 'Unassigned',
          String(s.assignedEmployeeIds.length),
          s.status,
          s.handoverInstructions || '—',
        ])
      : [['—', 'No shifts scheduled for this week', '', '', '', '0', '', '']],
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [38, 31, 26],
      lineColor: [217, 206, 191],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [99, 63, 38],
      textColor: [249, 246, 240],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [242, 233, 220],
    },
    columnStyles: {
      0: { cellWidth: 23 },
      1: { cellWidth: 32 },
      2: { cellWidth: 24 },
      3: { cellWidth: 32 },
      4: { cellWidth: 52 },
      5: { cellWidth: 18, halign: 'center' },
      6: { cellWidth: 20 },
      7: { cellWidth: 'auto' },
    },
  });

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(110, 95, 82);
    doc.text(
      `GENERATED ${formatDateTimeMnl()}   ·   KALYE LUMA WORKSPACE   ·   PAGE ${i} OF ${pageCount}`,
      14,
      202
    );
  }

  doc.save(`Kalye_Luma_Weekly_Schedule_${weekDates[0]}_to_${weekDates[6]}.pdf`);
}

export function exportEmployeePayslipPdf(params: {
  summary: EmployeeCutoffSummary;
  cutoff: PayrollCutoff;
  logs: AttendanceRecord[];
  shopLocation: string;
}): void {
  const { summary, cutoff, logs, shopLocation } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Brand header band
  doc.setFillColor(34, 41, 35);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setFillColor(163, 112, 76);
  doc.rect(0, 30, 210, 1.8, 'F');

  doc.setTextColor(242, 233, 220);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('KALYE LUMA WORKSPACE', 14, 13);

  doc.setTextColor(226, 181, 136);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('OFFICIAL PAYSLIP & WORKING HOURS COMPUTATION', 14, 19.5);
  doc.text(`LOCATION: ${shopLocation.toUpperCase()}   |   "TO BUILD KALYE LUMA, ALIGNED WITH EVERYONE."`, 14, 25);

  // Employee & Period Slip Box
  doc.setFillColor(249, 245, 238);
  doc.setDrawColor(217, 206, 191);
  doc.rect(14, 38, 182, 28, 'FD');

  doc.setTextColor(99, 63, 38);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('EMPLOYEE NAME', 19, 45);
  doc.text('POSITION', 110, 45);
  doc.text('CUTOFF PERIOD', 19, 56);
  doc.text('DAILY / HOURLY RATE', 110, 56);

  doc.setTextColor(38, 31, 26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(summary.employeeName.toUpperCase(), 19, 50);
  doc.text(summary.position.toUpperCase(), 110, 50);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${cutoff.label.toUpperCase()} (${cutoff.startDate} TO ${cutoff.endDate})`, 19, 61);
  doc.text(`${formatCurrencyPdf(summary.dailyRate)} / DAY  ·  ${formatCurrencyPdf(summary.hourlyRate)} / HR`, 110, 61);

  // Earnings Breakdown Table
  const regPay = round2(summary.regularHours * summary.hourlyRate);
  const otPay = round2(summary.overtimeHours * summary.hourlyRate * 1.5);
  const closingOtHrs = round2(summary.closingOvertimeHours || 0);
  const closingOtPay = round2(summary.closingOvertimePay || 0);

  const earningsBody: string[][] = [
    [
      'REGULAR WORKING HOURS',
      `${summary.regularHours.toFixed(2)} H`,
      `${formatCurrencyPdf(summary.hourlyRate)} / H`,
      formatCurrencyPdf(regPay),
    ],
    [
      'ATTENDANCE OVERTIME (1.5X)',
      `${summary.overtimeHours.toFixed(2)} H`,
      `${formatCurrencyPdf(summary.hourlyRate * 1.5)} / H`,
      formatCurrencyPdf(otPay),
    ],
  ];

  if (closingOtHrs > 0 || closingOtPay > 0) {
    earningsBody.push([
      'CLOSING REPORT OVERTIME (1.5X)',
      `${closingOtHrs.toFixed(2)} H`,
      `${formatCurrencyPdf(summary.hourlyRate * 1.5)} / H`,
      formatCurrencyPdf(closingOtPay),
    ]);
  }

  autoTable(doc, {
    startY: 73,
    head: [['EARNINGS COMPONENT', 'HOURS / QTY', 'RATE', 'AMOUNT']],
    body: earningsBody,
    foot: [['ESTIMATED GROSS / NET PAY', `${summary.totalHours.toFixed(2)} H`, `DAILY: ${formatCurrencyPdf(summary.dailyRate)}`, formatCurrencyPdf(summary.estimatedPay)]],
    styles: { fontSize: 9, cellPadding: 3.2, textColor: [38, 31, 26], lineColor: [217, 206, 191], lineWidth: 0.2 },
    headStyles: { fillColor: [45, 62, 48], textColor: [242, 233, 220], fontStyle: 'bold' },
    footStyles: { fillColor: [242, 233, 220], textColor: [38, 31, 26], fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
  });

  const afterEarningsY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 115;

  // Attendance Summary Row
  autoTable(doc, {
    startY: afterEarningsY + 6,
    head: [['SHIFTS', 'LATE ARRIVALS', 'ABSENCES', 'INCOMPLETE', 'HALF DAY', 'UNDERTIME']],
    body: [[
      `${summary.completedShifts} / ${summary.scheduledShifts}`,
      `${summary.lateArrivals} (${summary.totalLateMinutes}M)`,
      String(summary.absences),
      String(summary.incompleteLogs),
      String(summary.halfDayCount || 0),
      String(summary.undertimeCount || 0),
    ]],
    styles: { fontSize: 8.5, cellPadding: 2.8, halign: 'center', textColor: [38, 31, 26], lineColor: [217, 206, 191], lineWidth: 0.2 },
    headStyles: { fillColor: [99, 63, 38], textColor: [249, 246, 240], fontStyle: 'bold' },
  });

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 140;

  doc.setTextColor(34, 41, 35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('DAILY TIME RECORD (MANILA TIME)', 14, afterSummaryY + 10);

  autoTable(doc, {
    startY: afterSummaryY + 13,
    head: [['DATE', 'SCHEDULED', 'CLOCK IN (MNL)', 'CLOCK OUT (MNL)', 'HOURS', 'OT (H)', 'LATE']],
    body: logs.length
      ? logs.map((a) => [
          a.date,
          `${a.scheduledStart}-${a.scheduledEnd}`,
          formatTimeShort(a.clockInAt),
          formatTimeShort(a.clockOutAt),
          a.totalHours.toFixed(2),
          a.overtimeHours.toFixed(2),
          a.lateMinutes > 0 ? `${a.lateMinutes}M` : '—',
        ])
      : [['—', 'NO ATTENDANCE LOGS FOR THIS CUTOFF', '', '', '0.00', '0.00', '—']],
    styles: { fontSize: 8, cellPadding: 2.5, textColor: [38, 31, 26], lineColor: [217, 206, 191], lineWidth: 0.2 },
    headStyles: { fillColor: [45, 62, 48], textColor: [242, 233, 220], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [249, 245, 238] },
  });

  const afterLogsY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 220;
  const sigY = Math.min(265, Math.max(afterLogsY + 22, 235));

  doc.setDrawColor(99, 63, 38);
  doc.line(20, sigY, 85, sigY);
  doc.line(125, sigY, 190, sigY);
  doc.setFontSize(8);
  doc.setTextColor(99, 63, 38);
  doc.text('EMPLOYEE SIGNATURE', 52.5, sigY + 5, { align: 'center' });
  doc.text('AUTHORIZED MANAGER / ADMIN', 157.5, sigY + 5, { align: 'center' });

  doc.setFontSize(7.5);
  doc.setTextColor(110, 95, 82);
  doc.text(`GENERATED ${formatDateTimeMnl()}   ·   KALYE LUMA WORKSPACE   ·   PHP / MNL`, 14, 286);

  const safeName = summary.employeeName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safePeriod = cutoff.label.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Kalye_Luma_Payslip_${safeName}_${safePeriod}.pdf`);
}
