# Agent office (`/admin/office`)

A visual office for the agent teams: one head agent (Vee, Chief of Staff), one quality checker (Tess) and a team of specialists per client. You give a goal; Vee splits it with a playbook, each specialist hands in a written packet, Tess checks it, and anything public or financial stops at your desk for a decision.

## What is real and what is not

- **Real:** the roster (skills, tools, limits, standing briefs), the routing, the approval gate, the scores (all derived from stored work, they start at zero), and the live inbox, which reads the same data as the Today page.
- **Rehearsal mode (no model key set):** a packet is the playbook for that step applied to your goal. It says so at the bottom. Nothing is written from scratch.
- **Drafting mode (`ANTHROPIC_API_KEY` set):** each packet is written by a language model using the agent's standing brief and the packets handed over by colleagues. The model has no tools and no data access; missing facts are marked `[NEEDED: ...]`. If the model fails or is slow (75 s), the step falls back to the playbook brief and says so.
- **Never:** agents do not publish, send, deploy, charge or pay. An approved packet is a work order ("Copy as work order") for a person or a build session.

## Tiers

| Tier | Meaning | What happens |
|---|---|---|
| Green | nothing public, nothing financial | done after the quality check |
| Amber | reaches customers or changes something live | waits for any signed-in team member |
| Red | money | waits for an admin |

## Files

- `lib/office/roster.ts`: offices and agents. Add a client by adding an `Office` and its `Agent`s.
- `lib/office/playbooks.ts`: goal → steps, the brief text, the chatter lines, the tier rules.
- `lib/office/engine.ts`: pure state machine (`plan`, `advance`, `decide`) and the scoring.
- `lib/office/service.ts`: what the portal can ask for; takes a store so tests use memory.
- `lib/office/store.ts`, `store-pg.ts`: memory and Postgres storage. Every change runs under a per-office lock.
- `lib/office/draft.ts`: the optional model call. `lib/office/signals.ts`: the live inbox.
- `app/api/admin/office/route.ts`, `app/admin/(portal)/office/*`: API and screen.
- `db/office.sql`: tables `scan.office_missions`, `scan.office_tasks`, `scan.office_events`.

## Settings

- `SCAN_DATABASE_URL` (already set): storage. Without it the office runs in memory and says so.
- `ANTHROPIC_API_KEY` (optional): switches to drafting mode. `OFFICE_MODEL` overrides the model id.

## Tests

- `npm run test:office`: 11 engine and service tests on the memory store.
- `ADMIN_SESSION_SECRET=... BASE=http://localhost:3000 node tests/office-smoke.mjs`: 29 end-to-end checks against a running server and a real Postgres. Localhost only by design: it signs its own session.

## Not built yet

- Agents do not carry out approved work orders themselves.
- The head agent plans from fixed playbooks; it does not invent new step lists.
- The quality check is a tier gate, not a content review.
- The live inbox is read when the page loads, not on every refresh.
