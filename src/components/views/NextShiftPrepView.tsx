import { useState } from 'react';
import { ArrowRight, Plus, Save } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { getDateISO } from '../../lib/operations';
import type { TaskPhase } from '../../types/shop';

export function NextShiftPrepView() {
  const { data, saveShift, saveTask, carryOverTaskToShift, showToast } = useStore();
  const todayISO = getDateISO(new Date());
  const upcoming = data.shifts
    .filter((s) => s.date >= todayISO && s.status !== 'closed')
    .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));

  const [targetShiftId, setTargetShiftId] = useState(upcoming[0]?.id || data.shifts[0]?.id || '');
  const targetShift = data.shifts.find((s) => s.id === targetShiftId);

  const [instructions, setInstructions] = useState(targetShift?.handoverInstructions || '');
  const [newTitle, setNewTitle] = useState('');
  const [newPhase, setNewPhase] = useState<TaskPhase>('opening');

  const unfinishedTasks = data.tasks.filter(
    (t) => t.shiftId !== targetShiftId && t.status !== 'completed'
  );
  const pendingPurchases = data.purchases.filter(
    (p) => p.status === 'pending' || p.status === 'ordered'
  );

  const handleSaveInstructions = async () => {
    if (!targetShift) return;
    await saveShift({ ...targetShift, handoverInstructions: instructions });
  };

  const handleQuickTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetShift || !newTitle.trim()) return;
    await saveTask({
      shiftId: targetShift.id,
      title: newTitle.trim(),
      instructions: 'Added during next shift preparation.',
      phase: newPhase,
      priority: 'high',
      assignedTo: 'all',
      deadline: targetShift.startTime,
      proofRequired: false,
      status: 'pending',
    });
    setNewTitle('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3704C]">
            Carry-Over Tasks, Pending Orders &amp; Handover Notes
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2E9DC] mt-1">
            Next Shift Preparation
          </h1>
        </div>

        <select
          aria-label="Select target upcoming shift"
          value={targetShiftId}
          onChange={(e) => {
            setTargetShiftId(e.target.value);
            const next = data.shifts.find((s) => s.id === e.target.value);
            setInstructions(next?.handoverInstructions || '');
          }}
          className="px-3 py-2 text-xs bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
        >
          {data.shifts.map((s) => (
            <option key={s.id} value={s.id}>
              {s.date} · {s.name} ({s.startTime}–{s.endTime})
            </option>
          ))}
        </select>
      </div>

      {/* Special instructions for incoming shift (Parchment Slip) */}
      {targetShift && (
        <div className="parchment-slip p-6 space-y-4">
          <div className="pb-3 border-b border-dashed border-[#D9CEBF]">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#633F26]">
              Incoming Shift Briefing Note
            </p>
            <h2 className="font-display text-lg font-bold text-[#211B16] mt-0.5">
              Special Instructions for {targetShift.date} · {targetShift.name}
            </h2>
          </div>
          <textarea
            rows={3}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Write instructions that incoming employees will see automatically when they open their dashboard..."
            className="w-full px-3 py-2.5 bg-white border border-[#D9CEBF] text-[#261F1A] text-sm placeholder:text-[#827366]"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSaveInstructions}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2D3E30] text-[#F9F6F0] border border-[#1A261C] text-xs font-semibold hover:bg-[#233226]"
            >
              <Save className="w-3.5 h-3.5" /> Save Instructions
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Carry over unfinished tasks */}
        <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.12)] border-b-[3px] border-b-[#A3704C] p-5 flex flex-col space-y-4">
          <div className="pb-3 border-b border-[rgba(242,233,220,0.1)]">
            <h2 className="font-display text-lg font-semibold text-[#F2E9DC]">
              Carry Over Unfinished Tasks ({unfinishedTasks.length})
            </h2>
            <p className="text-xs text-[#D7CABB]/75 mt-0.5">
              Move pending or incomplete tasks into the selected upcoming shift as urgent.
            </p>
          </div>

          <div className="divide-y divide-[rgba(242,233,220,0.08)] flex-1">
            {unfinishedTasks.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#D7CABB]/70">All prior tasks are complete.</p>
            ) : (
              unfinishedTasks.map((t) => (
                <div key={t.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#F2E9DC]">{t.title}</div>
                    <div className="font-mono text-[10px] text-[#D7CABB]/70 mt-0.5">
                      {t.status.replace('_', ' ')} · {t.phase}
                      {t.employeeNote ? ` · "${t.employeeNote}"` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => targetShift && carryOverTaskToShift(t, targetShift.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#E2B588] border border-[#A3704C]/60 bg-[#1B211C] hover:bg-[#A3704C] hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Carry Over <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleQuickTask} className="pt-3 border-t border-[rgba(242,233,220,0.1)] flex flex-wrap gap-2">
            <select
              value={newPhase}
              onChange={(e) => setNewPhase(e.target.value as TaskPhase)}
              className="px-2.5 py-2 text-xs bg-[#1B211C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
            >
              <option value="opening">Opening</option>
              <option value="during">During</option>
              <option value="closing">Closing</option>
            </select>
            <input
              type="text"
              placeholder="Assign new task for next shift..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="flex-1 min-w-[160px] px-3 py-2 text-xs bg-[#1B211C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC] placeholder:text-[#D7CABB]/45"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-2 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </form>
        </div>

        {/* Pending purchasing carried forward */}
        <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.12)] border-b-[3px] border-b-[#A3704C] p-5 flex flex-col space-y-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-[rgba(242,233,220,0.1)]">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#F2E9DC]">
                Pending Purchasing Carry-Forward ({pendingPurchases.length})
              </h2>
              <p className="text-xs text-[#D7CABB]/75 mt-0.5">
                These open online and in-store requirements stay visible to the incoming team.
              </p>
            </div>
            <button
              type="button"
              onClick={() => showToast(`${pendingPurchases.length} purchasing items flagged for incoming shift.`)}
              className="text-xs font-semibold text-[#E2B588] hover:underline whitespace-nowrap shrink-0"
            >
              Confirm List
            </button>
          </div>
          <div className="divide-y divide-[rgba(242,233,220,0.08)] flex-1">
            {pendingPurchases.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#D7CABB]/70">No pending purchasing items.</p>
            ) : (
              pendingPurchases.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-[#F2E9DC] truncate">{p.productName}</div>
                    <div className="font-mono text-[10px] text-[#D7CABB]/70 mt-0.5">
                      {p.channel === 'online' ? 'Online' : 'In-Store'} · Qty {p.quantity}
                    </div>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] font-semibold text-[#E2B588] shrink-0">
                    {p.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
