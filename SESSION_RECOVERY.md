# LulusAja CAT 3.0 — Session Recovery & Persistence Architecture

## Storage Layers
1. **IndexedDB (`lulusaja_cat3`)** — primary local persistence layer for session drafts, navigation index, flags, cleared IDs, and offline operation queue.
2. **`localStorage` Fallback** — transparent fallback when IndexedDB is unavailable or restricted.
3. **Server Sync (`/api/workspace/sessions/:id/*`)** — authoritative session state, monotonic `revision`, idempotent `opIds`, and server-enforced `deadlineAt`.

All local keys are strictly isolated by:
`${userScope}:${program}:${sessionId}`

Active exam snapshots stored locally strip any forbidden fields (`answerIndex`, `correctIndex`, `correctAnswerIndex`, `explanation`, `optionWeights`, `weights`, `firstEvaluations`).

## Concurrency & Idempotency
- **Monotonic `revision`:** Every answer, clear, flag, navigate, or batch sync increments `revision`. Clients sending an older `expectedRevision` receive `409 STALE_REVISION` along with the latest sanitized session snapshot to reconcile safely.
- **Idempotent `clientOpId`:** Each mutation generates a client operation ID recorded in `session.opIds` (capped to 200 recent entries). Retries and duplicate batch replays are skipped cleanly without double-applying.
- **Idempotent Finalization:** `finishSession` records attempts with `idempotencyKey: session_${session.id}` so double-clicks, refreshes, or deadline auto-finalizations always produce **exactly 1** history entry.

## Offline Retry Queue
When a network request fails or `navigator.onLine === false`:
- The operation is persisted locally and queued via `LulusAjaCatStorage.enqueueOp(...)`.
- The status pill honestly shows `Offline — tersimpan di perangkat` (or `Gagal menyimpan` with a `Coba Lagi` button on server errors).
- On reconnection or manual retry, queued ops are replayed atomically via `POST /api/workspace/sessions/:id/sync`.

## Multi-Tab Lock
- Implemented via `BroadcastChannel('la_cat3_lock')` paired with a `localStorage` heartbeat TTL.
- Prevents silent clobbering across duplicate tabs while surfacing a clear non-blocking warning notice when another tab holds the active session lock.

## Server-Authoritative Exam Deadline
- `deadlineAt` is computed exclusively on the server when an exam starts.
- Late calls to `/answer`, `/flag`, `/navigate`, or `/sync` past `deadlineAt` return `409 EXAM_EXPIRED` and trigger a single idempotent auto-finalization.
- Practice sessions can be closed early via `POST /api/workspace/sessions/:id/abandon` without deleting historical completed attempts; active exams cannot be abandoned (`400`).

## Immutable First Attempt (Practice Mode)
- Clicking `Periksa Jawaban` stores the first evaluated result inside `session.firstEvaluations[questionId]`.
- Retrying (`Coba Lagi`, `isRetry: true`) displays immediate feedback for learning without overwriting `firstEvaluations` or changing the final recorded session score.
