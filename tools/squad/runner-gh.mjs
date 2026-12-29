// The GitHub calls of the unattended lead (#320): poll the queue, claim an issue, comment, mark a failure, open a
// draft PR, hand the issue to review. They use the REST API (gh api) because gh issue and gh pr spend the GraphQL limit,
// which other programs on the same account share. Every call goes through one injected exec(cmd, args, opts) -> { status,
// stdout, stderr }, so the tests never reach GitHub. Arguments are always arrays, never a shell string, and no body or
// reason ever lands in an argument: a JSON body goes on stdin (--input -), so it cannot be read as flags.
import { readFileSync } from 'node:fs';

// A failed gh call throws with the method, the path and the first stderr line. The stderr is only the first line, so a
// long gh trace does not flood the lead's log.
function firstLine(text) {
  return String(text ?? '').split('\n')[0].trim();
}

function toIssue(i) {
  return { number: i.number, title: i.title, body: i.body ?? '', labels: i.labels, createdAt: i.created_at };
}

export function makeGh(exec, repo) {
  const api = (method, path, body, tolerate = () => false) => {
    const full = `repos/${repo}/${path}`;
    const args = ['api', full, '-X', method];
    const r = body === undefined
      ? exec('gh', args, {})
      : exec('gh', [...args, '--input', '-'], { input: JSON.stringify(body) });
    if (r.status !== 0 && !tolerate(r.stderr)) {
      throw new Error(`gh ${method} ${full.split('?')[0]} failed: ${firstLine(r.stderr)}`);
    }
    return r.stdout;
  };

  const addLabels = (n, labels) => api('POST', `issues/${n}/labels`, { labels });

  const removeLabel = (n, name) => {
    api('DELETE', `issues/${n}/labels/${encodeURIComponent(name)}`, undefined,
      (err) => String(err ?? '').includes('Label does not exist'));
  };

  const issue = (n) => toIssue(JSON.parse(api('GET', `issues/${n}`)));

  // Oldest first, so an issue waiting longest is claimed first.
  function queue(label = 'squad:go') {
    const items = JSON.parse(api('GET',
      `issues?labels=${encodeURIComponent(label)}&state=open&sort=created&direction=asc&per_page=50`));
    return items.filter((i) => !i.pull_request).map(toIssue)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }

  // The swap is not atomic, so another runner may have claimed the issue in between. The labels are read back: only
  // a claim that still shows squad:running and no squad:go counts as ours. A stale squad:failed from an earlier run is
  // removed too, so a rerun does not show the issue as both running and failed.
  function claim(n) {
    addLabels(n, ['squad:running']);
    removeLabel(n, 'squad:go');
    removeLabel(n, 'squad:failed');
    const labels = issue(n).labels.map((l) => l.name);
    return labels.includes('squad:running') && !labels.includes('squad:go');
  }

  // The body goes on stdin, so it never appears in the argument list.
  function comment(n, body) {
    api('POST', `issues/${n}/comments`, { body });
  }

  function markFailed(n) {
    addLabels(n, ['squad:failed']);
    removeLabel(n, 'squad:running');
  }

  // Comment first, so the reason is on the issue even if the label swap fails after it.
  function fail(n, reason) {
    comment(n, `Dev Squad stopped: ${reason}`);
    markFailed(n);
  }

  function draftPr({ branch, base, title, bodyFile }) {
    const body = readFileSync(bodyFile, 'utf8');
    const out = api('POST', 'pulls', { title, head: branch, base, body, draft: true });
    return JSON.parse(out).html_url;
  }

  function done(n) {
    removeLabel(n, 'squad:running');
    addLabels(n, ['squad:review']);
  }

  // Ends an issue that needs no review (rejected or waiting for the reporter): only the running label goes, so the
  // issue never reads as ready for review.
  function release(n) {
    removeLabel(n, 'squad:running');
  }

  return { queue, issue, claim, comment, fail, markFailed, draftPr, done, release };
}
