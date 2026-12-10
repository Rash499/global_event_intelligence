

## Follow-up delivery semantics

Rule-generated alerts are routed to channels owned by every user whose rule matched the event (plus a shared `user_id = NULL` channel); duplicate channel delivery is avoided by selecting each channel once. System convergence alerts have no rule owner and are delivered to every enabled channel. This is single-operator deployment behavior: an operator enabling a channel should understand that system alerts are shared.

For non-critical alerts received during quiet hours, a delivery row is recorded as `deferred` and retried by the in-process scheduler after the next retry interval; critical alerts bypass quiet hours. Current deferred retries are delivered individually rather than grouped. Low-severity daily digests are grouped separately. Equal quiet-hours boundaries mean all-day quiet time.
