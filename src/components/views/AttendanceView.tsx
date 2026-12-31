import { useMemo, useState } from 'react';
import { AlertCircle, Camera, CheckCircle2, Image as ImageIcon, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatTimeShort, validateClockInEligibility } from '../../lib/operations';
import { CameraCaptureModal } from '../CameraCaptureModal';
import { Avatar } from '../Avatar';
import type { CaptureSource } from '../../types/shop';

export function AttendanceView() {
  const { mode, data, currentUser, isAdmin, clockIn, clockOut, fetchAttendancePhoto, showToast } = useStore();
  const [cameraMode, setCameraMode] = useState<'clock_in' | 'clock_out' | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ title: string; url: string; source?: string } | null>(null);
  const [loadingPhotoId, setLoadingPhotoId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState('all');

  const openPhoto = async (attendanceId: string, kind: 'clock_in' | 'clock_out', title: string, source?: string) => {
    setLoadingPhotoId(`${attendanceId}_${kind}`);
    try {
      const url = await fetchAttendancePhoto(attendanceId, kind);
      if (url) {
        setPreviewPhoto({ title, url, source });
      } else {
        showToast('Verification photo record not found.');
      }
    } finally {
      setLoadingPhotoId(null);
    }
  };

  const eligibility = useMemo(() => {
    if (!currentUser) {
      return { allowed: false, reason: 'Please sign in first.' };
    }
    return validateClockInEligibility({
      loggedInEmployeeId: currentUser.id,
      targetEmployeeId: currentUser.id,
      now: new Date(),
      shifts: data.shifts,
      cutoffs: data.cutoffs,
      attendance: data.attendance,
    });
  }, [currentUser, data.shifts, data.cutoffs, data.attendance]);

  const activeLog = data.attendance.find(
    (a) => currentUser && a.employeeId === currentUser.id && a.status === 'clocked_in'
  );

  const visibleLogs = useMemo(() => {
    return data.attendance
      .filter((a) => isAdmin || (currentUser && a.employeeId === currentUser.id))
      .filter((a) => filterStatus === 'all' || a.status === filterStatus)
      .sort((a, b) => `${b.date} ${b.clockInAt || ''}`.localeCompare(`${a.date} ${a.clockInAt || ''}`));
  }, [data.attendance, isAdmin, currentUser, filterStatus]);

  const handleConfirmPhoto = async (dataUrl: string, source: CaptureSource) => {
    if (cameraMode === 'clock_in' && eligibility.allowed && eligibility.shift && eligibility.cutoff) {
      await clockIn(eligibility.shift, eligibility.cutoff, dataUrl, source, eligibility.lateMinutes || 0);
    } else if (cameraMode === 'clock_out' && activeLog) {
      await clockOut(activeLog.id, dataUrl, source);
    }
    setCameraMode(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3704C]">
          Schedule-verified clock-in &amp; clock-out with live photo capture
        </p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2E9DC] mt-1">
          Attendance &amp; Verification
        </h1>
      </div>

      {/* Live Clock-In / Clock-Out Station (Parchment Handover Card) */}
      <div className="parchment-slip p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <div className="flex items-center gap-2">
            {activeLog ? (
              <CheckCircle2 className="w-5 h-5 text-[#2D3E30]" />
            ) : eligibility.allowed ? (
              <CheckCircle2 className="w-5 h-5 text-[#166534]" />
            ) : (
              <AlertCircle className="w-5 h-5 text-[#92400E]" />
            )}
            <h2 className="font-display text-xl font-bold text-[#211B16]">
              {activeLog
                ? `Currently Clocked In (${activeLog.scheduledStart}–${activeLog.scheduledEnd})`
                : eligibility.allowed && eligibility.shift
                ? `Authorized for ${eligibility.shift.name} (${eligibility.shift.startTime}–${eligibility.shift.endTime})`
                : 'Clock-In Not Currently Available'}
            </h2>
          </div>

          <p className="text-sm text-[#594D43] leading-relaxed">
            {activeLog
              ? `Signed in as ${currentUser?.fullName} at ${formatTimeShort(activeLog.clockInAt)}. A live photo is required to complete clock-out.`
              : eligibility.allowed && eligibility.cutoff
              ? `Verified against open payroll cutoff ${eligibility.cutoff.label} for ${currentUser?.fullName}. Duplicate clock-ins and proxy submissions are blocked.`
              : eligibility.reason}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {activeLog ? (
            <button
              type="button"
              onClick={() => setCameraMode('clock_out')}
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] transition-colors whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              Clock Out with Photo
            </button>
          ) : (
            <button
              type="button"
              disabled={!eligibility.allowed}
              onClick={() => setCameraMode('clock_in')}
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#2D3E30] text-[#F9F6F0] border border-[#1A261C] text-xs font-semibold hover:bg-[#233226] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <Camera className="w-4 h-4 text-[#E2B588]" />
              Clock In with Photo
            </button>
          )}
        </div>
      </div>

      {/* Attendance History */}
      <div className="bg-[#2B332C] border border-[rgba(242,233,220,0.12)] overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[rgba(242,233,220,0.12)]">
          <h2 className="font-display text-base font-semibold text-[#F2E9DC]">
            Attendance History ({visibleLogs.length})
          </h2>
          <div className="flex items-center gap-1 p-1 bg-[#1B211C] border border-[rgba(242,233,220,0.12)] self-start">
            {(['all', 'clocked_in', 'completed', 'incomplete', 'absent'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  filterStatus === st ? 'bg-[#A3704C] text-white' : 'text-[#D7CABB] hover:text-[#F2E9DC]'
                }`}
              >
                {st === 'all' ? 'All' : st.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[rgba(242,233,220,0.1)] font-mono text-[10px] uppercase tracking-[0.12em] text-[#D7CABB]/70">
                <th className="py-2.5 px-5">Date</th>
                <th className="py-2.5 px-3">Employee</th>
                <th className="py-2.5 px-3">Scheduled</th>
                <th className="py-2.5 px-3">Actual In (MNL)</th>
                <th className="py-2.5 px-3">Actual Out (MNL)</th>
                <th className="py-2.5 px-3 text-right">Hours</th>
                <th className="py-2.5 px-3 text-right">Late</th>
                <th className="py-2.5 px-3 text-center">Photos</th>
                <th className="py-2.5 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(242,233,220,0.08)] text-xs">
              {visibleLogs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-[#D7CABB]/70">
                    No attendance logs recorded yet.
                  </td>
                </tr>
              ) : (
                visibleLogs.map((rec) => {
                  const emp = data.employees.find((e) => e.id === rec.employeeId);
                  return (
                    <tr key={rec.id} className="hover:bg-[#323B33]">
                      <td className="py-3 px-5 font-mono tabular-nums text-[#D7CABB] whitespace-nowrap">
                        {rec.date}
                      </td>
                      <td className="py-3 px-3 font-medium text-[#F2E9DC] whitespace-nowrap">
                        <div className="flex items-center gap-2">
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
                        {rec.totalHours.toFixed(2)}h
                        {rec.overtimeHours > 0 && (
                          <span className="text-[10px] text-[#FCD34D] block">+{rec.overtimeHours.toFixed(2)} OT</span>
                        )}
                      </td>
                      <td
                        className={`py-3 px-3 font-mono tabular-nums text-right ${
                          rec.lateMinutes > 0 ? 'text-[#FCD34D] font-medium' : 'text-[#D7CABB]/40'
                        }`}
                      >
                        {rec.lateMinutes > 0 ? `${rec.lateMinutes}m` : '—'}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {rec.clockInPhotoCaptured ? (
                            rec.clockInPhotoUrl || mode === 'firebase' ? (
                              <button
                                type="button"
                                disabled={loadingPhotoId === `${rec.id}_clock_in`}
                                onClick={() =>
                                  openPhoto(
                                    rec.id,
                                    'clock_in',
                                    `Clock-In Photo · ${emp?.fullName || rec.employeeId} (${rec.date})`,
                                    rec.clockInCaptureSource
                                  )
                                }
                                className="inline-flex items-center gap-1 text-[11px] text-[#E2B588] hover:underline disabled:opacity-50"
                              >
                                <ImageIcon className="w-3.5 h-3.5" /> In
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#86EFAC]">In · verified</span>
                            )
                          ) : (
                            <span className="text-[11px] text-[#D7CABB]/40">—</span>
                          )}
                          {rec.clockOutPhotoCaptured ? (
                            rec.clockOutPhotoUrl || mode === 'firebase' ? (
                              <button
                                type="button"
                                disabled={loadingPhotoId === `${rec.id}_clock_out`}
                                onClick={() =>
                                  openPhoto(
                                    rec.id,
                                    'clock_out',
                                    `Clock-Out Photo · ${emp?.fullName || rec.employeeId} (${rec.date})`,
                                    rec.clockOutCaptureSource
                                  )
                                }
                                className="inline-flex items-center gap-1 text-[11px] text-[#E2B588] hover:underline disabled:opacity-50"
                              >
                                <ImageIcon className="w-3.5 h-3.5" /> Out
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#86EFAC]">Out · verified</span>
                            )
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 px-5 text-right font-medium whitespace-nowrap uppercase">
                        <span
                          className={
                            rec.status === 'completed'
                              ? 'text-[#86EFAC]'
                              : rec.status === 'clocked_in'
                              ? 'text-[#E2B588]'
                              : rec.status === 'absent'
                              ? 'text-[#FCA5A5]'
                              : 'text-[#FCD34D]'
                          }
                        >
                          {rec.status.replace('_', ' ')}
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

      {cameraMode && currentUser && (
        <CameraCaptureModal
          title={cameraMode === 'clock_in' ? 'Clock-In Photo Verification' : 'Clock-Out Photo Verification'}
          subtitle={`${currentUser.fullName} · ${currentUser.shopLocation}`}
          employeeName={currentUser.fullName}
          onClose={() => setCameraMode(null)}
          onConfirm={handleConfirmPhoto}
        />
      )}

      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-[#141915]/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewPhoto(null)}
        >
          <div className="parchment-slip max-w-md w-full overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#D9CEBF]">
              <div>
                <h3 className="font-display text-base font-bold text-[#211B16]">{previewPhoto.title}</h3>
                {previewPhoto.source && (
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#633F26]">
                    Source: {previewPhoto.source === 'camera' ? 'Live Device Camera' : 'Uploaded Photo'}
                  </p>
                )}
              </div>
              <button type="button" onClick={() => setPreviewPhoto(null)} aria-label="Close preview">
                <X className="w-4 h-4 text-[#6E5F52]" />
              </button>
            </div>
            <img src={previewPhoto.url} alt={previewPhoto.title} className="w-full h-auto" />
          </div>
        </div>
      )}
    </div>
  );
}
