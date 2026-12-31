import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Lock, Mail, Plus, Printer, Unlock, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  aggregateCutoffReport,
  buildPayslipEmailPayload,
  formatCurrency,
  formatDateTimeMnl,
  formatTimeShort,
  getDateISO,
  round2,
} from '../../lib/operations';
import { exportCutoffExcel, exportCutoffPdf, exportEmployeePayslipPdf } from '../../lib/exports';
import type { EmployeeCutoffSummary } from '../../types/shop';

export function PayrollView() {
  const { data, currentUser, isAdmin, saveCutoff, toggleCutoffStatus, sendPayslipEmail } = useStore();
  const [selectedCutoffId, setSelectedCutoffId] = useState(
    () => data.cutoffs.find((c) => c.status === 'open')?.id || data.cutoffs[0]?.id || ''
  );
  const [detailEmployee, setDetailEmployee] = useState<EmployeeCutoffSummary | null>(null);
  const [payslipEmail, setPayslipEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<string | null>(null);
  const [showNewCutoff, setShowNewCutoff] = useState(false);
  const [newCutoff, setNewCutoff] = useState({
    label: '',
    startDate: getDateISO(new Date()),
    endDate: getDateISO(new Date()),
    dailyOvertimeThreshold: 8,
  });

  const cutoff = data.cutoffs.find((c) => c.id === selectedCutoffId) || data.cutoffs[0];

  const summaries = useMemo(() => {
    if (!cutoff) return [];
    const list = aggregateCutoffReport({
      cutoff,
      employees: data.employees,
      shifts: data.shifts,
      attendance: data.attendance,
      todayISO: getDateISO(new Date()),
      closingReports: data.closingReports,
    });
    return isAdmin ? list : list.filter((s) => currentUser && s.employeeId === currentUser.id);
  }, [cutoff, data.employees, data.shifts, data.attendance, data.closingReports, isAdmin, currentUser]);

  const openPayslip = (s: EmployeeCutoffSummary) => {
    const emp = data.employees.find((e) => e.id === s.employeeId);
    setPayslipEmail(emp?.email || currentUser?.email || '');
    setEmailStatus(null);
    setDetailEmployee(s);
  };

  const totalHours = summaries.reduce((acc, s) => acc + s.totalHours, 0);
  const totalOT = summaries.reduce((acc, s) => acc + s.overtimeHours + (s.closingOvertimeHours || 0), 0);
  const totalEstPay = summaries.reduce((acc, s) => acc + s.estimatedPay, 0);

  const handleCreateCutoff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCutoff.label.trim()) return;
    await saveCutoff({
      label: newCutoff.label.trim(),
      startDate: newCutoff.startDate,
      endDate: newCutoff.endDate,
      dailyOvertimeThreshold: Number(newCutoff.dailyOvertimeThreshold) || 8,
      status: 'open',
    });
    setShowNewCutoff(false);
    setNewCutoff({ ...newCutoff, label: '' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3704C]">
            Accumulated working hours linked directly to verified clock-in/out logs
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2E9DC] mt-1">
            {isAdmin ? 'Payroll Cutoffs & Reports' : 'My Working Hours'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select payroll cutoff period"
            value={cutoff?.id || ''}
            onChange={(e) => setSelectedCutoffId(e.target.value)}
            className="px-3 py-2 text-xs bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
          >
            {data.cutoffs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} ({c.status})
              </option>
            ))}
          </select>

          {!isAdmin && summaries[0] && (
            <button
              type="button"
              onClick={() => openPayslip(summaries[0])}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              View / Print Payslip
            </button>
          )}

          {isAdmin && cutoff && (
            <>
              <button
                type="button"
                onClick={() => exportCutoffExcel({ cutoff, summaries, attendance: data.attendance, shifts: data.shifts })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC] text-xs font-medium hover:bg-[#353F36] whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#E2B588]" />
                Export Excel
              </button>
              <button
                type="button"
                onClick={() => exportCutoffPdf({ cutoff, summaries, shopLocation: data.activeLocation })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC] text-xs font-medium hover:bg-[#353F36] whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-[#E2B588]" />
                Export PDF
              </button>
              <button
                type="button"
                onClick={() => setShowNewCutoff(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                New Cutoff
              </button>
            </>
          )}
        </div>
      </div>

      {/* Active Cutoff Strip */}
      {cutoff && (
        <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 flex-1">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">Period Range</div>
              <div className="font-mono tabular-nums text-xs font-medium text-[#F2E9DC] mt-1.5">
                {cutoff.startDate} to {cutoff.endDate}
              </div>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">Total Hours</div>
              <div className="font-mono tabular-nums text-xl font-semibold text-[#F2E9DC] mt-0.5">
                {totalHours.toFixed(2)}h
              </div>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
                Overtime (&gt;{cutoff.dailyOvertimeThreshold}h/day)
              </div>
              <div className="font-mono tabular-nums text-xl font-semibold text-[#E2B588] mt-0.5">
                {totalOT.toFixed(2)}h
              </div>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">Estimated Gross Pay</div>
              <div className="font-mono tabular-nums text-xl font-semibold text-[#86EFAC] mt-0.5">
                {formatCurrency(totalEstPay)}
              </div>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => toggleCutoffStatus(cutoff.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[rgba(242,233,220,0.2)] text-[#F2E9DC] hover:bg-[#353F36] whitespace-nowrap shrink-0"
            >
              {cutoff.status === 'open' ? <Lock className="w-3.5 h-3.5 text-[#E2B588]" /> : <Unlock className="w-3.5 h-3.5 text-[#86EFAC]" />}
              {cutoff.status === 'open' ? 'Close Cutoff' : 'Reopen Cutoff'}
            </button>
          )}
        </div>
      )}

      {/* Employee Summary Table */}
      <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.12)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[rgba(242,233,220,0.1)] font-mono text-[10px] uppercase tracking-[0.12em] text-[#D7CABB]/70">
                <th className="py-3 px-5">Employee</th>
                <th className="py-3 px-3 text-right">Daily Rate</th>
                <th className="py-3 px-3 text-right">Shifts</th>
                <th className="py-3 px-3 text-right">Regular (h)</th>
                <th className="py-3 px-3 text-right">OT (h)</th>
                <th className="py-3 px-3 text-right">Total (h)</th>
                <th className="py-3 px-3 text-right">Late</th>
                <th className="py-3 px-3 text-right">Absences</th>
                <th className="py-3 px-3 text-right">Est. Pay</th>
                <th className="py-3 px-5 text-right">Payslip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(242,233,220,0.08)] text-xs">
              {summaries.map((s) => (
                <tr key={s.employeeId} className="hover:bg-[#323B33]">
                  <td className="py-3 px-5">
                    <div className="user-name text-[13px] text-[#F2E9DC]">{s.employeeName}</div>
                    <div className="text-[11px] text-[#D7CABB]/70">
                      {s.position} · {formatCurrency(s.hourlyRate)}/h
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right text-[#E2B588]">
                    {formatCurrency(s.dailyRate)}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right text-[#D7CABB]">
                    {s.completedShifts}/{s.scheduledShifts}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right text-[#F2E9DC]">
                    {s.regularHours.toFixed(2)}
                  </td>
                  <td className={`py-3 px-3 font-mono tabular-nums text-right ${(s.overtimeHours + (s.closingOvertimeHours || 0)) > 0 ? 'text-[#E2B588] font-medium' : 'text-[#D7CABB]/40'}`}>
                    {(s.overtimeHours + (s.closingOvertimeHours || 0)).toFixed(2)}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right font-semibold text-[#F2E9DC]">
                    {s.totalHours.toFixed(2)}
                  </td>
                  <td className={`py-3 px-3 font-mono tabular-nums text-right ${s.lateArrivals > 0 ? 'text-[#FCD34D]' : 'text-[#D7CABB]/40'}`}>
                    {s.lateArrivals > 0 ? `${s.lateArrivals} (${s.totalLateMinutes}m)` : '0'}
                  </td>
                  <td className={`py-3 px-3 font-mono tabular-nums text-right ${s.absences > 0 ? 'text-[#FCA5A5] font-medium' : 'text-[#D7CABB]/40'}`}>
                    {s.absences}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right text-[#86EFAC] font-semibold">
                    {formatCurrency(s.estimatedPay)}
                  </td>
                  <td className="py-3 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => openPayslip(s)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#E2B588] hover:underline whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" /> Payslip
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable & Emailable Kalye Luma Payslip Modal */}
      {detailEmployee && cutoff && (() => {
        const empLogs = data.attendance.filter(
          (a) => a.cutoffId === cutoff.id && a.employeeId === detailEmployee.employeeId
        );
        const regPay = round2(detailEmployee.regularHours * detailEmployee.hourlyRate);
        const otPay = round2(detailEmployee.overtimeHours * detailEmployee.hourlyRate * 1.5);
        const closingOtHrs = round2(detailEmployee.closingOvertimeHours || 0);
        const closingOtPay = round2(detailEmployee.closingOvertimePay || 0);

        const handleSendEmail = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!payslipEmail.trim()) return;
          setSendingEmail(true);
          setEmailStatus(null);
          const payload = buildPayslipEmailPayload({
            summary: detailEmployee,
            cutoff,
            logs: empLogs,
            shopLocation: data.activeLocation,
          });
          const res = await sendPayslipEmail({
            recipientEmail: payslipEmail.trim(),
            recipientName: detailEmployee.employeeName,
            subject: payload.subject,
            body: payload.body,
          });
          setSendingEmail(false);
          if (res.ok) {
            setEmailStatus(
              res.deliveryMode === 'smtp_sent'
                ? `SENT TO ${payslipEmail.trim().toUpperCase()}`
                : `QUEUED & LOGGED FOR ${payslipEmail.trim().toUpperCase()}`
            );
          }
        };

        return (
          <div className="fixed inset-0 z-50 bg-[#141915]/85 flex items-center justify-center p-4" role="dialog" aria-modal="true">
            <div className="parchment-slip payslip-print-area w-full max-w-3xl max-h-[90vh] overflow-y-auto">
              {/* Header */}
              <div className="flex items-start justify-between px-6 py-5 bg-[#222923] text-[#F2E9DC] border-b-[3px] border-[#A3704C]">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.16em] text-[#E2B588]">
                    KALYE LUMA WORKSPACE · OFFICIAL PAYSLIP
                  </p>
                  <h2 className="user-name text-2xl text-[#F2E9DC] mt-0.5">
                    {detailEmployee.employeeName}
                  </h2>
                  <p className="font-mono text-[10px] text-[#D7CABB]/80 mt-0.5">
                    {detailEmployee.position} · {data.activeLocation} · {cutoff.label} ({cutoff.startDate} – {cutoff.endDate})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailEmployee(null)}
                  aria-label="Close payslip"
                  className="no-print p-1 text-[#D7CABB] hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                {/* Rates & Net Pay KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="bg-white border border-[#D9CEBF] p-3">
                    <div className="font-mono text-[10px] text-[#633F26]">Daily Rate ({cutoff.dailyOvertimeThreshold}H)</div>
                    <div className="font-mono tabular-nums text-base font-bold text-[#211B16] mt-1">
                      {formatCurrency(detailEmployee.dailyRate)}
                    </div>
                  </div>
                  <div className="bg-white border border-[#D9CEBF] p-3">
                    <div className="font-mono text-[10px] text-[#633F26]">Hourly Rate</div>
                    <div className="font-mono tabular-nums text-base font-bold text-[#211B16] mt-1">
                      {formatCurrency(detailEmployee.hourlyRate)}/H
                    </div>
                  </div>
                  <div className="bg-white border border-[#D9CEBF] p-3">
                    <div className="font-mono text-[10px] text-[#633F26]">Hours / OT</div>
                    <div className="font-mono tabular-nums text-base font-bold text-[#92400E] mt-1">
                      {detailEmployee.totalHours.toFixed(2)}H / {(detailEmployee.overtimeHours + closingOtHrs).toFixed(2)}H
                    </div>
                  </div>
                  <div className="bg-[#2D3E30] border border-[#1A261C] p-3 text-[#F2E9DC]">
                    <div className="font-mono text-[10px] text-[#E2B588]">Est. Net Pay</div>
                    <div className="font-mono tabular-nums text-base font-bold text-[#86EFAC] mt-1">
                      {formatCurrency(detailEmployee.estimatedPay)}
                    </div>
                  </div>
                </div>

                {/* Working Hours Earnings Computation Table */}
                <div className="overflow-x-auto border border-[#D9CEBF] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#D9CEBF] bg-[#FAF7F0] font-mono text-[10px] uppercase tracking-wider text-[#633F26]">
                        <th className="py-2 px-3">Earnings Computation</th>
                        <th className="py-2 px-3 text-right">Hours</th>
                        <th className="py-2 px-3 text-right">Rate</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE0CE] text-[#261F1A]">
                      <tr>
                        <td className="py-2 px-3 font-medium">Regular Working Hours</td>
                        <td className="py-2 px-3 font-mono tabular-nums text-right">{detailEmployee.regularHours.toFixed(2)}H</td>
                        <td className="py-2 px-3 font-mono tabular-nums text-right">{formatCurrency(detailEmployee.hourlyRate)}/H</td>
                        <td className="py-2 px-3 font-mono tabular-nums text-right font-semibold">{formatCurrency(regPay)}</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-medium">Attendance Overtime (1.5x)</td>
                        <td className="py-2 px-3 font-mono tabular-nums text-right">{detailEmployee.overtimeHours.toFixed(2)}H</td>
                        <td className="py-2 px-3 font-mono tabular-nums text-right">{formatCurrency(detailEmployee.hourlyRate * 1.5)}/H</td>
                        <td className="py-2 px-3 font-mono tabular-nums text-right font-semibold">{formatCurrency(otPay)}</td>
                      </tr>
                      {(closingOtHrs > 0 || closingOtPay > 0) && (
                        <tr>
                          <td className="py-2 px-3 font-medium">Closing Report Overtime (1.5x)</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-right">{closingOtHrs.toFixed(2)}H</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-right">{formatCurrency(detailEmployee.hourlyRate * 1.5)}/H</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-right font-semibold">{formatCurrency(closingOtPay)}</td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-[#633F26]/40 bg-[#F2E9DC] font-bold text-[#211B16]">
                        <td className="py-2.5 px-3">Total Estimated Gross / Net Pay</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right">{(detailEmployee.totalHours + closingOtHrs).toFixed(2)}H</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-[10px] text-[#633F26]">
                          Daily: {formatCurrency(detailEmployee.dailyRate)}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-[#166534]">
                          {formatCurrency(detailEmployee.estimatedPay)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Attendance Summary Badges */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center font-mono text-[10px]">
                  <div className="bg-white border border-[#D9CEBF] p-2">
                    <div className="text-[#6E5F52]">Shifts</div>
                    <div className="font-bold text-[#211B16] mt-0.5">{detailEmployee.completedShifts}/{detailEmployee.scheduledShifts}</div>
                  </div>
                  <div className="bg-white border border-[#D9CEBF] p-2">
                    <div className="text-[#6E5F52]">Late</div>
                    <div className="font-bold text-[#92400E] mt-0.5">{detailEmployee.lateArrivals} ({detailEmployee.totalLateMinutes}M)</div>
                  </div>
                  <div className="bg-white border border-[#D9CEBF] p-2">
                    <div className="text-[#6E5F52]">Absent</div>
                    <div className="font-bold text-[#991B1B] mt-0.5">{detailEmployee.absences}</div>
                  </div>
                  <div className="bg-white border border-[#D9CEBF] p-2">
                    <div className="text-[#6E5F52]">Incomplete</div>
                    <div className="font-bold text-[#211B16] mt-0.5">{detailEmployee.incompleteLogs}</div>
                  </div>
                  <div className="bg-white border border-[#D9CEBF] p-2">
                    <div className="text-[#6E5F52]">Half Day</div>
                    <div className="font-bold text-[#211B16] mt-0.5">{detailEmployee.halfDayCount || 0}</div>
                  </div>
                  <div className="bg-white border border-[#D9CEBF] p-2">
                    <div className="text-[#6E5F52]">Undertime</div>
                    <div className="font-bold text-[#211B16] mt-0.5">{detailEmployee.undertimeCount || 0}</div>
                  </div>
                </div>

                {/* Daily Time Record */}
                <div className="overflow-x-auto border border-[#D9CEBF] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#D9CEBF] bg-[#FAF7F0] font-mono text-[10px] uppercase tracking-wider text-[#633F26]">
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Scheduled</th>
                        <th className="py-2 px-3">In (MNL)</th>
                        <th className="py-2 px-3">Out (MNL)</th>
                        <th className="py-2 px-3 text-right">Hours</th>
                        <th className="py-2 px-3 text-right">Late</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE0CE] text-[#261F1A]">
                      {empLogs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-4 text-center text-[#6E5F52]">
                            No attendance logs in this cutoff period.
                          </td>
                        </tr>
                      ) : (
                        empLogs.map((a) => (
                          <tr key={a.id}>
                            <td className="py-2 px-3 font-mono tabular-nums">{a.date}</td>
                            <td className="py-2 px-3 font-mono tabular-nums text-[#6E5F52]">
                              {a.scheduledStart}–{a.scheduledEnd}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums">{formatTimeShort(a.clockInAt)}</td>
                            <td className="py-2 px-3 font-mono tabular-nums">{formatTimeShort(a.clockOutAt)}</td>
                            <td className="py-2 px-3 font-mono tabular-nums text-right">{a.totalHours.toFixed(2)}h</td>
                            <td className="py-2 px-3 font-mono tabular-nums text-right">
                              {a.lateMinutes > 0 ? `${a.lateMinutes}m` : '—'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Printable Signatures */}
                <div className="grid grid-cols-2 gap-10 pt-6 text-center font-mono text-[10px] text-[#633F26]">
                  <div>
                    <div className="border-b border-[#633F26] h-8" />
                    <div className="mt-1">Employee Signature</div>
                  </div>
                  <div>
                    <div className="border-b border-[#633F26] h-8" />
                    <div className="mt-1">Authorized Manager / Admin</div>
                  </div>
                </div>
                <p className="font-mono text-[9px] text-[#827366] text-center">
                  Generated {formatDateTimeMnl()} · Kalye Luma Workspace · “To build Kalye Luma, aligned with everyone.”
                </p>

                {/* Actions: Print, PDF, Send Email */}
                <div className="no-print pt-4 border-t border-dashed border-[#D9CEBF] space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2D3E30] text-[#F9F6F0] border border-[#1A261C] text-xs font-semibold hover:bg-[#233226]"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print Payslip
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportEmployeePayslipPdf({
                          summary: detailEmployee,
                          cutoff,
                          logs: empLogs,
                          shopLocation: data.activeLocation,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-white text-[#633F26] border border-[#A3704C] text-xs font-semibold hover:bg-[#EAE0CE]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PDF
                    </button>
                  </div>

                  <form onSubmit={handleSendEmail} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="email"
                      required
                      aria-label="Recipient email for payslip"
                      placeholder="Enter email address to send payslip..."
                      value={payslipEmail}
                      onChange={(e) => setPayslipEmail(e.target.value)}
                      className="flex-1 px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-mono text-xs tracking-normal"
                    />
                    <button
                      type="submit"
                      disabled={sendingEmail}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] disabled:opacity-50 whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {sendingEmail ? 'Sending...' : 'Send Payslip'}
                    </button>
                  </form>
                  {emailStatus && (
                    <p className="font-mono text-[10px] font-bold text-[#166534]">{emailStatus}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* New Payroll Cutoff Modal */}
      {showNewCutoff && (
        <div className="fixed inset-0 z-50 bg-[#141915]/80 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCreateCutoff} className="parchment-slip w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#D9CEBF]">
              <h2 className="font-display text-xl font-bold text-[#211B16]">Configure Payroll Cutoff</h2>
              <button type="button" onClick={() => setShowNewCutoff(false)} aria-label="Close">
                <X className="w-4 h-4 text-[#6E5F52]" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <label className="block space-y-1 text-xs font-semibold text-[#594D43]">
                Label (e.g., Jan 1–15, 2027)
                <input
                  type="text"
                  required
                  value={newCutoff.label}
                  onChange={(e) => setNewCutoff({ ...newCutoff, label: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D9CEBF] bg-white text-[#261F1A] text-sm font-normal"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-semibold text-[#594D43]">
                  Start Date
                  <input
                    type="date"
                    required
                    value={newCutoff.startDate}
                    onChange={(e) => setNewCutoff({ ...newCutoff, startDate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#D9CEBF] bg-white text-[#261F1A] text-sm font-normal"
                  />
                </label>
                <label className="block space-y-1 text-xs font-semibold text-[#594D43]">
                  End Date
                  <input
                    type="date"
                    required
                    value={newCutoff.endDate}
                    onChange={(e) => setNewCutoff({ ...newCutoff, endDate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#D9CEBF] bg-white text-[#261F1A] text-sm font-normal"
                  />
                </label>
              </div>
              <label className="block space-y-1 text-xs font-semibold text-[#594D43]">
                Daily Overtime Threshold (hours)
                <input
                  type="number"
                  min={1}
                  max={24}
                  step={0.5}
                  value={newCutoff.dailyOvertimeThreshold}
                  onChange={(e) => setNewCutoff({ ...newCutoff, dailyOvertimeThreshold: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-[#D9CEBF] bg-white text-[#261F1A] text-sm font-mono font-normal"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-dashed border-[#D9CEBF]">
              <button
                type="button"
                onClick={() => setShowNewCutoff(false)}
                className="px-4 py-2 text-xs font-semibold text-[#261F1A] border border-[#D9CEBF] bg-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-[#F9F6F0] bg-[#2D3E30] border border-[#1A261C] hover:bg-[#233226]"
              >
                Create Cutoff
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
