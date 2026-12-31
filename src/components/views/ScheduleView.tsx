import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileDown, Mail, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { addDaysISO, getDateISO, getWeekDates } from '../../lib/operations';
import { exportWeeklySchedulePdf } from '../../lib/exports';
import { Avatar } from '../Avatar';
import type { Shift } from '../../types/shop';

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function ScheduleView() {
  const { data, currentUser, isAdmin, saveShift, deleteShift, sendScheduleNotificationsForShift, showToast } = useStore();
  const [anchorDate, setAnchorDate] = useState(() => getDateISO(new Date()));
  const [editingShift, setEditingShift] = useState<(Partial<Shift> & { isNew?: boolean }) | null>(null);

  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);

  const openNewShift = (date?: string) => {
    const defaultCutoff = data.cutoffs.find((c) => c.status === 'open')?.id || data.cutoffs[0]?.id || '';
    setEditingShift({
      isNew: true,
      date: date || getDateISO(new Date()),
      name: 'Opening Shift',
      startTime: '08:00',
      endTime: '16:00',
      shopLocation: data.activeLocation,
      cutoffId: defaultCutoff,
      assignedEmployeeIds: [],
      handoverInstructions: '',
      status: 'scheduled',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShift) return;
    if (!editingShift.date || !editingShift.name || !editingShift.startTime || !editingShift.endTime || !editingShift.cutoffId) {
      return;
    }
    await saveShift({
      id: editingShift.isNew ? undefined : editingShift.id,
      date: editingShift.date,
      name: editingShift.name.trim(),
      startTime: editingShift.startTime,
      endTime: editingShift.endTime,
      shopLocation: editingShift.shopLocation || data.activeLocation,
      cutoffId: editingShift.cutoffId,
      assignedEmployeeIds: editingShift.assignedEmployeeIds || [],
      handoverInstructions: editingShift.handoverInstructions || '',
      status: editingShift.status || 'scheduled',
    });
    setEditingShift(null);
  };

  const toggleEmp = (empId: string) => {
    setEditingShift((prev) => {
      if (!prev) return prev;
      const list = prev.assignedEmployeeIds || [];
      return {
        ...prev,
        assignedEmployeeIds: list.includes(empId) ? list.filter((id) => id !== empId) : [...list, empId],
      };
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3704C]">
            Week of {weekDates[0]} to {weekDates[6]} · {data.activeLocation}
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2E9DC] mt-1">
            {isAdmin ? 'Weekly Staff Schedule' : 'My Weekly Schedule'}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-[#2B332C] border border-[rgba(242,233,220,0.14)] overflow-hidden">
            <button
              type="button"
              aria-label="Previous week"
              onClick={() => setAnchorDate(addDaysISO(anchorDate, -7))}
              className="p-2 text-[#D7CABB] hover:bg-[#353F36] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate(getDateISO(new Date()))}
              className="px-3 py-1.5 text-xs font-medium text-[#F2E9DC] hover:bg-[#353F36] border-x border-[rgba(242,233,220,0.14)] whitespace-nowrap"
            >
              This Week
            </button>
            <button
              type="button"
              aria-label="Next week"
              onClick={() => setAnchorDate(addDaysISO(anchorDate, 7))}
              className="p-2 text-[#D7CABB] hover:bg-[#353F36] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              const visibleShifts = isAdmin
                ? data.shifts
                : data.shifts.filter((s) => currentUser && s.assignedEmployeeIds.includes(currentUser.id));
              exportWeeklySchedulePdf({
                weekDates,
                shifts: visibleShifts,
                employees: data.employees,
                shopLocation: data.activeLocation,
                title: isAdmin ? 'Weekly Staff Schedule' : `${currentUser?.fullName || 'My'} Weekly Schedule`,
              });
              showToast('Downloaded Weekly Schedule PDF.');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2B332C] border border-[rgba(242,233,220,0.2)] text-[#F2E9DC] text-xs font-semibold hover:bg-[#353F36] transition-colors whitespace-nowrap shrink-0"
          >
            <FileDown className="w-4 h-4 text-[#E2B588]" />
            Download PDF
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => openNewShift()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Assign Shift
            </button>
          )}
        </div>
      </div>

      {/* 7-day weekly grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3">
        {weekDates.map((dateISO, idx) => {
          const isToday = dateISO === getDateISO(new Date());
          const dayShifts = data.shifts
            .filter((s) => s.date === dateISO)
            .filter((s) => isAdmin || (currentUser && s.assignedEmployeeIds.includes(currentUser.id)))
            .sort((a, b) => a.startTime.localeCompare(b.startTime));

          return (
            <div
              key={dateISO}
              className={`bg-[#2B332C] border p-3 flex flex-col min-h-[240px] ${
                isToday ? 'border-[#E2B588] border-b-[3px] border-b-[#A3704C]' : 'border-[rgba(242,233,220,0.12)]'
              }`}
            >
              <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-[rgba(242,233,220,0.1)]">
                <div>
                  <div className={`font-display text-sm font-semibold ${isToday ? 'text-[#E2B588]' : 'text-[#F2E9DC]'}`}>
                    {DAY_LABELS[idx]}
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-[#D7CABB]/70">{dateISO.slice(5)}</div>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    aria-label={`Add shift on ${dateISO}`}
                    onClick={() => openNewShift(dateISO)}
                    className="p-1 text-[#D7CABB] hover:text-[#E2B588] hover:bg-[#353F36] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="space-y-2.5 flex-1">
                {dayShifts.length === 0 ? (
                  <p className="font-mono text-[10px] text-[#D7CABB]/45 py-4 text-center uppercase tracking-wider">
                    No shifts
                  </p>
                ) : (
                  dayShifts.map((shift) => {
                    const assigned = shift.assignedEmployeeIds
                      .map((id) => data.employees.find((e) => e.id === id))
                      .filter(Boolean);
                    return (
                      <div
                        key={shift.id}
                        className="p-2.5 bg-[#F2E9DC] text-[#261F1A] border border-[#D9CEBF] space-y-2"
                      >
                        <div>
                          <div className="font-display text-xs font-bold text-[#211B16] leading-tight">
                            {shift.name}
                          </div>
                          <div className="font-mono tabular-nums text-[10px] text-[#633F26] mt-0.5">
                            {shift.startTime}–{shift.endTime}
                          </div>
                        </div>

                        <div className="space-y-1">
                          {assigned.map((emp) => (
                            <div key={emp!.id} className="flex items-center gap-1.5 text-[11px] text-[#261F1A]">
                              <Avatar name={emp!.fullName} src={emp!.avatarUrl} size="sm" />
                              <span className="user-name text-[11px] text-[#211B16] truncate">{emp!.fullName}</span>
                            </div>
                          ))}
                        </div>

                        <div className="font-mono text-[10px] text-[#6E5F52] uppercase">
                          {shift.status} · {assigned.length} staff
                        </div>

                        {isAdmin && (
                          <div className="flex items-center gap-1.5 pt-1 border-t border-dashed border-[#D9CEBF]">
                            <button
                              type="button"
                              onClick={() => setEditingShift({ ...shift, isNew: false })}
                              className="text-[11px] font-semibold text-[#633F26] hover:underline"
                            >
                              Edit
                            </button>
                            <span className="text-[#D9CEBF]">·</span>
                            <button
                              type="button"
                              onClick={() => sendScheduleNotificationsForShift(shift, true)}
                              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#594D43] hover:text-[#211B16]"
                            >
                              <Mail className="w-3 h-3" /> Email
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
        })}
      </div>

      {isAdmin && (
        <p className="text-xs text-[#D7CABB]/75">
          Saving or updating a shift automatically sends (or queues) schedule email notifications to every assigned employee listing their shift hours, shop location, and coworkers.
        </p>
      )}

      {/* Shift Create/Edit Modal (Parchment Slip) */}
      {editingShift && (
        <div
          className="fixed inset-0 z-50 bg-[#141915]/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingShift.isNew ? 'Assign new shift' : 'Edit shift'}
        >
          <form onSubmit={handleSave} className="parchment-slip w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#D9CEBF]">
              <h2 className="font-display text-xl font-bold text-[#211B16]">
                {editingShift.isNew ? 'Assign Shift' : 'Edit Shift'}
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditingShift(null)}
                className="p-1.5 text-[#6E5F52] hover:text-[#211B16]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1 text-xs font-semibold text-[#594D43]">
                  Shift Date
                  <input
                    type="date"
                    required
                    value={editingShift.date || ''}
                    onChange={(e) => setEditingShift({ ...editingShift, date: e.target.value })}
                    className="w-full px-3 py-2 border border-[#D9CEBF] bg-white text-[#261F1A] text-sm font-normal"
                  />
                </label>
                <label className="block space-y-1 text-xs font-semibold text-[#594D43]">
                  Shift Name
                  <input
                    type="text"
                    required
                    value={editingShift.name || ''}
                    onChange={(e) => setEditingShift({ ...editingShift, name: e.target.value })}
                    className="w-full px-3 py-2 border border-[#D9CEBF] bg-white text-[#261F1A] text-sm font-normal"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <label className="block space-y-1 text-xs font-semibold text-[#594D43]">
                  Start Time
                  <input
                    type="time"
                    required
                    value={editingShift.startTime || ''}
                    onChange={(e) => setEditingShift({ ...editingShift, startTime: e.target.value })}
                    className="w-full px-3 py-2 border border-[#D9CEBF] bg-white text-[#261F1A] text-sm font-mono font-normal"
                  />
                </label>
                <label className="block space-y-1 text-xs font-semibold text-[#594D43]">
                  End Time
                  <input
                    type="time"
                    required
                    value={editingShift.endTime || ''}
                    onChange={(e) => setEditingShift({ ...editingShift, endTime: e.target.value })}
                    className="w-full px-3 py-2 border border-[#D9CEBF] bg-white text-[#261F1A] text-sm font-mono font-normal"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1 text-xs font-semibold text-[#594D43]">
                  Shop Location
                  <input
                    type="text"
                    required
                    value={editingShift.shopLocation || ''}
                    onChange={(e) => setEditingShift({ ...editingShift, shopLocation: e.target.value })}
                    className="w-full px-3 py-2 border border-[#D9CEBF] bg-white text-[#261F1A] text-sm font-normal"
                  />
                </label>
                <label className="block space-y-1 text-xs font-semibold text-[#594D43]">
                  Payroll Cutoff
                  <select
                    required
                    value={editingShift.cutoffId || ''}
                    onChange={(e) => setEditingShift({ ...editingShift, cutoffId: e.target.value })}
                    className="w-full px-3 py-2 border border-[#D9CEBF] bg-white text-[#261F1A] text-sm font-normal"
                  >
                    {data.cutoffs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label} ({c.status})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#594D43]">
                  Select Employees Working Together on This Shift
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {data.employees
                    .filter((e) => e.active)
                    .map((emp) => {
                      const checked = (editingShift.assignedEmployeeIds || []).includes(emp.id);
                      return (
                        <label
                          key={emp.id}
                          className={`flex items-center gap-2.5 p-2.5 border cursor-pointer transition-colors ${
                            checked ? 'border-[#633F26] bg-[#EAE0CE]' : 'border-[#D9CEBF] bg-white hover:bg-[#FAF7F0]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEmp(emp.id)}
                            className="accent-[#2D3E30] w-4 h-4"
                          />
                          <Avatar name={emp.fullName} src={emp.avatarUrl} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#211B16] truncate">{emp.fullName}</div>
                            <div className="text-[11px] text-[#6E5F52] truncate">{emp.position}</div>
                          </div>
                        </label>
                      );
                    })}
                </div>
              </div>

              <label className="block space-y-1 text-xs font-semibold text-[#594D43]">
                Handover Instructions (optional)
                <textarea
                  rows={2}
                  value={editingShift.handoverInstructions || ''}
                  onChange={(e) => setEditingShift({ ...editingShift, handoverInstructions: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D9CEBF] bg-white text-[#261F1A] text-sm font-normal"
                  placeholder="Special reminders shown to employees when they open their shift..."
                />
              </label>
            </div>

            <div className="flex items-center justify-between px-6 py-4 border-t border-dashed border-[#D9CEBF]">
              {!editingShift.isNew && editingShift.id ? (
                <button
                  type="button"
                  onClick={async () => {
                    await deleteShift(editingShift.id!);
                    setEditingShift(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8A2C22] hover:underline"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Shift
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingShift(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#261F1A] border border-[#D9CEBF] bg-white hover:bg-[#FAF7F0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-[#F9F6F0] bg-[#2D3E30] border border-[#1A261C] hover:bg-[#233226]"
                >
                  Save &amp; Notify Staff
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
