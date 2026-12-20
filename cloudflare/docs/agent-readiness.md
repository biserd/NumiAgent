# Public agent access

The Worker serves the same published Vue content in English, Spanish and Brazilian Portuguese. Explicitly prefer text/markdown in Accept to receive a Markdown representation. Requests with wildcards alone, a zero weight for Markdown or equal HTML preference keep HTML. The two representations vary on Accept. The internal HTML cache is bypassed for readers. No extra model or paid search requests are needed.

Only the main public article is converted. App, administrator, email-management, API, OAuth and MCP responses never pass through the reader. A browser with WebMCP can use find_numiagent_guides on public pages to search the bundled, localized editorial guides. It does not search private items or call an external service.

## Discovery

- /.well-known/ard.json describes the authenticated MCP service and sample questions.
- GET /.well-known/search?q=roman+coins retrieves up to five editorial guide summaries. Pass lang=es or lang=pt-BR to search translations. Simple word matching awards three points per distinct title match or two per description match. Scores rank text relevance only. This read-only endpoint shares the browser search logic and does not provision a paid Cloudflare AI Search instance. It excludes dynamic editions and private data. Only use public keywords because request URLs can appear in infrastructure logs.

- /robots.txt signals search=yes, ai-input=yes and ai-train=no. This expresses a preference. Actual privacy relies on server authorization. Staging still disallows crawlers.
- /llms.txt links to guides, the sitemap and developer resources. HTTP Link fields advertise discovery on public pages.
- /.well-known/api-catalog provides a JSON linkset for REST and MCP. /auth.md describes actual OAuth client registration, S256, human consent and separate REST credentials. No autonomous collector registration is supported.
- /.well-known/oauth-protected-resource redirects to the canonical metadata at /.well-known/oauth-protected-resource/mcp. The resource remains /mcp. Never substitute the public root as an audience.
- /.well-known/mcp/server-card.json describes authenticated Streamable HTTP. Authoritative tool schemas come from tools/list after authorization.
- /.well-known/agent-skills/index.json publishes two text-only skills with SHA-256 digests computed from the served Markdown.
- No A2A agent, custom autonomous payments, DNS advertisement or outbound bot signing is declared. Revisit those checks only when a corresponding service exists.

## Verification and release

From cloudflare with Node 24, run npm ci, npm run check, npm run build, npm test, npm run test:integration and npm run test:e2e with Playwright Chromium installed. The integration suite exercises the public probes and publication withdrawal. The browser test supplies a stub model context to verify registration and execution regardless of browser support.

Deploy the tested commit with the existing NumiAgent Worker configuration, preserving bindings and secrets. No schema, plan or billing changes are required. Run node scripts/check-agent-readiness.mjs https://numiagent.com after release. Check the dashboard separately because third-party scanners may cache prior results or require a direct 200 on the root OAuth path. Roll back to the preceding Worker version if privacy, HTML delivery or authentication regress.

References include [Cloudflare diagnostics](https://developers.cloudflare.com/agent-readiness/features/diagnostics/), [API catalogs](https://www.rfc-editor.org/rfc/rfc9727.html), [protected resources](https://www.rfc-editor.org/rfc/rfc9728.html), [skills discovery](https://github.com/cloudflare/agent-skills-discovery-rfc) and [WebMCP](https://developer.chrome.com/docs/ai/webmcp/imperative-api).
