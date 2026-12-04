# intro

## Featured App Board

The daily `Sync Featured App Board` workflow imports approved public columns
from Monday board `18420896395`. FA grouping uses the stable status column ID
`color_mm4kmej3` (currently titled `FA Status`), not its display name. The export
includes `statusColumnId` so the page can identify it after future renames.
The public export excludes `FA Type` by its stable column ID
`color_mm8z4ket`, including after title changes. It is omitted from the table,
column controls, search, and CSV export. Other status columns, such as
`DVP Status`, are not automatically made public.

If that column is replaced, verify the new column ID and set
`FEATURED_APP_STATUS_COLUMN_ID` in the workflow environment. The sync fails
without overwriting the previous data if the configured status column is missing
or has an unsupported type. Run regression tests with
`node --test scripts/sync-featured-app-board.test.mjs`.

## Jobs

The direct `president-and-ceo.html` application page is restored as of
October 20, 2026. Referral is required in both the browser and backend;
Salary Expectations remains optional. The homepage does not link to Jobs;
`jobs.html` and its role pages remain available by direct URL.
The job description has been removed. A password gate now opens the application
form, and the backend requires the shared password for every submission.

The role page is included in the GitHub Pages artifact. Restore and update only
the current CEO Apps Script deployment before publishing these changes.
Older deployments stay archived. Form revision `ceo-20261020` requires older
open forms to refresh before submitting.

To close intake again, set `enabled: false`, exclude the role page from the
deployment artifact, and archive the active Apps Script web-app deployment in
**Deploy > Manage deployments**. Archiving also stops cached forms and direct
submissions while preserving the script, configuration, and Monday applications.

The application uses native Canton-styled inputs, not an embedded Monday form.
An Apps Script backend submits answers and attachments to the existing Monday
board. API credentials remain in private Script Properties, never public assets.

See [deployment and verification instructions](scripts/job-applications/SETUP.md).
The backend installs as one complete `scripts/job-applications/Code.gs` file,
including the schema and diagnostics. No separate `.gs` files are needed.
The native questions stay hidden until the backend verifies access, without a
Monday iframe or external application link. Set `JOB_ACCESS_PASSWORD` only in
private Apps Script Properties, never in this repository. The public HTML and
question schema are not confidential; this gate restricts form use and intake,
not the static host itself. The endpoint and public Turnstile key are configured
in `assets/job-application-config.js`. Only enable public submissions after a
successful integration test. The temporary integration-test page has been removed.
Setting `enabled: false` disables unlocking. A missing server password also
blocks access and submissions.

This repository publishes to `https://intro.canton.foundation/jobs.html` (see
`CNAME`). To serve the page at `https://canton.foundation/jobs`, create a page on
the main website and deploy the native form there with matching backend hostname
validation. A redirect to Monday would not preserve the Canton address.

Avoid submitting real applicant information as test data. Both pages retain the
site's noindex policy. Changes to the WorkForm are not automatically mirrored in
this custom form; keep the shared question schema in sync.

## Member calendar

As of December 3, 2026, the member resources and committee pages no longer link
to the member meetings calendar. `member-meetings.html` and its calendar setup
remain intact for future use.
