#!/usr/bin/env bash
# steps.sh <issue> <dir> <write-dirs> <title>: run the coder on each step file in order; the coder is models.coder of the
# repo's tools/squad/squad.json (CODER_MODEL overrides it); <write-dirs> is a comma-separated list, same as run.mjs --write,
# e.g. src,tests, and when empty it is the config's "write" list;
# after each, the project's check (config.mjs check, commands.check in squad.json) must pass, then one commit per step. Stops at the first red step.
# Finished steps are skipped, and only the step's own files are committed: local edits from before the run are never staged (#353).
# REPO (default: this checkout) is where the steps run; NODE (default: node) is the Node binary for every node call,
# since the Linux test server's system Node is 20 and Node 22 can live elsewhere; SQUAD_TRAILERS adds extra commit trailer lines.
# SQUAD_ADOPT=<paths> (comma-separated) adopts a red step's leftover local edits so a continuation step may commit them (#416).
set -u
# bash reads this file while it runs, so a step that edits steps.sh would corrupt the run: run from a private copy (#353).
if [ -z "${SQUAD_STEPS_COPY:-}" ]; then
  # No .sh suffix: macOS mktemp only randomizes a template that ends in X, and bash runs the copy by path anyway.
  copy=$(mktemp "${TMPDIR:-/tmp}/squad-steps-XXXXXX") || exit 1
  cp "${BASH_SOURCE[0]}" "$copy" || exit 1
  SQUAD_STEPS_COPY=1 SQUAD_STEPS_HOME=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd) bash "$copy" "$@"; rc=$?
  rm -f -- "$copy"; exit "$rc"
fi
R=${REPO:-$(git rev-parse --show-toplevel)}
NODE=${NODE:-node}
# The copy cannot find its helpers next to itself, so the original folder is passed in as SQUAD_STEPS_HOME.
H=${SQUAD_STEPS_HOME:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}
issue=$1; dir=$2; write=$3; title=$4
# Both paths are made absolute here: the commit block runs inside cd "$R", where a relative REPO or task folder no longer resolves.
R=$(cd "$R" && pwd) || { echo "RED: REPO not found: $R"; exit 1; }
dir=$(cd "$dir" && pwd) || { echo "RED: task folder not found: $dir"; exit 1; }
# A red run keeps its folder for the lead, and nothing removes it after that. Folders a lead never came back to would pile up,
# so this run removes this user's own old ones first (older than 7 days). The user check keeps other users' folders out of reach.
find "${TMPDIR:-/tmp}" -maxdepth 1 -type d -name 'squad-*-??????' -user "$(id -u)" -mtime +7 -exec rm -rf -- {} + 2>/dev/null || true
# Run outputs go to a temp folder: files dropped into the repo would make the "changed nothing" guard
# below see a dirty tree even when the coder did nothing.
OUT=$(mktemp -d "${TMPDIR:-/tmp}/squad-$issue-XXXXXX") || exit 1
echo "outputs in $OUT"
# The repo's own settings fill in what the caller left out. A bad config stops here, before any step runs:
# config.mjs prints the reason on stderr, which the terminal shows.
if [ -z "$write" ]; then
  write=$("$NODE" "$H/config.mjs" get write "$R") || { echo "RED: bad squad config"; exit 1; }
fi
# Default from the 2026-10-11 benchmark and the #126 field trial (skills/flow-tower-costs/reference.md), now the repo's models.coder; CODER_MODEL overrides it.
if [ -n "${CODER_MODEL:-}" ]; then
  CODER=$CODER_MODEL
else
  CODER=$("$NODE" "$H/config.mjs" get models.coder "$R") || { echo "RED: bad squad config"; exit 1; }
