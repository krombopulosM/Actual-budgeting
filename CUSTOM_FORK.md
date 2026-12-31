# Custom fork of Actual Budget

This fork adds features on top of Actual Budget while keeping the budget file
fully compatible with the stock app. It is built from the pinned upstream
release **`v26.12.0`** of [`actualbudget/actual`](https://github.com/actualbudget/actual).

## Ground rules

- **No schema changes.** No migrations, no new tables or columns, no changes
  to the sync/CRDT message format. New data lives only in things Actual already
  supports: transaction notes, rules, payees, schedules and synced preferences
  (new preference _keys_ only).
- **Additive code.** New features are new files. Edits to upstream files are
  kept to registrations (a route, a menu row, an option) so that upstream
  releases merge cleanly. Every edit to an upstream file is listed below.
- **Every feature has a toggle**, all on by default, under
  _Settings → Experimental → Additional features_. They use Actual's own
  feature-flag mechanism (`flags.*` synced preferences, `useFeatureFlag`).
- **Nothing leaves the device or server.** No external APIs, analytics or
  telemetry. PDF statements are read in the browser.
- Authentication, OpenID, the server login code and encryption are untouched.

## Repository map (verified against `v26.12.0`)

| Area              | Path                                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| React UI          | `packages/desktop-client` (workspace `@actual-app/web`)                                                     |
| Mobile screens    | `packages/desktop-client/src/components/mobile/`                                                            |
| Mobile navigation | `packages/desktop-client/src/components/mobile/MobileNavTabs.tsx`                                           |
| Routes            | `packages/desktop-client/src/components/FinancesApp.tsx`                                                    |
| Reports           | `packages/desktop-client/src/components/reports/`                                                           |
| Import modal      | `packages/desktop-client/src/components/modals/ImportTransactionsModal/`                                    |
| Feature flags     | `packages/loot-core/src/types/prefs.ts`, `packages/desktop-client/src/hooks/useFeatureFlag.ts`              |
| Flag settings UI  | `packages/desktop-client/src/components/settings/Experimental.tsx`                                          |
| Budget logic      | `packages/loot-core` (workspace `@actual-app/core`)                                                         |
| AQL queries       | `packages/loot-core/src/shared/query.ts` (`q('transactions')…`), run with `aqlQuery`                        |
| File-import parse | `packages/loot-core/src/server/transactions/import/` (`parse-file.ts`, `ofx2json.ts`, `qif2json.ts`, …)     |
| Import matching   | `packages/loot-core/src/server/accounts/sync.ts` (`reconcileTransactions`)                                  |
| Sync server       | `packages/sync-server` (workspace `@actual-app/sync-server`)                                                |
| Server Dockerfile | `packages/sync-server/docker/ubuntu.Dockerfile` (what `actualbudget/actual-server:latest` is built from)    |
| Shared UI         | `packages/component-library` (workspace `@actual-app/components`): theme tokens, `Button`, `View`, icons, … |
| Node API          | `packages/api` (workspace `@actual-app/api`)                                                                |

## Running things

All commands run from the repository root (Node ≥ 22.18, Yarn 4).

```bash
yarn install

# The app in a browser, at http://localhost:3001
yarn start

# The app together with a local sync server, at http://localhost:5006
yarn start:server-dev

# Checks
yarn typecheck
yarn lint          # yarn lint:fix to apply fixes
yarn test

# One test file
yarn workspace @actual-app/core exec vitest --run src/server/transactions/import/barclays.test.ts
```

### Fixture budget

Development and tests use a deterministic fixture budget, never real data.
It has a "Barclays" current account and a "Yonder" credit card, the
categories Food, Snacks, Travel, Bills, Subscriptions, Random purchases,
Gifts, Old bills, Savings and Income, and six months of transactions
(July to December 2026) with card-payment transfers, refunds, recurring
payments and frequent vending-machine purchases.

- Data: `packages/loot-core/src/mocks/fixture-budget.ts`
- Generator: `packages/api/bin/create-fixture-budget.mts`

```bash
yarn build:api
node packages/api/bin/create-fixture-budget.mts   # writes data/fixture-budget.zip
```

Open it in the app from the welcome screen: _Import my budget → Actual_ and
choose `data/fixture-budget.zip`. The same file opens in a stock Actual
build, which is how compatibility is checked.

## Docker image

The official `actualbudget/actual-server` image is built by
`.github/workflows/docker-release.yml`: the web client is built outside
Docker with `yarn build:server`, then `packages/sync-server/docker/ubuntu.Dockerfile`
packages the server. `.github/workflows/custom-image.yml` does the same for
this fork on every push to the `custom` branch and pushes to
`ghcr.io/<owner>/actual-server` (owner lowercased) with the tags `custom`
and `custom-YYYYMMDD-<shortsha>`. It builds `linux/amd64` only.

To build the same image locally:

```bash
yarn install
yarn build:server
docker build -f packages/sync-server/docker/ubuntu.Dockerfile -t actual-server:custom .
```

The image is a drop-in replacement for `actualbudget/actual-server`: same
entrypoint, port (5006), `/data` volume and environment variables.

## Features

| Feature                   | Flag                      | Stage |
| ------------------------- | ------------------------- | ----- |
| Bank statement converters | `bankStatementImport`     | 1     |
| Import on mobile          | `mobileImport`            | 1     |
| Simplified mobile tab bar | `mobileTabBar`            | 1     |
| Quick add                 | `quickAddTransaction`     | 1     |
| Swipe actions on mobile   | `transactionSwipeActions` | 1     |
| Spending flags            | `spendingFlags`           | 2     |
| Insights dashboard        | `insightsDashboard`       | 3     |
| Wasted spending report    | `wastedSpendingReport`    | 3     |
| Store breakdown           | `storeBreakdown`          | 4     |
| Recurring payments        | `recurringPayments`       | 4     |
| Group targets             | `groupTargets`            | 4     |

### Stage 1: statement import and mobile clean-up

**Converters.** `barclays.ts` and `yonder.ts` in
`packages/loot-core/src/server/transactions/import/` are pure TypeScript
ports of the reference Python converters. `parse-file.ts` calls them when
the client asks for bank-statement detection:

- a `.csv` whose header is `Number,Date,Account,Amount,Subcategory,Memo`, or
  which has no header but six columns with a date in the second one, is
  converted as a Barclays export;
- a `.pdf` is read in the browser with `pdfjs-dist`
  (`ImportTransactionsModal/pdfText.ts` rebuilds layout lines from the
  positioned text), and its text is converted if it mentions "Yonder";
- anything else goes through the normal flow unchanged.

Converted files skip the column mapping and show as "BARCLAYS" or "YONDER"
in the import dialog, with a "Flip amount" option in case a statement's
signs come out reversed. Duplicates are found by Actual's own matching and
shown unticked. The converters work the same on desktop and mobile.

**Mobile.** The account menu (tap the account name) has an _Import
transactions_ row. The import dialog is full-screen on narrow screens with
a preview list and a pinned Import button. The tab bar shows Home,
Spending, Add, Stores and Budget, with Accounts, Schedules, Rules, Tags and
Settings on a second row (drag the bar up). Until the insights dashboard
and store breakdown exist (Stages 3 and 4), Home opens Reports and Stores
opens Payees. Quick add (`/transactions/quick-add`) is an amount keypad
with payee suggestions; picking a payee fills in the category of its most
recent transaction, and the account it saves into is remembered in the
`quickAddAccount` synced preference. Transaction rows can be swiped right
to set the category and left to reveal Delete.

### Stage 2: spending flags

A flag is one hashtag in the transaction's notes (`#essential`, `#luxury`,
`#unnecessary`, or a custom one). A transaction has at most one: setting a
flag replaces the old flag tag and leaves the rest of the notes alone. In a
build without this feature the flags are ordinary note tags.

