# Errors

## [ERR-20260726-001] codex_app__read_thread

**Logged**: 2026-07-26T00:00:00+08:00
**Priority**: low
**Status**: resolved
**Area**: config

### Summary
The first thread-read request exceeded two documented runtime limits.

### Error
```
read_thread received invalid arguments: turnLimit: Too big: expected number to be <=10; maxOutputCharsPerItem: Too big: expected number to be <=20000.
```

### Context
- Operation: read a linked Codex task before implementing its design.
- Invalid inputs: `turnLimit: 20`, `maxOutputCharsPerItem: 30000`.

### Suggested Fix
Use `turnLimit <= 10` and `maxOutputCharsPerItem <= 20000`, then paginate older turns with the returned cursor if needed.

### Metadata
- Reproducible: yes
- Related Files: none

### Resolution
- **Resolved**: 2026-07-26T00:00:00+08:00
- **Notes**: Retrying with the accepted upper bounds.

---

## [ERR-20260726-005] agent-reach-exa

**Logged**: 2026-07-26T00:00:00+08:00
**Priority**: low
**Status**: resolved
**Area**: config

### Summary
Agent Reach's documented zero-config Exa backend was not registered in the current mcporter environment.

### Error
```
[mcporter] Unknown MCP server 'exa'.
```

### Context
- Four focused Exa web searches were attempted for scanner-app pricing, mini-program monetization, App Store commission rules, and Chinese privacy law.
- Every call failed before executing a search.

### Suggested Fix
Run `agent-reach doctor --json` to confirm available channels and use the built-in web search fallback for authoritative sources.

### Metadata
- Reproducible: yes
- Related Files: none

### Resolution
- **Resolved**: 2026-07-26T00:00:00+08:00
- **Notes**: Continued with authoritative-source web search instead of retrying an unavailable MCP server.

---

## [ERR-20260726-004] npm-audit

**Logged**: 2026-07-26T00:00:00+08:00
**Priority**: high
**Status**: resolved
**Area**: config

### Summary
The starter's pinned Next.js 16.2.6 dependency has known high-severity advisories in its production dependency tree.

### Error
```
3 high severity vulnerabilities (next, postcss, sharp)
fix available by upgrading Next.js to 16.2.12
```

### Context
- Operation: `npm audit --omit=dev --audit-level=high`
- The project has no Server Actions, image optimization, middleware, or rewrites, but shipping a patched framework version is still preferable.

### Suggested Fix
Upgrade Next.js from 16.2.6 to the patched 16.2.12 release, rerun the full test suite, then rerun the production-only audit.

### Metadata
- Reproducible: yes
- Related Files: package.json, package-lock.json

### Resolution
- **Resolved**: 2026-07-26T00:00:00+08:00
- **Notes**: Upgraded Next.js to 16.2.12 and overrode its vulnerable PostCSS and Sharp transitives with 8.5.23 and 0.35.3. Full tests pass and the production-only audit reports zero vulnerabilities.

---

## [ERR-20260726-003] layout-core-test

**Logged**: 2026-07-26T00:00:00+08:00
**Priority**: low
**Status**: resolved
**Area**: tests

### Summary
The first centre-alignment test encoded the wrong midpoint equation while the implementation was correct.

### Error
```
AssertionError: expected 2472.873831775701 to be within 0.001 of 2401.873831775701
```

### Context
- The test correctly checked horizontal centring and the exact image gap.
- Its vertical assertion compared the back-image centre against an unrelated offset instead of checking the combined content bounding box midpoint.

### Suggested Fix
Assert that `(frontTop + backBottom) / 2` equals the page vertical centre.

### Metadata
- Reproducible: yes
- Related Files: packages/layout-core/test/layout.test.ts

### Resolution
- **Resolved**: 2026-07-26T00:00:00+08:00
- **Notes**: Replaced the incorrect assertion with the combined-group midpoint formula.

---

