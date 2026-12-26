# Pilot capacity
Local emulation incurs no Firebase usage charge. The live project plan was not verified. [Cloud Storage](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024) and [deployed functions](https://firebase.google.com/docs/functions/get-started) require a billing-enabled project. No plan change was made. Use [current region-specific prices](https://firebase.google.com/pricing/) before authorising a rollout.

Assume 30 orders per shop each day, 3 MB each, 30 days, one shop download, no previews, and average four-hour retention. Storage estimates are uncompressed customer payloads, excluding staging, network overhead and backups. Download traffic through the JSON API is approximately one third larger with base64.

| Shops | Orders/month | Raw ingress GB | Raw downloads GB | Mean active GB |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 9,000 | 27 | 27 | 0.15 |
| 100 | 90,000 | 270 | 270 | 1.5 |
| 500 | 450,000 | 1,350 | 1,350 | 7.5 |
| 1,000 | 900,000 | 2,700 | 2,700 | 15 |

Monthly cost equals regional storage GB-month, requests, outbound GB, database operations, execution time and hosting less eligible allowances. Polling for 10 hours daily adds 180,000 queue calls per shop per month. Each can currently read up to 200 rows. Replace full polling with incremental change queries before scaling. Set budget alerts, daily monitoring and an emergency intake pause. Alerts alone do not cap costs.
