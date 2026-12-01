Birthday automation
===================

Employees with status ACTIVE or ON_LEAVE receive a professional HTML birthday email at midnight in the business timezone. Employee.email is the personal recipient; officialEmail and linked portal login email are not used as fallbacks. Archived/terminated employees and inactive businesses are excluded. Birth dates and valid personal emails must be populated in employee profiles.

The minute scheduler checks each business's settings.timezone or settings.timeZone (default America/New_York). Dates of birth retain their UTC civil month/day. February 29 birthdays are celebrated February 28 in non-leap years. Startup catches up birthdays occurring earlier on the current local day, but never sends belated emails for previous days.

The embedded 41 KB GIF contains balloons, cake and confetti. Its first frame is a complete illustration for clients that do not animate. A plain text alternative accompanies every message. The sender uses the existing EMAIL_SMTP_* configuration, falling back to INVOICE_SMTP_*, with verified TLS.

An annual employee-specific AuditLog claim prevents repeated sends across cron runs, restarts and multiple servers. SMTP connection failures before claiming are retried at the next check. Explicit SMTP rejections are retried up to three attempts. Uncertain delivery after a claim is held for administrator review rather than risking a duplicate. Stale in-progress claims display as requiring review.

Admin/manager notifications are persisted and streamed. The admin dashboard shows a business-scoped popup once per employee/date per browser session, plus a reopenable banner. It refreshes every minute and when the browser tab resumes. The API does not expose birth years or personal email addresses.

Validation: node apps/api/tests/birthdays-regression.cjs; API and web TypeScript checks; production API and web builds; visual review of the rendered HTML email and animated GIF. The tests mock SMTP and never send real email.
