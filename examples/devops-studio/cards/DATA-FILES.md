# DATA-FILES · Where do user files (uploads, exports, attachments) live, and who can read them?

- **Area**: data
- **Owner**: data
- **Related checks**: DOP16, DOP22, DOP33, DOP37
- **Last checked**: 2026-12-04

## Short answer
Put user files in a private object storage bucket (S3, Google Cloud Storage, Azure Blob, Cloudflare R2, Hetzner
or OVHcloud Object Storage), not on the app's disk: a PaaS disk is wiped on deploy and a second instance cannot
see the first one's files ([TOPO-SERVERS](TOPO-SERVERS.md)). The app checks who may upload or read a file, then
hands the browser a short-lived presigned URL; the bucket itself is never public. Bound size and type per
upload route, generate object keys yourself, set lifecycle rules for temporary files and old versions, and
turn on versioning where a deleted file would hurt. Scan uploads for malware only when other users or staff
open them. A CDN goes in front only for public or heavily read files.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · local disk or volume | Files on the VM's disk or a mounted volume, served by the app after an authorization check; in the backup set | tier 0 on a single VM, files are disposable or tiny | 0 | basic Linux | hours |
| 2 · private bucket, app proxies | One private bucket per environment; the app streams uploads and downloads through itself | small files (<10 MB, illustrative), few users, simplest code | R2: 10 GB-month free, then $0.015/GB-month, no egress fee; Hetzner: €6.49 base with 1 TB storage and 1 TB egress | developer | a day |
| 3 · presigned direct upload and download | Browser uploads straight to the bucket with a presigned PUT or POST policy (size and type bound); downloads by presigned GET with minutes of validity; app records metadata and owner | files above a few MB, or upload traffic would load the app | same storage; less app CPU and bandwidth | developer | days |
| 4 · processing pipeline | Upload lands in a quarantine prefix; an event triggers scan (ClamAV, GuardDuty Malware Protection for S3), type check, image re-encode or thumbnails; only clean files move to the served prefix | files are shared with other users or opened by staff; images shown publicly | scanner compute or per-GB scan fees (to verify) | developer plus someone who owns the pipeline | 1-2 weeks |
| 5 · CDN, replication, retention lock | CDN in front with origin access control (CloudFront OAC, Cloudflare in front of R2); cross-region replication; Object Lock or retention for records | public assets at scale, a second region is a contract term, regulated retention | CDN and replication fees | platform or data owner | weeks |

