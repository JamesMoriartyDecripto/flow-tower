// Retries the GitHub calls of runner-gh.mjs and queues their comments.
const WAITS_MS = [5000, 30000, 60000, 120000, 300000, 600000];
const REFUSAL = /rate limit|HTTP (?:429|502|503|504)|error connecting|dial tcp|no such host|connection refused|ETIMEDOUT|connection reset|timeout|EOF/i;

const firstLine = (e) => String(e?.message ?? e).split('\n')[0];

/** True when GitHub refused the call for now (rate limit, gateway error, no connection), so a later try can succeed. */
export const isRefusal = (error) => REFUSAL.test(String(error?.message ?? error));

/**
 * Wraps the gh adapter of runner-gh.mjs. A comment never throws: a refused one waits in a queue that is posted in order
 * before the next comment, done, fail or release. The queue that still stays refused after the last wait is kept for the
 * next call, and done, fail and release then swap their labels anyway. The other calls wait out a refusal and throw after
 * the last wait.
 */
export function patientGh(gh, { sleep, log = console.error }) {
  const retry = async (what, call) => {
    for (let i = 0; ; i++) {
      try {
        return await call();
      } catch (e) {
        if (!isRefusal(e) || i === WAITS_MS.length) throw e;
        log(`${what} refused (${firstLine(e)}), trying again in ${WAITS_MS[i] / 1000} s`);
        await sleep(WAITS_MS[i]);
      }
    }
  };

  const queued = [];

  async function post() {
    while (queued.length) {
      const { n, body } = queued[0];
      try {
        await gh.comment(n, body);
      } catch (e) {
        if (isRefusal(e)) throw e;
        log(`comment on #${n} dropped: ${firstLine(e)}`);
      }
      queued.shift();
    }
  }

  async function postQueued(n) {
    try {
      await retry(`the comments of #${n}`, post);
    } catch (e) {
      log(`the comments of #${n} were not posted: ${firstLine(e)}`);
    }
  }

  async function comment(n, body) {
    queued.push({ n, body });
    try {
      await post();
    } catch (e) {
      log(`comment on #${n} queued, GitHub refused: ${firstLine(e)}`);
    }
  }

  async function fail(n, reason) {
    queued.push({ n, body: `Dev Squad stopped: ${reason}` });
    await postQueued(n);
    await retry(`the failed label of #${n}`, () => gh.markFailed(n));
  }

  const end = async (n, swap) => {
    await postQueued(n);
    await retry(`the labels of #${n}`, swap);
  };

  return {
    ...gh,
    comment,
    fail,
    claim: (n) => retry(`the claim of #${n}`, () => gh.claim(n)),
    draftPr: (options) => retry('the draft PR', () => gh.draftPr(options)),
    done: (n) => end(n, () => gh.done(n)),
    release: (n) => end(n, () => gh.release(n)),
  };
}
