# Architecture: app, scene, HUD

Which browser file owns what: navigation and live state (zustand stores), the three.js scene batched per layer, and the HUD panels (Inspector, library, voice, hub). Overview: [architecture.md](architecture.md).

## App state

| File | Open it when |
|---|---|
| `src/app/store.ts` | Navigation state: stack, selection, focus, view, quality; applies a deep link on first load |
| `src/app/settings.ts` | Persisted preferences (themes, fonts, interface size, animations, visibility, default view) |
| `src/app/live.ts`, `liveHooks.ts` | Live store (copy-on-write, never mutate), polling, per-tower live state |
| `src/app/keynav.ts`, `spatial.ts` | Keyboard navigation of the scene (arrows, layers, camera nudges, sub-towers) |
| `src/app/layout.ts` | ELK layout of a layer (left to right) |
| `src/app/ops.ts` | Operational markers and inspector rows |
| `src/app/api.ts` | Fetching the workspace and refetching on server push |
| `src/app/sharing.ts` | Pure formatting for the satellite SAT chip and Sharing section (#91), unit-tested without a DOM; `shareOf`, `shareMode`, `shareStatus` and `darkProjects` (active local projects no share lists) for sharing from the interface (#266) |
| `src/app/hud/ShareControl.tsx` | The Share with hub menu on a local library card, on a satellite only (#266); stopping asks first |
| `src/app/hub.ts` | Pure model of the Hub panel (#92): Now rows per machine and session with tower › node and the last error, never event text (#192; machine / runtime / project / starter without a session, `AUTO` for CI), `workingCount`, the live `errorCount` and the feed `glyph`, the state thresholds (● under 2 min, ◐ under 15 min, ○ silent), the `HUB n/m` pill and the Machines dots. No React, no fetch, no DOM |
| `src/app/main.tsx` | Entry point: fonts, styles, prefs, the React root, and the dev-only `window.__flowTower` hook for E2E |
| `src/app/staticData.ts`, `demo.ts`, `embed.ts` | Static demo mode (Vite mode `demo`): data from `data/`, in-browser live simulator, DEMO chip; `?embed=1` turns the simulator off and `embed.ts` exposes `window.flowTowerEmbed` (`apply`, `open`) for a host app, `&chrome=0` hides the top bar and library (#444) |
| `src/app/theme.ts`, `themes.ts` | Node / edge styles and bloom colors; theme switching (shared colors mutated in place, scene remounted) |
| `src/app/graph.ts` | Neighbours, related nodes, search, breadcrumb paths, deep links (`?tower=&layer=&node=`) |
| `src/app/voice/commands.ts` | Voice command parser, Italian and English: matches the transcript against project, layer, node and agent names, tolerates misheard words, returns a numbered choice when ambiguous. Pure, tested in `tests/voice-commands.test.ts` |
| `src/app/voice/pick.ts`, `referents.ts`, `live-status.ts` | Pure helpers of the parser and the agent: the answer to a numbered choice, the list "the next one" walks, and what is happening now from the live events the page has |
| `src/app/voice/decide.ts` | The decision step (#518): asks `/api/voice/decide` what a phrase the parser left open means, maps a sure answer to a parser action (`toAction`), and gives an empty verdict on any failure, so the agent takes the turn. Actions and targets come from `src/core/voice-intents.ts`, shared with the server. Tested in `tests/voice-decide*.test.ts` |
| `src/app/voice/trace-commands.ts` | The fixed phrases of Trace and Analysis (#529), read before the tower's when a job is recorded |
| `src/app/voice/toolset.ts`, `trace-prompt.ts` | Which tools and instructions the agent gets, by the workspace on screen, at each step of a turn; a tool not on offer is refused |
| `src/app/voice/trace-tools.ts`, `trace-act-tools.ts`, `trace-report.ts` | The agent's tools on a recorded job: reading, moving and filtering, and the pure reports built from the functions behind the Analysis cards |
| `src/app/voice/actions.ts` | Running a parsed action (`execute()`): the fixed phrases (#145: scroll the viewer, the Hub panel, the node-type filter) and the older ones apply the same store calls as the keyboard and return the caption text. Its own module so the parser, the agent tools and the tests share one place, and the viewer scroll event (`SCROLL_EVENT`) lives with the action that dispatches it |
| `src/app/voice/mic.ts` | Microphone in every browser: an always-on `MediaRecorder` cut at end of speech (a silence set in Settings: 0.6, 0.9 or 1.4 s; 20 s max); in silence a second recorder overlaps the first for 0.5 s before it is dropped, so a word starting there keeps its first syllable; after 0.3 s of silence an early copy is handed over without stopping (#553) (`takes.ts`, pure, tested in `tests/voice-takes.test.ts`); every 40 ms the voice band of the spectrum against a per-bin noise floor calibrated in the first 0.7 s as the per-bin minimum with a ×1.5 margin, so speech then is not learned as noise (`noise.ts` `updateFloor`); each clip carries its recording time; the sensitivity is read live from Settings |
| `src/app/voice/noise.ts` | Speech or noise (#73): `isSpeech` (band power over its floor and an absolute minimum, whitened spectral flatness, per sensitivity low / normal / high) `updateFloor` (seed, calibration with a ×1.5 margin, then slow tracking) and `isHallucination` (Whisper's noise text: "Grazie.", "Thank you.", subtitle credits). Pure, tested in `tests/voice-noise.test.ts` |
| `src/app/voice/duplex.ts` | Who talks when (#72): two kinds of playback spans, *active* (a reply synthesizing or playing: the gate, the caption and Esc) and *audible* (a sentence coming out of the speakers: only clips over it go through `bargeIn`); `keepClip` drops clips recorded during a reply or 700 ms after unless Interrupt by voice is on; `isEcho` and `bargeIn` judged on the recording time. Pure, tested in `tests/voice-duplex.test.ts` |
| `src/app/voice/interrupt.ts` | Talking over a reply (#518): hold it at the first voice, resume or stop it when every clip is judged, and turn off for the session after three false alarms in a minute. Pure, tested in `tests/voice-interrupt.test.ts` |
| `src/app/voice/listen.ts` | Judges a transcribed clip (#518): noise and echo dropped, words over a reply stop it, replace it or let it go on; the rest goes to `voice.ts` |
| `src/app/voice/transcribe.ts`, `wav.ts`, `request.ts` | Uploads a clip to `/api/voice` as 16 kHz WAV and reads its text (Chrome's WebM has no duration, and Groq refuses it); the headers of every voice request |
| `src/app/voice/early.ts`, `ahead.ts` | What starts during the pause (#553): the early copy's transcript, then the decision and the agent's first step together (`askBoth`), kept with the text and the screen they were asked about, cancelled when the user goes on. Tested in `tests/voice-early.test.ts` and `tests/voice-ahead.test.ts` |
| `src/app/voice/route.ts` | Reading a phrase, with no effect: the parser's action (`parseNow`), where it goes (`routeOf`: pick, parser, agent) and the question to the decision model. Tested in `tests/voice-route.test.ts` |
| `src/app/voice/turn.ts` | A turn with the voice agent (#63): the prompt, the LLM loop through `/api/voice/chat` (max 6 steps, the last with an answer-now message; no words is an error), the history. `openTurn` asks the first step before the turn starts (#553) |
| `src/app/voice/voice.ts` | Voice store: start / stop, the half-duplex gate on each clip, upload to `/api/voice`, drops echoes and Whisper noise, barge-in (with Interrupt by voice, only for clips over audible playback: a command during the silent wait for synthesis is handled normally), a one-time hint when a clip lands in the 700 ms tail, `hush()` for Esc (mutes the agent turn still streaming, aborts its stream so no later tool call moves the view, captions "Stopped" and records it interrupted), numbered picks, stop after 2 minutes idle; while a guided tour runs, its commands go to the tour (mid-sentence too with Interrupt by voice), anything else ends it, as do Esc and mic off (#275); runs commands with the same store calls as the keyboard; applies accepted aliases, records each turn, reviews when due on stop |
| `src/app/voice/journal.ts` | Page side of the journal (#68), only when Settings > Voice > Learning is on: records turns, marks the last one corrected / undone / interrupted from what comes next (corrections normalized: NFC, leading quotes and punctuation dropped), loads the memory (malformed items dropped), applies aliases (whole words, never inside a name already written out), gives the agent its notes (capped like the server), asks for a review after 20 new turns, one at a time; the turns it covered come off the count even when it fails, so a failed review (maybe paid) waits for 20 more |
| `src/app/voice/agent.ts` | Voice agent (#63): what counts as a question for the agent (`wantsAgent`) and the player of spoken replies: they go through `<audio>` (`/api/voice/speak`, synthesized one or two sentences ahead, one 429 retry, a sentence skipped after 8 s; a reply the browser refuses to play (autoplay blocked) ends at once; active and audible spans for `duplex.ts`), `isSpeaking` (one state from the first sentence until the queue drains, for the caption, Esc and the gate), `stopSpeaking`, `say(sentence, onPlay)` and `drained()` for the guided tour (#275), `enqueueReady` (the cached ack, #70, through the same player), the echo filter; accepted notes framed as preferences that never override the instructions, tools or screen |
| `src/app/voice/ack.ts` | The short spoken acknowledgement (#70): cached phrases per language (rotated, one per turn), synthesized once when the mic starts, 60 s cooldown after a failed synthesis; played through `enqueueReady` 600 ms after the end of speech if the agent has said nothing. Language from the transcription, else Settings, else the browser. Tested in `tests/voice-agent.test.ts` |
| `src/app/voice/node-files.ts` | What a node references, for voice (#518): local files and links, and opening the Files tab. Tested in `tests/voice-node-files.test.ts` |
| `src/app/voice/follow.ts` | Selects the node or focuses the layer an agent sentence names, as it plays, when the turn read layers (#518). Tested in `tests/voice-follow.test.ts` |
| `src/app/voice/tools.ts` | The agent's tools, run in the page on the tower on screen: read (screen, layers, nodes, connections, files, search) and act (focus, select, open file, open project, navigate) |
| `src/app/voice/narrate.ts` | The guided tour's narration (#275): the layer brief (title, description, nodes in flow order, descriptions cut to 300 characters), one `POST /api/voice/chat` (with `max_tokens: 1200`) whose only tool, `narrate_layer`, carries the narration as its arguments, in the language of the start phrase; `checkNarration` keeps only the layer's node keys, once each, at most 10 per call, each field cut to 300 characters; one retry after 500 ms when it can help (not on 503 or another 4xx), then the tower's own text. Tested in `tests/voice-narrate*.test.ts` |
| `src/app/voice/narrate-tower.ts` | The general tour's narration (#518): one request for the whole tower, an intro and one sentence per layer, checked against the layers, with the tower's own text when the model fails. Tested in `tests/voice-narrate-tower.test.ts` |
| `src/app/voice/tour.ts` | The guided tour driver (#275), in general (one sentence per layer, #518) or node by node: layer by layer, focus, intro, one sentence per node with the node selected as it plays (one layer only, every node, when asked for a layer) (`say(…, onPlay)`, `drained()`) or timed captions, a 1.5 s pause between layers when the mic can hear, next / previous / details / stop, one narration per layer kept for the tour's life, ended by leaving the tower; `isTourCommand` is the one test of what steers it. Its effects come in through `TourDeps`, so it never imports voice.ts. Tested in `tests/voice-tour*.test.ts`, `e2e/voice-tour.spec.ts` |
| `src/app/voice/tour-overview.ts` | The general tour's speech (#518): one sentence per layer, in one flow when it can be interrupted, or with a pause after each |

## Scene (three.js via react-three-fiber)

Rendering is batched per layer: instanced meshes, `LineSegments2`, troika `BatchedText`. Never add per-node meshes or `<Text>`.

| File | Open it when |
|---|---|
| `scene/Tower.tsx` | Layer stack, camera framings, which layers render |
| `scene/hudFrame.ts` | Keeping the scene in the free area between HUD panels (`setViewOffset`), content-aware zoom |
| `scene/frameBudget.ts` | On-demand rendering, FPS caps, `keepAlive` |
| `scene/lens.ts` | Hover lens and map layout |
| `scene/Layer.tsx`, `LayerNodes.tsx`, `LayerEdges.tsx`, `TextBatch.tsx` | Drawing one layer: plates, nodes, markers, labels, edges |
| `scene/batch.ts` | Shared geometries, color dimming, polyline to `LineSegments2` helpers |
| `scene/BatchLine.tsx` | One batched `LineSegments2` for many segments (per-point colours, dashes) |
| `scene/shiftPan.ts` | Shift + drag / two-finger scroll pans the camera |
| `scene/Links.tsx`, `linkFocus.ts`, `Particles.tsx` | Cross-layer links and animated flow; with a layer focused (tower view) no cross-layer link is drawn; the node panel lists them (#348, #360) |
| `scene/LiveOverlay.tsx`, `chips.ts` | Live highlights and the DOM chips projected onto nodes |
| `scene/Environment.tsx`, `Effects.tsx` | Base rings, scanner, sparkles, bloom |

## Trace and Analysis (#525)

Two workspaces over the recorded jobs ([trace.md](trace.md)). `useTrace` (`src/app/trace/store.ts`) holds the open job and what is in view; the tower, the details, the bar and the cards all read the same selectors, so one range filters them all.

| File | Open it when |
|---|---|
| `src/app/trace/store.ts`, `selectors.ts` | The open job, range, hidden roles, selection, search, playhead; what they leave in view |
| `src/app/trace/scope.ts`, `openTimeline.ts`, `EmptyTrace.tsx` | Which jobs belong to the tower on screen, where a timeline file opens, and the panel of a tower without a job (#530) |
| `src/app/trace/view.ts`, `time.ts`, `stats.ts` | Pure: roles and marks of an event, the time axis with compressed pauses, busy time, cost, remarks and the summary |
| `src/app/trace/TimeTower.tsx`, `towerModel.ts`, `framing.ts`, `useTraceFrame.ts`, `TowerTip.tsx` | The 3D time tower: instanced meshes and batched text from a pure model, camera framing in the space the panels leave free, the hover label. The model does not know the playhead: a replay only rewrites instance colours (`colourAt`) |
| `src/app/trace/labels.ts` | The hover lines of an event and of a phase, shared by the time bar and the time tower; the app's one `Tooltip` shows them (#532) |
| `src/app/trace/ReplayFeed.tsx`, `feedModel.ts`, `feedLinesOf.ts`, `feedNow.ts`, `feedMoment.ts`, `feed.css` | The replay feed: its lines are built once from the events in view, then a binary search finds those up to the moment. `useMoment` updates it 8 times a second, so no component subscribes to the playhead (#532) |
| `src/app/trace/TimeBar.tsx`, `Lanes.tsx`, `LaneEvent.tsx`, `Ruler.tsx`, `BarControls.tsx`, `barModel.ts`, `barDrag.ts`, `laneHands.ts`, `replay.ts`, `clip.ts`, `useReplay.ts`, `Playhead.tsx`, `bar.css` | The time bar: phases and range grips, one lane per role, box selection and wheel zoom, replay. A gesture calls `moveRange`: `range` moves once per frame and the lanes slide by CSS over a wider drawn part; `settled`, which the panels read, follows 120 ms after it ends (#533). A replay moves through spans of the axis: `clipIds` in the store says which events play (`pinned`, else the open event, else the picked ones), `clip.ts` turns them into spans, `from` is the start chosen with the line (#531) |
| `src/app/trace/Details.tsx`, `EventDetails.tsx`, `RawEvent.tsx`, `RawText.tsx`, `texts.ts`, `words.ts` | The left panel, from the job down to a raw prompt; a text is asked for only when it is opened |
| `src/app/trace/Analysis.tsx`, `AnalysisData.tsx`, `NodeTable.tsx`, `AnalysisSelection.tsx`, `chartParts.tsx`, `charts.css`, `tables.css` | The page of Analysis: its order, the jump row, the line of the selection, the table of All the data. Widths are container queries on its panel, never media queries; `--read-scale` (`readScale.ts`) gives its text back what the interface scale takes in a small window (#534) |
| `src/app/trace/AnalysisBoard.tsx` | The answers and the charts, drawn by both the panel and the printed page |
| `src/app/trace/print/`, `AnalysisPdf.tsx` | The Analysis as a PDF (#574): `?analysis=1` is the printed page, `printModel.ts` what a view shows on it, `print.css` its light colours and one fixed width (so no chart is measured twice), `handover.ts` passes a job opened from a file to the print tab. The paper frame is `src/app/doc/page.css`, shared with the tower document; the download is `src/app/hud/usePdfDownload.ts`, shared with the PDF menu |
| `src/app/trace/board/` | The charts (#551), one file each. `Chart.tsx` measures the frame and has the marks and labels all of them use; `FlowChart.tsx` and `flowModel.ts` draw the flows on `d3-sankey`; `TimeChart.tsx` places `TimeLanes.tsx` and `TimeMoney.tsx` with the measures of `timeLayout.ts`. `headline.ts`, `improve.ts`, `tileModel.ts`, `timeModel.ts` and `tries.ts` are pure: the words and figures |
| `src/app/trace/{judge,causes,normal,nodeRows}.ts` | The rules behind the answers: the verdict, the findings, the comparison with earlier jobs, one row per node |
| `src/app/trace/{chartRows,costRows,workRows,runTime,modelCalls,trend,dataRows}.ts` | The rows behind the charts and the table |
| `src/app/trace/Share.tsx`, `opened.ts`, `share.css` | Save a job as a `.tower` file, open one from the dialog, Settings or a drop. Its texts stay with that job |
| `src/app/trace/TraceSpace.tsx`, `frames.ts`, `FrameEdge.tsx`, `Spaces.tsx`, `keys.ts`, `trace.css` | The workspace tabs, the frames (sizes as shares of the window, kept in `localStorage`), their keys, and the one-frame layout of small windows |

## HUD (React DOM)

| File | Open it when |
|---|---|
| `hud/PhoneTabs.tsx`, `hud/phone.css` | Phone layout (`max-width: 600px`, #436): a Layers / Info / Legend tab bar; one panel at a time as a full-width bottom sheet (`data-sheet` on `.hud`), closed by picking a layer or a node; the Inspector, live feed, Hub and Issues take the sheet's place. Wider windows never see these rules. `scene/hudFrame.ts` ignores hidden (0×0) panels and lets a full-width sheet limit the scene from below |
| `hud/Chrome.tsx` | Top bar (the part that scrolls sideways, then a fixed group at the right: validation chips `YAML n ERR/WARN`, the live `LIVE n ERR` chip (#192), MIC, LIVE, settings; #547), Layers panel (with sub-towers list) and legend, which share one column so Layers grows down to the legend, bottom controls |
| `src/app/hud/headerScroll.ts` | The header's sideways scroll: wheel, fade on the side that hides something, the current tower's name kept in view (#535) |
| `hud/Inspector.tsx`, `Connections.tsx`, `OpsInfo.tsx` | Node panel: overview, connections, operations / data / evals, prompt, tools, files |
| `hud/NodeList.tsx` | Right panel while a layer is focused and no node is selected: the nodes of that layer in flow order |
| `hud/TowerInfo.tsx` | Right panel at Tower overview (#295): the tower's card, with the facts of its library card from `projectStats` (`library.ts`) and the live usage computed the same way. Reduced to its title bar with the `towerInfo` preference; `scene/hudFrame.ts` frames the scene beside it only while it is open, and the live feed sits beside it like beside the node list |
| `hud/Library.tsx` | Project gallery |
| `src/app/libraryHint.ts` | The library footer's "add towers" hint for a plain serve, a library serve or a hub (#193) |
| `hud/LiveFeed.tsx`, `LiveChips.tsx` | Live feed and chips |
| `hud/Settings.tsx`, `Shortcuts.tsx` | Settings page, keyboard overlay |
| `hud/Updates.tsx` | Settings › Updates (#141): the installed version and the last check from `/api/version`, `Check for updates` (the forced check, throttled) and the copyable local update command; the top-bar `↑ vX.Y.Z` chip re-reads on a forced check through `VERSION_EVENT` |
| `hud/Sharing.tsx` | The SAT chip (polls `/api/sharing`) and Settings › Sharing: pause and the "does it reach the hub?" test |
| `hud/Hub.tsx` | The Hub panel (#92): `H` opens it in the Inspector's place, tabs Now, Machines, Alerts and Admin (`[ ]`, ← →), the top-bar `HUB n/m` chip (polls `/api/hub/me`) and its `READ-ONLY` pill for a remote viewer, the library's `● n working` chip |
| `hud/HubAlerts.tsx`, `hubAlertsModel.ts` | The Alerts tab and the `⚠ n` pill (#94); the pill's poll also raises browser notifications for new alerts when the viewer opted in (#191: `newAlerts`, the opt-in in localStorage): level chips, rule labels, Ack / Snooze 1h / 1d and `A` from loopback only; the library header has the same pill, which closes the library and opens the tab |
| `hud/HubAdmin.tsx`, `hubAdminApi.ts`, `hubAdminModel.ts`, `HubAdminNotify.tsx` | The Admin tab (#93), only when not read-only: senders (token box shown once, revoke by typing the id), viewers, budgets, alert switches, retention and delete-before with a preview, the audit log; Notifications (#191): the webhook (url masked), a test alert, the errors threshold |
| `hud/dialog.ts` | Modal focus for HUD dialogs: move focus in, trap Tab, restore on close |
| `hud/FileViewer.tsx` | File popup with syntax highlighting (shiki), focus restored on close |
| `hud/DbView.tsx` | SQLite databases and `.sql` schemas as tables (#264): a table list, the first rows of the selected table (sqlite) or its columns (sql); the viewer's Tables/Schema switch shows the source instead |
| `hud/MarkdownView.tsx` | Formatted Markdown: no raw HTML, links to the node's files, math in `$$…$$` (KaTeX) |
| `hud/Voice.tsx` | MIC button (top bar, library header) and the voice caption under the top bar (with the pending-suggestions chip); hidden in the static demo |
| `hud/VoiceLearning.tsx` | Settings > Voice > Learning: journal toggle, 7-day stats, suggestions to accept or reject, learned items, Review now, Forget everything |
| `hud/focusNav.ts`, `Tooltip.tsx` | Keyboard focus inside panels, HUD tooltips |
| `src/app/App.tsx` | Global keyboard handler, panel composition |
| `src/app/styles.css` | All HUD styles (CSS variables per theme; `--ui-scale` zooms the HUD) |

