<?php

declare(strict_types=1);

namespace PaperToQuiz\Admin;

use PaperToQuiz\Infrastructure\Settings;

final class AdminMenu {
	private const PAGES = array(
		'paper-to-quiz-exams',
		'paper-to-quiz-tests',
		'paper-to-quiz-classes',
		'paper-to-quiz-subjects',
		'paper-to-quiz-results',
		'paper-to-quiz-settings',
	);
	private const TRANSLATABLE_CHUNKS = array(
		'paper-to-quiz-admin-wizard'     => 'admin-wizard.js',
		'paper-to-quiz-admin-pdf-editor' => 'admin-pdf-editor.js',
	);

	public function register(): void {
		add_menu_page(
			__('Paper to Quiz', 'paper-to-quiz'),
			__('Paper to Quiz', 'paper-to-quiz'),
			'paper_to_quiz_manage_assessments',
			'paper-to-quiz-exams',
			array($this, 'render'),
			'data:image/svg+xml;base64,' . base64_encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="black" fill-rule="evenodd" d="M8 8v24c0 14 9 23 23 23 5 0 9-1 13-3l12 5-5-13c3-4 4-8 4-13C55 17 45 8 31 8Zm11 11h12c8 0 13 5 13 12 0 3-1 6-3 8l-11-5 5 10h-4c-7 0-12-5-12-12Z"/></svg>'),
			26
		);

		foreach (self::PAGES as $slug) {
			$label = $this->page_label($slug);
			$capability = $slug === 'paper-to-quiz-results'
				? 'paper_to_quiz_view_results'
				: ($slug === 'paper-to-quiz-settings' ? 'paper_to_quiz_manage_settings' : 'paper_to_quiz_manage_assessments');
			add_submenu_page(
				'paper-to-quiz-exams',
				$label,
				$label,
				$capability,
				$slug,
				array($this, 'render')
			);
		}
	}

	public function enqueue(string $hook): void {
		if (! str_contains($hook, 'paper-to-quiz-') && ! str_contains($hook, 'toplevel_page_paper-to-quiz-exams')) {
			return;
		}

		wp_enqueue_media();

		$asset_file = PAPER_TO_QUIZ_DIR . 'build/admin.asset.php';
		if (! file_exists($asset_file)) {
			wp_die(
				esc_html__('The Paper to Quiz interface has not been built. Please rebuild the production package.', 'paper-to-quiz')
			);
		}
		$asset = require $asset_file;
		$dependencies = $asset['dependencies'];
		foreach (self::TRANSLATABLE_CHUNKS as $handle => $filename) {
			$chunk_file = PAPER_TO_QUIZ_DIR . 'build/' . $filename;
			if (! file_exists($chunk_file)) {
				continue;
			}
			wp_register_script(
				$handle,
				PAPER_TO_QUIZ_URL . 'build/' . $filename,
				array('wp-i18n'),
				$asset['version'],
				true
			);
			wp_set_script_translations($handle, 'paper-to-quiz');
			$dependencies[] = $handle;
		}
		wp_enqueue_script(
			'paper-to-quiz-admin',
			PAPER_TO_QUIZ_URL . 'build/admin.js',
			$dependencies,
			$asset['version'],
			true
		);
		wp_set_script_translations('paper-to-quiz-admin', 'paper-to-quiz');
		if (file_exists(PAPER_TO_QUIZ_DIR . 'build/style-admin.css')) {
			wp_enqueue_style('paper-to-quiz-admin', PAPER_TO_QUIZ_URL . 'build/style-admin.css', array('wp-components'), $asset['version']);
		}

		// These values select an already-authorized SPA view and do not mutate state.
		$page = isset($_GET['page']) ? sanitize_key(wp_unslash($_GET['page'])) : 'paper-to-quiz-exams'; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$can_guide = current_user_can('paper_to_quiz_manage_settings') && current_user_can('paper_to_quiz_manage_assessments');
		$guide = $can_guide ? get_option(Settings::GUIDE_OPTION, 'skipped') : null;
		$reopen = isset($_GET['setup']) && '1' === $_GET['setup']; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Display only.
		$focus = $can_guide && $page === 'paper-to-quiz-exams' && ($reopen || in_array($guide, array('welcome', 'catalog', 'classes', 'subjects'), true));
		$type = $page === 'paper-to-quiz-tests' ? 'test' : 'exam';
		$offer = in_array($page, array('paper-to-quiz-tests', 'paper-to-quiz-exams'), true)
			&& empty($_GET['assessment']) // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Display only.
			&& current_user_can('paper_to_quiz_manage_assessments')
			&& ! get_user_meta(get_current_user_id(), Settings::tour_key($type), true);
		wp_add_inline_script(
			'paper-to-quiz-admin',
			'window.paperToQuizAdmin=' . wp_json_encode(
				array(
					'restRoot'     => esc_url_raw(rest_url('paper-to-quiz/v1/')),
					'nonce'        => wp_create_nonce('wp_rest'),
					'page'         => $page,
					'assessmentId' => isset($_GET['assessment']) ? absint($_GET['assessment']) : null, // phpcs:ignore WordPress.Security.NonceVerification.Recommended
					'pluginUrl'    => PAPER_TO_QUIZ_URL,
					'contentLists' => array(
						'pages' => current_user_can('edit_pages') ? esc_url_raw(admin_url('edit.php?post_type=page')) : null,
						'posts' => current_user_can('edit_posts') ? esc_url_raw(admin_url('edit.php')) : null,
					),
					'settings'     => Settings::get(),
					'uploadIssue'  => Settings::upload_issue(),
					'guide'        => $guide,
					'adminLocale'  => determine_locale(),
					'focusGuide'   => $focus && $this->has_no_assessments(),
					'offerTour'    => $offer && $this->has_no_assessments($type),
				)
			) . ';',
			'before'
		);
	}

	/** On a failed lookup keep the ordinary list and editor visible. */
	private function has_no_assessments(?string $type = null): bool {
		global $wpdb;
		$table = $wpdb->prefix . 'paper_to_quiz_assessments';
		// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- One live existence check before showing first-use guidance.
		$exists = null === $type
			? $wpdb->get_var($wpdb->prepare('SELECT id FROM %i LIMIT 1', $table))
			: $wpdb->get_var($wpdb->prepare('SELECT id FROM %i WHERE type = %s AND created_by = %d LIMIT 1', $table, $type, get_current_user_id()));
		// phpcs:enable WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		return null === $exists && '' === $wpdb->last_error;
	}

	public function render(): void {
		echo '<div class="wrap ptq-admin-wrap"><div id="ptq-admin-root"><p>';
		esc_html_e('Quiz management is loading…', 'paper-to-quiz');
		echo '</p></div></div>';
	}

	private function page_label(string $slug): string {
		return match ($slug) {
			'paper-to-quiz-exams'    => __('Exams', 'paper-to-quiz'),
			'paper-to-quiz-tests'    => __('Tests', 'paper-to-quiz'),
			'paper-to-quiz-classes'  => __('Classes', 'paper-to-quiz'),
			'paper-to-quiz-subjects' => __('Subjects', 'paper-to-quiz'),
			'paper-to-quiz-results'  => __('Results', 'paper-to-quiz'),
			'paper-to-quiz-settings' => __('Settings', 'paper-to-quiz'),
			default                         => __('Paper to Quiz', 'paper-to-quiz'),
		};
	}
}
