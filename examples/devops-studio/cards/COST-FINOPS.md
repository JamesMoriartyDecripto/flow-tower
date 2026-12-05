# COST-FINOPS · What drives our cloud bill, and how do we keep it in check?

- **Area**: cost
- **Owner**: runtime
- **Related checks**: DOP17 (staging created on demand), DOP35 (bounded logs), DOP36 (alerts have an owner)
- **Last checked**: 2026-12-04

## Short answer
For most small teams the bill is decided by four choices made in week one: the provider, the size of the
always-on machines and database, whether traffic leaves through metered egress or a NAT gateway, and how
much log and metric data is kept. Set one budget with a forecast alert on day one (alerts never stop
spending on AWS, Google Cloud or Azure), tag every resource with an owner and an environment, and turn
idle environments off. Commitments (savings plans, reservations) come only after three months of stable
usage; a FinOps practice and tooling only when the bill passes about 10k a month or several teams share it.

## The ladder
| Step | What | Fits when | Monthly cost (illustrative) | People and skills | Effort to adopt |
|---|---|---|---|---|---|
| 1 · Budget and eyes | One account budget with actual and forecast alerts to a person; check the bill by service once a month | Always, from day one | Free: AWS budget monitoring, Google Cloud and Azure budgets cost nothing | The founder or any developer, 30 min a month | 1 hour |
| 2 · Tags and lifecycle | Required tags (`owner`, `env`, `service`); non-production on a schedule or on demand; log retention set; NAT and egress reviewed | Real users, more than one environment, budget `<1k` and up | Free; saves the idle share of non-production | A developer, 1-2 hours a month | 1-2 days |
| 3 · Rightsizing and anomalies | Rightsizing recommendations read monthly; anomaly detection on; unit cost (cost per customer or per 1k requests) tracked | Budget `<10k`, usage stable for 2+ weeks | Free: AWS Compute Optimizer default analysis, Cost Anomaly Detection alerts | A developer or the first ops hire, half a day a month | 2-3 days |
| 4 · Rate optimization | Savings plans or committed-use discounts on the steady baseline; spot for interruptible work | Steady compute for 3+ months, budget `<10k` or more | Discount up to 66% (Compute Savings Plans) or 72% (EC2 Instance Savings Plans); spot up to 90%, Fargate Spot up to 70% | Someone who owns the forecast; finance signs the term | 1 week, then quarterly review |
| 5 · FinOps practice | Allocation to owners, showback or chargeback, forecasts, cost KPIs per the FinOps Framework; FOCUS billing exports; tooling (OpenCost, Infracost, cloud cost tools) | Budget `>10k`, several teams or products share accounts | Tool cost varies; the main cost is people | A part-time or full-time FinOps practitioner with engineering and finance | Months; crawl, walk, run |

Provider prices that shift the ladder (illustrative, read 2026-12-04, excluding VAT):
- Hetzner Cloud CX23 (cost-optimized, 2 vCPU, 4 GB, 40 GB, 20 TB traffic) €5.99/month in the EU locations
  (Germany, Finland); CPX02 (1 vCPU, 1 GB) €5.49 in Helsinki. Availability varies; check before quoting: on
  2026-12-04 the cost-optimized and regular plans showed as "currently unavailable". Alternatives: a
  DigitalOcean Droplet (below) or an OVHcloud VPS (price to verify). Extra traffic €1.00 per TB in EU and
  US, €7.40 in Singapore; US CPX plans include only 1-5 TB (hetzner.com/cloud pages).
- DigitalOcean Droplet 1 GiB at $6/month with 1,000 GiB transfer, pooled per team; overage $0.01 per GiB;
  managed PostgreSQL from $15.15/month for 1 vCPU, 1 GiB (digitalocean.com pricing pages).
- AWS NAT gateway $0.045 per hour plus $0.045 per GB processed (US East Ohio example), about $33 per month
  per gateway before any traffic; public IPv4 $0.005 per hour per address, in use or idle (aws.amazon.com/vpc/pricing).
- AWS Fargate Linux/x86 $0.04048 per vCPU-hour and $0.004445 per GB-hour in us-east-1 ($0.04656 and $0.00511
  in eu-central-1): 1 vCPU and 2 GB always on is about $36 per month in us-east-1 (about $41 in eu-central-1).
- ALB $0.0225/hour + $0.008 per LCU-hour (us-east-1; $0.027 in eu-central-1); RDS PostgreSQL db.t4g.micro
  $0.016/hour Single-AZ, $0.032 Multi-AZ, gp3 $0.115/GB-month (us-east-1; $0.019, $0.037, $0.137 in
  eu-central-1); NAT gateway $0.052/hour + $0.052/GB in eu-central-1; KMS $1 per key-month + $0.03 per 10k
  requests; Secrets Manager $0.40 per secret-month; ECR $0.10/GB-month; Route 53 $0.50 per hosted zone-month +
  $0.40 per million queries (AWS Price List, read 2026-12-05).
