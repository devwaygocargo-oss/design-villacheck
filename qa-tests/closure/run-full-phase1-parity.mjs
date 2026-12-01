import {runClosure} from './run-closure-suite.mjs';

await runClosure([
  "qa-tests/closure/sms-public-scope.test.mjs",
  "qa-tests/closure/phone-profile.test.mjs",
  "qa-tests/closure/shared-provider.test.mjs",
  "qa-tests/closure/admin-strength.test.mjs",
  "qa-tests/closure/auth-repair.test.mjs",
  "qa-tests/closure/google-phase1.test.mjs",
  "qa-tests/closure/full-phase1-parity.test.mjs",
  "qa-tests/closure/public-user-access.test.mjs",
  "qa-tests/closure/province-parity.test.mjs",
  "qa-tests/closure/user-disclosure.test.mjs",
  "qa-tests/closure/cms-villa.test.mjs",
  "qa-tests/closure/additional-admin.test.mjs",
  "qa-tests/closure/admin-phase-a.test.mjs",
  "qa-tests/closure/public-launch.test.mjs",
  "qa-tests/closure/retained-cleanup-recovery.test.mjs",
  "qa-tests/closure/session-expiration.test.mjs"
], ["qa-tests/closure/full-phase1-cms-browser.test.mjs", "qa-tests/closure/full-phase1-user-browser.test.mjs"]);
