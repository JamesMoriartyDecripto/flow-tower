# Voice

Voice commands, the voice agent, learning from sessions, and where your personal data, keys and tokens live (the user folder, `FLOW_TOWER_HOME`). Read it to use or change voice; for keyboard controls see the [README](../README.md#controls), for hub config see [command-center.md](command-center.md#configuration-file).

Press **V** or the **MIC** button (top bar or library header) and say where to go. When you stop speaking (0.9 s of silence by default), the phrase is over and its command runs. The work starts earlier: after 0.3 s of silence the browser sends what it has recorded to the local server, which has it transcribed, so the text is usually ready when the pause ends. A caption under the top bar shows what it heard and what it did.

**Setup.** Voice needs an [OpenRouter](https://openrouter.ai) API key. Put `OPENROUTER_API_KEY=...` in `~/.config/flow-tower/.env`, your own folder outside every repo (see [where your data lives](#where-your-data-lives)), or export it in your shell, then restart Flow Tower. The `.env` file in the flow-tower folder (git-ignored) still works as a fallback. The environment wins, then the user folder, then the repo folder. The key stays on the local server and never reaches the page. The online demo has no server, so it has no voice. On a remote view of a hub (another machine over the tailnet) voice is off and the MIC is hidden: voice runs on the machine that serves the page, so open the tower in your own Flow Tower and use voice there.

**Language.** Settings → Voice → Spoken language: Auto (detected from each clip), Italiano or English. Picking yours helps short commands. Command words forgive a misheard letter, and "vista …" / "… view" means the map unless you say tower.

| Italian | English | Does |
|---|---|---|
| "apri dev squad" | "open dev squad" | Open a project |
| "livello 3", "il terzo livello", "ultimo livello" | "layer 3", "third layer", "last layer" | Focus a layer by number |
| "livello memoria" | "memory layer" | Focus a layer by name |
| "vai al nodo triage", "agente reviewer" | "node triage", "agent reviewer" | Select a node or an agent |
| "entra nella sottotorre di questo nodo", "entra" | "enter the sub-tower of this node", "enter" | Go into the sub-tower of the selected node |
| "entra nella sottotorre del nodo ebook", "entra nel nodo ebook" | "enter the sub-tower of ebook", "enter the ebook node" | Find the node and go into its sub-tower |
| "vista mappa", "vista torre" | "map view", "tower view" | Switch view |
| "panoramica" | "overview" | The whole tower |
| "panoramica guidata", "spiegami la torre" | "guided tour", "walk me through the tower" | A spoken tour of the tower, layer by layer ([below](#guided-tour)) |
| "indietro" | "back" | Go back, like Esc |
| "libreria" | "library" | Project library |
| "chiudi il file" | "close the file" | Closes only the viewer (the node stays selected) |
| "apri il suo file", "apri il file 2" | "open its file", "open the second file" | Open file N of the selected node (1 = first) |
| "il prossimo", "il precedente" | "next", "previous" | Move one step through what you are on: the viewer's files, the last list shown, or the layer's nodes |
| "file successivo", "file precedente" | "next file", "previous file" | Move one step through the open viewer's files only |
| "scorri giù", "scorri su", "vai in fondo", "vai all'inizio" | "scroll down", "scroll up", "go to the bottom", "go to the top" | Page the file open in the viewer, or jump to its top or bottom |
| "apri l'hub", "mostra le macchine", "chiudi l'hub" | "open the hub", "show the machines", "close the hub" | Open the Hub panel (Now or Machines), or close it |
| "mostra solo gli agenti", "mostra tutto" | "show only agents", "show everything" | Show only the named node types (Italian: agente, strumento, modello, decisione, umano, guardia, hook, ingresso, uscita, memoria, processo; English: agent, tool, model, decision, human, guard, hook, entry, output, memory, process), or every type again |
| "spegni il microfono" | "stop listening" | Microphone off |

A name alone works too ("triage"). Names come from what is on screen: projects, layers, nodes and agents. They match loosely, so a misheard word still finds its target. When a name fits several things, the caption numbers them: say "il primo" or "two" to pick. To enter a node with no sub-tower selects it, and the caption says it has none; "indietro" / "back" comes out again. "Chiudi" / "close" closes the panel. Listening stops by itself after 2 minutes without a command.

"apri il suo file" / "open its file", "il prossimo" / "next", "il precedente" / "previous", "file successivo" / "next file", the scroll, hub and "mostra solo …" / "show only …" phrases are whole fixed phrases: they are handled by the local parser even when the voice agent is on, so "chiudi il file" closes the viewer, "il prossimo" steps through files, lists or layer nodes, and "mostra solo gli agenti" filters without a model call.

**Commands in your own words (#518).** When the parser does not know a phrase ("portami dove si decide il merge", "chiudi il documento"), a small decision model picks the action and the layer or node, with a probability. At 0.7 or more the action runs, in about half a second. Speech it is at least 90% sure was not for the app is ignored, and the caption says so. A remark on its last answer ("so it cost about ten cents?") counts as said to the app (#544). Everything else goes to the voice agent. `FLOW_TOWER_DECISION_MODEL` and `FLOW_TOWER_DECISION_THRESHOLD` (0 to 1) change the model and how sure it must be; how it was chosen: [decision-model.md](../examples/voice-commands/options/decision-model.md).

**Ready when you stop (#553).** During the pause the app only asks: the transcript, then the decision model and the first step of the answer, together. Nothing moves on screen and nothing is said before the pause ends. If you go on talking, all of it is dropped and the whole phrase is used, so a pause in the middle of a phrase never runs half of it, and no command runs twice.

**Pauses and language.** **Settings → Voice → End-of-speech pause** sets how long a silence ends what you are saying: Quick (0.6 s), Normal (0.9 s) or Long (1.4 s, if you are cut off while you think). If short commands are written in another language, pick yours in **Spoken language**: on Auto the caption suggests it once when it sees another alphabet.

**Noise.** The microphone tells a voice from a fan by the shape of the sound, not only its loudness, after measuring the room in its first 0.7 s. If a laptop fan still starts clips by itself, set **Settings → Voice → Microphone sensitivity** to Low and speak a little louder; High suits quiet rooms and soft voices. A transcript that is only "Grazie." or "Thank you." is what the recognizer writes for noise, so it is ignored.

**Privacy.** Only clips with speech are sent (silence is dropped), only while the microphone is on. They go to OpenRouter (`openai/whisper-large-v3-turbo`) as 16 kHz WAV, routed only to providers with zero data retention (`provider.zdr`), Groq first and the others as fallback. A command the local parser knows sends no tower content. For the rest, the words and the names and short descriptions of the open tower's layers and nodes go to a decision model, then maybe to the voice agent (below), with the same zero-retention rule. `FLOW_TOWER_DECISION_MODEL=off` removes the decision model. `FLOW_TOWER_VOICE_MODEL` picks another model; `FLOW_TOWER_VOICE_ZDR=0` drops the zero-retention requirement.

**Cost.** OpenRouter bills speech-to-text per second of audio, and Groq, the provider asked first because it is the fastest, bills at least ten seconds per call: about $0.00011 for a command. A phrase with a pause inside is sent once more for each pause. A request that turns out not to be needed is cancelled, but may still be billed: a decision costs about $0.0003 and a step of the agent about $0.0001 (measured on 45 synthetic phrases, illustrative).

**Browsers.** Firefox, Chrome, Safari and Edge behave the same: recording uses `MediaRecorder`, not the browser's own speech recognition.

## Talking with the tower

Questions, and anything the commands above do not cover, go to a voice agent that answers out loud in the language you spoke, and shows what it talks about:

| You say | It answers and shows |
|---|---|
| "cosa c'è nel secondo livello?" | the layer's nodes, and focuses it |
| "a cosa è collegato il triage?" | its incoming and outgoing edges, and selects it |
| "fammi vedere i file di questo nodo" → "apri il primo" | its files and links, in the Files tab, then opens the first file in the viewer. Links are web pages: it names them, and a click opens them |
| "how many MCP servers are there?" | the count and names, highlighted on screen |
| "what does the fresh verifier do?" | its role, model and tools |

The agent reads the tower on screen through its tools (layers, nodes, connections, files, search) and acts with the same commands as the keyboard, so its answers come from the tower, not from guesses. It keeps the last few exchanges, so "this node" and "the first one" work. Five tools go with the commands in the table above:

- `scroll_file` — page the file open in the viewer, or jump to its top or bottom.
- `hub_panel` — open the Hub panel (Now or Machines), or close it.
- `filter_nodes` — show only the node types you name.
- `library_filter` — open the project library and filter it by words, tag or source (a connected device's name, or this hub).
- `compare_nodes` — two nodes side by side: the fields they share, and the tools only one has.
- `live_status` — what is happening now, from the last 10 minutes of live events: errors, running nodes, the busiest nodes (and, on a hub, the machines running or silent). It selects the node in trouble on the tower on screen. Metadata only: no event messages.

**Interrupting.** Start talking while it answers and it stops within about a quarter of a second, before your words are even transcribed. Then your words decide: "aspetta", "basta", "stop" or "wait" end the reply and nothing is answered; "ok", a cough or a noise let it go on from where it was; anything else, even "no", ends it and is handled as a new request. The browser's echo cancellation keeps its own voice out of the microphone; if the speakers still set it off three times in a minute, talking over it is turned off for that session and the caption says so: lower the volume or use headphones. **Esc** always stops a reply (the microphone stays on), **V** or **✕** stop it and turn the microphone off. With **Settings → Voice → Interrupt by voice** off, the microphone ignores what it hears while it answers and for 0.7 s after.

- **Models** (OpenRouter, zero data retention): `meta/muse-ember-1.1` for the answers, with minimal reasoning, and `google/gemini-3.8-flash-lite-tts` for the voice: one calm male voice (`Charon`) for every language. Change them with `FLOW_TOWER_AGENT_MODEL`, `FLOW_TOWER_AGENT_EFFORT` (none, minimal, low, medium, high), `FLOW_TOWER_TTS_MODEL` and `FLOW_TOWER_TTS_VOICE`.
- **Settings → Voice → Spoken replies**: off shows the answers in the caption only.
- **Faster first audio (#70).** If the agent has not started its answer 600 ms after you stop speaking, a short cached phrase ("One moment.", "Un attimo.") plays first; first audio drops from 1.9–2.9 s to about 0.6 s.
- **Cost and speed** (dev-squad, illustrative): an answer took about 2 s and $0.0003, its first sentence 0.6 s. Speaking a short sentence starts 1.5 s later and costs about $0.0007; the next sentences are prepared meanwhile. Plain commands never reach the agent.
- **Always an answer.** A turn has up to 6 steps, and the last one must answer. If the model still says nothing, the caption says so.
- **Privacy:** the transcript, what is on screen and the tool results go to the model; no audio is kept. Nothing is logged unless you turn on the journal below.

## Trace and Analysis

With a recorded job on screen (#529) the voice works on the job instead of the tower. The same three levels answer, the fastest first:

| Level | Say | What it does |
|---|---|---|
| Fixed phrases, at once | "apri la timeline", "vai all'analisi", "torna alla torre", "prossimo evento", "prossima fase", "prossimo problema", "riproduci", "pausa", "tutto il lavoro", "togli i filtri" and the same in English | Moves between the workspaces and along the time bar, as the keyboard does. "Apri la timeline" works from the tower and from the library too |
| The decision model, about half a second | "portami alla fase Fix 2", "show me just the security runs", "rimetti tutti i ruoli" | Picks a phase, a role or a move among those the job has |
| The voice agent, 2 to 5 seconds | "quale agente è costato di più?", "how many objections were fixed?", "cosa dovrei migliorare?", "spiegami questo evento", "leggimi il prompt del primo coder" | Answers from the records and opens what it talks about |

The agent has its own tools here (`src/app/voice/trace-tools.ts`, `trace-act-tools.ts`): the jobs, the open job, one phase, one event, a search, the figures, the view, and one text at a time. "This" is the call you opened, else the selected event, the phase, the job. Asked to explain an event, the assistant reads its prompt and its report too, then says what was asked, what happened in order, what went wrong and how it ended (#532). The figures come from the code that draws the cards of Analysis, never from the model. A tool of the tower is refused while a job is on screen, and the other way round.

**What leaves the machine.** Titles, names, figures and objections of the open job go to the voice model when you ask about them. A prompt, a report or the result of a tool goes only when you ask to hear or explain it: one at a time, cut at 8,000 characters, with known kinds of secrets removed. That rule is an instruction to the model, not a lock: turn the voice off for a job whose texts must never leave.

## Guided tour

Say **"panoramica guidata"** (or "spiegami la torre", "fammi il giro della torre", "visita guidata") or **"guided tour"** (or "walk me through the tower", "explain the tower") and the tower on screen is explained in general: an intro on what the whole system does, then one sentence per layer, from the top, with that layer on screen. The caption shows where you are ("Layer 3 of 14"). "Panoramica" alone still just shows the whole tower.

For every node of the tower say **"spiegami la torre nodo per nodo"** or "explain the tower node by node": each layer gets an intro, then one sentence per node while that node is selected, so the camera moves to it and its panel opens.

For one layer say **"spiegami questo livello nodo per nodo"**, "spiegami il livello tre" or "explain this layer": the same tour, on that layer only, with every node. Without a decision model the voice agent answers instead, and the screen follows the nodes it names.

| Say | Does |
|---|---|
| "avanti", "il prossimo" / "next" | The next layer |
| "indietro" / "previous" | The layer before |
| "dettagli", "nel dettaglio" / "details", "in detail" | This layer again, every node |
| "stop", "basta", "fine del giro" / "stop the tour" | Ends the tour; the node being explained stays selected, so "spiegami questo nodo" works next |

- **When to speak.** At any time: start talking and the tour stops to listen, one word is enough for the commands above. With **Interrupt by voice** off, speak in the short pause after each layer; if you are still speaking when it ends, the next layer waits for you. **Esc** stops the tour at any time.
- **What ends it.** Esc, mic off, another command ("livello 3", a question) or leaving the tower (another project, a sub-tower, the library).
- **Big layers** (node by node). Up to 10 nodes are named one by one; past 10, the main ones are named and the rest grouped in one sentence. "dettagli" retells the layer with every node.
- **Language.** The tour speaks the language of the phrase you used: Italian for "panoramica guidata", English for "guided tour".
- **Text.** The voice agent's model writes the sentences from the tower's own descriptions, never from guesses; each line is checked against the layer's real nodes. If the model fails twice on a layer, the tower's own text is read instead. The next layer is prepared while this one plays, and each layer is asked once per tour, so going back is instant. The general tour is written in one request for the whole tower.
- **Spoken replies off**: the tour runs in the caption, each sentence for its reading time (about 15 characters a second, at least 2 s).
- **Cost** (measured once on game-studio, illustrative): about $0.001 per layer, so about 1.5 cents for 14 layers.
- **Privacy:** each layer's titles and descriptions go to the model (zero data retention), as the agent's tool results do; no files are read.

## Learning from your sessions

Voice can learn from how you use it. It is off by default: turn it on in **Settings → Voice → Learn from my sessions**.

- **What is recorded.** Text only, never audio. One line per turn: what was heard, what happened, how it went, who handled it (parser, decision model or agent), the models, how sure the decision model was, times and cost.
- **Outcome marks.** The outcome is corrected from what you do next: "no, the other one" marks the last turn *corrected*, "back" right after marks it *undone*, stopping a reply (Esc, or by voice) marks it *interrupted*.
- **Review.** After 20 new turns, a review runs when the microphone turns off. It costs about a cent with the default model. One runs at a time, and a failed one waits for 20 more turns. **Review now** runs one at any time.
- **Suggestions.** The review proposes aliases for names the recognizer mishears ("triaje" → triage), rules for the agent, and reply style. They change nothing until you accept them in Settings. The caption shows how many are waiting. Accepted rules and style notes are capped at 20 and 2000 characters in all (remove one to accept another), and the agent treats them as preferences: they never override its instructions, the tool results or what is on screen.
- **Forget everything** deletes the journal and all it learned. Each accepted item can also be removed alone.
- **Privacy.** Reviews send journal text to OpenRouter with zero data retention: transcripts and replies, which can quote tower names and file text.

## Where your data lives

Your own things stay in your user folder, never in a repo: `~/.config/flow-tower` (or `FLOW_TOWER_HOME`).

| File | Holds |
|---|---|
| `.env` | `OPENROUTER_API_KEY` |
| `voice-journal.jsonl` | the voice journal (only when learning is on) |
| `voice-memory.json` | accepted aliases and notes, waiting suggestions |
| `config.json` | hub and sender settings: [command-center.md § Configuration file](command-center.md#configuration-file) |
| `tokens.json`, `history.db` | hub tokens (sha256 only) and event history: [hub-reference.md](hub-reference.md#security-model), [realtime.md § History](realtime.md#history) |

Flow Tower creates the folder, the journal and the memory readable by you only (a `FLOW_TOWER_HOME` folder you made yourself keeps its permissions), and rewrites the memory in one step (a crash never leaves half a file). No tower can read this folder or a secret file (key files, credentials, `.ssh`, `.git`…): `/api/file` never serves them, and a prompt `file:`, agent `from:` or nested tower pointing at one is refused by `validate` and the app ("is a secret file or in the user folder: not read"). Symlinks do not get around it: a tower file is checked by its real path before it is read, and folder scans skip links that leave the folder. If `FLOW_TOWER_HOME` points inside the flow-tower folder, the server warns at startup. The `.env` file in the flow-tower folder is only a git-ignored fallback for the key. Nothing personal is written in the repo.

## Troubleshooting

- **Spoken replies crackle on Linux (PipeWire) under load**: rising xruns in `pw-top` mean the graph runs too short a quantum. Workaround: `pw-metadata -n settings 0 clock.force-quantum 2048` (use 4096 after raising `clock.max-quantum`); reset with `pw-metadata -n settings 0 clock.force-quantum 0`.