## [ERR-20260726-002] sites-init

**Logged**: 2026-07-26T00:00:00+08:00
**Priority**: low
**Status**: resolved
**Area**: config

### Summary
The Sites initializer rejected an otherwise new workspace because `.learnings/` made it non-empty.

### Error
```
Target is not empty: /Users/dengshaolong/Documents/projects/IDMerger
```

### Context
- The initializer requires an entirely empty target directory.
- `.learnings/ERRORS.md` had just been created by the self-improvement workflow.

### Suggested Fix
Temporarily move the learning log outside the workspace, initialize the empty directory, then restore the log without overwriting scaffolded files.

### Metadata
- Reproducible: yes
- Related Files: .learnings/ERRORS.md

### Resolution
- **Resolved**: 2026-07-26T00:00:00+08:00
- **Notes**: Retrying only after making the workspace empty and preserving the log externally.

---
## [ERR-20260726-006] web-open-weixin-developer-docs

**Logged**: 2026-07-26T00:00:00+08:00
**Priority**: low
**Status**: resolved
**Area**: docs

### Summary
Direct reads of several official WeChat Mini Program developer documentation URLs failed in the web reader.

### Error
```
Internal Error: URL ... cannot be opened (non-retryable error)
```

### Context
- Attempted to open official privacy authorization, virtual payment, and service-category documentation under `developers.weixin.qq.com`.
- All direct opens failed before returning page content.

### Suggested Fix
Use indexed, accessible official WeChat Pay documentation for verified payment claims and mark unverified category or virtual-service constraints for confirmation in the Mini Program admin console.

### Metadata
- Reproducible: unknown
- Related Files: none

### Resolution
- **Resolved**: 2026-07-26T00:00:00+08:00
- **Notes**: Continued using accessible official WeChat Pay sources and avoided asserting unreadable platform rules.

---
## [ERR-20260726-007] temporary-deployment-cleanup

**Logged**: 2026-07-26T00:00:00+08:00
**Priority**: low
**Status**: resolved
**Area**: infra

### Summary
Direct recursive deletion of the temporary Sites deployment archive was rejected by the command safety policy.

### Error
```
Rejected: rm -f style commands are not permitted. Use a safer approach
```

### Context
- The target was the explicit temporary directory `/tmp/hezhen-sites.cdkQbc` created for the deployment archive.
- Deployment had already succeeded; only temporary-file cleanup was affected.

### Suggested Fix
Move generated temporary deployment directories to the user's Trash instead of using recursive deletion.

### Metadata
- Reproducible: yes
- Related Files: none

### Resolution
- **Resolved**: 2026-07-26T00:00:00+08:00
- **Notes**: Moved the temporary directory to `/Users/dengshaolong/.Trash/hezhen-sites.cdkQbc`.

---

## [ERR-20260726-008] workers-short-name-first-request

**Logged**: 2026-07-26T22:22:00+08:00
**Priority**: medium
**Status**: resolved
**Area**: infra

### Summary
The first browser-style GET verification returned HTTP 404 immediately after deploying the short `hz` Worker name.

### Error
```
HTTP/2 404
content-type: text/plain; charset=UTF-8
```

### Context
- Wrangler reported a successful upload and trigger deployment for `https://hz.born79230.workers.dev`.
- The same build had returned HTTP 200 under the longer Worker name.
- The failure may be edge propagation or a short-name routing conflict and needs deployment-state verification before retrying.

### Suggested Fix
Confirm the `hz` deployment exists, retry a real GET after propagation, and use the shortest readable non-conflicting Worker name if the two-letter name remains unavailable.

### Metadata
- Reproducible: unknown
- Related Files: dist/server/wrangler.json

### Resolution
- **Resolved**: 2026-07-26T22:22:32+08:00
- **Notes**: A retry about one minute after deployment returned HTTP 200, confirming a transient `workers.dev` edge-propagation delay rather than a naming conflict.

---
