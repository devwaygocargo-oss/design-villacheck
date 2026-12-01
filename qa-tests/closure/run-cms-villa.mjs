import {runClosure} from './run-closure-suite.mjs';

await runClosure([
  "qa-tests/closure/cms-villa.test.mjs",
  "qa-tests/closure/additional-admin.test.mjs",
  "qa-tests/closure/admin-phase-a.test.mjs",
  "qa-tests/closure/public-launch.test.mjs",
  "qa-tests/closure/retained-cleanup-recovery.test.mjs",
  "qa-tests/closure/session-expiration.test.mjs"
], ["qa-tests/closure/cms-villa-browser.test.mjs"]);
