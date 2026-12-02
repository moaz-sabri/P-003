# Security policy

## Model
The app is static and local-first: no server code, no accounts, no network calls to third parties. Data stays in the user's browser.

Defences in place: strict CSP (no inline script/style, `connect-src 'self'`), DOM built with text nodes only (never `innerHTML` with data), import files are parsed as data (never evaluated), whitelisted and size-limited, CSV formula-injection guard on export, prototype-pollution-safe cleaning.

## Reporting a vulnerability
Please **do not open a public issue**. Report privately through the repository's "Security advisories" (GitHub: *Security → Report a vulnerability*) or contact the maintainers directly. Include steps to reproduce and the affected version. We aim to acknowledge within 7 days.

## Scope
Import parsing, XSS, CSP bypass, data loss/corruption, Service Worker cache poisoning. Out of scope: issues requiring a compromised device or browser.
