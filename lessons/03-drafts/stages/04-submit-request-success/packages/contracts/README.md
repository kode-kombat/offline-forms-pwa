# Cross-edition API contract

Status: design in progress; only GET /api/health is implemented. Do not advertise any stack combination as supported yet.

The common behaviour must cover server-backed sessions/CSRF, renewal/relogin, account identity, versioned reference lists, immutable owner-scoped operation IDs, bounded photo attachments, confirmed receipts, deterministic validation errors, retry hints and repeated-request safety. OpenAPI schemas alone are insufficient: common scenario tests must verify each advertised pairing. Existing Python endpoint names and payloads are reference evidence, not an automatically adopted final contract.
