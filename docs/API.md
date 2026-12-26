# Order API
POST JSON to /api. The op field selects the operation. Use Authorization Bearer with a Firebase ID token except for health, shop and release. Errors are JSON with an error field and HTTP 400, 401, 403, 404, 409, 429 or 500. Contract validation and state transitions are in firebase/functions/core.mjs and pricing.mjs.

| Role | Operations | Inputs and effect |
| --- | --- | --- |
| Public | shop, health, release | code for public shop details, database probe, version |
| Customer | begin, chunk | code, size, mime → key and chunk size. Send key, zero-based index and base64 data for each 2 MiB chunk. Retry failed chunks in the active browser. |
| Customer | submit | code, version, random UUID token, customer, total in paise and files containing key, name, options. Returns pickup, status, paid and total. Reuse token for retry. |
| Customer | track, cancel | Same session and token. Only unpaid pending orders may be cancelled. |
| Owner | register, me, settings, rotate | name, address, owner, optional phone, rates for settings. Rotation revokes the old link. |
| Owner | heartbeat, queue, download | device, optional accepting. Latest 200 orders. Download by order id, document index and byte offset, check stored SHA-256. |
| Owner | action | id and action. Paid requires method Cash, UPI or Other. Printing requires printer and returns job. Sent to printer or Failed requires the matching claim while printing. Manual Ready for pickup and Completed follow. |
| Signed-in | support, tickets | message, or fetch current session's requests |
| Admin | admin, moderate, reply | Contains bounded operational summaries. Update a shop by id and suspended, or ticket by id and reply. Audited. |

Prices are per printed side for simplex and per physical sheet for duplex, rounded up per copy. All supported paper sizes share these rates in this build. Up to four reduced pages fit one printed side.
