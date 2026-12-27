# Pipeline Board · plugin details

A five-station build pipeline, from a one-line request to a shipped deliverable, all inside the DSH sidebar.

## What it solves

Build work scatters across chats and local files — which step is done, which gate is stuck, nobody knows without scrolling history. This panel pins every task to a station on the board; anyone who opens it can read the state at a glance.

## How to use

- Open the panel list in the DSH sidebar, click the pipeline icon.
- For the user: the brief view by default — file a request in one sentence, open a card to watch progress, copy feedback back in one click.
- For the assistant: switch to the workbench — new cards, drag cards station by station, tick checklists, collect questions for the user.

## Technical notes

- Pure client plugin: React rendering, dual slot registration (`sidebar.panellist` icon + `main` panel).
- Data lives in `localStorage`, with JSON export/import as the backup path.
- A JSON snapshot of the board is written to `~/.dsh/storages/pipeline-panel.json` (debounced 800 ms) so the assistant can read board state with its file tools.
- Evidence gate: a card cannot enter the final station until every acceptance item is ticked — enforced on both the drawer's push button and board drag-and-drop.
- Stations, checklists and card types are plain config at the top of `client.js` — no code changes needed to reshape the pipeline.
