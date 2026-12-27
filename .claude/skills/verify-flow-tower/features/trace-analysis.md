# Trace and Analysis

Two workspaces beside the classic tower, for the recorded jobs of this machine: what a job did over time, and where its time and cost went. User documentation: [docs/trace.md](../../../../docs/trace.md).

## Sub-features

- `trace-tabs` shows Tower, Trace and Analysis once a job is recorded.
- `trace-event` opens an event from the bar or the tower, down to its raw prompt.
- `trace-range` narrows the job in view; details and analysis follow.
- `trace-file` saves a job as a `.tower` file and opens it again.
- `trace-frames` resizes, shrinks and restores the two frames.

## How to get to it (user POV)

- Set `"tracing": true` in the user folder's `config.json` and run the dev squad once, or open a `.tower` file from Settings.
- Click `Trace` or `Analysis` in the top bar, or press Shift+2, Shift+3.

## Driving it with Playwright

Preconditions:

- The instance has records. `e2e/trace-data.ts` answers the three `/api/traces` routes with an invented job; no real records are needed.

- **Before.** With an empty job list, `nav[aria-label=Workspaces]` does not exist. Take a picture.
- **Open.** With one job, click `Trace`. `main.trace` holds the details, the canvas shows the time tower, `.trace-time` the bar.
- **Event.** Click an event of the bar. The details show its cost; open the first entry under `Raw` and read the prompt.
- **Range.** Focus `End of the visible range` and press the left arrow. The `N of M events` count in Analysis goes down.
- **File.** `Share`, `Save without prompts`, then open the downloaded file: the details say `From …, saved …`, and Raw has no prompt.
- **Frames.** Press `z` twice, drag the separator `Width of the details`, reload: the width stays.
- **Small window.** At 390 by 844 nothing in `main.trace` is wider than the window.
- **Proof.** Pictures of Trace, one event, Analysis and the small window, the counts read from the page, and the size of the saved file.

## Gotchas

- Never drive the developer's own records: they hold private prompts. Keep pictures of them out of the repository and of pull requests.
- `/api/traces` answers 403 to a remote or cross-site request; a check through a proxy is refused by design.
- After a change in `src/server/` or `src/core/` restart the instance by hand.