- **Logic:** `loot-core/src/shared/spending-flags.ts` (pure, unit-tested):
  reading, setting and clearing the flag in notes, the flag definitions, and
  the rule template.
- **Definitions** (name, tag, colour, order) are JSON in the `spendingFlags`
  synced preference; unset means the three defaults. They are edited under
  Settings → Experimental → Spending flags.
- **Chip:** `components/flags/SpendingFlagChip.tsx`, shown on desktop rows
  (in the notes cell) and mobile rows. Pressing it opens the picker
  (`modals/SetSpendingFlagModal.tsx`). The flag's tag is left out of the
  displayed note because the chip shows it; editing the note shows the tag.
- **Bulk:** "Flag" in the selected-transactions menu (desktop) and the Edit
  menu of the mobile selection bar. Swipe left on mobile also offers Flag.
  Quick add carries over the flag of the store's most recent transaction.
- **Rules:** "Always flag as…" (payee context menu on desktop, payee edit
  page on mobile) creates, updates or removes an ordinary rule: payee is X →
  set notes from a template that swaps any flag tag for the chosen one. It
  uses only the rule operations and template helpers upstream already has,
  so the standard app runs the same rule. The template lists the flag tags
  known when the rule was made; re-pick the flag on a store after adding a
  custom flag if that store's notes could already carry the new one.
