# Invitation product line

The user explicitly authorized these additional branches on 12 December 2026:

- `invitation-dev`: Invitation development and CI checks; never deploy this branch to production.
- `invitation`: Invitation production, promoted only after checks pass.

Keep this application's React/Vite dependencies and lockfile independent of the existing Customer and Partner packages. Deploy only `apps/invitation` from this product line. Preserve other worktrees and their uncommitted changes. Required shared reverse-proxy changes belong on the core production line as a separate reviewed change.

Invitation data uses the existing Atlas database with `invitation_` collection names. Do not run SQL migrations, reset the database, drop existing collections, seed preview accounts or overwrite Customer/Partner users. Run automated acceptance tests only on their isolated local MongoDB replica set. Keep credentials in ignored local files or private server configuration.

Proposal Studio and Event Ticketing remain unreleased. Invitation publishing, free RSVP and guest hospitality are separate from paid ticket orders and ticket scanning. Do not enable deferred ticket routes as part of this deployment.