- AWS CloudWatch Logs $0.50 per GB ingested and $0.03 per GB-month stored (US East examples on the pricing
  page); 5 GB of log data free per month; custom metrics $0.30 each after 10 free.
- AWS: 100 GB of data transfer out to the internet free per month across services; beyond it egress is billed
  per GB. Cloudflare R2 charges no egress ($0.015 per GB-month stored).

## Default by profile
| Profile | Step | Why |
|---|---|---|
| Tier 0 · prototype | 1 | A budget alert catches the runaway bill (a loop, a leaked key mining crypto); nothing else pays back yet |
| Tier 1 · first customers | 2 | Tags and idle shutdown are free and stop the two commonest leaks: forgotten environments and unbounded logs |
| Tier 2 · growth | 3, then 4 once usage is steady | Rightsizing first (never commit to waste), then commit to the measured floor |
| Tier 3 · enterprise or regulated | 4-5 | Allocation and forecasts are asked by finance; commitments are worth a process |
| Budget `<100`, `solo` | 1; a flat-price provider if [RUN-WHERE](RUN-WHERE.md) chose a VM | A fixed-price VM with included traffic has no surprise line; a PaaS starter plan is also a fixed price; on a hyperscaler, avoid NAT gateways and managed extras |
| `ops` 0 | 1-2 only | Commitments and FinOps tooling need someone who owns them; without one they rot |
| `regulated` with data residency | 2-4 | Region choice is fixed by the frame: optimize size and rate, not location |

## Move up when
- **Step 1 to 2**: a second environment exists, or the bill has a line nobody can name. Add required tags and
  a schedule for non-production.
- **Step 2 to 3**: the bill passes about 1k a month or grows faster than users for two months. Turn on
  rightsizing and anomaly alerts; start a unit-cost number (cost per active customer).
- **Step 3 to 4**: the same compute baseline has run for three months and rightsizing is done. Commit to the
  floor of the last three months (not the average), 1 year, no upfront, first.
- **Step 4 to 5**: more than one team or product shares the bill, finance asks for allocation, or the bill
  passes about 10k a month. Start the FinOps Framework at crawl: the FinOps Foundation's sample targets for
  crawl are at least 70% of cost allocated to an owner, about 60% commitment coverage and forecast error
  under 20% (examples, not requirements).

## Do not adopt when
- **Commitments before rightsizing or before product-market fit**: a 1- or 3-year term locks in today's
  architecture. Stay on demand until usage is steady for three months.
- **Spot for the only instance of a stateful service**: AWS gives a 2-minute warning, best effort. Use spot
  for CI runners, batch, extra stateless replicas behind a load balancer, never for the database.
- **A NAT gateway per availability zone for a tiny app**: about $33 a month each before traffic. Public
  subnets with security groups, IPv6 egress, or gateway endpoints for S3 and DynamoDB (free) are enough at
  tier 0-1.
- **A FinOps tool or a cost platform under 1k a month**: the provider's own bill view and budget are enough.
- **Moving providers to save money without a TCO**: the bill is one line; people time and migration risk
  usually dominate (see [COST-TCO](COST-TCO.md)).
- **Budget actions that stop production**: an automatic stop protects a prototype, not a paying customer.

## Minimum good setup
1. **One budget, two alerts** (forecast at 80%, actual at 100%), to a person and a chat channel. AWS budget
   data updates up to three times a day and lags billing; Azure evaluates every 24 hours; Google Cloud starts
   alerts at 50%, 90% and 100%. None of them caps spending (Google Cloud offers spend caps for some services only).

```hcl
resource "aws_budgets_budget" "monthly" {
  name         = "monthly-total"
  budget_type  = "COST"
  limit_amount = "200"          # illustrative
  limit_unit   = "USD"
  time_unit    = "MONTHLY"
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = ["ops@example.com"]
  }
}
```

2. **Required tags** set once in the provider block (Terraform `default_tags` on AWS, labels on Google
   Cloud, tags on Azure), and activated as cost allocation tags so the bill can group by them.
3. **Log retention**: every log group has a retention (`retention_in_days`); the default on CloudWatch is to
   keep logs forever. Drop debug logs in production; sample health-check logs.
