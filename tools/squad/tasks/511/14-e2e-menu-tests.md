# 511-14: the two PDF menu e2e tests match the download

Rules: English only; never touch secret files; edit only the file named below; no comment but the kinds the style rules keep; no lint or type suppression; change only the two tests named below.
Read e2e/doc-pdf.spec.ts (the tests `the PDF button opens the menu, and Overview opens the document in a new page` and `the PDF menu falls back to the print view when the server cannot print`), e2e/fixtures.ts (the `errors` fixture), e2e/hub.spec.ts around line 143 (`errors.length = 0`: how a test drops an error it expects).
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself. Do not run the e2e suite: the lead runs it.

Why (#511): the lead ran e2e/doc-pdf.spec.ts after step 12 and two tests failed.
- The old menu test clicks the `Overview` label button and waits for a popup. That button now downloads the file. The new page is opened by the row's `Print view` button.
- The fallback test answers 501 on purpose. Chromium then logs `Failed to load resource: the server responded with a status of 501 (Not Implemented)` as a console error, and the `errors` fixture fails the test.

1. Test `the PDF button opens the menu, and Overview opens the document in a new page`: rename it `the PDF button opens the menu, and Print view opens the document in a new page`. Find the row the way the fallback test does (`menu.locator('.pdf-menu-list > div').filter({ has: page.getByRole('button', { name: /^Overview/ }) })`) and click that row's `Print view` button inside the `Promise.all` with `waitForEvent('popup')`, instead of the `Overview` button. Keep every other line and assertion.
2. Test `the PDF menu falls back to the print view when the server cannot print`: take the `errors` fixture as a parameter. Right after `await expect(menu.getByRole('status')).toContainText('cannot print PDFs');`, remove from `errors` only the entries that contain `status of 501`, keeping the same array: `errors.splice(0, errors.length, ...errors.filter((e) => !e.includes('status of 501')));`. Any other error still fails the test.

Files: e2e/doc-pdf.spec.ts
