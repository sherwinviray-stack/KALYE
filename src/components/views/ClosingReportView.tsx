import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Flag } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  calculateCashRegister,
  calculateClosingOvertimePay,
  evaluateClosingReadiness,
  formatCurrency,
  getDateISO,
  summarizePurchasesByChannel,
} from '../../lib/operations';

const OT_HOUR_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8];

export function ClosingReportView() {
  const { data, currentUser, isAdmin, submitClosingReport, reviewClosingReport } = useStore();
  const todayISO = getDateISO(new Date());
  const defaultShift = data.shifts.find((s) => s.date === todayISO) || data.shifts[0];

  const [selectedShiftId, setSelectedShiftId] = useState(defaultShift?.id || '');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [isUndertime, setIsUndertime] = useState(false);
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [isOvertime, setIsOvertime] = useState(false);
  const [overtimeHours, setOvertimeHours] = useState<number>(1);

  const shift = data.shifts.find((s) => s.id === selectedShiftId) || defaultShift;
  const register = data.cashRegisters.find((r) => shift && r.shiftId === shift.id);
  const tasks = data.tasks.filter((t) => shift && t.shiftId === shift.id);
  const clockOuts = data.attendance.filter((a) => shift && a.shiftId === shift.id && a.clockOutPhotoCaptured);

  const hourlyRate = currentUser?.hourlyRate || 0;
  const computedOvertimePay = useMemo(
    () => (isOvertime ? calculateClosingOvertimePay(hourlyRate, overtimeHours) : 0),
    [isOvertime, hourlyRate, overtimeHours]
  );

  const regCalc = useMemo(() => (register ? calculateCashRegister(register) : null), [register]);
  const purchaseSummary = useMemo(() => summarizePurchasesByChannel(data.purchases), [data.purchases]);

  const readiness = useMemo(
    () => evaluateClosingReadiness({ register, tasks, handoverNotes }),
    [register, tasks, handoverNotes]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shift || !register || !regCalc || !readiness.canSubmit) return;
    await submitClosingReport({
      shiftId: shift.id,
      date: shift.date,
      completedTaskCount: readiness.completedCount,
      pendingTaskCount: readiness.pendingCount,
      notCompletedTaskCount: readiness.notCompletedCount,
      onlineUpdatesSummary: purchaseSummary.onlineSummary,
      inStoreUpdatesSummary: purchaseSummary.inStoreSummary,
      startingCash: register.startingCash,
      totalCashIn: regCalc.totalCashIn,
      totalCashOut: regCalc.totalCashOut,
      actualEndingCash: register.actualEndingCash || 0,
      variance: regCalc.variance,
      discrepancyReason: register.discrepancyReason,
      handoverNotes: handoverNotes.trim(),
      clockOutVerifiedCount: clockOuts.length,
      isUndertime,
      isHalfDay,
      isOvertime,
      overtimeHours: isOvertime ? overtimeHours : 0,
      computedOvertimePay: isOvertime ? computedOvertimePay : 0,
    });
    setHandoverNotes('');
    setIsUndertime(false);
    setIsHalfDay(false);
    setIsOvertime(false);
    setOvertimeHours(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3704C]">
            Tasks, Purchases, Cash Count &amp; Clock-Outs
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2E9DC] mt-1">
            End-of-Shift Closing Report
          </h1>
        </div>

        <select
          aria-label="Select shift to close"
          value={shift?.id || ''}
          onChange={(e) => setSelectedShiftId(e.target.value)}
          className="px-3 py-2 text-xs bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
        >
          {data.shifts.map((s) => (
            <option key={s.id} value={s.id}>
              {s.date} · {s.name} ({s.status})
            </option>
          ))}
        </select>
      </div>

      {/* Live Closing Summary Form (Parchment Slip) */}
      {shift && (
        <form onSubmit={handleSubmit} className="parchment-slip p-6 space-y-6">
          <div className="pb-3 border-b border-dashed border-[#D9CEBF] flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#633F26]">
                Official Shift Closing &amp; Handover Slip
              </p>
              <h2 className="font-display text-xl font-bold text-[#211B16] mt-0.5">
                {shift.date} · {shift.name}
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26] bg-[#EAE0CE] border border-[#D9CEBF] px-2.5 py-1">
              {shift.startTime}–{shift.endTime}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-6 border-b border-dashed border-[#D9CEBF] text-xs">
            <div className="space-y-1">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">Shift Tasks</div>
              <div className="font-mono tabular-nums text-base font-bold text-[#211B16]">
                {readiness.completedCount} done / {readiness.pendingCount + readiness.notCompletedCount} open
              </div>
            </div>
            <div className="space-y-1">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">Cash Reconciliation</div>
              <div className="font-mono tabular-nums text-base font-bold text-[#211B16]">
                {regCalc ? formatCurrency(register?.actualEndingCash ?? 0) : 'Missing'}
              </div>
              <div className={regCalc && Math.abs(regCalc.variance) >= 0.01 ? 'text-[#991B1B] font-semibold' : 'text-[#166534] font-semibold'}>
                {regCalc ? `${regCalc.varianceLabel}: ${formatCurrency(regCalc.variance)}` : 'Set register first'}
              </div>
            </div>
            <div className="space-y-1">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">Purchasing Status</div>
              <div className="text-[#211B16] font-medium">Online: {purchaseSummary.onlineSummary}</div>
              <div className="text-[#5B4E43]">In-Store: {purchaseSummary.inStoreSummary}</div>
            </div>
            <div className="space-y-1">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">Verified Clock-Outs</div>
              <div className="font-mono tabular-nums text-base font-bold text-[#211B16]">
                {clockOuts.length} / {shift.assignedEmployeeIds.length}
              </div>
            </div>
          </div>

          {/* Shift Hours Adjustment Checkboxes */}
          <div className="bg-[#FAF7F0] border border-[#D9CEBF] p-4 space-y-3">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#633F26]">
              Shift Time Adjustment &amp; Overtime Declaration
            </div>
            <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-[#211B16]">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isUndertime}
                  onChange={(e) => setIsUndertime(e.target.checked)}
                  className="w-4 h-4 accent-[#92400E]"
                />
                Undertime
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isHalfDay}
                  onChange={(e) => setIsHalfDay(e.target.checked)}
                  className="w-4 h-4 accent-[#92400E]"
                />
                Half Day
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isOvertime}
                  onChange={(e) => setIsOvertime(e.target.checked)}
                  className="w-4 h-4 accent-[#2D3E30]"
                />
                Overtime
              </label>
            </div>

            {isOvertime && (
              <div className="pt-3 border-t border-dashed border-[#D9CEBF] grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Overtime Hours to Add
                  <select
                    aria-label="Select overtime hours"
                    value={overtimeHours}
                    onChange={(e) => setOvertimeHours(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-mono text-xs font-semibold"
                  >
                    {OT_HOUR_OPTIONS.map((hrs) => (
                      <option key={hrs} value={hrs}>
                        {hrs.toFixed(1)} {hrs === 1 ? 'Hour' : 'Hours'}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="bg-white border border-[#D9CEBF] px-3 py-2">
                  <div className="font-mono text-[9px] text-[#6E5F52]">Base Hourly Rate</div>
                  <div className="font-mono tabular-nums text-xs font-bold text-[#211B16] mt-0.5">
                    {formatCurrency(hourlyRate)} / H
                  </div>
                </div>

                <div className="bg-[#2D3E30] border border-[#1A261C] px-3 py-2 text-[#F2E9DC]">
                  <div className="font-mono text-[9px] text-[#E2B588]">Added OT Pay (1.5x Rate)</div>
                  <div className="font-mono tabular-nums text-xs font-bold text-[#86EFAC] mt-0.5">
                    +{formatCurrency(computedOvertimePay)}
                  </div>
                </div>
              </div>
            )}
          </div>

          <label className="block space-y-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
            Important Notes, Incidents &amp; Handover Concerns
            <textarea
              rows={4}
              value={handoverNotes}
              onChange={(e) => setHandoverNotes(e.target.value)}
              placeholder="Summarize equipment issues, customer notes, deliveries received, or unfinished work for the next shift..."
              className="w-full px-3 py-2.5 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-sm font-normal tracking-normal uppercase placeholder:text-[#827366]"
            />
          </label>

          {/* Readiness blockers */}
          {readiness.blockers.length > 0 ? (
            <div className="bg-[#FEF3C7] border border-[#92400E]/40 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#78350F]">
                <AlertCircle className="w-4 h-4 text-[#92400E]" />
                Complete these items before closing the shift:
              </div>
              <ul className="list-disc pl-6 text-xs text-[#78350F] space-y-1">
                {readiness.blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#14532D] bg-[#DCFCE7]/80 border border-[#166534]/40 p-3">
              <CheckCircle2 className="w-4 h-4" />
              All closing requirements are satisfied and ready to submit.
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!readiness.canSubmit}
              className="px-5 py-2.5 bg-[#2D3E30] text-[#F9F6F0] border border-[#1A261C] text-xs font-semibold hover:bg-[#233226] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Submit End-of-Shift Report
            </button>
          </div>
        </form>
      )}

      {/* Submitted Reports Queue */}
      <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.12)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[rgba(242,233,220,0.12)]">
          <h2 className="font-display text-lg font-semibold text-[#F2E9DC]">
            Submitted Closing Reports ({data.closingReports.length})
          </h2>
        </div>
        <div className="divide-y divide-[rgba(242,233,220,0.08)]">
          {data.closingReports.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#D7CABB]/70">No reports submitted yet.</p>
          ) : (
            data.closingReports.map((r) => (
              <div key={r.id} className="p-5 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-[#F2E9DC]">
                      {r.date} — Submitted by <span className="user-name text-[#E2B588]">{r.submittedBy}</span>
                    </div>
                    <div className="text-xs text-[#D7CABB]/75 mt-0.5 font-mono tabular-nums">
                      Start {formatCurrency(r.startingCash)} · In +{formatCurrency(r.totalCashIn)} · Out -{formatCurrency(r.totalCashOut)} · End {formatCurrency(r.actualEndingCash)} · Var {formatCurrency(r.variance)}
                    </div>
                    {(r.isUndertime || r.isHalfDay || r.isOvertime) && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-2 font-mono text-[9px] font-bold">
                        {r.isUndertime && (
                          <span className="px-2 py-0.5 bg-[#FEF3C7] text-[#92400E] border border-[#92400E]/40">
                            Undertime
                          </span>
                        )}
                        {r.isHalfDay && (
                          <span className="px-2 py-0.5 bg-[#FEF3C7] text-[#92400E] border border-[#92400E]/40">
                            Half Day
                          </span>
                        )}
                        {r.isOvertime && (
                          <span className="px-2 py-0.5 bg-[#2D3E30] text-[#86EFAC] border border-[#86EFAC]/40">
                            Overtime: {(r.overtimeHours || 0).toFixed(1)}H (+{formatCurrency(r.computedOvertimePay || 0)})
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono text-[10px] uppercase tracking-[0.12em] font-semibold ${
                        r.approvalStatus === 'approved'
                          ? 'text-[#86EFAC]'
                          : r.approvalStatus === 'flagged'
                          ? 'text-[#FCA5A5]'
                          : 'text-[#E2B588]'
                      }`}
                    >
                      {r.approvalStatus.replace('_', ' ')}
                    </span>
                    {isAdmin && r.approvalStatus === 'pending_review' && (
                      <>
                        <button
                          type="button"
                          onClick={() => reviewClosingReport(r.id, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-1 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58]"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewClosingReport(r.id, 'flagged')}
                          className="inline-flex items-center gap-1 px-3 py-1 border border-[#FCA5A5]/45 text-[#FCA5A5] text-xs font-semibold hover:bg-[#FCA5A5]/10"
                        >
                          <Flag className="w-3.5 h-3.5" /> Flag
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-xs text-[#F2E9DC]/90 bg-[#1B211C] border border-[rgba(242,233,220,0.1)] p-3 leading-relaxed">
                  {r.handoverNotes}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
