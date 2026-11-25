# Security Policy

## Reporting

Do not open a public issue for a vulnerability that could expose users, credentials, or server availability.

Use the repository's private security advisory flow:

https://github.com/Liuzexuanlzx/virtual-pet/security/advisories/new

Include:

- affected revision;
- reproduction steps;
- expected and observed behavior;
- impact and required preconditions;
- a minimal proof of concept when safe.

## Scope

Current security-sensitive areas include:

- WebSocket message validation and rate limiting;
- interaction authorization;
- chat length and rate controls;
- server memory use under slow clients;
- dependency and asset supply-chain integrity.

The project is a course vertical slice and does not yet provide accounts, persistent identity, moderation, or authoritative movement.
