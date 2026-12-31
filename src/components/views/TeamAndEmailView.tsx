import { useState } from 'react';
import { Lock, Mail, Pencil, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ADMIN_BOOTSTRAP_EMAIL } from '../../lib/firebase';
import { formatCurrency } from '../../lib/operations';
import { Avatar } from '../Avatar';
import type { EmailLog, Employee, UserRole } from '../../types/shop';

export function TeamAndEmailView() {
  const { data, currentUser, isMainAdmin, saveEmployee, deleteEmployee } = useStore();
  const [editingEmp, setEditingEmp] = useState<(Partial<Employee> & { isNew?: boolean }) | null>(null);
  const [formError, setFormError] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<Employee | null>(null);
  const [selectedEmail, setSelectedEmail] = useState<EmailLog | null>(null);

  const openNewEmployee = () => {
    setFormError('');
    setEditingEmp({
      isNew: true,
      fullName: '',
      email: '',
      phone: '',
      role: 'employee',
      position: 'Sales Associate',
      shopLocation: data.activeLocation,
      hourlyRate: 21,
      active: true,
    });
  };

  const openEditEmployee = (emp: Employee) => {
    setFormError('');
    setEditingEmp({ ...emp, isNew: false });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmp) return;
    setFormError('');
    const res = await saveEmployee({
      id: editingEmp.isNew ? undefined : editingEmp.id,
      fullName: editingEmp.fullName || '',
      email: editingEmp.email || '',
      phone: editingEmp.phone || '',
      role: (editingEmp.role || 'employee') as UserRole,
      position: editingEmp.position || 'Associate',
      shopLocation: editingEmp.shopLocation || data.activeLocation,
      hourlyRate: Number(editingEmp.hourlyRate) || 20,
      avatarUrl: editingEmp.avatarUrl,
      active: editingEmp.active !== false,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not save employee profile.');
      return;
    }
    setEditingEmp(null);
  };

  const isProtectedMainAdmin = (emp: Employee) =>
    emp.id === 'emp_elena' ||
    emp.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3704C]">
            Staff Directory, Profile Sign-Up &amp; Schedule Dispatches
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2E9DC] mt-1">
            Team &amp; Email Notifications
          </h1>
        </div>
        {isMainAdmin ? (
          <button
            type="button"
            onClick={openNewEmployee}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" /> Sign Up Employee
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#2B332C] border border-[rgba(242,233,220,0.14)] text-xs text-[#D7CABB]">
            <Lock className="w-3.5 h-3.5 text-[#E2B588]" />
            Main Admin manages sign-up &amp; removal
          </div>
        )}
      </div>

      {/* Staff Directory */}
      <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.12)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[rgba(242,233,220,0.12)]">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F2E9DC]">
              Registered Staff ({data.employees.length})
            </h2>
            <p className="text-[11px] text-[#D7CABB]/70 mt-0.5">
              Employees registered here automatically match their Google sign-in email for role access, scheduling, and clock-in logs.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[rgba(242,233,220,0.1)] font-mono text-[10px] uppercase tracking-[0.12em] text-[#D7CABB]/70">
                <th className="py-2.5 px-5">Employee</th>
                <th className="py-2.5 px-3">Email &amp; Phone</th>
                <th className="py-2.5 px-3">Position</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Hourly Rate</th>
                {isMainAdmin && <th className="py-2.5 px-5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(242,233,220,0.08)] text-xs">
              {data.employees.map((emp) => {
                const isMain = isProtectedMainAdmin(emp);
                const canRemove = isMainAdmin && !isMain && currentUser?.id !== emp.id;

                return (
                  <tr key={emp.id} className="hover:bg-[#323B33]">
                    <td className="py-3 px-5 font-medium text-[#F2E9DC] whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={emp.fullName} src={emp.avatarUrl} size="sm" />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="user-name text-[13px] text-[#F2E9DC]">{emp.fullName}</span>
                            {isMain && (
                              <span className="inline-flex items-center gap-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-[#E2B588] bg-[#A3704C]/18 border border-[#A3704C]/40 px-1.5 py-0.5">
                                <ShieldCheck className="w-2.5 h-2.5" /> Main Admin
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#D7CABB]/65">{emp.shopLocation}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[#D7CABB]">
                      <div>{emp.email || '—'}</div>
                      {emp.phone && <div className="text-[10px] text-[#D7CABB]/60 font-mono">{emp.phone}</div>}
                    </td>
                    <td className="py-3 px-3 text-[#F2E9DC]">{emp.position}</td>
                    <td className="py-3 px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-[#E2B588] font-semibold">
                      {emp.role}
                    </td>
                    <td className="py-3 px-3 font-mono text-[10px] uppercase tracking-[0.1em]">
                      <span className={emp.active ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'}>
                        {emp.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-right text-[#F2E9DC]">
                      {formatCurrency(emp.hourlyRate)}/h
                    </td>
                    {isMainAdmin && (
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditEmployee(emp)}
                            aria-label={`Edit ${emp.fullName}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-[rgba(242,233,220,0.2)] text-[#F2E9DC] hover:bg-[#3A443B] text-[11px] font-medium"
                          >
                            <Pencil className="w-3 h-3 text-[#E2B588]" /> Edit
                          </button>
                          {canRemove && (
                            <button
                              type="button"
                              onClick={() => setConfirmRemove(emp)}
                              aria-label={`Remove ${emp.fullName}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#FCA5A5]/40 text-[#FCA5A5] hover:bg-[#FCA5A5]/10 text-[11px] font-medium"
                            >
                              <Trash2 className="w-3 h-3" /> Remove
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Automatic Email Notification Log */}
      <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.12)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[rgba(242,233,220,0.12)]">
          <h2 className="font-display text-lg font-semibold text-[#F2E9DC]">
            Automatic Schedule Email Log ({data.emailLogs.length})
          </h2>
          <p className="text-[11px] text-[#D7CABB]/70 mt-0.5">
            Emails are sent automatically whenever a shift is created or updated. Configure RESEND_API_KEY in server secrets for live outbound SMTP delivery.
          </p>
        </div>
        <div className="divide-y divide-[rgba(242,233,220,0.08)]">
          {data.emailLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#D7CABB]/70">No schedule emails dispatched yet.</p>
          ) : (
            data.emailLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between gap-4 px-5 py-3 text-xs hover:bg-[#323B33]">
                <div className="min-w-0 flex items-center gap-3">
                  <Mail className="w-4 h-4 text-[#A3704C] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-[#F2E9DC] truncate">{log.subject}</div>
                    <div className="text-[11px] text-[#D7CABB]/70 truncate">
                      To: {log.recipientName} ({log.recipientEmail}) ·{' '}
                      {log.deliveryMode === 'smtp_sent' ? 'Sent via Email API' : 'Logged / Queued'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEmail(log)}
                  className="text-xs font-semibold text-[#E2B588] hover:underline whitespace-nowrap shrink-0"
                >
                  Preview
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Sign Up / Edit Employee Modal */}
      {editingEmp && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSave} className="parchment-slip w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-dashed border-[#D9CEBF]">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#633F26]">
                  Main Admin Roster Registry
                </p>
                <h2 className="font-display text-lg font-bold text-[#211B16]">
                  {editingEmp.isNew ? 'Sign Up Employee Profile' : 'Edit Employee Profile'}
                </h2>
              </div>
              <button type="button" onClick={() => setEditingEmp(null)} aria-label="Close">
                <X className="w-4 h-4 text-[#633F26]" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {formError && (
                <p className="p-3 bg-[#FEE2E2] border border-[#991B1B]/40 text-xs font-semibold text-[#7F1D1D]" role="alert">
                  {formError}
                </p>
              )}
              <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                Full Name
                <input
                  type="text"
                  required
                  value={editingEmp.fullName || ''}
                  onChange={(e) => setEditingEmp({ ...editingEmp, fullName: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-sm font-normal tracking-normal uppercase"
                />
              </label>
              <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                Sign-Up Email (Google login &amp; notifications)
                <input
                  type="email"
                  required
                  value={editingEmp.email || ''}
                  onChange={(e) => setEditingEmp({ ...editingEmp, email: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-sm font-normal tracking-normal uppercase"
                />
              </label>
              <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                Phone Number (optional)
                <input
                  type="tel"
                  value={editingEmp.phone || ''}
                  onChange={(e) => setEditingEmp({ ...editingEmp, phone: e.target.value })}
                  placeholder="+63 9XX XXX XXXX"
                  className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-mono text-xs font-normal tracking-normal uppercase"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Position
                  <input
                    type="text"
                    required
                    value={editingEmp.position || ''}
                    onChange={(e) => setEditingEmp({ ...editingEmp, position: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-sm font-normal tracking-normal uppercase"
                  />
                </label>
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Role Access
                  <select
                    value={editingEmp.role || 'employee'}
                    onChange={(e) => setEditingEmp({ ...editingEmp, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-sm font-normal tracking-normal uppercase"
                  >
                    <option value="employee">Employee</option>
                    <option value="admin">Admin / Manager</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Shop Location
                  <input
                    type="text"
                    required
                    value={editingEmp.shopLocation || ''}
                    onChange={(e) => setEditingEmp({ ...editingEmp, shopLocation: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-sm font-normal tracking-normal uppercase"
                  />
                </label>
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Hourly Rate (PHP)
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={editingEmp.hourlyRate ?? 20}
                    onChange={(e) => setEditingEmp({ ...editingEmp, hourlyRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] text-sm font-mono font-normal"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#3C332B] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editingEmp.active !== false}
                  onChange={(e) => setEditingEmp({ ...editingEmp, active: e.target.checked })}
                  className="accent-[#2D3E30] w-4 h-4"
                />
                Active account (eligible for scheduling &amp; clock-in)
              </label>
            </div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-dashed border-[#D9CEBF] bg-[#ECE1CE]/60">
              <button
                type="button"
                onClick={() => setEditingEmp(null)}
                className="px-4 py-2 text-xs font-semibold border border-[#D9CEBF] bg-white text-[#633F26] hover:bg-[#EAE0CE]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-[#F9F6F0] bg-[#2D3E30] border border-[#1A261C] hover:bg-[#233226]"
              >
                {editingEmp.isNew ? 'Register Employee' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Remove Employee Confirmation Modal */}
      {confirmRemove && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="parchment-slip w-full max-w-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-dashed border-[#D9CEBF]">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A2C22]">
                Remove Profile
              </p>
              <h2 className="font-display text-lg font-bold text-[#211B16]">
                Remove <span className="user-name">{confirmRemove.fullName}</span>?
              </h2>
            </div>
            <div className="p-6 text-xs text-[#3C332B] leading-relaxed space-y-2">
              <p>
                This deletes <strong className="user-name">{confirmRemove.fullName}</strong> ({confirmRemove.email}) from the active staff roster and removes them from any assigned shifts.
              </p>
              <p className="text-[#6E5F52]">
                Past attendance logs and payroll reports remain preserved for record keeping.
              </p>
            </div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-dashed border-[#D9CEBF] bg-[#ECE1CE]/60">
              <button
                type="button"
                onClick={() => setConfirmRemove(null)}
                className="px-4 py-2 text-xs font-semibold border border-[#D9CEBF] bg-white text-[#633F26] hover:bg-[#EAE0CE]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteEmployee(confirmRemove.id);
                  setConfirmRemove(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#8A2C22] border border-[#5F1D16] hover:bg-[#74241C]"
              >
                Confirm Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Email Preview Modal */}
      {selectedEmail && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="parchment-slip w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-dashed border-[#D9CEBF]">
              <div className="min-w-0 pr-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#633F26]">Dispatch Preview</p>
                <h2 className="font-display text-base font-bold text-[#211B16] truncate">{selectedEmail.subject}</h2>
                <p className="text-xs text-[#6E5F52] truncate">To: {selectedEmail.recipientEmail}</p>
              </div>
              <button type="button" onClick={() => setSelectedEmail(null)} aria-label="Close email preview">
                <X className="w-4 h-4 text-[#633F26]" />
              </button>
            </div>
            <pre className="p-6 text-xs text-[#261F1A] whitespace-pre-wrap font-sans leading-relaxed bg-[#F9F5EE]">
              {selectedEmail.body}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
