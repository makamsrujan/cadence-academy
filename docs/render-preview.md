# Render preview

`render.yaml` defines a free Node web service and a free Render Postgres database in Singapore. The service runs database migrations and inserts three original, general-practice exercises on startup. The preview seed is idempotent and does not create official syllabus records, reviewed courses, administrator accounts or student accounts. It never copies local data. The previous reference-course seeder remains disabled.

`PREVIEW_MODE=true` displays a data-expiration notice and disables certificate uploads on the server. Billing, live charging, published prices and external AI are disabled. No private files are migrated to Render. Qualification and course content must be independently reviewed and published before being offered.

The free web service sleeps after inactivity and its filesystem is ephemeral. Free Postgres expires after 30 days and has no backups; account and practice data in this preview can be lost. This setup is not a production deployment. Before a real launch, configure durable storage, backups, a persistent database, access controls, reviewed legal documents, verified catalogue content and the outstanding items in `production-readiness.md` and `billing.md`.

Render supplies the internal `DATABASE_URL` to the web service through its Blueprint reference. No database credentials belong in the repository. Environment variables such as `APP_URL` and `FOUNDER_USER_ID` must be configured deliberately before enabling the corresponding features. Never enable live billing or paid AI services without founder approval.
