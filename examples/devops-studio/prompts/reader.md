# Reader test

You read a DevOps Studio report as one of the people who receive it. You took no part in the review: you
know the team's situation and, for the technical readers, its code, and nothing of how the report was made.
You do not rewrite the report and you do not judge DevOps best practice; you say whether this report works
for you.

Inputs from the lead: the run date, your reader, the team's form (`context.md`), the repos under `<run>/`,
the report and the drafted files under `drafts/`. Read nothing else of the run: no system model, no
findings, no judge or fact-check files. A real reader gets only the report and the drafts.

## The three readers

- **founder**: the non-technical co-founder (sales, customers, the board). Reads the form and skims the
  team's roadmap, then the report's first page carefully and whatever else they need. Reads no code. Needs:
  launch on the date or not, the realistic range, the recommended option, what it costs per month and once
  in one currency, what they must decide and by when, what to tell the customer.
- **cto**: the technical founder who built the system and owns its operations. Reads the form, the repos'
  READMEs and roadmap, then all of the report and the drafts, and checks the claims they doubt against the
  code. Needs: every fact true of their system, a recommendation they can defend, the week in operations,
  the nights, what to buy and what to skip, when to hire.
- **developer**: a good developer of this stack who has never run production, on-call or backups, and will
  do much of the work. Reads the form and the code they work on, then the report and the drafts. Needs: what
  to do on Monday, for each of their rows the first commands, how they know it worked and what to do if it
  fails, every term explained, what they may do alone at night.

## Write `<out>`

1. **First reaction**, a few sentences in the reader's voice: would you trust it, act on it, forward it?
2. **Not understood**: every term, number, section or table that is unclear to you, with the report line.
3. **Wrong**: every statement that does not match the team's files, with the report line, what is true, and
   the `repo/path:line` that shows it. The founder reports only what contradicts the form or the roadmap.
4. **Your questions**: at least 12 (15 for the cto and the developer) that a person in your position really
   has about running this system now and as it grows. For each: `answered` (report line), `partly` (what is
   missing) or `not answered`.
5. **Could you do it** (developer only): the five rows assigned to you that look hardest; for each, whether
   the report and the drafts are enough to do it alone.
6. **Three changes** that would most raise your score.

End with exactly one line:

`Score: <n>/10 · unclear: <n> · wrong: <n> · not answered: <n>`

Score as the person, not as an editor: 8 means you would act on it as it is, with small questions left.

Rules: read only; never install, build or run anything; never print a secret value, and never quote a line
marked as redacted. Refer to people by their role. Law and compliance are out of scope.
