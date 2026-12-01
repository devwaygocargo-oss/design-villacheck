# Grant selection invariants

The domain is a finite sequence of stored grants, a finite batch of distinct villa IDs belonging to their recorded owners, and an observation time. Results use one observation time for the entire batch. No state is cached across requests.

An applicable grant belongs to the villa's owner and supported environment, and its scope covers that villa. An explicit selection resolves to the first applicable record with the requested ID in input order. A missing, unreadable or foreign explicit choice gives a managed entry with a null grant. A villa with no applicable grant has no map entry, which preserves the separate legacy entitlement decision.

For fallback selection, order records by the tuple (is active, start time, negative input position), with larger values preferred. A missing or unparsable start ranks below every finite start. Active status requires finite dates and a nonempty interval containing the observation time, including the start and excluding the end.

## Why partitioning preserves the winner

For a villa owned by O, partition its eligible input sequence into account-wide records A and property-specific records V. Each record keeps its original position. Induction on either subsequence gives the loop invariant that the running winner is its maximum. The initial empty maximum is absent. Appending one record retains the preferred of the old maximum and that record, which is the new maximum by totality and transitivity. Taking the preferred of max(A) and max(V) therefore gives the maximum of their union, including ties between scopes. For an explicit choice the same induction uses minimum original position among records with the requested ID. A missing match in both sets returns null and never consults the fallback.

For a batch of V villas, G grants across participating owners and S selection rows, selection after the DB read takes O(V + G + S) expected time with hash maps. Storage is O(V + S) for villas, winners and the explicitly requested matches, assuming unique stored grant IDs and unique villa IDs. It never constructs V copies of an account grant history. The enclosing paginated directory may evaluate the involved owner's history once per fetched page. Database reads, sorting in other components, network and rendering are outside this bound.

## Executable checks

`python qa-tests/proofs/business_rules.py` checks 33 symbolic obligations via SymPy's linear real arithmetic solver. The obligations cover totality, transitivity, equality of ranking coordinates, the half-open interval law, VAT conservation and rounding error. For positive divisor d and remainder r, rounding down incurs r/d satang error and rounding up incurs (d-r)/d. The solver checks the half-satang bound for nearest rounding and the full-satang strict bound for truncation under both quotient parities. Unparsable starts are a bottom sentinel, extended below the finite order. JavaScript date parsing, database storage order and system authorization are outside the symbolic model.

`npm run test:properties` exercises the actual TypeScript and API paths with seeded inputs, finite combinations and local PostgreSQL. These tests bridge the reference rule to the implementation and exercise malformed input, explicit choices and order ties. They do not formally verify the JavaScript engine or prove all possible behavior of the service.

## Historical regression families

| Change in the reachable company history | Invariant checked in this checkout |
| --- | --- |
| `312be52`, `64ac29c`, `48fa09e`, `abdc80e` | Single and batch reads agree for shared, local, missing, foreign and explicitly selected grants. Input order breaks ties, empty or unrelated groups do no selection I/O, hidden/draft rows do not become published results. See the business/registry property suites and the consolidated directory tests. |
| `086c228`, `f41cb38` | The server homepage keeps its exact title and sharing descriptions through hydration, CMS publication, navigation, Back and Forward. See the navigation properties and home metadata browser suite. |
| `cc4783a`, rebuilt as `2adf7cc` | Legitimate route transitions and reversed account-read completion preserve the active workspace identity and request context. Generated transitions and failure/retry sequences are in the owner context client suite. |
| `bd0db9a`, `e3ace29` | Each eligible promotion respects its window, presentation order, language, Facebook policy and accessible mobile controls. See navigation properties and the carousel browser suite. |
| `109a2fc`, `245435e` | Review publication, duplicate protection and operational gates agree across user and staff workflows. See workflow history properties and the public review bridge suite. |
| `38d6420`, `252412d` | Owner and operational permissions stay bound to the approved target and real session capabilities. See the target-policy combinations and production Owner regression suite. |
| `8d464bd`, `422e7fc`, `a161688`, `5b25d4d` | A payment alone grants no entitlement. Approval, renewal, expiry and rejection preserve period boundaries, historic amounts and QR identity. See generated approval histories, exact VAT properties and the consolidated browser suite. |
| `8da95e0` | Published facts, protected document views, guest comparisons and staff policies are covered by the business and registry properties, UX proposal suite, and contact inquiry suite. These features also rely on database constraints and the existing integration cases. |

The earliest reachable repository state is the source import `558a24a`. No test can identify fixes missing from the available history. Evidence-only commits, release merges and snapshot labels do not add executable business rules. The two browser properties run on a local built site with `npm run test:properties:browser`.