fi
# The snapshot records every local change that exists before the first step. A step may not stage these paths, and
# if the coder edits one of them the step is RED: the maintainer's work must never end up in a squad commit (#353).
"$NODE" "$H/step-scope.mjs" snapshot "$R" > "$OUT/foreign.tsv" || { echo "RED: snapshot failed"; exit 1; }
if [ -s "$OUT/foreign.tsv" ]; then echo "local changes kept out of the squad commits:"; cut -f2- "$OUT/foreign.tsv"; fi
# nullglob: a dir with no step files runs nothing instead of looping over the literal pattern.
# The names are zero-padded, so glob order is the step order.
shopt -s nullglob
for f in "$dir"/*.md; do
  step=${f##*/}
  step=${step%.md}
  echo "=== #$issue step $step"
  # A step whose commit is already in the log is done: rerunning it would make a second commit for the same work.
  # A failing done check stops the run: an empty answer would read as "not done" and rerun a finished step.
  doneAns=$("$NODE" "$H/step-scope.mjs" done "$issue" "$step" "$R") || { echo "RED: cannot tell whether step $step is done"; exit 1; }
  if [ "$doneAns" = yes ]; then echo "skip $step: already committed"; continue; fi
  # The commit base for the files check: the step's changes are everything since this commit.
  base=$(git -C "$R" rev-parse HEAD)
  # The coder may write only the step's own dirs: the configured write list plus the directories of its Files entries.
  stepWrite=$("$NODE" "$H/step-scope.mjs" write "$f" "$R" "$write") || { echo "RED: bad step scope"; exit 1; }
  # A Files path that the snapshot kept out is a red step's leftover or the maintainer's work. The lead adopts the leftovers with SQUAD_ADOPT.
  keptOut=$("$NODE" "$H/step-scope.mjs" kept-out "$f" "$OUT/foreign.tsv") || { echo "RED before step $step: step-scope kept-out failed"; exit 1; }
  if [ -n "$keptOut" ]; then
    echo "RED before step $step: listed in Files but kept out as local edits:"
    echo "$keptOut"
    echo "If this step continues a red step's work, rerun with SQUAD_ADOPT set to these paths, comma-separated."
    exit 1
  fi
  # A coder run that fails (no key, HTTP error, step cap) must stop the chain: a green check on unchanged code is not a done step.
  # SQUAD_STEP names the step for the trace rows the coder's run writes (#525).
  export SQUAD_STEP=$step
  "$NODE" "$H/run.mjs" --model "$CODER" --role coder --node specialists.coder --task "$f" --steps 70 --issue "$issue" --repo "$R" --write "$stepWrite" > "$OUT/coder-$step.out" 2>&1; rc=$?
  tail -c 700 "$OUT/coder-$step.out"
  if [ "$rc" -ne 0 ] || grep -q "^step cap reached" "$OUT/coder-$step.out"; then echo "RED after step $step: coder run failed (exit $rc)"; exit 1; fi
  # A file with local edits from before the run must not change: the coder would have written over the maintainer's work.
  # A failed check must stop the run: an empty answer would read as "no foreign file changed" and let the step pass.
  foreignTouched=$("$NODE" "$H/step-scope.mjs" foreign-touched "$OUT/foreign.tsv" "$R") || { echo "RED after step $step: step-scope foreign-touched failed"; exit 1; }
  if [ -n "$foreignTouched" ]; then echo "RED after step $step: the coder changed files that had local edits before the run:"; echo "$foreignTouched"; exit 1; fi
  # Known gaps are the text after the last [finish] line of the coder output. They are printed for the lead and never stop the chain.
  awk '/^\[finish\]/ { buf = ""; found = 1; next } found { buf = buf $0 "\n" } END { printf "%s", buf }' "$OUT/coder-$step.out" > "$OUT/finish-$step.txt"
  gaps=$("$NODE" "$H/files-check.mjs" --gaps "$OUT/finish-$step.txt")
  if [ -n "$gaps" ]; then echo "known gaps (step $step):"; echo "$gaps"; fi
  # The run's own total is on the "--- " line it prints last (#156): it goes into the commit as Squad-Cost, so the step's cost stays with its commit.
  # Take the last such line: the report printed before it can hold diff lines that start with "--- ".
  stepCost=$(grep '^--- ' "$OUT/coder-$step.out" | tail -1 | grep -o '\$[0-9.]*' | tail -1)
  staged=$("$NODE" "$H/step-scope.mjs" stage "$f" "$base" "$R" "$OUT/foreign.tsv" "$stepWrite") || { echo "RED after step $step: step-scope stage failed"; exit 1; }
  if [ -z "$staged" ]; then
    # Changes outside the scope are named, not hidden: "changed nothing" would be wrong when the coder did change files.
    outsideNow=$("$NODE" "$H/step-scope.mjs" outside "$f" "$base" "$R" "$OUT/foreign.tsv" "$stepWrite") || { echo "RED after step $step: step-scope outside failed"; exit 1; }
    if [ -n "$outsideNow" ]; then echo "RED after step $step: the coder changed only files outside the step's scope:"; echo "$outsideNow"; exit 1; fi
    echo "RED after step $step: the coder changed nothing"; exit 1
  fi
  # The check is the project's own (config.mjs check), so a repo with another check command runs the same script.
  # The check's start time comes from node, the only clock that is portable here (date +%N is missing on macOS). Its trace row
  # is written pass or fail, and a failed trace call changes nothing (#525).
  checkStarted=$("$NODE" -e 'console.log(Date.now())' 2>/dev/null)
  if ("$NODE" "$H/config.mjs" check "$R" > "$OUT/check-$step.log" 2>&1); then checkStatus=ok; else checkStatus=error; fi
  "$NODE" "$H/trace.mjs" add --repo "$R" --issue "$issue" --kind check --name "project check" --status "$checkStatus" --started "$checkStarted" --step "$step" --output-file "$OUT/check-$step.log" >/dev/null 2>&1 || true
  if [ "$checkStatus" = error ]; then
    echo "RED after step $step: see $OUT/check-$step.log"; grep -E "error TS|FAIL|✗|×" "$OUT/check-$step.log" | head -8; exit 1
  fi
  # The files check comes after the check: a step whose listed files are missing from its changes is RED even when its own tests pass (#176).
  fc=0
  "$NODE" "$H/files-check.mjs" "$f" "$base" "$R" || fc=$?
  if [ "$fc" -eq 1 ]; then echo "RED after step $step: files listed in the task were not touched"; exit 1; fi
  if [ "$fc" -ne 0 ]; then echo "RED after step $step: files check failed (exit $fc)"; exit 1; fi
  # Sign-off (DCO) is automatic: git commit -s. Trailers (session link, co-author) are session-specific: the caller passes them in SQUAD_TRAILERS, one per line.
  # git reads trailers only from the last paragraph, so Squad-Cost and the caller's lines share that one paragraph, with no blank line between them.
  trailerBlock=''
  [ -n "$stepCost" ] && trailerBlock="Squad-Cost: $stepCost"
  if [ -n "${SQUAD_TRAILERS:-}" ]; then
    if [ -n "$trailerBlock" ]; then trailerBlock+=$'\n'"$SQUAD_TRAILERS"; else trailerBlock=$SQUAD_TRAILERS; fi
  fi
  trailerPara=''
  [ -n "$trailerBlock" ] && trailerPara=$'\n\n'"$trailerBlock"
  (
    cd "$R" || exit 1
    # Probe files the coder left behind are removed before staging, so they never reach the commit.
    # The task folder is the lead's input and is often untracked, so a step named like a probe (01-check-probe.md) must not be swept away.
    case "$dir/" in "$R"/*) tasksRel=${dir#"$R"/}/ ;; *) tasksRel= ;; esac
    git ls-files --others --exclude-standard | grep -E "(^|/)(tmp[-_.]|zz[-_])|probe|scratch" | while read -r junk; do
      [ -n "$tasksRel" ] && case "$junk" in "$tasksRel"*) continue ;; esac
      echo "removed coder probe file: $junk"; rm -f -- "$junk"
    done
    # Only the step's own paths are staged, recomputed so removed probes are not added. A deletion is staged too: git add -A on a missing path records it.
    # git add and git commit run without OPENROUTER_API_KEY: a project's pre-commit hook (husky, lint-staged) may run
    # the tests the coder wrote, and those must not see the key.
    staged=$("$NODE" "$H/step-scope.mjs" stage "$f" "$base" "$R" "$OUT/foreign.tsv" "$stepWrite") || { echo "RED after step $step: step-scope stage failed"; exit 1; }
    # Nothing left to stage means the coder changed only probe files. An empty pathspec would make git commit the whole
    # index, including what the maintainer staged before the run, so this step is RED instead (#353).
    if [ -z "$staged" ]; then echo "RED after step $step: the coder changed only probe files"; exit 1; fi
    # Paths come from git output and must match literally: a name like a[1].ts would otherwise be read as a glob.
    # The :(literal) prefix applies to each path only. A global literal-pathspec setting would also reach the project's
    # git hooks, where a hook's 'dir/*' pathspec would then match nothing (#403).
    while IFS= read -r p; do
      [ -n "$p" ] && env -u OPENROUTER_API_KEY git add -A -- ":(literal)$p"
    done <<< "$staged"
    git status --short | grep "^??" && echo "UNTRACKED LEFT (outside the step's scope, not committed)"
    # Tracked changes that are neither staged nor foreign: the coder changed them outside the step's scope.
    left=$("$NODE" "$H/step-scope.mjs" outside "$f" "$base" "$R" "$OUT/foreign.tsv" "$stepWrite") || { echo "RED after step $step: step-scope outside failed"; exit 1; }
    if [ -n "$left" ]; then echo "CHANGED, NOT COMMITTED (outside the step's scope):"; echo "$left"; fi
    # The commit takes only the step's paths: a pathspec commit leaves anything else already in the index staged but uncommitted.
    # A plain read loop: macOS ships bash 3.2, which lacks the array-reading builtin (#396).
    stagedPaths=()
    while IFS= read -r p; do [ -n "$p" ] && stagedPaths+=(":(literal)$p"); done <<< "$staged"
    # bash 3.2 with set -u fails on an empty array, and an empty pathspec would make git commit the whole index (#353).
    if [ "${#stagedPaths[@]}" -eq 0 ]; then echo "RED after step $step: the coder changed only probe files"; exit 1; fi
    env -u OPENROUTER_API_KEY git commit -s -q -m "$title, step $step (#$issue)

Coder: $CODER.${trailerPara}" -- "${stagedPaths[@]}" && git log --oneline -1 || exit 1
    # The commit row takes the check's start time: a second node call per step is not worth its cost (#525).
    "$NODE" "$H/trace.mjs" add --repo "$R" --issue "$issue" --kind commit --name "$title, step $step (#$issue)" --status ok --started "$checkStarted" --step "$step" --commit "$(git rev-parse HEAD)" >/dev/null 2>&1 || true
  ) || { echo "RED after step $step: commit failed"; exit 1; }
done
unset SQUAD_STEP
"$NODE" "$H/cost.mjs" "$issue" --repo "$R"
# Only a red run keeps its folder: after ALL GREEN nothing reads the logs, so the folder goes.
rm -rf -- "$OUT"
echo "ALL GREEN #$issue"
