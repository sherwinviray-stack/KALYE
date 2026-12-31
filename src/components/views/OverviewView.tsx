import { useMemo, useState } from 'react';
import { ArrowRight, Camera, CheckSquare, Clock, FileText, ShoppingBag, Square, Wallet } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  aggregateCutoffReport,
  calculateCashRegister,
  formatCurrency,
  formatTimeShort,
  getDateISO,
  getYesterdayCashTally,
  summarizePurchasesByChannel,
} from '../../lib/operations';
import { Avatar } from '../Avatar';
import type { AppSection, ShiftTask } from '../../types/shop';

interface OverviewViewProps {
  onNavigate: (section: AppSection) => void;
}

export function OverviewView({ onNavigate }: OverviewViewProps) {
  const { data, currentUser, isAdmin, toggleTaskStatus, updatePurchaseStatus, updateOpeningVarianceNote } = useStore();
  const todayISO = getDateISO(new Date());

  const [dateFilter, setDateFilter] = useState(todayISO);
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [shiftFilter, setShiftFilter] = useState('all');
  const [cutoffFilter, setCutoffFilter] = useState(
    () => data.cutoffs.find((c) => c.status === 'open')?.id || data.cutoffs[0]?.id || ''
  );
  const [openingNoteDraft, setOpeningNoteDraft] = useState<string | null>(null);

  const selectedCutoff = data.cutoffs.find((c) => c.id === cutoffFilter) || data.cutoffs[0];

  const filteredAttendance = useMemo(() => {
    return data.attendance.filter((a) => {
      if (dateFilter && a.date !== dateFilter) return false;
      if (employeeFilter !== 'all' && a.employeeId !== employeeFilter) return false;
      if (shiftFilter !== 'all' && a.shiftId !== shiftFilter) return false;
      if (!isAdmin && currentUser && a.employeeId !== currentUser.id) return false;
      return true;
    });
  }, [data.attendance, dateFilter, employeeFilter, shiftFilter, isAdmin, currentUser]);

  const cutoffSummaries = useMemo(() => {
    if (!selectedCutoff) return [];
    return aggregateCutoffReport({
      cutoff: selectedCutoff,
      employees: data.employees,
      shifts: data.shifts,
      attendance: data.attendance,
      todayISO,
      closingReports: data.closingReports,
    });
  }, [selectedCutoff, data.employees, data.shifts, data.attendance, data.closingReports, todayISO]);

  const totalCutoffHours = cutoffSummaries.reduce((acc, s) => acc + s.totalHours, 0);
  const clockedInNow = data.attendance.filter((a) => a.status === 'clocked_in');
  const todayShifts = data.shifts.filter((s) => s.date === todayISO);
  const myTodayShift =
    todayShifts.find((s) => currentUser && s.assignedEmployeeIds.includes(currentUser.id)) || todayShifts[0];
  const myActiveAttendance = data.attendance.find(
    (a) => currentUser && a.employeeId === currentUser.id && a.status === 'clocked_in'
  );

  const activeShiftForChecklist =
    shiftFilter !== 'all' ? data.shifts.find((s) => s.id === shiftFilter) : myTodayShift;

  const shiftTasks = useMemo(() => {
    if (!activeShiftForChecklist) return data.tasks;
    return data.tasks.filter((t) => t.shiftId === activeShiftForChecklist.id);
  }, [data.tasks, activeShiftForChecklist]);

  const forwardTasksForNextShift = useMemo(() => {
    if (!activeShiftForChecklist) return [];
    return data.tasks.filter((t) => {
      if (t.carriedOverFromShiftId === activeShiftForChecklist.id) return true;
      const targetShift = data.shifts.find((s) => s.id === t.shiftId);
      return Boolean(
        t.carriedOverFromShiftId &&
          targetShift &&
          targetShift.date > activeShiftForChecklist.date &&
          t.shiftId !== activeShiftForChecklist.id
      );
    });
  }, [data.tasks, data.shifts, activeShiftForChecklist]);

  const getTaskHighlight = (t: ShiftTask): 'yesterday' | 'next_shift' | undefined => {
    if (!activeShiftForChecklist) return undefined;
    if (t.carriedOverFromShiftId) {
      const originShift = data.shifts.find((s) => s.id === t.carriedOverFromShiftId);
      if (!originShift || originShift.date < activeShiftForChecklist.date) return 'yesterday';
      return 'yesterday';
    }
    if (activeShiftForChecklist.date > todayISO) return 'next_shift';
    return undefined;
  };

  const openingTasks = shiftTasks.filter((t) => (t.phase || 'during') === 'opening');
  const closingTasks = shiftTasks.filter((t) => (t.phase || 'during') === 'closing');
  const toBuyItems = data.purchases.filter((p) => p.status !== 'delivered' && p.status !== 'purchased');

  const todayRegister = data.cashRegisters.find((r) => r.date === todayISO) || data.cashRegisters[0];
  const yesterdayTallyInfo = useMemo(
    () => getYesterdayCashTally(data.cashRegisters, todayRegister),
    [data.cashRegisters, todayRegister]
  );
  const regCalc = todayRegister ? calculateCashRegister(todayRegister) : null;
  const purchaseStats = summarizePurchasesByChannel(data.purchases);

  const maxBarHours = Math.max(8, ...cutoffSummaries.map((s) => s.totalHours));

  // Employee personalized home view
  if (!isAdmin && currentUser) {
    const mySummary = cutoffSummaries.find((s) => s.employeeId === currentUser.id);
    const coworkers = myTodayShift
      ? myTodayShift.assignedEmployeeIds
          .filter((id) => id !== currentUser.id)
          .map((id) => data.employees.find((e) => e.id === id))
          .filter(Boolean)
      : [];

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3704C]">
              {todayISO} · {currentUser.shopLocation}
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2E9DC] mt-1">
              Good shift, <span className="italic font-normal text-[#E2B588]">{currentUser.fullName.split(' ')[0]}</span>
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-4 h-4" />
            {myActiveAttendance ? 'Clock Out Now' : 'Clock In with Photo'}
          </button>
        </div>

        {/* Handover instructions banner */}
        {myTodayShift?.handoverInstructions && (
          <div className="bg-[#2B332C] border border-[#A3704C]/45 border-b-[3px] border-b-[#A3704C] p-5">
            <div className="font-mono text-[11px] tracking-[0.14em] uppercase text-[#E2B588] mb-1.5">
              Shift Handover Instructions — {myTodayShift.name} ({myTodayShift.startTime}–{myTodayShift.endTime})
            </div>
            <p className="text-sm text-[#F2E9DC] leading-relaxed">{myTodayShift.handoverInstructions}</p>
          </div>
        )}

        {/* Employee summary metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">Assigned Shift Today</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-[#F2E9DC] mt-2">
              {myTodayShift ? `${myTodayShift.startTime}–${myTodayShift.endTime}` : 'Off Today'}
            </div>
            <div className="text-xs text-[#D7CABB]/80 mt-1">
              {myActiveAttendance ? `Clocked in ${formatTimeShort(myActiveAttendance.clockInAt)}` : 'Not clocked in yet'}
            </div>
          </div>

          <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">Cutoff Hours Worked</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-[#E2B588] mt-2">
              {(mySummary?.totalHours || 0).toFixed(2)} hrs
            </div>
            <div className="text-xs text-[#D7CABB]/80 mt-1">{selectedCutoff?.label || 'Active cutoff'}</div>
          </div>

          <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">Starting Cash Status</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-[#F2E9DC] mt-2">
              {todayRegister ? formatCurrency(todayRegister.startingCash) : '—'}
            </div>
            <div className={`text-xs mt-1 font-medium ${todayRegister?.acknowledged ? 'text-[#86EFAC]' : 'text-[#E2B588]'}`}>
              {todayRegister?.acknowledged ? 'Acknowledged' : 'Awaiting confirmation'}
            </div>
            {yesterdayTallyInfo && (
              <div className="mt-2.5 pt-2.5 border-t border-dashed border-[rgba(242,233,220,0.16)] space-y-1.5">
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[#D7CABB]/80">
                  <span>Yesterday’s Tally ({yesterdayTallyInfo.date.slice(5)})</span>
                  <span className="tabular-nums font-semibold text-[#F2E9DC]">
                    {formatCurrency(yesterdayTallyInfo.tally)}
                  </span>
                </div>
                {Math.abs(yesterdayTallyInfo.diff) >= 0.01 ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-bold text-[#FCA5A5]">
                      <span>Difference</span>
                      <span className="tabular-nums">
                        {yesterdayTallyInfo.diff > 0 ? '+' : ''}
                        {formatCurrency(yesterdayTallyInfo.diff)}
                      </span>
                    </div>
                    {todayRegister && (
                      <div className="space-y-1.5">
                        <textarea
                          rows={2}
                          aria-label="Starting cash difference description"
                          placeholder="Reason / description for cash difference..."
                          value={openingNoteDraft ?? todayRegister.openingVarianceNote ?? ''}
                          onChange={(e) => setOpeningNoteDraft(e.target.value)}
                          className="w-full px-2 py-1.5 text-[10px] bg-[#1B211C] border border-[#A3704C]/60 text-[#F2E9DC] placeholder:text-[#D7CABB]/45 font-sans"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await updateOpeningVarianceNote(
                              todayRegister.id,
                              openingNoteDraft ?? todayRegister.openingVarianceNote ?? ''
                            );
                          }}
                          className="w-full px-2.5 py-1 bg-[#A3704C] text-white border border-[#633F26] text-[10px] font-semibold hover:bg-[#B47E58]"
                        >
                          Save Cash Note
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="font-mono text-[10px] text-[#86EFAC]">
                    Matches yesterday’s ending tally
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">Coworkers Today</div>
            <div className="flex items-center gap-2.5 mt-2.5">
              {coworkers.length === 0 ? (
                <span className="text-sm text-[#D7CABB]">Solo shift</span>
              ) : (
                coworkers.map((c) => (
                  <div key={c!.id} className="flex items-center gap-1.5 text-xs text-[#F2E9DC]">
                    <Avatar name={c!.fullName} src={c!.avatarUrl} size="sm" />
                    <span className="user-name text-[12px] text-[#F2E9DC]">{c!.fullName.split(' ')[0]}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Highlighted Forward Assignments for Next Shift (Tomorrow) */}
        {forwardTasksForNextShift.length > 0 && (
          <div className="bg-[#263228] border border-[#E2B588]/55 border-l-4 border-l-[#E2B588] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-[11px] font-bold tracking-[0.14em] uppercase text-[#E2B588]">
                Assigned Forward for Tomorrow’s Shift ({forwardTasksForNextShift.length})
              </div>
              <button
                type="button"
                onClick={() => onNavigate('next-shift')}
                className="font-mono text-[10px] font-semibold text-[#F2E9DC] hover:text-[#E2B588] underline"
              >
                Open Next-Shift Prep
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {forwardTasksForNextShift.map((ft) => {
                const targetShift = data.shifts.find((s) => s.id === ft.shiftId);
                return (
                  <div
                    key={ft.id}
                    className="bg-[#1B211C] border border-[#E2B588]/35 px-3 py-2.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F2E9DC] truncate">{ft.title}</div>
                      <div className="font-mono text-[10px] text-[#D7CABB]/75 mt-0.5">
                        {targetShift ? `${targetShift.date} · ${targetShift.name}` : ft.shiftId} · Due {ft.deadline} MNL
                      </div>
                    </div>
                    <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 bg-[#E2B588]/20 text-[#E2B588] border border-[#E2B588]/45 shrink-0">
                      For Next Shift
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Parchment Slip Checklists */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <ChecklistCard
            title="Opening To-Do"
            completedCount={openingTasks.filter((t) => t.status === 'completed').length}
            totalCount={openingTasks.length}
            onViewAll={() => onNavigate('tasks')}
            emptyText="No opening tasks assigned."
          >
            {openingTasks.map((t) => (
              <TaskCheckRow
                key={t.id}
                title={t.title}
                meta={`${t.deadline} · ${t.priority}`}
                checked={t.status === 'completed'}
                highlight={getTaskHighlight(t)}
                onToggle={() => toggleTaskStatus(t.id, t.status === 'completed' ? 'pending' : 'completed')}
              />
            ))}
          </ChecklistCard>

          <ChecklistCard
            title="Closing To-Do"
            completedCount={closingTasks.filter((t) => t.status === 'completed').length}
            totalCount={closingTasks.length}
            onViewAll={() => onNavigate('tasks')}
            emptyText="No closing tasks assigned."
          >
            {closingTasks.map((t) => (
              <TaskCheckRow
                key={t.id}
                title={t.title}
                meta={`${t.deadline} · ${t.priority}`}
                checked={t.status === 'completed'}
                highlight={getTaskHighlight(t)}
                onToggle={() => toggleTaskStatus(t.id, t.status === 'completed' ? 'pending' : 'completed')}
              />
            ))}
          </ChecklistCard>

          <ChecklistCard
            title="To Buy Checklist"
            completedCount={data.purchases.filter((p) => p.status === 'delivered' || p.status === 'purchased').length}
            totalCount={data.purchases.length}
            onViewAll={() => onNavigate('purchasing')}
            emptyText="All purchasing items complete."
          >
            {toBuyItems.slice(0, 6).map((p) => {
              const done = p.status === 'delivered' || p.status === 'purchased';
              return (
                <TaskCheckRow
                  key={p.id}
                  title={p.productName}
                  meta={`${p.channel === 'online' ? 'Online' : 'In-Store'} · Qty ${p.quantity}`}
                  checked={done}
                  onToggle={() =>
                    updatePurchaseStatus(
                      p.id,
                      p.channel === 'online' ? (done ? 'pending' : 'delivered') : done ? 'pending' : 'purchased'
                    )
                  }
                />
              );
            })}
          </ChecklistCard>
        </div>
      </div>
    );
  }

  // Centralized Admin Dashboard
  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3704C]">
            {data.activeLocation} · {selectedCutoff ? `Cutoff ${selectedCutoff.label}` : 'Operations summary'}
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2E9DC] mt-1">
            Shop Operations Overview
          </h1>
        </div>

        {/* Live dashboard filters */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Filter by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
          />
          <select
            aria-label="Filter by employee"
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
          >
            <option value="all">All Employees</option>
            {data.employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by shift"
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
          >
            <option value="all">All Shifts</option>
            {data.shifts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.date} · {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by payroll cutoff"
            value={cutoffFilter}
            onChange={(e) => setCutoffFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
          >
            {data.cutoffs.map((c) => (
              <option key={c.id} value={c.id}>
                Cutoff: {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Primary KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          className="text-left bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5 hover:bg-[#313A32] transition-colors"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
            <span>Clocked In Now</span>
            <Clock className="w-4 h-4 text-[#E2B588]" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#F2E9DC] mt-2">
            {clockedInNow.length}
          </div>
          <div className="text-xs text-[#D7CABB]/80 mt-1">
            {filteredAttendance.length} log(s) on {dateFilter}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('payroll')}
          className="text-left bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5 hover:bg-[#313A32] transition-colors"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
            <span>Cutoff Hours</span>
            <FileText className="w-4 h-4 text-[#E2B588]" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#E2B588] mt-2">
            {totalCutoffHours.toFixed(1)} hrs
          </div>
          <div className="text-xs text-[#D7CABB]/80 mt-1">
            Across {data.employees.filter((e) => e.active).length} active staff
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('cash')}
          className="text-left bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5 hover:bg-[#313A32] transition-colors"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
            <span>Register Expected Balance</span>
            <Wallet className="w-4 h-4 text-[#E2B588]" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#F2E9DC] mt-2">
            {regCalc ? formatCurrency(regCalc.expectedEndingCash) : '₱0.00'}
          </div>
          <div className={`text-xs mt-1 font-medium ${todayRegister?.acknowledged ? 'text-[#86EFAC]' : 'text-[#E2B588]'}`}>
            {todayRegister?.acknowledged ? 'Starting float acknowledged' : 'Pending float acknowledgement'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('purchasing')}
          className="text-left bg-[#2B332C] border border-[rgba(242,233,220,0.09)] border-b-[3px] border-b-[#A3704C] p-5 hover:bg-[#313A32] transition-colors"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[#D7CABB]/75">
            <span>Pending Purchases</span>
            <ShoppingBag className="w-4 h-4 text-[#E2B588]" />
          </div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#F2E9DC] mt-2">
            {data.purchases.filter((p) => p.status === 'pending').length}
          </div>
          <div className="text-xs text-[#D7CABB]/80 mt-1">
            Online {purchaseStats.online.length} · In-Store {purchaseStats.inStore.length}
          </div>
        </button>
      </div>

      {/* Opening, Closing & To-Buy Parchment Checklists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ChecklistCard
          title="Opening To-Do Checklist"
          completedCount={openingTasks.filter((t) => t.status === 'completed').length}
          totalCount={openingTasks.length}
          onViewAll={() => onNavigate('tasks')}
          emptyText="No opening tasks scheduled."
        >
          {openingTasks.map((t) => (
            <TaskCheckRow
              key={t.id}
              title={t.title}
              meta={`${t.deadline} · ${t.priority}`}
              checked={t.status === 'completed'}
              onToggle={() => toggleTaskStatus(t.id, t.status === 'completed' ? 'pending' : 'completed')}
            />
          ))}
        </ChecklistCard>

        <ChecklistCard
          title="Closing To-Do Checklist"
          completedCount={closingTasks.filter((t) => t.status === 'completed').length}
          totalCount={closingTasks.length}
          onViewAll={() => onNavigate('tasks')}
          emptyText="No closing tasks scheduled."
        >
          {closingTasks.map((t) => (
            <TaskCheckRow
              key={t.id}
              title={t.title}
              meta={`${t.deadline} · ${t.priority}`}
              checked={t.status === 'completed'}
              onToggle={() => toggleTaskStatus(t.id, t.status === 'completed' ? 'pending' : 'completed')}
            />
          ))}
        </ChecklistCard>

        <ChecklistCard
          title="To-Buy Checklist"
          completedCount={data.purchases.filter((p) => p.status === 'delivered' || p.status === 'purchased').length}
          totalCount={data.purchases.length}
          onViewAll={() => onNavigate('purchasing')}
          emptyText="No items to buy."
        >
          {data.purchases.slice(0, 6).map((p) => {
            const done = p.status === 'delivered' || p.status === 'purchased';
            return (
              <TaskCheckRow
                key={p.id}
                title={p.productName}
                meta={`${p.channel === 'online' ? 'Online' : 'In-Store'} · ${p.status.replace('_', ' ')}`}
                checked={done}
                onToggle={() =>
                  updatePurchaseStatus(
                    p.id,
                    p.channel === 'online' ? (done ? 'pending' : 'delivered') : done ? 'pending' : 'purchased'
                  )
                }
              />
            );
          })}
        </ChecklistCard>
      </div>

      {/* Attendance Table + Working Hours Bar Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-7 bg-[#2B332C] border border-[rgba(242,233,220,0.12)] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[rgba(242,233,220,0.12)]">
            <h2 className="font-display text-base font-semibold text-[#F2E9DC]">
              Attendance for {dateFilter}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#E2B588] hover:underline whitespace-nowrap"
            >
              View History <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[rgba(242,233,220,0.1)] font-mono text-[10px] uppercase tracking-[0.12em] text-[#D7CABB]/70">
                  <th className="py-2.5 px-5">Employee</th>
                  <th className="py-2.5 px-3">Schedule</th>
                  <th className="py-2.5 px-3">Clock In</th>
                  <th className="py-2.5 px-3">Clock Out</th>
                  <th className="py-2.5 px-3 text-right">Hours</th>
                  <th className="py-2.5 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(242,233,220,0.08)] text-xs">
                {filteredAttendance.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#D7CABB]/70">
                      No attendance records match the selected date and filters.
                    </td>
                  </tr>
                ) : (
                  filteredAttendance.map((rec) => {
                    const emp = data.employees.find((e) => e.id === rec.employeeId);
                    return (
                      <tr key={rec.id} className="hover:bg-[#323B33]">
                        <td className="py-3 px-5 font-medium text-[#F2E9DC] whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={emp?.fullName || rec.employeeId} src={emp?.avatarUrl} size="sm" />
                            <span className="user-name text-[13px] text-[#F2E9DC]">{emp?.fullName || rec.employeeId}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-[#D7CABB] whitespace-nowrap">
                          {rec.scheduledStart}–{rec.scheduledEnd}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-[#F2E9DC]">
                          {formatTimeShort(rec.clockInAt)}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-[#F2E9DC]">
                          {formatTimeShort(rec.clockOutAt)}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-right text-[#E2B588]">
                          {rec.totalHours.toFixed(2)}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <span
                            className={
                              rec.status === 'completed'
                                ? 'text-[#86EFAC] font-medium'
                                : rec.status === 'clocked_in'
                                ? 'text-[#E2B588] font-medium'
                                : 'text-[#FCD34D] font-medium'
                            }
                          >
                            {rec.status === 'clocked_in'
                              ? 'Clocked In'
                              : rec.status === 'completed'
                              ? rec.lateMinutes > 0
                                ? `Completed · Late ${rec.lateMinutes}m`
                                : 'Completed'
                              : rec.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cutoff Working Hours horizontal bar breakdown */}
        <div className="xl:col-span-5 bg-[#2B332C] border border-[rgba(242,233,220,0.12)] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-[rgba(242,233,220,0.1)]">
            <h2 className="font-display text-base font-semibold text-[#F2E9DC]">
              Working Hours by Employee
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('payroll')}
              className="text-xs font-medium text-[#E2B588] hover:underline whitespace-nowrap"
            >
              Payroll Report
            </button>
          </div>
          <div className="space-y-4 flex-1">
            {cutoffSummaries.map((s) => {
              const pct = Math.min(100, (s.totalHours / maxBarHours) * 100);
              return (
                <div key={s.employeeId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F2E9DC]">{s.employeeName}</span>
                    <span className="font-mono tabular-nums text-[#D7CABB]">
                      {s.totalHours.toFixed(2)}h
                      {s.overtimeHours > 0 ? ` (${s.overtimeHours.toFixed(1)}h OT)` : ''}
                    </span>
                  </div>
                  <div className="h-2 bg-[#1B211C] overflow-hidden">
                    <div
                      className="h-full bg-[#A3704C] transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Shift Closing Reports */}
      <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.12)] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[rgba(242,233,220,0.12)]">
          <h2 className="font-display text-base font-semibold text-[#F2E9DC]">
            Recent Shift Closing Reports
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('closing')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#E2B588] hover:underline whitespace-nowrap"
          >
            Review All <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[rgba(242,233,220,0.1)] font-mono text-[10px] uppercase tracking-[0.12em] text-[#D7CABB]/70">
                <th className="py-2.5 px-5">Date</th>
                <th className="py-2.5 px-3">Submitted By</th>
                <th className="py-2.5 px-3 text-right">Ending Cash</th>
                <th className="py-2.5 px-3 text-right">Variance</th>
                <th className="py-2.5 px-3 text-right">Tasks</th>
                <th className="py-2.5 px-5 text-right">Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(242,233,220,0.08)] text-xs">
              {data.closingReports.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#D7CABB]/70">
                    No closing reports submitted yet.
                  </td>
                </tr>
              ) : (
                data.closingReports.slice(0, 5).map((r) => (
                  <tr key={r.id} className="hover:bg-[#323B33]">
                    <td className="py-3 px-5 font-mono tabular-nums text-[#D7CABB]">{r.date}</td>
                    <td className="py-3 px-3 font-medium text-[#F2E9DC]">{r.submittedBy}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-right text-[#F2E9DC]">
                      {formatCurrency(r.actualEndingCash)}
                    </td>
                    <td
                      className={`py-3 px-3 font-mono tabular-nums text-right font-medium ${
                        Math.abs(r.variance) < 0.01 ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'
                      }`}
                    >
                      {formatCurrency(r.variance)}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-right text-[#D7CABB]">
                      {r.completedTaskCount} done · {r.pendingTaskCount + r.notCompletedTaskCount} open
                    </td>
                    <td className="py-3 px-5 text-right font-medium uppercase">
                      <span
                        className={
                          r.approvalStatus === 'approved'
                            ? 'text-[#86EFAC]'
                            : r.approvalStatus === 'flagged'
                            ? 'text-[#FCA5A5]'
                            : 'text-[#E2B588]'
                        }
                      >
                        {r.approvalStatus.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ChecklistCard({
  title,
  completedCount,
  totalCount,
  onViewAll,
  emptyText,
  children,
}: {
  title: string;
  completedCount: number;
  totalCount: number;
  onViewAll: () => void;
  emptyText: string;
  children: React.ReactNode;
}) {
  const hasItems = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <div className="bg-[#F2E9DC] text-[#261F1A] border-2 border-[#D9CEBF] p-5 flex flex-col shadow-[6px_7px_0_rgba(0,0,0,0.24)]">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-dashed border-[#D9CEBF]">
        <div>
          <h2 className="font-display text-lg font-bold text-[#211B16]">{title}</h2>
          <p className="font-mono tabular-nums text-[10px] tracking-[0.12em] uppercase text-[#633F26] mt-0.5">
            {completedCount}/{totalCount} checked
          </p>
        </div>
        <button
          type="button"
          onClick={onViewAll}
          className="text-xs font-semibold text-[#633F26] hover:text-[#211B16] hover:underline whitespace-nowrap shrink-0"
        >
          Manage
        </button>
      </div>
      <div className="divide-y divide-[#D9CEBF]/65 flex-1 mt-1">
        {hasItems ? children : <p className="py-6 text-xs text-[#6E5F52] text-center">{emptyText}</p>}
      </div>
    </div>
  );
}

function TaskCheckRow({
  title,
  meta,
  checked,
  highlight,
  onToggle,
}: {
  title: string;
  meta: string;
  checked: boolean;
  highlight?: 'yesterday' | 'next_shift';
  onToggle: () => void;
}) {
  const rowHighlightClass =
    highlight === 'yesterday'
      ? 'bg-[#FEF3C7]/90 border-l-4 border-l-[#92400E] px-2 -mx-1 my-1'
      : highlight === 'next_shift'
      ? 'bg-[#E3EDE4]/90 border-l-4 border-l-[#2D3E30] px-2 -mx-1 my-1'
      : 'px-1 -mx-1';

  return (
    <button
      type="button"
      onClick={onToggle}
      role="checkbox"
      aria-checked={checked}
      className={`w-full flex items-start gap-2.5 py-2.5 text-left group hover:bg-[#EAE0CE] transition-colors ${rowHighlightClass}`}
    >
      {checked ? (
        <CheckSquare className="w-4 h-4 text-[#2D3E30] shrink-0 mt-0.5" />
      ) : (
        <Square className="w-4 h-4 text-[#A3704C] group-hover:text-[#633F26] shrink-0 mt-0.5" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`text-xs font-medium leading-snug ${
              checked ? 'line-through text-[#827366]' : 'text-[#211B16]'
            }`}
          >
            {title}
          </span>
          {highlight === 'yesterday' && (
            <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 bg-[#92400E] text-[#FEF3C7] shrink-0">
              From Yesterday
            </span>
          )}
          {highlight === 'next_shift' && (
            <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 bg-[#2D3E30] text-[#F2E9DC] shrink-0">
              For Next Shift
            </span>
          )}
        </div>
        <div className="font-mono text-[10px] text-[#6E5F52] mt-0.5 truncate">{meta}</div>
      </div>
    </button>
  );
}
