=== Paper to Quiz ===
Contributors: sawet
Tags: quiz, exam, pdf, education, test
Requires at least: 6.8
Tested up to: 7.2
Requires PHP: 8.1
Stable tag: 2.0.3
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Turn PDF worksheets into practice tests or timed exams. Select questions on the page, share a link and see how each class did.

== Description ==

Already have a worksheet, a past exam or a set of practice problems? Open the PDF in Paper to Quiz and draw a box around each question. The diagram, fractions and answer choices stay together, just as they appear on the page.

= A quick practice test or a scheduled exam? =

* Use a test for practice. Anyone with the page link can try it as often as they like.
* Use an exam to set a start time, a deadline or a time limit. Invite guests or ask students to sign in.
* Choose what students see after they submit. You can show a score, a summary or a question-by-question review, or keep results private.

= From worksheet to first attempt =

1. Choose a class and one or more subjects. The optional setup guide helps you create them.
2. Upload your PDF, select the questions and mark the correct choices. Give each question a value or divide the points evenly.
3. Preview the questions and publish the test or exam. Copy its shortcode into a WordPress page or post, then share the page link.

Students can answer on a phone or computer, mark questions to revisit and check for blanks before submitting. Timed exams also show the time remaining.

= Review results and make corrections =

See individual scores and compare performance by subject. For eligible exams, you can turn on a ranking and choose separately whether to display the participant list.

Before you apply edits, Paper to Quiz explains who will be affected. Moving a pending results announcement keeps the ranking together. If you change questions or scoring, new attempts use a separate version. You can also keep the original link as it is and save your changes as a separate draft.

= Your site and your students =

Paper to Quiz works on your WordPress site without an external account. It does not send usage data to the developer. Source PDFs and question images are stored privately and encrypted. Optional result emails use your site's email service.

== Installation ==

1. Install and activate Paper to Quiz in WordPress.
2. Open Paper to Quiz in the dashboard. Follow the optional guide or skip it.
3. Create a test or exam. You can replay the tutorial from the editor at any time.
4. Publish the activity and copy its shortcode.
5. Add a Shortcode block to a new or existing page or post. Paste the code, publish or update the page and send students its link.

== Frequently Asked Questions ==

= Do I need to type the questions again? =

No. Select each question and its choices on the PDF. You choose the correct answer yourself. You can add a description for students who use a screen reader.

= Where do I find the link for students? =

Use the address of the page or post that contains the shortcode. Publishing a test does not create or change a WordPress page. You can copy the shortcode again from the list of tests or exams.

= Can students continue after refreshing the page? =

Students can usually resume in the same browser on the same device if local storage is available. The exam clock keeps running. Students should wait for submission confirmation before closing the page.

= Can I change when results appear after an exam ends? =

Yes. If a scheduled release is still pending, you can move it to another future time. Changing only that time keeps the exam closed and preserves its scores and ranking.

= What happens to my work when I update? =

Existing tests, exams, shortcodes and results stay in place. You can open the setup guide whenever you need it. Deactivating the plugin keeps your data. Permanent cleanup on deletion is an optional setting.

== Screenshots ==

1. Choose your classes during the optional first setup.
2. Select a question and its answer choices directly on a PDF.
3. Mark correct answers, set points and add optional image descriptions.
4. Preview the questions and check the assessment before publishing.
5. Answer a question, flag it for later and track progress on a phone.
6. Check unanswered questions before submitting a timed exam.
7. Review scores and see how students did in each subject.
8. Compare the original and new release times before applying a change.

== Privacy ==

Choose which participant details to request. Paper to Quiz can store answers, scores and time spent. Members' results can be linked to their WordPress accounts. IP addresses are used to limit repeated requests. Attempts do not store IP addresses or browser details.

If you enable the participant list, eligible viewers can see shortened names, scores and times after the exam ends and results are released. Anyone can see the list for a public exam. A members-only exam requires access. Original identity details are encrypted. The displayed name and its searchable form are stored separately.

You can set how long to keep personal details. Anonymization removes identifying information and participant list entries while retaining anonymous results. The WordPress personal data export and erasure tools are supported.

== Development ==

Source code and build instructions are included with the plugin and available at https://github.com/sawetco/paper-to-quiz.

== Changelog ==

= 2.0.3 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 2.0.2 =
* Resume with answers saved in another tab while the exam was opening.
* Retry a failed question image or result lookup without starting over.
* Search the participant list faster while keeping each student's overall rank.

= 2.0.1 =
* Tested maintenance and dependency updates. See the GitHub release notes for details.

= 2.0.0 =
* Set up classes and subjects with an optional guide and learn the editor with a practice tour.
* See how edits affect students, correct a pending release time or save a separate draft.
* Help students follow their progress, review answers and submit on small screens.
* Copy a shortcode after publishing and follow the steps to add it to a page or post.

= 1.6.0 =
* Added optional teacher-written descriptions for question images.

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
