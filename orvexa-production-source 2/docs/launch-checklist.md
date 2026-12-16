# Public beta launch checklist

- [ ] Supabase project provisioned in a suitable region; backups and PITR configured.
- [ ] SQL migration reviewed by an experienced Postgres/security engineer; RLS policies tested with unauthenticated, normal-user, suspended-user, and admin sessions.
- [ ] Email confirmation, password reset, abuse throttling, and account recovery configured.
- [ ] Production domain, HTTPS, auth redirect allowlist, privacy policy, terms, community standards, and contact/support route configured.
- [ ] Admin identities seeded out-of-band; MFA and least-privilege roles enabled; every staff action audited.
- [ ] Suspension/removal enforced server-side, appeal route available, and account export/deletion process tested.
- [ ] Media storage access rules, upload quotas, malware scanning, and moderation pipeline implemented.
- [ ] M-Pesa sandbox and callback verification/reconciliation tested end-to-end before any live transactions.
- [ ] Rate limits, anti-spam controls, monitoring, alerting, incident runbooks, and restore drill completed.
- [ ] Independent security, privacy, accessibility, and load tests pass.