Self-run: MinIO's community repository was archived on 2026-04-25, is "no longer maintained" and ships as
source only (AGPLv3); its successor is the commercial AIStor (with a free single-node edition). Do not start a
new self-run object store on MinIO community; use a provider's object storage, or evaluate another S3-compatible
server only with storage skills and a tested restore ([COST-TCO](COST-TCO.md)).

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 on a VM, 2 on a PaaS (the PaaS disk is ephemeral) | Smallest thing that keeps files; nothing real yet |
| Tier 1 · first customers | 3, versioning on, lifecycle rules, bucket per environment; 2 is fine for small files | Instances stay stateless; private by default; deletes recoverable |
| Tier 2 · growth | 3, plus 4 when files are shared between users | Malware and content-type abuse reach other users |
| Tier 3 · enterprise or regulated | 4 + 5 as required: retention lock, replication, access logs, keys in KMS | Audited access, retention and recovery objectives |
| Personal or sensitive data in files | 3 with short URL validity (minutes), no CDN cache, access logged, region chosen | Files are often the most sensitive data a service holds |
| Public assets only (avatars, product images) | 3 + CDN (step 5's CDN part) | Cache cuts egress and latency |
| No ops people | 2-3 on a managed bucket; never self-run | Nothing to patch or restore by hand |

## Move up when
- **A second app instance or a PaaS** → off local disk to a bucket (step 2 or 3).
- **Uploads above ~10 MB or upload time shows in app latency** (illustrative) → presigned direct upload (step 3).
- **Users share files with each other, or staff open customer files** → scan and type checks (step 4).
- **Egress is a top-3 line of the bill** or users are far away → CDN for public files (step 5), or a provider
  with no or bundled egress (R2, Hetzner).
- **A contract or regulator sets retention or a second region** → Object Lock / retention policies, replication.

## Do not adopt when
- **A public bucket "to make links work"**: use presigned URLs; public buckets are a classic leak. Keep Block Public
  Access on (S3 blocks public access on new buckets by default; keep it on at account level).
- **Presigned URLs valid for days**: they are bearer tokens; anyone with the link can use it until expiry (S3,
  GCS and Azure SAS all allow up to 7 days). Use minutes for downloads, and re-issue on each view.
- **A malware pipeline for files only their owner ever downloads**, on a two-person team: the type and size
  checks are enough; add scanning when files are shared.
- **Replication and Object Lock at tier 0-1**: versioning plus a backup copy covers it at a fraction of the cost.
- **Self-running MinIO or Ceph to save storage cost** below tens of TB: managed storage at cents per GB is
  cheaper than one person's day.
- **A CDN in front of private files** without per-user signed URLs or `Cache-Control: private`: one user's file
  is served to another.

## Minimum good setup
**Bucket (per environment; production in its own project or account at tier 1, per [TOPO-ENVIRONMENTS](TOPO-ENVIRONMENTS.md))**
- Private; Block Public Access on (S3) or public access prevention (GCS) or anonymous access off (Azure);
  object ownership "bucket owner enforced" (ACLs off).
- Encryption at rest with provider-managed keys (on by default on the major clouds; to verify per provider);
  customer-managed KMS keys only when a frame asks.
- Versioning on for user files; lifecycle rules to bound its cost:
```json
{ "Rules": [
  { "ID": "abort-mpu", "Status": "Enabled", "Filter": { "Prefix": "" },
    "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 7 } },
  { "ID": "old-versions", "Status": "Enabled", "Filter": { "Prefix": "" },
    "NoncurrentVersionExpiration": { "NoncurrentDays": 30 } },
  { "ID": "tmp", "Status": "Enabled", "Filter": { "Prefix": "tmp/" },
    "Expiration": { "Days": 2 } } ] }
```
  (S3 JSON for `aws s3api put-bucket-lifecycle-configuration`; R2, GCS and Azure have equivalent rules. Each
  version is billed as a full object; days are illustrative and come from the retention table of [DATA-LIFECYCLE](DATA-LIFECYCLE.md), DOP37.)
- The app's credentials can read and write this bucket only (no `s3:*`), from the environment (DOP16); on a cloud,
  a workload role instead of a key ([SEC-ACCESS](SEC-ACCESS.md)).

**Uploads (OWASP File Upload)**
- Authenticate and authorize before issuing an upload URL; one URL per file, a key the server generates
  (`u/<user-id>/<uuid>`), never the user's filename as the key.
- Bound size and type in the signature: S3 POST policy `["content-length-range", 1, 10485760]` and
  `["starts-with", "$Content-Type", "image/"]`; for a presigned PUT, sign `Content-Type` and check size after.
- Allow-list extensions, then check magic bytes after upload; `Content-Type` from the client is a hint only.
- Re-encode images (strips metadata and payloads); limit decompressed size of archives.
- Body limits on any route that proxies uploads, aligned at every hop (DOP33, [TOPO-EDGE](TOPO-EDGE.md)).

**Downloads**
- The app checks the user may read the object (per-object authorization, [SEC-API](SEC-API.md)), then issues
  a presigned GET valid for minutes, with `Content-Disposition: attachment` for anything not an image.
- Serve user files from a different host than the app (the bucket or a files subdomain) so an uploaded HTML
  file cannot run in the app's origin.

**Malware scanning (step 4)**: upload to `quarantine/`; scan with ClamAV (GPL-2.0, `clamd` daemon with signature
updates) in a worker, or GuardDuty Malware Protection for S3 (works without enabling all of GuardDuty, tags the
object with the result); serve only objects tagged clean.

**Backups (DOP22)**: versioning is not a backup against account loss or a bad delete job. Copy the bucket on a
schedule to another account or provider (`rclone sync` to a second provider, S3 replication, or the provider's
backup service) and test a restore of a sample of files ([DATA-BACKUPS](DATA-BACKUPS.md)).

**Provider notes**: Hetzner Object Storage in FSN1, NBG1 or HEL1 (availability varies; check before quoting;
alternatives: OVHcloud Object Storage, DigitalOcean Spaces, R2). R2 has no egress fee. On S3, 100 GB a month of
internet egress is free, then it is billed per GB.

## Automate
- Bucket, policies, lifecycle and CORS in IaC ([IAC-TOOLS](IAC-TOOLS.md)); one module, one bucket per environment.
- A daily check: Block Public Access on, versioning on, lifecycle present, last backup copy age (DOP36).
- Orphan cleanup: objects without a database row after N days (illustrative 7) go to `tmp/` lifecycle.
- Leave manual: changing retention locks, restoring a version for a user (a runbook in [INC-RUNBOOKS](INC-RUNBOOKS.md)).

## Where to look
- **In the repo**: `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `@aws-sdk/s3-presigned-post`, `boto3`
  `generate_presigned_url`/`generate_presigned_post`, `@google-cloud/storage` `getSignedUrl`, `@azure/storage-blob`
  `generateSasUrl`, `django-storages`, ActiveStorage `config/storage.yml`, Laravel `config/filesystems.php`,
  `multer`, `busboy`, `formidable`, `@fastify/multipart`, `UploadFile`, `uploads/` or `public/uploads` paths,
  `fs.writeFile` near request handlers; env keys `S3_*`, `AWS_S3_BUCKET`, `BUCKET_*`, `R2_*`, `GCS_*`,
  `AZURE_STORAGE_*`, `MINIO_*`; `*.tf` with `aws_s3_bucket*`, `aws_s3_bucket_public_access_block`,
  `aws_s3_bucket_lifecycle_configuration`, `aws_s3_bucket_versioning`, `google_storage_bucket`,
  `azurerm_storage_container`, `cloudflare_r2_bucket`; `wrangler.toml` `r2_buckets`; compose `minio/minio`, `clamav`.
- **Outside the repo** (read-only): `aws s3api get-public-access-block --bucket B`, `get-bucket-versioning`,
  `get-bucket-lifecycle-configuration`, `get-bucket-policy-status`, `aws s3control get-public-access-block
  --account-id A`; `gcloud storage buckets describe gs://B`; `az storage account show` (`allowBlobPublicAccess`);
  `curl -sI https://B.s3.amazonaws.com/some-key` must answer 403; IAM Access Analyzer findings for S3.

## Operate it
- **Upload fails with 403 `SignatureDoesNotMatch`**: client sent a header not signed (often `Content-Type`) or
  clock skew; sign the exact headers, sync time.
- **Upload fails with 413 or CORS error**: body limit at a hop, or bucket CORS missing the app origin and `PUT`.
- **Presigned URL expires early**: signed with temporary role credentials; the URL dies with the session.
  Sign with a role session at least as long as the URL.
- **A file was deleted or overwritten by mistake**: restore the previous version (versioning), or from the copy.
- **Public exposure found**: turn Block Public Access on at account level, list what was readable, rotate any
  exposed URLs or keys, then follow [INC-RESPONSE](INC-RESPONSE.md) for personal data.
- **Storage bill grows**: old versions and incomplete multipart uploads without lifecycle rules; add them.
- **Malware found**: object stays in quarantine; tell the uploader, keep the evidence per your retention rules.

## Cost levers
- Storage per GB is rarely the big line; egress and requests are. R2 has no egress fee; Hetzner bundles 1 TB of
  egress in the base price; on S3 put a CDN in front of public files.
- Lifecycle rules for old versions, `tmp/` and incomplete multipart uploads stop silent growth.
- Direct presigned uploads take bandwidth and CPU off the app instances.
- Infrequent-access storage classes only for files read rarely and kept long; they charge per retrieval.

## Sources
- [MinIO repository](https://github.com/minio/minio) · MinIO · archived 2026-04-25, no longer maintained, source-only AGPLv3, AIStor (read 2026-12-04)
- [R2 pricing](https://developers.cloudflare.com/r2/pricing/) · Cloudflare · $0.015/GB-month, operations, free egress, free tier (read 2026-12-04)
- [Object Storage](https://www.hetzner.com/storage/object-storage/) · Hetzner · €6.49 base with 1 TB storage and 1 TB egress, FSN1/NBG1/HEL1 (read 2026-12-04)
- [Amazon S3 pricing](https://aws.amazon.com/s3/pricing/) · AWS · 100 GB/month free internet egress (read 2026-12-04)
- [Blocking public access](https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html) · AWS · new buckets private by default, four settings, account level (read 2026-12-04)
- [Presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html) · AWS · up to 7 days, bearer tokens, expiry with temporary credentials (read 2026-12-04)
- [POST policy](https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-HTTPPOSTConstructPolicy.html) · AWS · content-length-range, Content-Type conditions (read 2026-12-04)
- [Abort incomplete multipart uploads](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpu-abort-incomplete-mpu-lifecycle-config.html) · AWS · lifecycle rule (read 2026-12-04)
- [S3 Versioning](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Versioning.html) · AWS · recovery from delete/overwrite, each version billed, noncurrent expiration (read 2026-12-04)
- [Restrict access to an S3 origin](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html) · AWS · OAC recommended over OAI (read 2026-12-04)
- [GuardDuty Malware Protection for S3](https://docs.aws.amazon.com/guardduty/latest/ug/gdu-malware-protection-s3.html) · AWS · scan on upload, usable alone, result tags (read 2026-12-04)
- [Signed URLs](https://docs.cloud.google.com/storage/docs/access-control/signed-urls) · Google Cloud · V4 max 7 days, usable by anyone holding it (read 2026-12-04)
- [Create a user delegation SAS](https://learn.microsoft.com/en-us/rest/api/storageservices/create-user-delegation-sas) · Microsoft · Entra-secured SAS recommended, up to 7 days (read 2026-12-04)
- [File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) · OWASP · allow-lists, magic bytes, generated names, size limits, separate host, AV/CDR (read 2026-12-04)
- [ClamAV documentation](https://docs.clamav.net/) · Cisco Talos · open-source scanner, GPL-2.0, daemon and updater (read 2026-12-04)
