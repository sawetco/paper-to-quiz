# Paper to Quiz

[Türkçe](https://github.com/sawetco/paper-to-quiz/blob/main/docs/README.tr.md) · **English**

[![Latest release](https://img.shields.io/github/v/release/sawetco/paper-to-quiz?label=release)](https://github.com/sawetco/paper-to-quiz/releases/latest)
[![Quality](https://github.com/sawetco/paper-to-quiz/actions/workflows/quality.yml/badge.svg)](https://github.com/sawetco/paper-to-quiz/actions/workflows/quality.yml)
[![License: GPL v2 or later](https://img.shields.io/badge/license-GPL--2.0--or--later-blue.svg)](LICENSE)

If you already have an exam or worksheet as a PDF, entering every question
into WordPress again does not make much sense. Paper to Quiz lets you select
the questions directly from the PDF and publish them as an online test or exam.

It does not use OCR. Formulas, tables, diagrams, and answer choices stay exactly
as they appear in the original document.

## Getting started and editing

Open Exams for optional setup. Pick only the classes and subjects you need.
Enter additional names on separate lines or separate them with commas.
Use **Teach me to create an exam** for a practice run or **Replay tutorial** while creating a test
or exam. The example is never saved. Publish your own work, then use
**Add to a page or post** to copy the shortcode into a WordPress Shortcode
block. Publish or update that page and send students its link.

Editing a published activity shows the impact before you apply changes.
Titles, descriptions and corrections to a pending release time preserve
scores and rankings. Changing questions or points starts a separate group.
Review the changed fields before publishing a new version at the same link.
Choose **Save as a separate draft** to keep the original link and participant
list intact. The new draft includes the PDF, questions and edits. Publish and
share it separately when ready.

## What can you do with it?

- Create a question by selecting any area on a PDF page.
- Add a subject, correct answer, and score to each question.
- Prepare the assessment as either a test or an exam.
- Add dates, membership requirements, and attempt limits to exams.
- View per-subject scores, result documents, and rankings.
- Send results through the WordPress email system.
- Embed an assessment in a WordPress page or post with its shortcode.

Source PDFs and question images are encrypted in private storage. The student
screen is isolated from WordPress theme styles, so it keeps its intended layout.
The plugin does not send usage data or telemetry to the developer.

When an existing site is updated, older encrypted participant records and files
are upgraded automatically in small background batches. New writes use the
current PTQ2 format, while the previous format remains readable until the
upgrade finishes. The Settings page shows only the safe migration health state;
the migration never exposes keys or participant data.

## How does it work?

1. Upload an exam or worksheet PDF.
2. Select the questions directly on the PDF pages.
3. Set the correct answers, subjects, and scores.
4. Complete the settings and publish the test or exam in Paper to Quiz.
5. Copy the shortcode from **Add to a page or post** after first publication. Later, use **Copy shortcode** in the test or exam list.
6. Open an existing WordPress page or post, or create one. Add a **Shortcode** block and paste the code.
7. Publish or update the page or post and send its link to your students. Paper to Quiz does not edit the content automatically.

## Test or exam?

| Test                            | Exam                                         |
| ------------------------------- | -------------------------------------------- |
| Public and always available     | May be available only between specific dates |
| Can be repeated without a limit | Can be limited to one attempt                |
| Does not include rankings       | May include member and guest rankings        |
| Suited to practice and revision | Suited to controlled assessment              |

## Exam rankings

Non-repeatable exams can enable rankings with either public or membership-required access.
Participants receive their overall and per-subject rank. Ranking uses score descending,
then duration ascending, then submission time ascending; identical tuples share a rank.
Guest entries represent submissions, not verified unique individuals.

The separate **Show participant list** option defaults to off. After the exam ends
and any scheduled result release time passes, the list shows masked names (for example,
Ahmet M. Y.), scores, and durations. Public exam lists are visible to everyone;
membership-required lists require a signed-in member and honor assessment access filters.
Search matches only the displayed masked name. Original identity fields stay encrypted;
only the deliberately published masked name and its search form are stored unencrypted.
Old guest results are not backfilled, and existing exams never publish a list automatically.
Privacy erasure and retention cleanup remove list identities while retaining anonymous results.

### Busy exam deadlines

Paper to Quiz saves exam submissions before it grades them. Students see a
confirmation while WordPress works through the queue. Keep WordPress Cron
running; if your host disables it, configure a server cron to run due
WordPress events at least once per minute. Before a large event, test the
expected traffic on staging and check your host's PHP and database limits.
Exclude Paper to Quiz REST routes from shared page or CDN caches: they use
live access checks, and some responses include personal results.

If a ranking release needs an emergency rollback, disable its list UI and route in a
forward fix that retains schema 1.1.0. Do not reinstall an older schema writer that makes
ranking user IDs mandatory: guest ranking rows intentionally contain SQL NULL values.
Before switching to a version without the submission worker, let all accepted
submissions finish processing.

## Installation

Install and update Paper to Quiz through WordPress by searching for **Paper to
Quiz** under **Plugins → Add New Plugin**, or use the [official WordPress.org
plugin directory](https://wordpress.org/plugins/paper-to-quiz/).

For a manual installation, download the installable `paper-to-quiz.zip` from
the [latest GitHub release](https://github.com/sawetco/paper-to-quiz/releases/latest).
In WordPress, go to **Plugins → Add New Plugin → Upload Plugin**, upload the
ZIP, and activate Paper to Quiz.

### About the encryption key

You do not need to create an encryption key yourself. Paper to Quiz securely
generates the key it needs and stores it in the WordPress database. For most
installations, there is nothing else to configure.

Advanced users who prefer to keep the key outside the database may optionally
add the following constant to `wp-config.php` **before uploading the first PDF**:

```php
define('PAPER_TO_QUIZ_PRIVATE_STORAGE_KEY', 'a-random-and-secret-value-of-at-least-32-bytes');
```

If you use this method, keep the value in a secure backup and never change it.
Adding the constant after files have already been created with the automatic
key, or changing the key later, may make existing encrypted files unreadable.

Changing WordPress salts does not affect PTQ2 data. During an upgrade, PTQ1
records are read with their explicitly versioned legacy derivation and then
rewritten to PTQ2. The migration runs in the background and can safely resume
after an interruption. Do not rotate WordPress salts until the migration is
shown as complete in the Settings page; old PTQ1 records still need the
original salt while the upgrade is pending.

Deactivating the plugin does not remove its data. Permanent cleanup runs only
when an administrator explicitly enables it in the Danger Zone before deleting
the plugin.

## Requirements

### SQLite for local development

WordPress Studio works without Docker or a separate MySQL server. Use native
PHP and the official SQLite Database Integration 3.1.2 or newer on a local
filesystem. The SQLite database directory must be writable so the plugin can
hold process-owned worker and schema locks. Do not remove its hidden
.paper-to-quiz-*.lock files while PHP processes are running.

SQLite support is for local development. Network filesystems, the retired
Studio Sandbox/WebAssembly runtime, and SQLite production deployments are
outside the supported scope. Existing MySQL/MariaDB installations keep their
database and session-lock behavior; the plugin never converts their data.

Accepted submissions survive upgrades and interrupted workers. Final results,
rankings, and the unique result email job commit together. WordPress mail
delivery remains subject to the site's transport; it is not an exactly-once
recipient-delivery guarantee.

- WordPress 6.8 or newer
- PHP 8.1 or newer
- Node.js 26 (or 24.18+ in the 24.x line) and npm 11.16+ for development only

## Security and privacy

Attempts can contain enabled participant fields, answers, duration and scores.
Paper to Quiz uses IP addresses to derive temporary rate-limit keys. It does
not save IP addresses or browser information in attempt records. WordPress
personal-data export and erasure tools are supported.

If you find a security issue, please report it privately by following
[SECURITY.md](SECURITY.md). Do not add real user data, database backups, PDFs,
or encryption keys to public issues.

## Development

```sh
npm ci
npm run lint:js
npm run lint:css
npx tsc --noEmit
npm run test:unit -- --runInBand
npm run build
npm run check:build-portability
npm run check:release-metadata
npm run plugin-zip
```

Run the local integration suite with:

```sh
npm run test:integration
npm run test:e2e
npm run test:integration:wp68
npm run test:e2e:wp68
```

The default commands validate WordPress 7.1; the `:wp68` commands validate the
minimum supported WordPress 6.8.8/PHP 8.1 baseline. Never run these tests
against a production site or real data. If you would like
to contribute, see [CONTRIBUTING.md](CONTRIBUTING.md). The technical working
rules for this repository are documented in [AGENTS.md](AGENTS.md).

## License

Paper to Quiz is free software licensed under the GNU General Public License
version 2 or later. See [LICENSE](LICENSE) for details.
