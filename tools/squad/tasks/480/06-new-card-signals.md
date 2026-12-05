# 480-06: signals for the email, files and API cards

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Plain Node 22 ESM, no dependencies (node:fs, node:path, node:child_process, node:crypto only). Comments explain why. Size: each file under 200 lines; write a file in parts of at most 80 lines (first part with write_file, each next part appended with edit_file, old = the file's current last line): a longer single call gets cut and is lost. Types: every .mjs a test imports has a sibling .d.mts declaring its exports (see examples/tower-optimizer/scripts/check-quotes.d.mts); `npm run typecheck` covers tests: no implicit any, and narrow possibly-null values before use. Tests: each `it` with { timeout: 20000 }; build inputs with strings or temp dirs (mkdtempSync under os.tmpdir()), never read files outside the temp dir except the example's own checklist.md. Verify: run test on the step's test file; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#480): the DevOps Studio (examples/devops-studio) decides every check code can decide from facts, never from a model. The scripts only READ the target repos: never install, build or run anything from them. Never store a secret value: a credential is recorded as path, line and kind.

Read examples/devops-studio/scripts/platform-signals.mjs (the table and its format), detect-platform.mjs, cards/README.md (Index: TOPO-EMAIL, DATA-FILES, SEC-API are new cards) and tests/devops-studio-platform.test.ts.

Three new decision cards need signals so the experts know which step a repo is on. Append these rows to PLATFORM_SIGNALS in the same format (card · step · conditions; "and" means separate signals with the same card and step; text RegExps use the m flag):
- TOPO-EMAIL · email-provider · text `"(@aws-sdk/client-sesv2|@aws-sdk/client-ses|postmark|resend|@sendgrid/mail|mailgun\.js|nodemailer)"\s*:` in `(^|/)package\.json$`; and text `^django-anymail\b` in `(^|/)requirements[^/]*\.txt$`
- TOPO-EMAIL · mail-sink · text `(axllent/mailpit|mailhog/mailhog|maildev/maildev)` in `(^|/)(docker-)?compose[^/]*\.ya?ml$`
- TOPO-EMAIL · dns-auth · text `(_domainkey|_dmarc|v=spf1|v=DMARC1)` in `\.(tf|tofu|zone|ya?ml)$`
- DATA-FILES · object-storage · text `"(@aws-sdk/client-s3|@aws-sdk/s3-request-presigner|@google-cloud/storage|@azure/storage-blob|minio)"\s*:` in `(^|/)package\.json$`; and text `^(django-storages|boto3)\b` in `(^|/)requirements[^/]*\.txt$`; and text `resource "(aws_s3_bucket|google_storage_bucket|azurerm_storage_container|cloudflare_r2_bucket)"` in `\.tf$`
- DATA-FILES · local-uploads · text `"(multer|busboy|formidable|@fastify/multipart)"\s*:` in `(^|/)package\.json$`
- DATA-FILES · presigned · text `(getSignedUrl|createPresignedPost|generate_presigned_(url|post))` in `\.([cm]?[jt]s|py)$`
- SEC-API · api-spec · path `(^|/)(openapi|swagger)\.(ya?ml|json)$`; and text `"(@nestjs/swagger|@fastify/swagger|swagger-jsdoc)"\s*:` in `(^|/)package\.json$`
- SEC-API · rate-limit · text `"(express-rate-limit|@fastify/rate-limit|rate-limiter-flexible)"\s*:` in `(^|/)package\.json$`
- SEC-API · mcp-server · text `"@modelcontextprotocol/sdk"\s*:` in `(^|/)package\.json$`; and text `^(mcp|fastmcp)\b` in `(^|/)requirements[^/]*\.txt$`
- SEC-API · contract-tests · text `(schemathesis|zap-api-scan|zaproxy)` in `(^|/)\.github/workflows/[^/]+\.ya?ml$|(^|/)\.gitlab-ci\.yml$`
Tests (append to tests/devops-studio-platform.test.ts): a temp repo with a package.json declaring nodemailer, @aws-sdk/client-s3, multer, express-rate-limit and @modelcontextprotocol/sdk, plus openapi.yaml, gives TOPO-EMAIL email-provider, DATA-FILES object-storage, DATA-FILES local-uploads, SEC-API rate-limit, SEC-API mcp-server and SEC-API api-spec; the existing test that every card in the table is in the Index still passes.

Files: examples/devops-studio/scripts/platform-signals.mjs, tests/devops-studio-platform.test.ts
