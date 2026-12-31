import { useMemo, useState } from 'react';
import { Camera, CheckSquare, Plus, Square, Trash2, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { getDateISO } from '../../lib/operations';
import { CameraCaptureModal } from '../CameraCaptureModal';
import type { ShiftTask, TaskPhase, TaskPriority } from '../../types/shop';

const PHASE_LABELS: Record<TaskPhase, string> = {
  opening: 'Opening To-Do Checklist',
  during: 'During Shift Tasks',
  closing: 'Closing To-Do Checklist',
};

const PHASE_KICKERS: Record<TaskPhase, string> = {
  opening: 'Section I · Start of Shift',
  during: 'Section II · Active Floor',
  closing: 'Section III · End of Shift',
};

export function TasksView() {
  const { data, currentUser, isAdmin, saveTask, toggleTaskStatus, deleteTask } = useStore();
  const todayISO = getDateISO(new Date());
  const defaultShift = data.shifts.find((s) => s.date === todayISO) || data.shifts[0];
  const [selectedShiftId, setSelectedShiftId] = useState(defaultShift?.id || '');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed' | 'not_completed' | 'urgent'>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [proofTask, setProofTask] = useState<ShiftTask | null>(null);
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});

  const [newTask, setNewTask] = useState({
    title: '',
    instructions: '',
    phase: 'opening' as TaskPhase,
    priority: 'normal' as TaskPriority,
    assignedTo: 'all',
    deadline: '12:00',
    proofRequired: false,
  });

  const shift = data.shifts.find((s) => s.id === selectedShiftId) || defaultShift;

  const shiftTasks = useMemo(() => {
    return data.tasks
      .filter((t) => !shift || t.shiftId === shift.id)
      .filter((t) => isAdmin || !currentUser || t.assignedTo === 'all' || t.assignedTo === currentUser.id)
      .filter((t) => {
        if (statusFilter === 'all') return true;
        if (statusFilter === 'urgent') return t.priority === 'urgent';
        return t.status === statusFilter;
      });
  }, [data.tasks, shift, isAdmin, currentUser, statusFilter]);

  const allForReport = data.tasks.filter((t) => !shift || t.shiftId === shift.id);
  const completedCount = allForReport.filter((t) => t.status === 'completed').length;
  const pendingCount = allForReport.filter((t) => t.status === 'pending').length;
  const notCompletedCount = allForReport.filter((t) => t.status === 'not_completed').length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shift || !newTask.title.trim()) return;
    await saveTask({
      shiftId: shift.id,
      title: newTask.title.trim(),
      instructions: newTask.instructions.trim(),
      phase: newTask.phase,
      priority: newTask.priority,
      assignedTo: newTask.assignedTo,
      deadline: newTask.deadline,
      proofRequired: newTask.proofRequired,
      status: 'pending',
    });
    setNewTask({ ...newTask, title: '', instructions: '' });
    setShowCreate(false);
  };

  const renderPhaseGroup = (phase: TaskPhase) => {
    const group = shiftTasks.filter((t) => (t.phase || 'during') === phase);
    const totalDone = group.filter((t) => t.status === 'completed').length;

    return (
      <div
        key={phase}
        className="bg-[#F2E9DC] text-[#261F1A] border-2 border-[#D9CEBF] overflow-hidden shadow-[6px_7px_0_rgba(0,0,0,0.24)]"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-dashed border-[#D9CEBF] bg-[#ECE1CE]/60">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#633F26]">
              {PHASE_KICKERS[phase]}
            </p>
            <h2 className="font-display text-lg font-bold text-[#211B16] mt-0.5">
              {PHASE_LABELS[phase]}
            </h2>
            <p className="font-mono tabular-nums text-[11px] text-[#6E5F52] mt-0.5">
              {totalDone}/{group.length} completed
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setNewTask((prev) => ({ ...prev, phase }));
                setShowCreate(true);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#633F26] bg-white border border-[#D9CEBF] hover:bg-[#EAE0CE] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add item
            </button>
          )}
        </div>

        <div className="divide-y divide-[#D9CEBF]/75">
          {group.length === 0 ? (
            <p className="py-7 text-center text-xs text-[#6E5F52]">
              No {phase} tasks match the current filter.
            </p>
          ) : (
            group.map((task) => {
              const checked = task.status === 'completed';
              const assignee =
                task.assignedTo === 'all'
                  ? 'All Shift Team'
                  : data.employees.find((e) => e.id === task.assignedTo)?.fullName || task.assignedTo;

              const isFromYesterday = Boolean(task.carriedOverFromShiftId);
              const isForNextShift = Boolean(shift && shift.date > todayISO && !isFromYesterday);
              const rowClass = isFromYesterday
                ? 'bg-[#FEF3C7]/75 border-l-4 border-l-[#92400E]'
                : isForNextShift
                ? 'bg-[#E3EDE4]/70 border-l-4 border-l-[#2D3E30]'
                : '';

              return (
                <div key={task.id} className={`p-4 sm:px-5 space-y-2.5 hover:bg-[#ECE1CE]/60 transition-colors ${rowClass}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        aria-label={`Mark "${task.title}" ${checked ? 'pending' : 'completed'}`}
                        onClick={() => {
                          if (task.proofRequired && !checked && !task.proofPhotoUrl) {
                            setProofTask(task);
                          } else {
                            toggleTaskStatus(task.id, checked ? 'pending' : 'completed');
                          }
                        }}
                        className="mt-0.5 shrink-0"
                      >
                        {checked ? (
                          <CheckSquare className="w-5 h-5 text-[#2D3E30]" />
                        ) : (
                          <Square className="w-5 h-5 text-[#A3704C] hover:text-[#633F26]" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span
                            className={`text-sm font-semibold ${
                              checked ? 'line-through text-[#827366]' : 'text-[#211B16]'
                            }`}
                          >
                            {task.title}
                          </span>
                          {task.priority !== 'normal' && (
                            <span
                              className={`font-mono text-[10px] uppercase tracking-[0.08em] font-bold ${
                                task.priority === 'urgent' ? 'text-[#991B1B]' : 'text-[#92400E]'
                              }`}
                            >
                              · {task.priority}
                            </span>
                          )}
                          {isFromYesterday && (
                            <span className="font-mono text-[9px] font-bold uppercase tracking-[0.08em] px-1.5 py-0.5 bg-[#92400E] text-[#FEF3C7]">
                              From Yesterday’s Shift
                            </span>
                          )}
                          {isForNextShift && (
                            <span className="font-mono text-[9px] font-bold uppercase tracking-[0.08em] px-1.5 py-0.5 bg-[#2D3E30] text-[#F2E9DC]">
                              Assigned for Next Shift
                            </span>
                          )}
                        </div>
                        {task.instructions && (
                          <p className="text-xs text-[#4A3F36] mt-0.5">{task.instructions}</p>
                        )}
                        <div className="font-mono text-[10px] text-[#6E5F52] mt-1">
                          <span className="user-name text-[11px] text-[#211B16]">{assignee}</span> · Due {task.deadline} MNL
                          {task.proofRequired ? ' · Photo proof required' : ''}
                          {task.completedBy && (
                            <>
                              {' '}· Done by <span className="user-name text-[11px] text-[#2D3E30]">{task.completedBy}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!checked && (
                        <button
                          type="button"
                          onClick={() => setProofTask(task)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#633F26] hover:text-[#211B16] whitespace-nowrap"
                        >
                          <Camera className="w-3.5 h-3.5" /> Proof
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          aria-label={`Delete task ${task.title}`}
                          onClick={() => deleteTask(task.id)}
                          className="p-1 text-[#827366] hover:text-[#991B1B]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {task.proofPhotoUrl && (
                    <div className="pl-8">
                      <img
                        src={task.proofPhotoUrl}
                        alt={`Proof for ${task.title}`}
                        className="w-28 h-20 object-cover border-2 border-[#D9CEBF]"
                      />
                    </div>
                  )}

                  {/* Unfinished task note inline editor */}
                  {!checked && (
                    <div className="pl-8 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        placeholder="Add note if unfinished..."
                        value={noteDraft[task.id] ?? task.employeeNote ?? ''}
                        onChange={(e) => setNoteDraft({ ...noteDraft, [task.id]: e.target.value })}
                        className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs bg-white border border-[#D9CEBF] text-[#261F1A] placeholder:text-[#827366]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          toggleTaskStatus(task.id, 'not_completed', noteDraft[task.id] ?? task.employeeNote ?? '')
                        }
                        className="px-2.5 py-1.5 text-xs font-semibold border border-[#A3704C]/60 bg-white text-[#633F26] hover:bg-[#EAE0CE] whitespace-nowrap"
                      >
                        Mark Unfinished
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3704C]">
            Opening, During-Shift &amp; Closing Checklists
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2E9DC] mt-1">
            Shift Tasks &amp; Checklists
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select shift for tasks"
            value={shift?.id || ''}
            onChange={(e) => setSelectedShiftId(e.target.value)}
            className="px-3 py-2 text-xs bg-[#2B332C] border border-[rgba(242,233,220,0.16)] text-[#F2E9DC]"
          >
            {data.shifts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.date} · {s.name}
              </option>
            ))}
          </select>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> New Task
            </button>
          )}
        </div>
      </div>

      {/* Completion Report Strip + Filter */}
      <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.12)] border-b-[3px] border-b-[#A3704C] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6 text-xs">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#D7CABB]/70">Completed: </span>
            <span className="font-mono tabular-nums font-semibold text-[#86EFAC]">{completedCount}</span>
          </div>
          <div>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#D7CABB]/70">Pending: </span>
            <span className="font-mono tabular-nums font-semibold text-[#F2E9DC]">{pendingCount}</span>
          </div>
          <div>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#D7CABB]/70">Not Completed: </span>
            <span className="font-mono tabular-nums font-semibold text-[#E2B588]">{notCompletedCount}</span>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#1B211C] border border-[rgba(242,233,220,0.1)] self-start overflow-x-auto">
          {(['all', 'pending', 'completed', 'not_completed', 'urgent'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`px-2.5 py-1 text-xs font-medium uppercase transition-colors whitespace-nowrap ${
                statusFilter === f
                  ? 'bg-[#A3704C] text-white'
                  : 'text-[#D7CABB]/75 hover:text-[#F2E9DC]'
              }`}
            >
              {f === 'all' ? 'All' : f.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Grouped Checklists: Opening, During, Closing */}
      <div className="space-y-5">
        {renderPhaseGroup('opening')}
        {renderPhaseGroup('during')}
        {renderPhaseGroup('closing')}
      </div>

      {/* Create Task Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCreate} className="parchment-slip w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-dashed border-[#D9CEBF]">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#633F26]">Task Order</p>
                <h2 className="font-display text-lg font-bold text-[#211B16]">Create Shift Task</h2>
              </div>
              <button type="button" onClick={() => setShowCreate(false)} aria-label="Close">
                <X className="w-4 h-4 text-[#633F26]" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                Task Title
                <input
                  type="text"
                  required
                  value={newTask.title}
                  onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                  placeholder="e.g., Check front display lighting"
                  className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-sm font-normal tracking-normal uppercase"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Checklist Section
                  <select
                    value={newTask.phase}
                    onChange={(e) => setNewTask({ ...newTask, phase: e.target.value as TaskPhase })}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-xs font-normal tracking-normal uppercase"
                  >
                    <option value="opening">Opening To-Do</option>
                    <option value="during">During Shift</option>
                    <option value="closing">Closing To-Do</option>
                  </select>
                </label>
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Priority
                  <select
                    value={newTask.priority}
                    onChange={(e) => setNewTask({ ...newTask, priority: e.target.value as TaskPriority })}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-xs font-normal tracking-normal uppercase"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Assign To
                  <select
                    value={newTask.assignedTo}
                    onChange={(e) => setNewTask({ ...newTask, assignedTo: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-xs font-normal tracking-normal uppercase"
                  >
                    <option value="all">All Shift Team</option>
                    {data.employees.filter((e) => e.active).map((emp) => (
                      <option key={emp.id} value={emp.id}>{emp.fullName}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Deadline
                  <input
                    type="time"
                    value={newTask.deadline}
                    onChange={(e) => setNewTask({ ...newTask, deadline: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] text-xs font-mono font-normal"
                  />
                </label>
              </div>

              <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                Instructions &amp; Notes
                <textarea
                  rows={2}
                  value={newTask.instructions}
                  onChange={(e) => setNewTask({ ...newTask, instructions: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-xs font-normal tracking-normal uppercase"
                />
              </label>

              <label className="flex items-center gap-2 text-xs text-[#3C332B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newTask.proofRequired}
                  onChange={(e) => setNewTask({ ...newTask, proofRequired: e.target.checked })}
                  className="accent-[#2D3E30] w-4 h-4"
                />
                Require photo proof before marking complete
              </label>
            </div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-dashed border-[#D9CEBF] bg-[#ECE1CE]/60">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 text-xs font-semibold border border-[#D9CEBF] bg-white text-[#633F26] hover:bg-[#EAE0CE]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-[#F9F6F0] bg-[#2D3E30] border border-[#1A261C] hover:bg-[#233226]"
              >
                Add Task
              </button>
            </div>
          </form>
        </div>
      )}

      {proofTask && currentUser && (
        <CameraCaptureModal
          title={`Proof of Completion — ${proofTask.title}`}
          subtitle="Take or upload a photo to verify this task."
          employeeName={currentUser.fullName}
          onClose={() => setProofTask(null)}
          onConfirm={async (dataUrl) => {
            await toggleTaskStatus(proofTask.id, 'completed', undefined, dataUrl, 'Photo proof attached');
            setProofTask(null);
          }}
        />
      )}
    </div>
  );
}
