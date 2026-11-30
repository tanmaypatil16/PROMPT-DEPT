# R2 and Supabase media safety

## Failed cleanup and orphaned objects

An upload can complete and be verified while a database update or subsequent cleanup fails. In that case, the new object can remain unreferenced even though the prompt still references valid old media.

Failed-cleanup objects are deliberately never retried automatically from the public request path. Each replacement uses a unique versioned object key, and database references are retained or restored without pointing to unverified objects.

Future reconciliation should:

1. Inventory only objects under `prompt-previews/{prompt-id}/`.
2. Compare them with trusted database URLs and storage paths.
3. Require a confirmed provider and exact object key.
4. Require the object to be both unreferenced and older than a conservative retention period.
5. Produce a dry-run report for administrator approval before deletion.

Never bulk-delete objects based only on absence from a database query.