4. **Egress and NAT**: S3 and DynamoDB through gateway endpoints; resources in the same zone as their NAT
   gateway (AWS's own advice); static assets behind a CDN or on storage with free egress.
5. **Idle environments**: staging and previews created on demand (DOP17) or scaled to zero outside office
   hours; databases in non-production stopped or the smallest size.
6. **Release unused addresses and volumes**: a public IPv4 costs about $3.65 a month even when idle; detached
   volumes and old snapshots keep billing.

Dangerous defaults: logs kept forever; a NAT gateway created by a VPC wizard in every zone; a managed database
created Multi-AZ for a prototype; a load balancer per preview environment; budget alerts sent to an address
nobody reads.

## Automate
- **Step 1**: the budget and its alert as code (Terraform resources `aws_budgets_budget`,
  `google_billing_budget`, `azurerm_consumption_budget_subscription`).
- **Step 2**: the tag policy as code; a CI cost diff on infrastructure pull requests (Infracost); a scheduled
  job that stops non-production at night.
- **Step 3**: anomaly monitors (AWS Cost Anomaly Detection, with a threshold); a monthly export of rightsizing
  recommendations.
- **Step 4-5**: savings plan utilization and coverage budgets; FOCUS-format billing exports into one table.
- **Leave manual on purpose**: buying a commitment (a person signs the term), deleting data, and resizing a
  production database (do it in a change window).

## Where to look
- **In the repo**: `*.tf` with `aws_budgets_budget`, `google_billing_budget`, `azurerm_consumption_budget_*`,
  `aws_ce_anomaly_monitor`, `aws_nat_gateway`, `aws_eip`, `instance_type`, `capacity_type = "SPOT"`,
  `default_tags`, `retention_in_days`; `infracost*.yml`, `.infracost/`; workflows running `infracost`;
  Helm values for `opencost` or `kubecost`; cron workflows that scale environments down.
- **Outside the repo** (read-only):
  - `aws ce get-cost-and-usage --time-period Start=YYYY-MM-01,End=YYYY-MM-01 --granularity MONTHLY --metrics UnblendedCost --group-by Type=DIMENSION,Key=SERVICE`
  - `aws budgets describe-budgets --account-id <id>`; `aws ce get-anomalies --date-interval StartDate=...`
  - `aws compute-optimizer get-ec2-instance-recommendations`; `aws ec2 describe-nat-gateways`; `aws ec2 describe-addresses`
  - `gcloud billing budgets list --billing-account=<id>`; `az consumption budget list`
  - `hcloud server list`; `doctl invoice list`

## Operate it
| Failure | How it shows up | First response |
|---|---|---|
| Runaway spend (a loop, a leaked key) | Anomaly or forecast alert; a new service line on the bill | Find the resource by tag and service; stop it; rotate the key if it was a leak; then add the missing alert |
| Bill grows faster than users | Unit cost rises two months running | Group by service and tag; check logs volume, NAT processed bytes and egress first |
| Commitment underused | Savings plan utilization below 80% (AWS budgets can alert on it) | Move steady work onto the covered family; buy less at the next renewal |
| Spot interruption storm | Capacity drops, two-minute notices | Spread across instance types and zones; on-demand fallback for the minimum capacity |
| Surprise egress | A data transfer line jumps | Find the source (backups to another region, a public bucket, logs shipped out); add a CDN or move storage |

## Cost levers
- **Provider and region**: the biggest lever for a small team. A flat-price VM with included traffic
  (Hetzner, OVHcloud, DigitalOcean; check each plan's traffic terms, which differ by region) and a fixed
  bill fits tier 0-1 with Linux skills, when [RUN-WHERE](RUN-WHERE.md) chose a VM; a PaaS or a hyperscaler
  pays back when its managed services replace people time ([COST-TCO](COST-TCO.md)). Lower-cost regions for non-production, where the data rules allow.
- **Always-on size**: rightsize on 14 days of metrics (Compute Optimizer's default lookback) and leave
  headroom; ARM instances are usually cheaper per vCPU (Fargate ARM about $0.0324 per vCPU-hour against $0.04048 x86).
- **Database**: the largest line once the app is live. Single-zone until the availability promise needs a
  standby; managed backups instead of a second database.
- **Observability volume**: logs and custom metrics grow with traffic; set retention, sampling and levels.
- **Network**: NAT gateway hours and processed GB, cross-zone traffic, internet egress.
- **Rates**: savings plans or committed-use on the floor; spot for interruptible work.

## Sources
- [FinOps Framework](https://www.finops.org/framework/) · FinOps Foundation · principles, domains, capabilities, scopes, personas (read 2026-12-04)
- [FinOps Phases](https://www.finops.org/framework/phases/) · FinOps Foundation · Inform, Optimize, Operate (read 2026-12-04)
- [FinOps Maturity Model](https://www.finops.org/framework/maturity-model/) · FinOps Foundation · crawl/walk/run and sample KPI targets (read 2026-12-04)
- [FOCUS](https://focus.finops.org/) · FinOps Foundation · billing data specification 1.4 and providers that publish it (read 2026-12-04)
- [Cost optimization pillar](https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/welcome.html) · AWS · four areas, data transfer planning (read 2026-12-04)
- [Cost Optimization design principles](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/principles) · Microsoft · environments, guardrails, rate optimization (read 2026-12-04)
- [Managing your costs with AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html) · AWS · budget types, update delay (read 2026-12-04)
- [AWS Budgets pricing](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/) · AWS · free monitoring, action-enabled budgets (read 2026-12-04)
- [Create and manage budgets](https://docs.cloud.google.com/billing/docs/how-to/budgets) · Google Cloud · alerts do not cap spending, default thresholds (read 2026-12-04)
- [Create and manage budgets](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-acm-create-budgets) · Microsoft · resources are not stopped, 24-hour evaluation (read 2026-12-04)
- [AWS Cost Anomaly Detection](https://aws.amazon.com/aws-cost-management/aws-cost-anomaly-detection/) · AWS · anomaly monitors and alert thresholds (read 2026-12-04)
- [What is AWS Compute Optimizer](https://docs.aws.amazon.com/compute-optimizer/latest/ug/what-is-compute-optimizer.html) · AWS · rightsizing, idle resources, 14-day lookback, free default (read 2026-12-04)
- [Savings Plans FAQ](https://aws.amazon.com/savingsplans/faqs/) · AWS · 66% and 72% maximum discounts, terms, coverage (read 2026-12-04)
- [Amazon EC2 Spot](https://aws.amazon.com/ec2/spot/) · AWS · up to 90% discount, fitting workloads (read 2026-12-04)
- [Spot Instance interruption notices](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html) · AWS · two-minute warning, best effort (read 2026-12-04)
- [Amazon VPC pricing](https://aws.amazon.com/vpc/pricing/) · AWS · NAT gateway and public IPv4 prices (read 2026-12-04)
- [Pricing for NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-pricing.html) · AWS · how to cut NAT charges (read 2026-12-04)
- [EC2 On-Demand pricing](https://aws.amazon.com/ec2/pricing/on-demand/) · AWS · 100 GB free internet egress per month (read 2026-12-04)
- [AWS Fargate pricing](https://aws.amazon.com/fargate/pricing/) · AWS · per-second vCPU and memory rates, Fargate Spot (read 2026-12-04)
- [AWS Price List, Amazon ECS us-east-1](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonECS/current/us-east-1/index.json) · AWS · Fargate per vCPU-hour and GB-hour; eu-central-1 from the same path (read 2026-12-05)
- [AWS Price List, Elastic Load Balancing us-east-1](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSELB/current/us-east-1/index.json) · AWS · ALB-hour and LCU-hour; eu-central-1 from the same path (read 2026-12-05)
- [AWS Price List, Amazon RDS us-east-1](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/us-east-1/index.json) · AWS · db.t4g instance-hours, gp3 storage, Single-AZ and Multi-AZ (read 2026-12-05)
- [AWS Price List, AWS KMS us-east-1](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/awskms/current/us-east-1/index.json) · AWS · per key-month, per 10,000 requests (read 2026-12-05)
- [AWS Price List, Amazon ECR us-east-1](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonECR/current/us-east-1/index.json) · AWS · storage per GB-month (read 2026-12-05)
- [AWS Price List, Secrets Manager us-east-1](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSSecretsManager/current/us-east-1/index.json) · AWS · per secret-month, per 10,000 API calls (read 2026-12-05)
- [AWS Price List, Route 53](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRoute53/current/index.json) · AWS · hosted zones, standard queries (read 2026-12-05)
- [AWS Price List, Amazon EC2 eu-central-1](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonEC2/current/eu-central-1/index.json) · AWS · NAT gateway hour and GB processed (read 2026-12-05)
- [Amazon CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/) · AWS · log ingestion, storage, custom metrics, free tier (read 2026-12-04)
- [Hetzner Cloud cost-optimized](https://www.hetzner.com/cloud/cost-optimized/) · Hetzner · plan prices, locations, availability, included and extra traffic (read 2026-12-04)
- [Hetzner Cloud regular performance](https://www.hetzner.com/cloud/regular-performance/) · Hetzner · plan prices, US traffic, availability (read 2026-12-04)
- [Droplet pricing](https://www.digitalocean.com/pricing/droplets) · DigitalOcean · plan prices (read 2026-12-04)
- [Bandwidth billing](https://docs.digitalocean.com/platform/billing/bandwidth/) · DigitalOcean · pooled transfer, overage (read 2026-12-04)
- [Managed database pricing](https://www.digitalocean.com/pricing/managed-databases) · DigitalOcean · managed PostgreSQL entry price (read 2026-12-04)
- [R2 pricing](https://developers.cloudflare.com/r2/pricing/) · Cloudflare · zero egress storage (read 2026-12-04)
