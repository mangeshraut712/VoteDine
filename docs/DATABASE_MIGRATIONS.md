# Database migration deployment

Run these commands from `backend`, with `DATABASE_URL` set to the intended
PostgreSQL database. Back up an existing database before changing its schema.
Keep already-applied migration files unchanged; do not reset a deployed database.

## Fresh databases and normally migrated deployments

```sh
npx prisma migrate deploy
npx prisma migrate status
```

The forward migrations create `calendar_events` and `voice_settings`, including
their foreign keys and defaults. On a **disposable test database only**, run
`npx tsx scripts/smoke-calendar.ts` to create a synthetic account, room, and event
through the API and verify the event can be listed. The smoke test writes data.

## Tables created outside Prisma migrations

An older deployment may already have `calendar_events` or `voice_settings` from
manual setup or `prisma db push`. `migrate deploy` cannot create a table that
already exists. Do not drop the table or add `IF NOT EXISTS` to an applied
migration: neither establishes that the existing columns and constraints match.

Before deploying, inspect the current database and generate a **read-only** diff:

```sh
npx prisma migrate status
npx prisma migrate diff --from-url "$DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma --script > schema-diff.sql
```

Review `schema-diff.sql`; do not execute it as a deployment script. Compare the
existing table's columns, types, nullability, defaults, indexes, primary key and
foreign keys with the corresponding migration. A table may be baselined only
when its schema matches and its data and relationships are intact. Unrelated
pending table additions may still appear in the diff. If the table needs any
schema changes, stop and prepare a reviewed forward migration for that drift.

For a matching existing calendar table, record only its migration as applied:

```sh
npx prisma migrate resolve --applied 20261203090000_add_calendar_events
```

For a matching existing voice settings table, use its own migration instead:

```sh
npx prisma migrate resolve --applied 20261216070000_add_voice_settings
```

Use only the command for a table that actually exists and has been verified.
`migrate resolve` updates migration history; it does not create or repair a table.
The same procedure handles a failed `migrate deploy` whose only failure was that
verified matching table already existing. Preserve the failure logs first.

Then deploy the remaining migrations and check for schema drift:

```sh
npx prisma migrate deploy
npx prisma migrate status
npx prisma migrate diff --from-url "$DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma --exit-code
```

The final diff must exit zero. Exit two means schema differences remain; exit one
means the check failed. Verify existing records and application reads after
deployment. A matching schema alone does not verify data integrity or API access.
