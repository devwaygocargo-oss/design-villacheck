import {runClosure} from './run-closure-suite.mjs';

await runClosure([
  "qa-tests/closure/public-launch.test.mjs",
  "qa-tests/closure/gap-closure.test.mjs",
  "qa-tests/owner-decisions/registry.test.mjs",
  "qa-tests/owner-decisions/privacy-requests.test.mjs",
  "qa-tests/closure/session-expiration.test.mjs",
  "qa-tests/owner-decisions/villa-drafts.test.mjs",
  "qa-tests/closure/retained-cleanup-recovery.test.mjs",
  "qa-tests/owner-decisions/future-review-policy.test.mjs",
  "qa-tests/owner-decisions/capability.test.mjs",
  "qa-tests/owner-decisions/delta.test.mjs",
  "qa-tests/closure/auth-providers.test.mjs"
]);