- Unflagged transactions are reported as "Unflagged" (`UNFLAGGED_LABEL`);
  nothing guesses a flag.

### Stage 3: insights dashboard and wasted-spending report

- **Metric definitions:** `loot-core/src/shared/insights.ts` (pure,
  unit-tested). Every screen takes Spent, Earned, Saved, Wasted, Luxury
  share, the breakdowns, the rankings, the what-if and the cap progress from
  it. Spending is on-budget, not a transfer or starting balance, and either
  in an expense category (refunds reduce the category) or uncategorised money
  out. Income is anything in an income-group category. Starting balances are
  left out of both.
- **Check against the budget page:** `packages/api/insights.test.ts` loads
  the fixture budget and, for each month, compares Spent, every category
  total and income with what Actual's own budget month reports.
- **Dashboard:** `components/insights/Insights.tsx` at `/insights` — the
  Home tab on mobile and an _Insights_ sidebar entry on desktop. Period
  selector (this month, 3, 6, 12 months, custom), five figures with their
  change from the previous period, and six Recharts/CSS charts. Selecting a
  category lists its transactions. The monthly charts always show at least
  six months.
- **Wasted spending:** `components/insights/WastedSpending.tsx` at
  `/insights/wasted`. Totals for `#unnecessary` and `#luxury` over 1/3/6/12
  months with trends, top 10 stores and categories by total or count, a
  "cut by 50%" what-if per store, and monthly caps per flag stored as JSON
  in the `spendingFlagCaps` synced preference.
- The data comes from one live AQL query (`useInsightsData.ts`); nothing new
  is stored apart from the caps preference.

### Stage 4: stores, recurring payments and group targets

- **Stores:** `loot-core/src/shared/stores.ts` (pure, unit-tested) groups
  spending by payee: visits, total, average, last visit, visits a week,
  monthly totals, dominant flag and the change from the previous period. It
  also suggests payee merges (`KLARNA* <store>`, `<name> - NYX`, trailing
  store numbers, a long shared prefix). The pages are
  `components/stores/Stores.tsx` (`/stores`, the Stores tab on mobile) and
  `StoreDetail.tsx` (`/stores/:id`). "Always categorise as…" and "Always flag
  as…" make ordinary rules; a merge goes through Actual's own confirm dialog
  and `payees-merge`.
- **Recurring payments:** `loot-core/src/shared/recurring.ts` (pure,
  unit-tested against the fixture budget) finds payees paid three or more
  times at weekly (±2 days), monthly (±5) or yearly (±15) intervals for
  amounts within ±15%. Weekly and monthly payments are judged on the last 12
  months; yearly ones need more history, so the page loads about three
  years. `components/recurring/RecurringPayments.tsx` (`/recurring`) lists
  them; "Create schedule" opens Actual's schedule dialog pre-filled.
