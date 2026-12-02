# Security Policy

## Reporting a vulnerability

Please report suspected vulnerabilities privately to the repository
owner via GitHub's private vulnerability reporting (Security tab →
"Report a vulnerability") rather than opening a public issue.

Include: affected endpoint/component, reproduction steps, and impact.
You should receive an acknowledgement within a few days. Please allow
a reasonable remediation window before public disclosure.

## Scope notes

- The platform is a single-process FastAPI + SQLite deployment;
  reports should be evaluated against that documented topology.
- Provider credentials must never appear in logs, database records,
  or API responses; credential-disclosure reports are treated as
  high priority.
- Demo data (`DEMO_DATA_ENABLED`) is development-only and rejected
  in production configuration.
