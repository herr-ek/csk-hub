# OIDC integrations

An Admin configures the Login Client and enables its claim groups. Website and Bookie clients
request `openid profile` and read the list-valued claims in UserInfo. The Hub computes a value
for each enabled group and omits the claim when the User qualifies for no values. The shared
[catalogue](../../../../../../packages/shared/src/core/auth/oauth/catalogue.ts) defines the claim
names and OAuth scopes.

Claim settings live under `metadata.csk` on the OAuth client. Use `client-claims.ts` to read and
write them. Writes merge the Hub settings into existing metadata to preserve Better Auth's keys.

## API Scopes

Client configuration is Admin-only. The catalogue currently has no `user:` or `api:` scopes.
Tests inject catalogue entries to exercise the grant rules. Application route verification of
these access tokens is still pending. When adding Delegated Access routes, use a shared
authorization helper that checks the required scope and derives the acting User exclusively from
the verified token's `sub`. Authorize caller-supplied resource identifiers independently.

See [the decision on Login Claims and API Scopes](../../../../../../docs/adr/0008-login-claims-and-api-scopes.md)
for the reasoning behind the separate settings and grant rules.