- **Group targets:** `/group-targets` compares this month's spent, earned
  and saved, and each category's budgeted and spent amounts, between the
  open budget and budgets other people have shared through Actual's **User
  access**. Sign-in is untouched: everyone keeps their own OpenID login and
  budget. `loot-core/src/server/group-targets/` downloads a shared budget
  into memory with the same two requests the app uses to download a budget
  (`/download-user-file`, then `/sync` with no messages), reads the totals
  and throws the copy away. Only totals and category names leave that code;
  payees and notes are never read. An end-to-end encrypted budget shows
  "Not available". The chosen budgets are a JSON list of file ids in the
  `groupTargetsMembers` synced preference. Actual has no read-only grant:
  User access itself lets the other person open the whole budget.

### Edits to upstream files

| File                                                                                       | Change                                                                                                       |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `loot-core/src/types/prefs.ts`                                                             | New feature-flag names and the `quickAddAccount` and `spendingFlags` preference keys                         |
| `loot-core/src/server/transactions/import/parse-file.ts`                                   | Opt-in bank-statement detection for `.csv`, and `.pdf` text handling                                         |
| `loot-core/src/server/transactions/app.ts`                                                 | `transactions-read-file` handler, so the client can read an uploaded PDF                                     |
| `loot-core/package.json`                                                                   | Export of the fixture module                                                                                 |
| `desktop-client/package.json`, `yarn.lock`                                                 | `pdfjs-dist` dev dependency                                                                                  |
| `desktop-client/index.html`                                                                | Home-screen meta tags (`apple-mobile-web-app-*`, `mobile-web-app-capable`)                                   |
| `desktop-client/src/hooks/useFeatureFlag.ts`                                               | Defaults for the new flags (on)                                                                              |
| `desktop-client/src/components/settings/index.tsx`                                         | Registers the _Additional features_ settings group                                                           |
| `desktop-client/src/components/FinancesApp.tsx`                                            | Quick add and insights routes; tab bar on the extra tab pages                                                |
| `desktop-client/src/components/accounts/Account.tsx`                                       | `pdf` added to the import file picker                                                                        |
| `desktop-client/src/components/modals/AccountMenuModal.tsx`                                | _Import transactions_ row on mobile                                                                          |
| `desktop-client/src/components/modals/ImportTransactionsModal/ImportTransactionsModal.tsx` | Converted statements treated as pre-parsed (like OFX); full-screen layout and preview list on narrow screens |
| `desktop-client/src/components/mobile/MobileNavTabs.tsx`                                   | Tab list and column count depend on the `mobileTabBar` flag                                                  |
| `desktop-client/src/components/mobile/transactions/TransactionList.tsx`                    | Rows wrapped in the swipe-action component                                                                   |
| `desktop-client/src/components/mobile/utils.ts`                                            | `MIN_TAP_TARGET` constant                                                                                    |

With every flag switched off, these screens behave as in stock Actual.
| `desktop-client/src/modals/modalsSlice.ts`, `components/Modals.tsx` | Registers the `set-spending-flag` modal |
| `desktop-client/src/components/transactions/TransactionsTable.tsx` | Notes cell shows the flag chip and hides the flag's tag from the displayed note |
| `desktop-client/src/components/transactions/SelectedTransactionsButton.tsx` | "Flag" item in the bulk edit menu |
| `desktop-client/src/components/mobile/transactions/TransactionListItem.tsx` | Flag chip beside the row; flag tag hidden from the notes line |
| `desktop-client/src/components/payees/PayeeTableRow.tsx` | "Always flag as…" context-menu item |
| `desktop-client/src/components/mobile/payees/MobilePayeeEditPage.tsx` | "Always flag this store as…" row |
| `desktop-client/src/components/sidebar/PrimaryButtons.tsx` | _Insights_ sidebar entry |
| `desktop-client/src/components/sidebar/redesign/PrimaryNav.tsx` | _Insights_ entry in the redesigned sidebar |
| `desktop-client/src/components/schedules/ScheduleEditModal.tsx` | Optional `frequency` for a schedule made from a transaction (default unchanged: monthly) |
| `loot-core/src/server/main.ts`, `loot-core/src/types/handlers.ts` | Register the group-targets handlers |

## Updating to a new upstream release

```bash
git fetch upstream refs/tags/vX.Y.Z:refs/tags/vX.Y.Z
git merge vX.Y.Z
yarn install && yarn typecheck && yarn lint && yarn test
```

Conflicts can only arise in the files in the table above.
