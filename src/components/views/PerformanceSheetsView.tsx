import { useMemo, useState } from 'react';
import { BarChart3, Clock, Copy, Download, Lock, Table2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useStore } from '../../context/StoreContext';
import {
  buildPerformancePeriods,
  buildShopPerformanceWorkbook,
  formatCurrency,
  getDateISO,
} from '../../lib/operations';
import { exportPerformanceSheetsExcel } from '../../lib/exports';
import type { PerformancePeriodMode } from '../../types/shop';

type SheetTab = 'summary' | 'sales' | 'manpower';

const COL_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'];

export function PerformanceSheetsView() {
  const { data, isAdmin, showToast } = useStore();
  const todayISO = getDateISO(new Date());

  const [periodMode, setPeriodMode] = useState<PerformancePeriodMode>('weekly');
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>('');
  const [activeSheet, setActiveSheet] = useState<SheetTab>('summary');
  const [tardinessView, setTardinessView] = useState<'staff' | 'day'>('staff');

  const activityDates = useMemo(
    () => [
      ...data.shifts.map((s) => s.date),
      ...data.cashRegisters.map((r) => r.date),
      ...data.attendance.map((a) => a.date),
    ],
    [data.shifts, data.cashRegisters, data.attendance]
  );

  const periodOptions = useMemo(
    () => buildPerformancePeriods(periodMode, activityDates, todayISO),
    [periodMode, activityDates, todayISO]
  );

  const activePeriod =
    periodOptions.find((p) => p.key === selectedPeriodKey) ||
    periodOptions.find((p) => todayISO >= p.startDate && todayISO <= p.endDate) ||
    periodOptions[0];

  const workbook = useMemo(
    () =>
      buildShopPerformanceWorkbook({
        mode: periodMode,
        period: activePeriod,
        employees: data.employees,
        shifts: data.shifts,
        attendance: data.attendance,
        cashRegisters: data.cashRegisters,
        todayISO,
      }),
    [periodMode, activePeriod, data.employees, data.shifts, data.attendance, data.cashRegisters, todayISO]
  );

  const salesChartData = useMemo(
    () =>
      workbook.summaryRows.map((r) => ({
        dateLabel: r.date.slice(5),
        fullDate: r.date,
        cashSales: r.cashSales,
        expenses: r.expenses,
        netSales: r.netSales,
      })),
    [workbook.summaryRows]
  );

  const tardinessByStaffData = useMemo(
    () =>
      workbook.manpowerRows.map((r) => ({
        name: r.employeeName.split(' ')[0].toUpperCase(),
        fullName: r.employeeName,
        position: r.position,
        lateMinutes: r.lateMinutes,
        lateArrivals: r.lateArrivals,
        absences: r.absences,
        attendanceRate: r.attendanceRate,
      })),
    [workbook.manpowerRows]
  );

  const tardinessByDayData = useMemo(() => {
    if (!activePeriod) return [];
    const byDate = new Map<string, { date: string; lateMinutes: number; lateArrivals: number; absences: number }>();
    for (const row of workbook.summaryRows) {
      byDate.set(row.date, { date: row.date, lateMinutes: 0, lateArrivals: 0, absences: 0 });
    }
    for (const log of data.attendance) {
      if (log.date < activePeriod.startDate || log.date > activePeriod.endDate) continue;
      const entry = byDate.get(log.date) || { date: log.date, lateMinutes: 0, lateArrivals: 0, absences: 0 };
      entry.lateMinutes += log.lateMinutes || 0;
      if ((log.lateMinutes || 0) > 0) entry.lateArrivals += 1;
      if (log.status === 'absent') entry.absences += 1;
      byDate.set(log.date, entry);
    }
    return Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => ({
        dateLabel: item.date.slice(5),
        fullDate: item.date,
        lateMinutes: item.lateMinutes,
        lateArrivals: item.lateArrivals,
        absences: item.absences,
      }));
  }, [activePeriod, workbook.summaryRows, data.attendance]);

  const tardinessChartData = useMemo(
    () =>
      tardinessView === 'staff'
        ? tardinessByStaffData.map((item) => ({
            label: item.name,
            tooltipLabel: item.fullName,
            lateMinutes: item.lateMinutes,
            lateArrivals: item.lateArrivals,
            absences: item.absences,
          }))
        : tardinessByDayData.map((item) => ({
            label: item.dateLabel,
            tooltipLabel: `DATE: ${item.fullDate} (MNL)`,
            lateMinutes: item.lateMinutes,
            lateArrivals: item.lateArrivals,
            absences: item.absences,
          })),
    [tardinessView, tardinessByStaffData, tardinessByDayData]
  );

  const totalLateIncidents = useMemo(
    () => workbook.manpowerRows.reduce((s, r) => s + r.lateArrivals, 0),
    [workbook.manpowerRows]
  );

  if (!isAdmin) {
    return (
      <div className="parchment-slip max-w-lg p-8 space-y-3">
        <div className="flex items-center gap-2 text-[#633F26]">
          <Lock className="w-4 h-4" />
          <span className="font-mono text-[10px] uppercase tracking-[0.14em]">Admin Access Only</span>
        </div>
        <h1 className="font-display text-2xl font-bold text-[#211B16]">
          Performance Sheets Restricted
        </h1>
        <p className="text-sm text-[#594D43]">
          Weekly and monthly sales and manpower sheets are only available to Admin / Manager accounts.
        </p>
      </div>
    );
  }

  const handleModeChange = (nextMode: PerformancePeriodMode) => {
    setPeriodMode(nextMode);
    setSelectedPeriodKey('');
  };

  const handleCopyTsv = async () => {
    let lines: string[] = [];
    const { summaryRows, salesRows, manpowerRows, totals } = workbook;

    if (activeSheet === 'summary') {
      lines = [
        ['Date', 'Shifts', 'Scheduled', 'Worked', 'Cash Sales', 'Expenses', 'Net Sales', 'Hours', 'Est. Labor', 'Labor %', 'Variance'].join('\t'),
        ...summaryRows.map((r) =>
          [r.date, r.shiftsCount, r.staffScheduled, r.staffWorked, r.cashSales.toFixed(2), r.expenses.toFixed(2), r.netSales.toFixed(2), r.totalHours.toFixed(2), r.estLaborCost.toFixed(2), `${r.laborPctOfSales.toFixed(1)}%`, r.variance.toFixed(2)].join('\t')
        ),
        ['TOTAL', summaryRows.reduce((s, r) => s + r.shiftsCount, 0), totals.totalScheduledShifts, totals.totalCompletedShifts, totals.totalCashSales.toFixed(2), totals.totalExpenses.toFixed(2), totals.netCashSales.toFixed(2), totals.totalHours.toFixed(2), totals.totalLaborCost.toFixed(2), `${totals.laborPctOfSales.toFixed(1)}%`, totals.totalVariance.toFixed(2)].join('\t'),
      ];
    } else if (activeSheet === 'sales') {
      lines = [
        ['Date', 'Shift', 'Location', 'Opening Float', 'Cash Sales', 'Expenses', 'Net Flow', 'Expected End', 'Actual Count', 'Variance', 'Status'].join('\t'),
        ...salesRows.map((r) =>
          [r.date, r.shiftName, r.location, r.startingCash.toFixed(2), r.cashSales.toFixed(2), r.expenses.toFixed(2), r.netCashFlow.toFixed(2), r.expectedEndingCash.toFixed(2), r.actualEndingCash !== null ? r.actualEndingCash.toFixed(2) : 'Pending', r.variance.toFixed(2), r.status].join('\t')
        ),
        ['TOTAL', `${salesRows.length} shifts`, '', '', totals.totalCashSales.toFixed(2), totals.totalExpenses.toFixed(2), totals.netCashSales.toFixed(2), '', '', totals.totalVariance.toFixed(2), ''].join('\t'),
      ];
    } else {
      lines = [
        ['Employee', 'Position', 'Rate/hr', 'Scheduled', 'Completed', 'Attendance %', 'Reg Hrs', 'OT Hrs', 'Total Hrs', 'Late (m)', 'Absences', 'Est. Labor'].join('\t'),
        ...manpowerRows.map((r) =>
          [r.employeeName, r.position, r.hourlyRate.toFixed(2), r.scheduledShifts, r.completedShifts, `${r.attendanceRate.toFixed(1)}%`, r.regularHours.toFixed(2), r.overtimeHours.toFixed(2), r.totalHours.toFixed(2), r.lateMinutes, r.absences, r.estLaborCost.toFixed(2)].join('\t')
        ),
        ['TOTAL', '', '', totals.totalScheduledShifts, totals.totalCompletedShifts, `${totals.avgAttendanceRate.toFixed(1)}%`, totals.regularHours.toFixed(2), totals.overtimeHours.toFixed(2), totals.totalHours.toFixed(2), totals.totalLateMinutes, totals.totalAbsences, totals.totalLaborCost.toFixed(2)].join('\t'),
      ];
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast(`Copied ${activeSheet} sheet — paste directly into Google Sheets or Excel.`);
    } catch {
      showToast('Clipboard access unavailable. Use Export .xlsx instead.');
    }
  };

  const { totals, summaryRows, salesRows, manpowerRows } = workbook;

  const sheetMeta: Record<SheetTab, { title: string; cols: number; rows: number; formula: string }> = {
    summary: {
      title: 'Summary Sheet',
      cols: 11,
      rows: summaryRows.length,
      formula:
        summaryRows.length > 0
          ? `=SUM(E2:E${summaryRows.length + 1}) − SUM(F2:F${summaryRows.length + 1})`
          : '=0  [No records in selected period]',
    },
    sales: {
      title: 'Sales Sheet',
      cols: 11,
      rows: salesRows.length,
      formula:
        salesRows.length > 0
          ? `=SUM(E2:E${salesRows.length + 1})  [Cash Register Inflows]`
          : '=0  [No cash register logs in selected period]',
    },
    manpower: {
      title: 'Manpower Sheet',
      cols: 12,
      rows: manpowerRows.length,
      formula: '=REG_HRS * RATE + OT_HRS * RATE * 1.5',
    },
  };

  const currentMeta = sheetMeta[activeSheet];

  return (
    <div className="space-y-6">
      {/* Header + Period Dropdowns */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3704C] whitespace-nowrap">
            Sales &amp; Manpower Workbook · PHP · MNL
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2E9DC] mt-1">
            Performance Sheets
          </h1>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
          <select
            aria-label="Performance view mode"
            value={periodMode}
            onChange={(e) => handleModeChange(e.target.value as PerformancePeriodMode)}
            className="px-3 py-2 text-xs font-semibold bg-[#2B332C] border border-[#A3704C]/70 text-[#F2E9DC]"
          >
            <option value="weekly">Weekly Performance</option>
            <option value="monthly">Monthly Performance</option>
          </select>

          <select
            aria-label="Select performance period"
            value={activePeriod?.key || ''}
            onChange={(e) => setSelectedPeriodKey(e.target.value)}
            className="px-3 py-2 text-xs bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
          >
            {periodOptions.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCopyTsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#2B332C] border border-[rgba(242,233,220,0.2)] text-[#F2E9DC] text-xs font-semibold hover:bg-[#364037] whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5 text-[#E2B588]" />
            Copy Sheet
          </button>

          <button
            type="button"
            onClick={() => {
              exportPerformanceSheetsExcel(workbook);
              showToast(`Exported ${periodMode === 'weekly' ? 'Weekly' : 'Monthly'} Performance workbook (.xlsx).`);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export .xlsx
          </button>
        </div>
      </div>

      {/* Period KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
            {periodMode === 'weekly' ? 'Weekly' : 'Monthly'} Cash Sales
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#86EFAC] mt-2">
            {formatCurrency(totals.totalCashSales)}
          </div>
          <div className="text-xs text-[#D7CABB]/80 mt-1">
            Expenses: <span className="font-mono text-[#FCA5A5]">-{formatCurrency(totals.totalExpenses)}</span>
          </div>
        </div>

        <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
            Net Cash Flow
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#F2E9DC] mt-2">
            {formatCurrency(totals.netCashSales)}
          </div>
          <div className={`text-xs mt-1 font-mono ${Math.abs(totals.totalVariance) < 0.01 ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'}`}>
            Variance: {formatCurrency(totals.totalVariance)}
          </div>
        </div>

        <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
            Manpower Hours
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#E2B588] mt-2">
            {totals.totalHours.toFixed(2)} hrs
          </div>
          <div className="text-xs text-[#D7CABB]/80 mt-1">
            {totals.regularHours.toFixed(1)}h reg · {totals.overtimeHours.toFixed(1)}h OT
          </div>
        </div>

        <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
            Labor % of Sales
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#F2E9DC] mt-2">
            {totals.totalCashSales > 0 ? `${totals.laborPctOfSales.toFixed(1)}%` : '—'}
          </div>
          <div className="text-xs text-[#D7CABB]/80 mt-1">
            Est. Labor: <span className="font-mono">{formatCurrency(totals.totalLaborCost)}</span>
          </div>
        </div>
      </div>

      {/* Performance Graphs: Sales & Tardiness */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Sales Performance Chart */}
        <section
          aria-label="Sales performance graph"
          className="bg-[#2B332C] border border-[rgba(242,233,220,0.12)] p-5 flex flex-col gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-[#E2B588]">
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Sales Performance ({periodMode === 'weekly' ? 'Weekly' : 'Monthly'} · PHP)</span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#F2E9DC] mt-0.5">
                Cash Sales vs Expenses &amp; Net Flow
              </h2>
            </div>
            <div className="text-right font-mono shrink-0">
              <div className="text-[10px] text-[#D7CABB]/70">Net Flow</div>
              <div className={`text-sm font-bold tabular-nums ${totals.netCashSales >= 0 ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'}`}>
                {formatCurrency(totals.netCashSales)}
              </div>
            </div>
          </div>

          {salesChartData.length === 0 ? (
            <div className="h-[250px] flex items-center justify-center border border-dashed border-[rgba(242,233,220,0.14)] text-xs text-[#D7CABB]/70 font-mono">
              No cash register sales data in selected period.
            </div>
          ) : (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={salesChartData} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(242,233,220,0.1)" />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fill: '#D7CABB', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={{ stroke: 'rgba(242,233,220,0.2)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) => `₱${v >= 1000 ? `${(v / 1000).toFixed(1)}K` : v}`}
                    tick={{ fill: '#D7CABB', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={62}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1B211C',
                      border: '1px solid #A3704C',
                      borderRadius: 0,
                      fontSize: '11px',
                      fontFamily: 'JetBrains Mono, monospace',
                      color: '#F2E9DC',
                      textTransform: 'uppercase',
                    }}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullDate ? `DATE: ${payload[0].payload.fullDate} (MNL)` : ''
                    }
                    formatter={(value: unknown, name: unknown) => [formatCurrency(Number(value) || 0), String(name)]}
                  />
                  <Legend
                    wrapperStyle={{
                      fontSize: '10px',
                      fontFamily: 'JetBrains Mono, monospace',
                      paddingTop: '8px',
                      textTransform: 'uppercase',
                    }}
                  />
                  <Bar dataKey="cashSales" name="Cash Sales" fill="#4ADE80" maxBarSize={32} isAnimationActive={false} />
                  <Bar dataKey="expenses" name="Expenses" fill="#F87171" maxBarSize={32} isAnimationActive={false} />
                  <Line
                    type="monotone"
                    dataKey="netSales"
                    name="Net Flow"
                    stroke="#E2B588"
                    strokeWidth={2.5}
                    isAnimationActive={false}
                    dot={{ r: 3.5, fill: '#E2B588', stroke: '#1B211C', strokeWidth: 1 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Tardiness & Attendance Chart */}
        <section
          aria-label="Tardiness performance graph"
          className="bg-[#2B332C] border border-[rgba(242,233,220,0.12)] p-5 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-[#FCD34D]">
                <Clock className="w-3.5 h-3.5" />
                <span>Tardiness Performance (Asia/Manila · MNL)</span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#F2E9DC] mt-0.5">
                Late Minutes &amp; Absences
              </h2>
            </div>
            <div className="inline-flex border border-[rgba(242,233,220,0.18)] bg-[#1B211C]">
              <button
                type="button"
                onClick={() => setTardinessView('staff')}
                className={`px-2.5 py-1 font-mono text-[10px] font-semibold transition-colors ${
                  tardinessView === 'staff' ? 'bg-[#A3704C] text-white' : 'text-[#D7CABB] hover:text-[#F2E9DC]'
                }`}
              >
                By Staff
              </button>
              <button
                type="button"
                onClick={() => setTardinessView('day')}
                className={`px-2.5 py-1 font-mono text-[10px] font-semibold transition-colors ${
                  tardinessView === 'day' ? 'bg-[#A3704C] text-white' : 'text-[#D7CABB] hover:text-[#F2E9DC]'
                }`}
              >
                By Day
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center font-mono bg-[#1B211C]/70 border border-[rgba(242,233,220,0.08)] py-2 px-3">
            <div>
              <div className="text-[9px] text-[#D7CABB]/65">Late Min</div>
              <div className="text-xs font-bold text-[#FCD34D] tabular-nums">{totals.totalLateMinutes}M</div>
            </div>
            <div className="border-x border-[rgba(242,233,220,0.08)]">
              <div className="text-[9px] text-[#D7CABB]/65">Late Count</div>
              <div className="text-xs font-bold text-[#F2E9DC] tabular-nums">{totalLateIncidents}</div>
            </div>
            <div>
              <div className="text-[9px] text-[#D7CABB]/65">Absences</div>
              <div className="text-xs font-bold text-[#FCA5A5] tabular-nums">{totals.totalAbsences}</div>
            </div>
          </div>

          {tardinessChartData.length === 0 ? (
            <div className="h-[202px] flex items-center justify-center border border-dashed border-[rgba(242,233,220,0.14)] text-xs text-[#D7CABB]/70 font-mono">
              No attendance tardiness records in selected period.
            </div>
          ) : (
            <div className="h-[202px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tardinessChartData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(242,233,220,0.1)" />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#F2E9DC', fontSize: 10, fontWeight: 700, fontFamily: 'Newsreader, Georgia, serif' }}
                    axisLine={{ stroke: 'rgba(242,233,220,0.2)' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#D7CABB', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1B211C',
                      border: '1px solid #A3704C',
                      borderRadius: 0,
                      fontSize: '11px',
                      fontFamily: 'JetBrains Mono, monospace',
                      color: '#F2E9DC',
                      textTransform: 'uppercase',
                    }}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.tooltipLabel || ''}
                    formatter={(value: unknown, name: unknown) => [String(value ?? 0), String(name)]}
                  />
                  <Legend
                    wrapperStyle={{
                      fontSize: '10px',
                      fontFamily: 'JetBrains Mono, monospace',
                      paddingTop: '8px',
                      textTransform: 'uppercase',
                    }}
                  />
                  <Bar dataKey="lateMinutes" name="Late (Min)" fill="#FCD34D" maxBarSize={32} isAnimationActive={false} />
                  <Bar dataKey="absences" name="Absences" fill="#F87171" maxBarSize={24} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Spreadsheet Workbook Surface */}
      <div className="bg-[#F2E9DC] text-[#261F1A] border-2 border-[#D9CEBF] shadow-[6px_7px_0_rgba(0,0,0,0.28)] overflow-hidden">
        {/* Formula / Workbook Bar */}
        <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 bg-[#E6DAC6] border-b border-[#CBBDA8]">
          <div className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] font-bold text-[#633F26] pr-3 border-r border-[#CBBDA8]">
            <Table2 className="w-3.5 h-3.5" />
            <span>{periodMode === 'weekly' ? 'WK' : 'MO'}</span>
          </div>
          <div className="font-mono text-[11px] font-semibold text-[#211B16] bg-white border border-[#CBBDA8] px-2.5 py-0.5">
            fx
          </div>
          <div className="font-mono text-[11px] text-[#3C332B] bg-white border border-[#CBBDA8] px-3 py-0.5 flex-1 min-w-[200px] truncate">
            {currentMeta.formula}
          </div>
          <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#633F26] whitespace-nowrap">
            {activePeriod?.startDate} → {activePeriod?.endDate}
          </div>
        </div>

        {/* Sheet Grid */}
        <div className="overflow-x-auto">
          {activeSheet === 'summary' && (
            <table className="w-full text-left border-collapse font-sans text-xs min-w-[860px]">
              <thead>
                <tr className="bg-[#DFD2BC] text-[#633F26] font-mono text-[10px]">
                  <th className="w-10 py-1 text-center border-r border-b border-[#CBBDA8]">#</th>
                  {COL_LETTERS.slice(0, 11).map((c) => (
                    <th key={c} className="py-1 px-2.5 text-center border-r border-b border-[#CBBDA8] last:border-r-0">
                      {c}
                    </th>
                  ))}
                </tr>
                <tr className="bg-[#ECE1CE] text-[#211B16] font-mono text-[10px] uppercase tracking-[0.08em]">
                  <th className="py-2 text-center border-r border-b border-[#CBBDA8] text-[#6E5F52]">1</th>
                  <th className="py-2 px-3 border-r border-b border-[#CBBDA8]">Date</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Shifts</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Sched.</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Worked</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Cash Sales</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Expenses</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Net Sales</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Total Hrs</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Est. Labor</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Labor %</th>
                  <th className="py-2 px-3 text-right border-b border-[#CBBDA8]">Variance</th>
                </tr>
              </thead>
              <tbody>
                {summaryRows.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-10 text-center text-[#6E5F52] bg-white">
                      No shifts, cash register records, or attendance logs recorded for {activePeriod?.label}.
                    </td>
                  </tr>
                ) : (
                  summaryRows.map((row, idx) => (
                    <tr key={row.date} className={idx % 2 === 0 ? 'bg-white hover:bg-[#FAF5EB]' : 'bg-[#F8F3EA] hover:bg-[#FAF5EB]'}>
                      <td className="py-2 text-center font-mono text-[10px] text-[#6E5F52] bg-[#EFE5D5] border-r border-b border-[#D9CEBF]">
                        {idx + 2}
                      </td>
                      <td className="py-2 px-3 font-mono font-medium border-r border-b border-[#D9CEBF] whitespace-nowrap">{row.date}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">{row.shiftsCount}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">{row.staffScheduled}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">{row.staffWorked}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right text-[#166534] font-semibold border-r border-b border-[#D9CEBF]">
                        {formatCurrency(row.cashSales)}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right text-[#991B1B] border-r border-b border-[#D9CEBF]">
                        {formatCurrency(row.expenses)}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right font-semibold border-r border-b border-[#D9CEBF]">
                        {formatCurrency(row.netSales)}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">
                        {row.totalHours.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">
                        {formatCurrency(row.estLaborCost)}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">
                        {row.cashSales > 0 ? `${row.laborPctOfSales.toFixed(1)}%` : '—'}
                      </td>
                      <td className={`py-2 px-3 font-mono tabular-nums text-right font-semibold border-b border-[#D9CEBF] ${Math.abs(row.variance) < 0.01 ? 'text-[#166534]' : 'text-[#991B1B]'}`}>
                        {formatCurrency(row.variance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="bg-[#E8DEC9] font-mono text-xs font-bold text-[#211B16]">
                  <td className="py-2.5 text-center text-[10px] text-[#633F26] border-r border-t-2 border-[#A3704C]">Σ</td>
                  <td className="py-2.5 px-3 border-r border-t-2 border-[#A3704C]">TOTAL</td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">
                    {summaryRows.reduce((s, r) => s + r.shiftsCount, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">
                    {totals.totalScheduledShifts}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">
                    {totals.totalCompletedShifts}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#166534] border-r border-t-2 border-[#A3704C]">
                    {formatCurrency(totals.totalCashSales)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#991B1B] border-r border-t-2 border-[#A3704C]">
                    {formatCurrency(totals.totalExpenses)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">
                    {formatCurrency(totals.netCashSales)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">
                    {totals.totalHours.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">
                    {formatCurrency(totals.totalLaborCost)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">
                    {totals.totalCashSales > 0 ? `${totals.laborPctOfSales.toFixed(1)}%` : '—'}
                  </td>
                  <td className={`py-2.5 px-3 text-right tabular-nums border-t-2 border-[#A3704C] ${Math.abs(totals.totalVariance) < 0.01 ? 'text-[#166534]' : 'text-[#991B1B]'}`}>
                    {formatCurrency(totals.totalVariance)}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {activeSheet === 'sales' && (
            <table className="w-full text-left border-collapse font-sans text-xs min-w-[900px]">
              <thead>
                <tr className="bg-[#DFD2BC] text-[#633F26] font-mono text-[10px]">
                  <th className="w-10 py-1 text-center border-r border-b border-[#CBBDA8]">#</th>
                  {COL_LETTERS.slice(0, 11).map((c) => (
                    <th key={c} className="py-1 px-2.5 text-center border-r border-b border-[#CBBDA8] last:border-r-0">
                      {c}
                    </th>
                  ))}
                </tr>
                <tr className="bg-[#ECE1CE] text-[#211B16] font-mono text-[10px] uppercase tracking-[0.08em]">
                  <th className="py-2 text-center border-r border-b border-[#CBBDA8] text-[#6E5F52]">1</th>
                  <th className="py-2 px-3 border-r border-b border-[#CBBDA8]">Date</th>
                  <th className="py-2 px-3 border-r border-b border-[#CBBDA8]">Shift</th>
                  <th className="py-2 px-3 border-r border-b border-[#CBBDA8]">Location</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Opening Float</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Cash Sales</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Expenses</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Net Flow</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Expected</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Actual</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Variance</th>
                  <th className="py-2 px-3 text-right border-b border-[#CBBDA8]">Status</th>
                </tr>
              </thead>
              <tbody>
                {salesRows.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-10 text-center text-[#6E5F52] bg-white">
                      No cash register sales logs recorded for {activePeriod?.label}.
                    </td>
                  </tr>
                ) : (
                  salesRows.map((row, idx) => (
                    <tr key={row.registerId} className={idx % 2 === 0 ? 'bg-white hover:bg-[#FAF5EB]' : 'bg-[#F8F3EA] hover:bg-[#FAF5EB]'}>
                      <td className="py-2 text-center font-mono text-[10px] text-[#6E5F52] bg-[#EFE5D5] border-r border-b border-[#D9CEBF]">
                        {idx + 2}
                      </td>
                      <td className="py-2 px-3 font-mono border-r border-b border-[#D9CEBF] whitespace-nowrap">{row.date}</td>
                      <td className="py-2 px-3 font-medium border-r border-b border-[#D9CEBF]">{row.shiftName}</td>
                      <td className="py-2 px-3 text-[#5B4E43] border-r border-b border-[#D9CEBF]">{row.location}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">{formatCurrency(row.startingCash)}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right text-[#166534] font-semibold border-r border-b border-[#D9CEBF]">{formatCurrency(row.cashSales)}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right text-[#991B1B] border-r border-b border-[#D9CEBF]">{formatCurrency(row.expenses)}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right font-semibold border-r border-b border-[#D9CEBF]">{formatCurrency(row.netCashFlow)}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">{formatCurrency(row.expectedEndingCash)}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">
                        {row.actualEndingCash !== null ? formatCurrency(row.actualEndingCash) : 'Pending'}
                      </td>
                      <td className={`py-2 px-3 font-mono tabular-nums text-right font-semibold border-r border-b border-[#D9CEBF] ${Math.abs(row.variance) < 0.01 ? 'text-[#166534]' : 'text-[#991B1B]'}`}>
                        {row.actualEndingCash !== null ? formatCurrency(row.variance) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right uppercase text-[#5B4E43] border-b border-[#D9CEBF] whitespace-nowrap">{row.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="bg-[#E8DEC9] font-mono text-xs font-bold text-[#211B16]">
                  <td className="py-2.5 text-center text-[10px] text-[#633F26] border-r border-t-2 border-[#A3704C]">Σ</td>
                  <td className="py-2.5 px-3 border-r border-t-2 border-[#A3704C]">TOTAL</td>
                  <td className="py-2.5 px-3 border-r border-t-2 border-[#A3704C]">{salesRows.length} logs</td>
                  <td className="py-2.5 px-3 border-r border-t-2 border-[#A3704C]" />
                  <td className="py-2.5 px-3 border-r border-t-2 border-[#A3704C]" />
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#166534] border-r border-t-2 border-[#A3704C]">{formatCurrency(totals.totalCashSales)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#991B1B] border-r border-t-2 border-[#A3704C]">{formatCurrency(totals.totalExpenses)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">{formatCurrency(totals.netCashSales)}</td>
                  <td className="py-2.5 px-3 border-r border-t-2 border-[#A3704C]" />
                  <td className="py-2.5 px-3 border-r border-t-2 border-[#A3704C]" />
                  <td className={`py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C] ${Math.abs(totals.totalVariance) < 0.01 ? 'text-[#166534]' : 'text-[#991B1B]'}`}>
                    {formatCurrency(totals.totalVariance)}
                  </td>
                  <td className="py-2.5 px-3 border-t-2 border-[#A3704C]" />
                </tr>
              </tfoot>
            </table>
          )}

          {activeSheet === 'manpower' && (
            <table className="w-full text-left border-collapse font-sans text-xs min-w-[940px]">
              <thead>
                <tr className="bg-[#DFD2BC] text-[#633F26] font-mono text-[10px]">
                  <th className="w-10 py-1 text-center border-r border-b border-[#CBBDA8]">#</th>
                  {COL_LETTERS.slice(0, 12).map((c) => (
                    <th key={c} className="py-1 px-2.5 text-center border-r border-b border-[#CBBDA8] last:border-r-0">
                      {c}
                    </th>
                  ))}
                </tr>
                <tr className="bg-[#ECE1CE] text-[#211B16] font-mono text-[10px] uppercase tracking-[0.08em]">
                  <th className="py-2 text-center border-r border-b border-[#CBBDA8] text-[#6E5F52]">1</th>
                  <th className="py-2 px-3 border-r border-b border-[#CBBDA8]">Employee</th>
                  <th className="py-2 px-3 border-r border-b border-[#CBBDA8]">Position</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Rate/hr</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Sched.</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Done</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Attend %</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Reg Hrs</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">OT Hrs</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Total Hrs</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Late (m)</th>
                  <th className="py-2 px-3 text-right border-r border-b border-[#CBBDA8]">Abs.</th>
                  <th className="py-2 px-3 text-right border-b border-[#CBBDA8]">Est. Labor</th>
                </tr>
              </thead>
              <tbody>
                {manpowerRows.map((row, idx) => (
                  <tr key={row.employeeId} className={idx % 2 === 0 ? 'bg-white hover:bg-[#FAF5EB]' : 'bg-[#F8F3EA] hover:bg-[#FAF5EB]'}>
                    <td className="py-2 text-center font-mono text-[10px] text-[#6E5F52] bg-[#EFE5D5] border-r border-b border-[#D9CEBF]">
                      {idx + 2}
                    </td>
                    <td className="py-2 px-3 user-name text-[12px] text-[#211B16] border-r border-b border-[#D9CEBF] whitespace-nowrap">{row.employeeName}</td>
                    <td className="py-2 px-3 text-[#5B4E43] border-r border-b border-[#D9CEBF] whitespace-nowrap">{row.position}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">{formatCurrency(row.hourlyRate)}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">{row.scheduledShifts}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">{row.completedShifts}</td>
                    <td className={`py-2 px-3 font-mono tabular-nums text-right font-semibold border-r border-b border-[#D9CEBF] ${row.scheduledShifts === 0 ? 'text-[#827366]' : row.attendanceRate >= 90 ? 'text-[#166534]' : 'text-[#92400E]'}`}>
                      {row.scheduledShifts > 0 ? `${row.attendanceRate.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">{row.regularHours.toFixed(2)}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right text-[#92400E] border-r border-b border-[#D9CEBF]">{row.overtimeHours.toFixed(2)}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right font-semibold border-r border-b border-[#D9CEBF]">{row.totalHours.toFixed(2)}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right border-r border-b border-[#D9CEBF]">{row.lateMinutes}</td>
                    <td className={`py-2 px-3 font-mono tabular-nums text-right font-semibold border-r border-b border-[#D9CEBF] ${row.absences > 0 ? 'text-[#991B1B]' : 'text-[#6E5F52]'}`}>{row.absences}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right font-semibold border-b border-[#D9CEBF]">{formatCurrency(row.estLaborCost)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#E8DEC9] font-mono text-xs font-bold text-[#211B16]">
                  <td className="py-2.5 text-center text-[10px] text-[#633F26] border-r border-t-2 border-[#A3704C]">Σ</td>
                  <td className="py-2.5 px-3 border-r border-t-2 border-[#A3704C]">TOTAL / AVG</td>
                  <td className="py-2.5 px-3 border-r border-t-2 border-[#A3704C]">{manpowerRows.length} staff</td>
                  <td className="py-2.5 px-3 border-r border-t-2 border-[#A3704C]" />
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">{totals.totalScheduledShifts}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">{totals.totalCompletedShifts}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">{totals.avgAttendanceRate.toFixed(1)}%</td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">{totals.regularHours.toFixed(2)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">{totals.overtimeHours.toFixed(2)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">{totals.totalHours.toFixed(2)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-r border-t-2 border-[#A3704C]">{totals.totalLateMinutes}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#991B1B] border-r border-t-2 border-[#A3704C]">{totals.totalAbsences}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums border-t-2 border-[#A3704C]">{formatCurrency(totals.totalLaborCost)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>

        {/* Bottom Sheet Tabs Rail (Sheets-style) */}
        <div
          role="tablist"
          aria-label="Performance workbook sheets"
          className="flex flex-wrap items-center justify-between gap-2 px-3 bg-[#DFD2BC] border-t border-[#CBBDA8]"
        >
          <div className="flex items-center overflow-x-auto">
            {([
              ['summary', 'Summary Sheet', summaryRows.length],
              ['sales', 'Sales Sheet', salesRows.length],
              ['manpower', 'Manpower Sheet', manpowerRows.length],
            ] as const).map(([key, label, count]) => {
              const active = activeSheet === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveSheet(key)}
                  className={`px-4 py-2.5 text-xs font-semibold flex items-center gap-2 border-r border-[#CBBDA8] transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#F2E9DC] text-[#211B16] border-t-2 border-t-[#A3704C] -mt-px'
                      : 'text-[#5B4E43] hover:bg-[#EAE0CE] hover:text-[#211B16]'
                  }`}
                >
                  <span>{label}</span>
                  <span className="font-mono text-[10px] text-[#633F26]">{count}</span>
                </button>
              );
            })}
          </div>
          <div className="font-mono text-[10px] text-[#633F26] py-2 pr-1 whitespace-nowrap">
            Operating Net (Sales − Expenses − Labor):{' '}
            <strong className={totals.operatingNet >= 0 ? 'text-[#166534]' : 'text-[#991B1B]'}>
              {formatCurrency(totals.operatingNet)}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
}
