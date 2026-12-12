<?php
/**
 * Regression tests for JavaScript translations in lazy admin chunks.
 *
 * @package PaperToQuiz\Tests\Unit
 */

declare(strict_types=1);

namespace PaperToQuiz\Tests\Unit;

use PaperToQuiz\Admin\AdminMenu;
use Yoast\PHPUnitPolyfills\TestCases\TestCase;

final class AdminMenuTranslationTest extends TestCase {
	private const HANDLES = array(
		'paper-to-quiz-admin',
		'paper-to-quiz-admin-wizard',
		'paper-to-quiz-admin-pdf-editor',
	);

	public function tearDown(): void {
		foreach (self::HANDLES as $handle) {
			wp_dequeue_script($handle);
			wp_deregister_script($handle);
		}

		parent::tearDown();
	}

	public function test_post_author_only_gets_the_posts_list_link(): void {
		$author_caps = static function (array $caps): array {
			$caps['edit_posts'] = true;
			$caps['edit_pages'] = false;
			return $caps;
		};
		add_filter('user_has_cap', $author_caps);
		try {
			(new AdminMenu())->enqueue('toplevel_page_paper-to-quiz-exams');
		} finally {
			remove_filter('user_has_cap', $author_caps);
		}

		$inline = wp_scripts()->get_inline_script_data('paper-to-quiz-admin', 'before');
		$this->assertSame(1, preg_match('/window\.paperToQuizAdmin=(.+);/', $inline, $matches));
		$config = json_decode($matches[1], true, 512, JSON_THROW_ON_ERROR);
		$this->assertSame(array('pages' => null, 'posts' => admin_url('edit.php')), $config['contentLists']);
	}

	public function test_lazy_admin_chunks_are_registered_as_translated_dependencies(): void {
		$menu = new AdminMenu();
		$menu->enqueue('toplevel_page_paper-to-quiz-exams');

		$scripts = wp_scripts();
		$admin   = $scripts->registered['paper-to-quiz-admin'];
		$this->assertContains('paper-to-quiz-admin-wizard', $admin->deps);
		$this->assertContains('paper-to-quiz-admin-pdf-editor', $admin->deps);

		$expected_sources = array(
			'paper-to-quiz-admin-wizard'     => 'build/admin-wizard.js',
			'paper-to-quiz-admin-pdf-editor' => 'build/admin-pdf-editor.js',
		);
		foreach ($expected_sources as $handle => $source) {
			$this->assertArrayHasKey($handle, $scripts->registered);
			$chunk = $scripts->registered[$handle];
			$this->assertStringEndsWith($source, $chunk->src);
			$this->assertSame('paper-to-quiz', $chunk->textdomain);
		}
	}
}
