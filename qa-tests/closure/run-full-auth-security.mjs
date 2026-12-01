import {runClosure} from './run-closure-suite.mjs';

await runClosure([
  "qa-tests/closure/auth-providers.test.mjs",
  "qa-tests/closure/capability.test.mjs",
  "qa-tests/closure/privacy-requests.test.mjs",
  "qa-tests/closure/villa-drafts.test.mjs"
]);
