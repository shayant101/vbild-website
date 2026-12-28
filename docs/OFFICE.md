# Agent office (`/admin/office`)

A visual office for the agent teams: one head agent (Vee, Chief of Staff), one quality checker (Tess) and a team of specialists per client. You give a goal; Vee splits it with a playbook, each specialist hands in a written packet, Tess checks it, and anything public or financial stops at your desk for a decision.

## What is real and what is not

- **Real:** the roster (skills, tools, limits, standing briefs), the routing, the approval gate, the scores (all derived from stored work, they start at zero), and the live inbox, which reads the same data as the Today page.
- **Rehearsal mode (no model key set):** a packet is the playbook for that step applied to your goal. It says so at the bottom. Nothing is written from scratch.
- **Drafting mode (`ANTHROPIC_API_KEY` set):** each packet is written by a language model using the agent's standing brief and the packets handed over by colleagues. The model has no tools and no data access; missing facts are marked `[NEEDED: ...]`. If the model fails or is slow (75 s), the step falls back to the playbook brief and says so.
- **Never:** agents do not publish, send, deploy, charge or pay. An approved packet is a work order ("Copy as work order") for a person or a build session.

## Who can open it

Owner only. The page, both APIs and the sidebar link require the `admin` role; other team members get a 403 or are sent to the portal home.

## Front desk (inbound customer messages)

Ivy, the front-desk agent, reads every inbound message, matches the sender to a client by phone or email, works out what is being asked, and hands it over:

- one-person asks go straight to that specialist;
- asks that need several people go to Vee, who runs the matching playbook;
- messages from senders Ivy does not know are **always held** until you link the sender to a client;
- with "auto-routing" off, everything is held for you to route.

Ivy never replies to a customer. Routed work follows the same tiers as any other mission, so a customer cannot get money moved or anything published by wording a message cleverly.

**Getting messages in**

1. Front desk settings → Lines → Create line. Copy the address shown (once). Only its hash is stored.
2. Point a text-message number's incoming-message webhook at that address (form fields `From`, `Body`, `MessageSid`), or have an email forwarder POST JSON `{ "from", "subject", "body", "id" }`.
3. Add the people who message you under "Known senders" for each client.

Limits: 4,000 characters per message, 120 messages per line per hour, duplicates (same provider message id) stored once. Turning a line off makes its address return 404.
"Log a message yourself" does the same thing by hand and is the quickest way to try it.

## On a phone

Under 760 px the office becomes an app: a bottom bar (Floor, Missions, You, Desk, More), a + button that opens the goal sheet, and bottom sheets for agents and packets. `public/office.webmanifest` makes it installable (Add to Home Screen / Install app); it opens full screen at `/admin/office`. There is no offline mode.

## Offices

Vbild HQ, Odyssey VR, Podi Dosa, BimmerPlug (online BMW-parts store) and Restaurant Launch (an example office for someone opening a restaurant, with its own `opening` playbook: numbers, entity, location, permits, menu, systems, hiring, opening plan).

## Database connections

The office polls, so it uses its own client (`lib/office/db.ts`): one connection, released two seconds after the last query, on the same session-mode pooler as the rest of the portal (15 sessions in all). Two things went wrong on Dec 27: sharing the portal's client exhausted the 15 sessions, and the first fix (the pooler's transaction mode, port 6543) made every office request hang, because queries with typed parameters stall there with this driver. Do not switch modes again without loading the signed-in page on the live site.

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
- `lib/office/frontdesk.ts`, `desk-store.ts`: the front desk. `app/api/office/inbound/[key]`: the public address a line posts to. `app/api/admin/office/desk`: the owner's front-desk API.
- `db/office.sql`: tables `scan.office_missions`, `office_tasks`, `office_events`, `office_contacts`, `office_inbox`, `office_keys`, `office_settings`.

## Settings

- `SCAN_DATABASE_URL` (already set): storage. Without it the office runs in memory and says so.
- `ANTHROPIC_API_KEY` (optional): switches to drafting mode. `OFFICE_MODEL` overrides the model id.

## Tests

- `npm run test:office`: 14 engine, service and front-desk tests on the memory store.
- `ADMIN_SESSION_SECRET=... BASE=http://localhost:3000 node tests/office-smoke.mjs`: 45 end-to-end checks against a running server and a real Postgres. Localhost only by design: it signs its own session.

## Not built yet

- Agents do not carry out approved work orders themselves.
- Ivy does not reply to customers, and no text-message number or mailbox is connected yet (that needs your provider account).
- No push notifications when a message arrives or a step needs you.
- The head agent plans from fixed playbooks; it does not invent new step lists.
- The quality check is a tier gate, not a content review.
- The live inbox is read when the page loads, not on every refresh.
