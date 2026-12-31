import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, ShieldCheck } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  calculateCashRegister,
  formatCurrency,
  formatTimeShort,
  getDateISO,
  getYesterdayCashTally,
} from '../../lib/operations';

export function CashRegisterView() {
  const {
    data,
    isAdmin,
    setStartingCash,
    acknowledgeStartingCash,
    updateOpeningVarianceNote,
    addCashTransaction,
    submitEndingCashCount,
    markRegisterAudited,
  } = useStore();

  const todayISO = getDateISO(new Date());
  const defaultShift = data.shifts.find((s) => s.date === todayISO) || data.shifts[0];
  const [selectedShiftId, setSelectedShiftId] = useState(defaultShift?.id || '');

  const shift = data.shifts.find((s) => s.id === selectedShiftId) || defaultShift;
  const register = data.cashRegisters.find((r) => shift && r.shiftId === shift.id);

  const [startingInput, setStartingInput] = useState('300');
  const [txType, setTxType] = useState<'in' | 'out'>('in');
  const [txCategory, setTxCategory] = useState('Cash Sales');
  const [txAmount, setTxAmount] = useState('');
  const [txNote, setTxNote] = useState('');

  const [actualInput, setActualInput] = useState('');
  const [discrepancyReason, setDiscrepancyReason] = useState('');
  const [countError, setCountError] = useState('');
  const [openingNoteDraft, setOpeningNoteDraft] = useState<Record<string, string>>({});

  const yesterdayTally = useMemo(
    () => getYesterdayCashTally(data.cashRegisters, register),
    [data.cashRegisters, register]
  );

  const calc = useMemo(() => {
    if (!register) return null;
    const parsedActual = actualInput !== '' ? Number(actualInput) : register.actualEndingCash;
    return calculateCashRegister({
      startingCash: register.startingCash,
      transactions: register.transactions,
      actualEndingCash: parsedActual,
      discrepancyReason: discrepancyReason || register.discrepancyReason,
    });
  }, [register, actualInput, discrepancyReason]);

  const handleSetStarting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shift) return;
    const amt = Number(startingInput);
    if (Number.isNaN(amt) || amt < 0) return;
    await setStartingCash(shift.id, shift.date, amt);
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!register) return;
    const amt = Number(txAmount);
    if (Number.isNaN(amt) || amt <= 0 || !txCategory.trim()) return;
    await addCashTransaction(register.id, {
      type: txType,
      category: txCategory.trim(),
      amount: amt,
      note: txNote.trim(),
    });
    setTxAmount('');
    setTxNote('');
  };

  const handleSubmitEnding = async (e: React.FormEvent) => {
    e.preventDefault();
    setCountError('');
    if (!register) return;
    const amt = Number(actualInput);
    if (actualInput === '' || Number.isNaN(amt) || amt < 0) {
      setCountError('Enter a valid ending cash count.');
      return;
    }
    const preview = calculateCashRegister({
      startingCash: register.startingCash,
      transactions: register.transactions,
      actualEndingCash: amt,
      discrepancyReason,
    });
    if (preview.requiresExplanation && !preview.explanationSatisfied) {
      setCountError(`Explanation required for ${preview.varianceLabel.toLowerCase()} of ${formatCurrency(preview.variance)}.`);
      return;
    }
    await submitEndingCashCount(register.id, amt, discrepancyReason);
    setActualInput('');
    setDiscrepancyReason('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3704C]">
            Float Acknowledgement &amp; Drawer Reconciliation
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2E9DC] mt-1">
            Cash Register Monitor
          </h1>
        </div>

        <select
          aria-label="Select shift cash register"
          value={shift?.id || ''}
          onChange={(e) => setSelectedShiftId(e.target.value)}
          className="px-3 py-2 text-xs bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
        >
          {data.shifts.map((s) => (
            <option key={s.id} value={s.id}>
              {s.date} · {s.name} ({s.startTime}–{s.endTime})
            </option>
          ))}
        </select>
      </div>

      {/* No register yet for selected shift */}
      {!register && shift && (
        <div className="parchment-slip p-6 max-w-lg space-y-4">
          <div className="pb-3 border-b border-dashed border-[#D9CEBF]">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#633F26]">
              Drawer Opening Slip
            </p>
            <h2 className="font-display text-xl font-bold text-[#211B16] mt-0.5">
              Set Starting Cash Balance
            </h2>
          </div>
          <p className="text-xs text-[#4A3F36] leading-relaxed">
            No cash register ledger exists yet for {shift.date} · {shift.name}. Record the starting float to open this shift register.
          </p>
          <form onSubmit={handleSetStarting} className="flex flex-col sm:flex-row sm:items-end gap-3">
            <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26] flex-1">
              Starting Float (PHP)
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={startingInput}
                onChange={(e) => setStartingInput(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-mono text-sm font-normal"
              />
            </label>
            <button
              type="submit"
              className="px-4 py-2.5 bg-[#2D3E30] text-[#F9F6F0] border border-[#1A261C] text-xs font-semibold hover:bg-[#233226] whitespace-nowrap"
            >
              Record Starting Cash
            </button>
          </form>
        </div>
      )}

      {register && calc && (
        <>
          {/* Reconciliation KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
                Starting Cash
              </div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-[#F2E9DC] mt-2">
                {formatCurrency(register.startingCash)}
              </div>
              <div className={`text-xs mt-1 font-medium ${register.acknowledged ? 'text-[#86EFAC]' : 'text-[#E2B588]'}`}>
                {register.acknowledged
                  ? `Confirmed by ${register.acknowledgedBy}`
                  : `Set by ${register.setBy} · Pending confirmation`}
              </div>
            </div>

            <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
                Cash In / Expenses
              </div>
              <div className="font-mono tabular-nums text-xl font-semibold text-[#86EFAC] mt-2">
                +{formatCurrency(calc.totalCashIn)}
              </div>
              <div className="font-mono tabular-nums text-xs text-[#FCA5A5] mt-0.5">
                -{formatCurrency(calc.totalCashOut)} expenses
              </div>
            </div>

            <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
                Expected Ending Balance
              </div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-[#E2B588] mt-2">
                {formatCurrency(calc.expectedEndingCash)}
              </div>
              <div className="text-xs text-[#D7CABB]/75 mt-1">
                Starting + Inflows − Expenses
              </div>
            </div>

            <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
                Actual / Variance
              </div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-[#F2E9DC] mt-2">
                {typeof register.actualEndingCash === 'number'
                  ? formatCurrency(register.actualEndingCash)
                  : 'Pending'}
              </div>
              <div
                className={`text-xs mt-1 font-medium font-mono tabular-nums ${
                  calc.varianceLabel === 'Balanced'
                    ? 'text-[#86EFAC]'
                    : calc.varianceLabel === 'Awaiting Count'
                    ? 'text-[#D7CABB]/75'
                    : 'text-[#FCA5A5]'
                }`}
              >
                {calc.varianceLabel === 'Awaiting Count'
                  ? 'Awaiting end-of-shift count'
                  : `${calc.varianceLabel}: ${formatCurrency(calc.variance)}`}
              </div>
            </div>
          </div>

          {/* Yesterday's Tally vs Current Starting Cash Comparison */}
          {yesterdayTally && (
            <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.14)] border-l-4 border-l-[#A3704C] p-5 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#E2B588]">
                    Starting Cash vs Yesterday’s Ending Tally ({yesterdayTally.date})
                  </p>
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1 mt-1 font-mono tabular-nums text-xs">
                    <span className="text-[#D7CABB]">
                      Yesterday’s Tally: <strong className="text-[#F2E9DC]">{formatCurrency(yesterdayTally.tally)}</strong>
                    </span>
                    <span className="text-[#D7CABB]">
                      Today’s Starting Cash: <strong className="text-[#F2E9DC]">{formatCurrency(register.startingCash)}</strong>
                    </span>
                    <span
                      className={`font-bold ${
                        Math.abs(yesterdayTally.diff) >= 0.01 ? 'text-[#FCA5A5]' : 'text-[#86EFAC]'
                      }`}
                    >
                      Difference: {yesterdayTally.diff > 0 ? '+' : ''}
                      {formatCurrency(yesterdayTally.diff)}
                    </span>
                  </div>
                </div>
                {Math.abs(yesterdayTally.diff) < 0.01 && (
                  <span className="font-mono text-[10px] font-bold px-2.5 py-1 bg-[#166534]/30 text-[#86EFAC] border border-[#86EFAC]/35 self-start">
                    Balanced with Yesterday
                  </span>
                )}
              </div>

              {Math.abs(yesterdayTally.diff) >= 0.01 && (
                <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-dashed border-[rgba(242,233,220,0.12)]">
                  <textarea
                    rows={2}
                    aria-label="Opening cash difference description"
                    placeholder="Add description explaining why today’s starting cash differs from yesterday’s tally..."
                    value={openingNoteDraft[register.id] ?? register.openingVarianceNote ?? ''}
                    onChange={(e) =>
                      setOpeningNoteDraft((prev) => ({ ...prev, [register.id]: e.target.value }))
                    }
                    className="flex-1 px-3 py-2 bg-[#1B211C] border border-[#A3704C]/50 text-[#F2E9DC] placeholder:text-[#D7CABB]/45 text-xs font-sans"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateOpeningVarianceNote(
                        register.id,
                        openingNoteDraft[register.id] ?? register.openingVarianceNote ?? ''
                      )
                    }
                    className="px-4 py-2 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] whitespace-nowrap self-end sm:self-stretch"
                  >
                    Save Description
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Starting Cash Acknowledgement Gate */}
          {!register.acknowledged && (
            <div className="bg-[#F2E9DC] text-[#261F1A] border-2 border-[#A3704C] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[6px_7px_0_rgba(0,0,0,0.24)]">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-[#92400E] shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-display text-base font-bold text-[#211B16]">
                    Confirm Starting Cash Float ({formatCurrency(register.startingCash)})
                  </h2>
                  <p className="text-xs text-[#4A3F36] mt-0.5">
                    Count the cash tray and acknowledge this amount before completing the shift. Recorded by {register.setBy}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => acknowledgeStartingCash(register.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#2D3E30] text-[#F9F6F0] border border-[#1A261C] text-xs font-semibold hover:bg-[#233226] whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                Acknowledge Starting Cash
              </button>
            </div>
          )}

          {/* Transactions + End-of-Shift Count */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Cash Transaction Ledger */}
            <div className="lg:col-span-7 bg-[#2B332C] border border-[rgba(242,233,220,0.12)] p-5 flex flex-col space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[rgba(242,233,220,0.1)]">
                <h2 className="font-display text-lg font-semibold text-[#F2E9DC]">
                  Cash Transactions &amp; Expenses
                </h2>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#D7CABB]/70">
                  {register.transactions.length} entries
                </span>
              </div>

              {register.status !== 'audited' && (
                <form
                  onSubmit={handleAddTx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pb-4 border-b border-[rgba(242,233,220,0.1)]"
                >
                  <select
                    aria-label="Transaction type"
                    value={txType}
                    onChange={(e) => {
                      const t = e.target.value as 'in' | 'out';
                      setTxType(t);
                      setTxCategory(t === 'in' ? 'Cash Sales' : 'Petty Cash Expense');
                    }}
                    className="sm:col-span-3 px-2.5 py-2 bg-[#1B211C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC] text-xs"
                  >
                    <option value="in">Cash In (+)</option>
                    <option value="out">Expense (-)</option>
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Category"
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    className="sm:col-span-3 px-2.5 py-2 bg-[#1B211C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC] placeholder:text-[#D7CABB]/45 text-xs"
                  />
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    placeholder="Amt"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="sm:col-span-2 px-2.5 py-2 bg-[#1B211C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC] placeholder:text-[#D7CABB]/45 text-xs font-mono"
                  />
                  <input
                    type="text"
                    placeholder="Ref / Note"
                    value={txNote}
                    onChange={(e) => setTxNote(e.target.value)}
                    className="sm:col-span-2 px-2.5 py-2 bg-[#1B211C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC] placeholder:text-[#D7CABB]/45 text-xs"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </form>
              )}

              <div className="divide-y divide-[rgba(242,233,220,0.08)] flex-1">
                {register.transactions.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#D7CABB]/70">
                    No cash inflows or expenses recorded yet for this shift.
                  </p>
                ) : (
                  register.transactions.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-[#F2E9DC]">{tx.category}</div>
                        <div className="text-[11px] text-[#D7CABB]/70 truncate">
                          <span className="user-name text-[11px] text-[#E2B588]">{tx.recordedBy}</span> · {formatTimeShort(tx.createdAt)} MNL
                          {tx.note ? ` · ${tx.note}` : ''}
                        </div>
                      </div>
                      <div
                        className={`font-mono tabular-nums font-semibold shrink-0 ${
                          tx.type === 'in' ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'
                        }`}
                      >
                        {tx.type === 'in' ? '+' : '-'}
                        {formatCurrency(tx.amount)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Ending Cash Count & Discrepancy Check (Parchment Slip) */}
            <div className="lg:col-span-5 bg-[#F2E9DC] text-[#261F1A] border-2 border-[#D9CEBF] p-5 flex flex-col space-y-4 shadow-[6px_7px_0_rgba(0,0,0,0.24)]">
              <div className="flex items-center justify-between pb-3 border-b border-dashed border-[#D9CEBF]">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#633F26]">
                    Reconciliation Slip
                  </p>
                  <h2 className="font-display text-lg font-bold text-[#211B16]">
                    End-of-Shift Cash Count
                  </h2>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26] bg-[#E8DEC9] border border-[#D9CEBF] px-2 py-0.5">
                  {register.status.replace('_', ' ')}
                </span>
              </div>

              {register.status === 'audited' ? (
                <div className="space-y-3 text-xs text-[#3C332B] flex-1">
                  <div className="flex items-center gap-2 text-[#166534] font-semibold">
                    <ShieldCheck className="w-4 h-4" /> Audited and locked
                  </div>
                  <p>Counted by <span className="user-name text-[#211B16]">{register.countedBy}</span> at {formatTimeShort(register.countedAt)} MNL.</p>
                  {register.discrepancyReason && (
                    <p className="p-3 bg-white border border-[#D9CEBF] text-[#261F1A]">
                      <span className="font-semibold">Discrepancy explanation:</span> {register.discrepancyReason}
                    </p>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmitEnding} className="space-y-3.5 flex-1 flex flex-col">
                  <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                    Actual Counted Cash (PHP)
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder={String(calc.expectedEndingCash)}
                      value={actualInput}
                      onChange={(e) => setActualInput(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-mono text-sm font-normal"
                    />
                  </label>

                  {actualInput !== '' && (
                    <div
                      className={`p-3 border text-xs ${
                        calc.varianceLabel === 'Balanced'
                          ? 'bg-[#DCFCE7]/80 border-[#166534]/40 text-[#14532D]'
                          : 'bg-[#FEE2E2]/80 border-[#991B1B]/40 text-[#7F1D1D]'
                      }`}
                    >
                      Expected <span className="font-mono font-semibold">{formatCurrency(calc.expectedEndingCash)}</span> vs Actual{' '}
                      <span className="font-mono font-semibold">{formatCurrency(Number(actualInput))}</span> —{' '}
                      <strong>
                        {calc.varianceLabel} ({formatCurrency(calc.variance)})
                      </strong>
                    </div>
                  )}

                  <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                    Discrepancy Explanation {calc.requiresExplanation ? '(Required)' : '(If any)'}
                    <textarea
                      rows={3}
                      value={discrepancyReason}
                      onChange={(e) => setDiscrepancyReason(e.target.value)}
                      placeholder="Explain any cash shortage or overage..."
                      className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-xs font-normal tracking-normal uppercase"
                    />
                  </label>

                  {countError && (
                    <p className="text-xs font-semibold text-[#8A2C22]" role="alert">
                      {countError}
                    </p>
                  )}

                  <div className="pt-2 mt-auto flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={!register.acknowledged}
                      className="flex-1 px-4 py-2.5 bg-[#2D3E30] text-[#F9F6F0] border border-[#1A261C] text-xs font-semibold hover:bg-[#233226] disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Submit Ending Count
                    </button>
                    {isAdmin && register.status === 'submitted' && (
                      <button
                        type="button"
                        onClick={() => markRegisterAudited(register.id)}
                        className="px-3.5 py-2.5 border border-[#A3704C] text-[#633F26] bg-white text-xs font-semibold hover:bg-[#EAE0CE] whitespace-nowrap"
                      >
                        Approve Audit
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          </div>
        </>
      )}

      {/* Cash Audit History Table */}
      <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.12)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[rgba(242,233,220,0.12)]">
          <h2 className="font-display text-lg font-semibold text-[#F2E9DC]">
            Shift Cash Audit History
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[rgba(242,233,220,0.1)] font-mono text-[10px] uppercase tracking-[0.12em] text-[#D7CABB]/70">
                <th className="py-2.5 px-5">Date</th>
                <th className="py-2.5 px-3">Shift</th>
                <th className="py-2.5 px-3 text-right">Starting</th>
                <th className="py-2.5 px-3 text-right">Expected</th>
                <th className="py-2.5 px-3 text-right">Actual</th>
                <th className="py-2.5 px-3 text-right">Variance</th>
                <th className="py-2.5 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(242,233,220,0.08)] text-xs">
              {data.cashRegisters.map((r) => {
                const s = data.shifts.find((sh) => sh.id === r.shiftId);
                const rc = calculateCashRegister(r);
                return (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedShiftId(r.shiftId)}
                    className="hover:bg-[#323B33] cursor-pointer"
                  >
                    <td className="py-3 px-5 font-mono tabular-nums text-[#D7CABB]">{r.date}</td>
                    <td className="py-3 px-3 font-medium text-[#F2E9DC]">{s?.name || r.shiftId}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-right text-[#D7CABB]">
                      {formatCurrency(r.startingCash)}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-right text-[#E2B588]">
                      {formatCurrency(rc.expectedEndingCash)}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-right text-[#F2E9DC]">
                      {typeof r.actualEndingCash === 'number' ? formatCurrency(r.actualEndingCash) : '—'}
                    </td>
                    <td
                      className={`py-3 px-3 font-mono tabular-nums text-right font-semibold ${
                        typeof r.actualEndingCash !== 'number'
                          ? 'text-[#D7CABB]/60'
                          : Math.abs(rc.variance) < 0.01
                          ? 'text-[#86EFAC]'
                          : 'text-[#FCA5A5]'
                      }`}
                    >
                      {typeof r.actualEndingCash === 'number' ? formatCurrency(rc.variance) : '—'}
                    </td>
                    <td className="py-3 px-5 text-right uppercase text-[#D7CABB]">
                      {r.status.replace('_', ' ')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
