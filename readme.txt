=== Paper to Quiz ===
Contributors: sawet
Tags: quiz, exam, pdf, education, test
Requires at least: 6.8
Tested up to: 7.2
Requires PHP: 8.1
Stable tag: 1.6.0
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Turn PDF exams and worksheets into image-based quizzes without retyping questions.

== Description ==

Paper to Quiz helps you publish questions from existing PDF documents as online
tests and exams in WordPress.

Upload a PDF, draw around each question, choose the correct answer and points,
then add the assessment to a page or post with a shortcode. Because each question
is kept as an image, diagrams, formulas and page layout remain intact.

With Paper to Quiz you can:

* Create tests and scheduled exams from PDF files.
* Organize assessments by class and subject.
* Choose which participant information to request.
* Set answer choices, correct answers, points and time limits.
* Allow guests or require a WordPress account for exams.
* Show results immediately or at a date you choose.
* Review scores and subject-based results in WordPress.
* Send result emails through your WordPress email setup.
* Keep source PDFs and question images in private, encrypted storage.

Paper to Quiz works on your own WordPress site. It does not require an external
account and does not send usage data to the developer.

== Installation ==

1. Install Paper to Quiz from WordPress or upload the plugin ZIP.
2. Activate the plugin.
3. Open Paper to Quiz in the WordPress administration menu.
4. Add your classes and subjects.
5. Create a test or exam, upload a PDF and follow the steps on screen.
6. Publish the assessment in Paper to Quiz and copy the shortcode from **Add to a page or post**.
7. Open an existing page or post, or create one. Add a **Shortcode** block and paste the code.
8. Publish or update the page or post and send students its link. The plugin does not edit pages or posts automatically.

Deactivation keeps your assessments and results. Permanent cleanup happens only
if you enable it in Paper to Quiz settings before deleting the plugin.

== Frequently Asked Questions ==

= Do I need to rewrite questions from my PDF? =

No. You select each question directly on the PDF page. Paper to Quiz turns the
selected area into a clear question image.

= What is the difference between a test and an exam? =

Tests are open and repeatable. Exams can have a schedule, time limit, membership
requirement, participation limit and a chosen result release time.

= Are source PDF files public? =

No. Source PDFs and question images are stored privately and encrypted. Students
receive only the question image needed for their current assessment.

= Can students continue after refreshing the page? =

Yes. Unsubmitted answer choices are kept in the same browser for up to seven days.

= Does the plugin send data to the developer? =

No. Paper to Quiz does not include telemetry and does not send site or participant
data to the developer. Result emails use the email service configured in WordPress.

== Privacy ==

Depending on the choices made by the site administrator, an assessment may store
participant details, answers, score and duration. Paper to Quiz uses IP addresses
to derive temporary rate-limit keys. It does not save IP addresses or browser
information in attempt records. Exams that require membership link results to the
participant's WordPress account. Paper to Quiz supports the WordPress personal
data export and erasure tools. Administrators can choose how long participant
identity and contact data is kept before automatic anonymization; anonymous
scores and statistics remain available.

If the administrator separately enables a participant list, masked names, scores,
and durations become visible after the exam and result release time. Public exam
lists are visible to everyone; membership-required lists use the exam's access
checks. Only the displayed masked name and its search form are stored unencrypted.
Original identity fields remain encrypted, and anonymization removes list entries.

== Development ==

Human-readable source code and build instructions are included with the plugin.
The current development source is available at
https://github.com/sawetco/paper-to-quiz.

== Changelog ==

= 1.6.0 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.5.4 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.5.3 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.5.2 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.5.1 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.5.0 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.4.6 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.4.5 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.4.4 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.4.3 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.4.2 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.4.1 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.4.0 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.3.0 =
* Fix filtered administration and ranking requests when WordPress uses plain permalinks.
* Add SQLite support for local development with native PHP, including WordPress Studio and SQLite Database Integration 3.1.2 and newer.
* Use real process-owned SQLite worker and schema locks while preserving MySQL/MariaDB session locks.
* Check transaction failures, bound SQLite lock waits, and keep accepted submissions retryable.
* Commit the result email job together with the final result so interrupted workers cannot lose it.
* Preserve existing revisions, scores, encrypted files, and the 1.2.0 database schema.

= 1.2.7 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.2.6 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.2.5 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.2.4 =
* Update PDF.js to 6.5.438 and Konva to 10.9.1; synchronize the bundled PDF.js license attribution.

= 1.2.3 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.2.2 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.2.1 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 1.2.0 =

* Enable rankings for both public and membership-required, non-repeatable exams.
* Optionally publish a searchable, paginated participant list with masked names after the exam and result release time.
* Rank guest submissions without requiring an account; guest entries do not verify unique individuals.
* Preserve existing results and member rankings without retroactively ranking past guest submissions or enabling public lists.
* Upgrade ranking storage safely and remove ranking identities consistently during privacy erasure and retention cleanup.
* Verify WordPress 7.1.3 and WordPress 6.8.8/PHP 8.1 compatibility, release packages, access controls, and ranking regressions.

= 1.1.6 =

* Updated PDF.js, Konva, WordPress components, and development dependencies while preserving the WordPress React 18 runtime contract.
* Updated vulnerable development dependency chains and SHA-pinned GitHub Actions.
* Verified compatibility with WordPress 7.1.3 and the minimum WordPress 6.8.8 / PHP 8.1 baseline.

= 1.1.5 =

* Made draft editing and publishing atomic so published questions cannot change during concurrent administration requests.
* Made retention and abandoned-upload cleanup bounded, retryable, and self-draining.
* Applied the configured PDF image and page-warning limits and strengthened editor recovery and cancellation behavior.
* Added automated compatibility coverage for WordPress 6.8.8 and 7.1, including the PDF authoring browser flow.
* Strengthened release metadata checks and pinned GitHub Actions to reviewed revisions.

= 1.1.4 =

* Strengthened access checks, database failure handling, and concurrent attempt and asset operations.
* Added versioned encryption with a bounded background migration that remains stable across WordPress salt changes.
* Reduced large-PDF memory use by hashing uploads incrementally.
* Bounded retention cleanup and batched assessment subject loading for more predictable administration performance.
* Improved protected-image recovery, student offline coverage, and administrator result reliability.

= 1.1.3 =

* Prevented intermittent blank screens after saving an authoring step.
* Added a recoverable editor error screen that confirms saved changes are safe.
* Prevented stale browser caches from reusing incompatible PDF editor code after an update.

= 1.1.2 =

* Fixed Turkish translations in the test and exam creation workflow.
* Ensured translations load for the code-split admin wizard and PDF question selector.
* Strengthened release packaging so generated translation catalogs are never bundled.

= 1.1.1 =

* Simplified the plugin information and installation guidance.
* Removed compatibility code that is not part of the WordPress.org edition.
* Improved release checks for the public repository.

= 1.1.0 =

* First WordPress.org release.
