# Invitation release

Production URL: `https://starvnt.com/invite/`. The application and API run in a separate container on the existing EC2. Existing TLS is reused; no new domain or nameserver change is needed.

## Branches

The user authorized `invitation-dev` and `invitation` on 12 December 2026. Both run the isolated MongoDB, TypeScript, frontend build and container checks. Only `invitation` can assume the dedicated AWS OIDC deployment role and invoke `StarvntDeployInvitation`. Development pushes do not deploy production.

The application lives under `apps/invitation` with its own package and lockfile. The existing Customer and Partner package files are not replaced. Shared `/invite` Caddy routing must also be preserved on `main` so a later Partner deployment does not remove it.

## Database

Use the existing Atlas `MONGO_URI_EXTERNAL` value as this app's private `DATABASE_URL`. Every Prisma model has an explicit `invitation_` collection mapping. Customer/Partner collections and identities are not rewritten. Application accounts currently retain the imported invitation application's own sign-in flow; sharing a database does not automatically link existing Customer accounts.

Run `npm run db:prepare` instead of `prisma db push`. Preparation creates only invitation indexes, with partial unique indexes for optional fields, and seeds platform metadata without fake users/events. MongoDB transactions require an Atlas cluster or a replica set. Startup validates this requirement. SQL's null/absent semantics are preserved for existing app queries, and transaction write conflicts are retried with bounded backoff. All RSVP capacity transactions touch their event to serialize cross-locale concurrent reservations.

Automated tests use ephemeral local replica-set databases. They do not use the production Atlas URI. The production database must never be reset or used as the acceptance-test database.

## Runtime and release

Private server environment: `/opt/starvnt/invitation/server.env`, root-owned, mode 0600. It contains the database connection and a persistent application-specific JWT secret. Never put these values in Git, the image, frontend environment, user-data or build arguments. Public super-admin claiming is disabled in production. No preview account is promoted.

The initial release uses a named Docker volume for access-controlled uploads. It survives container replacement. Cloudinary and S3 adapters in the supplied source were placeholders; do not advertise them as working or enable them merely by adding keys. Local uploads mean this invitation service is not yet ready for multi-instance Auto Scaling; move uploads to a working shared adapter before adding invitation replicas.

The invitation deployment script builds an immutable commit image before replacing the app, retains the previous image, checks Atlas-backed health, validates/reloads Caddy and verifies the public revision and existing API. It rolls back routing and the previous app image on release failure. Core services are not rebuilt by this script. Container memory/CPU limits and log rotation protect the shared host; they do not constitute a proven user-capacity guarantee.

Optional Google, email, AI, payment and messaging providers remain unavailable until their working integrations are separately configured and tested. Ticket sales and ticket-style check-in are blocked for Phase 1. Ordinary invitation RSVP and hospitality remain separate.

## Local checks

```text
npm ci --ignore-scripts
npx prisma validate
npx prisma generate
npm run lint
npm test
npm run build
```

For a mount-compatible build set `BASE_PATH=/invite` before building. Start with `NODE_ENV=production`, the same `BASE_PATH`, a private Atlas URI, a persistent JWT secret and an appropriate local `APP_URL`. Verify `/invite/healthz`, `/invite/templates`, creation authentication, published invitations, RSVP, media access and direct-route refresh in a browser.

These tests verify functional behavior and database integrity. They do not establish capacity for 1,000 simultaneous users or complete the separate staged ASG rollout.

Production promotion uses a new push to the existing invitation branch after development checks pass. Creating the branch at an already checked commit may not start a path-filtered workflow; verify a production deployment run exists before declaring a release live.
