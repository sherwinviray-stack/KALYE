# ShiftLedger Security Specification

## 1. Data Invariants
1. **Identity Integrity**: Every `AttendanceRecord` and `AttendancePhoto` must have `ownerUid == request.auth.uid` on create. Employees cannot submit attendance for another employee.
2. **RBAC Isolation**: Only verified Admin users (registered in `/admins/{uid}` or matching the verified bootstrapped admin email) can create/edit/delete `cutoffs`, `shifts`, `employees`, approve `closingReports`, or read other employees' `/employees/{id}/private/info` PII documents.
3. **PII Separation**: Employee email and phone numbers live strictly in `/employees/{employeeId}/private/info`, readable only by the owning employee or an admin.
4. **Photo Storage Isolation**: Live verification photo thumbnails are write-once documents inside `/attendancePhotos/{photoId}` (`maxLength: 90000`), isolated from `/attendance` list queries.
5. **Cash Reconciliation Integrity**: Starting cash acknowledgement and ending cash submission are action-scoped updates; once a register reaches `audited`, only an admin can modify it.
6. **Temporal & Key Discipline**: Document IDs must match `^[a-zA-Z0-9_\-]+$` and length `<= 128`. Every string field has an explicit `.size()` bound. No shadow/ghost keys are allowed on create or update.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated read on `/shifts`.
2. Employee attempting `create` on `/employees/emp_fake` with `role: "admin"`.
3. Employee attempting to modify their own `role` field on `/employees/{id}`.
4. Employee submitting `/attendance/att_1` with `ownerUid: "other_user_uid"`.
5. Employee updating `/attendance/att_1` with ghost shadow field `isVerified: true`.
6. Employee reading `/employees/emp_other/private/info` (PII leak).
7. Admin claim spoofing with `email_verified: false` matching admin email string.
8. Injecting a 2,000-character document ID on `/shifts/{badId}`.
9. Employee modifying `/cutoffs/{cutoffId}` dates or status.
10. Employee updating an already-`approved` closing report.
11. Employee modifying `startingCash` during acknowledgement action.
12. Storing an oversized base64 string (`> 90,000` chars) in `/attendancePhotos/{id}`.

## 3. Red Team Audit Summary
- **Shadow Update Test**: Every `create` enforces `hasAll` + `hasOnly`; every `update` action enforces `affectedKeys().hasOnly(...)` wrapped by `isValid[Entity](incoming())`.
- **Email Spoofing Test**: `isAdmin()` explicitly enforces `request.auth.token.email_verified == true`.
- **PII Blanket Test**: `/employees/{employeeId}/private/info` restricts `read` to `isAdmin()` or matching `authUid`.
- **Query Trust Test**: `allow list` on `/attendance`, `/closingReports`, and `/emailLogs` checks `isAdmin()` or `resource.data.ownerUid == request.auth.uid` / `submittedByUid == request.auth.uid`.
