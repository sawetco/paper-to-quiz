<?php

declare(strict_types=1);

namespace PaperToQuiz\Infrastructure;

final class Settings {
	public const OPTION = 'paper_to_quiz_settings';
	public const GUIDE_OPTION = 'paper_to_quiz_onboarding';
	public const GROUP  = 'paper_to_quiz_settings';
	public const CROP_DPI_MIN = 120;
	public const CROP_DPI_MAX = 360;
	public const IMAGE_EDGE_MIN = 1200;
	public const IMAGE_EDGE_MAX = 6000;
	public const PAGE_WARNING_MIN = 20;
	public const PAGE_WARNING_MAX = 1000;

	public static function tour_key(string $type): string {
		global $wpdb;
		return $wpdb->get_blog_prefix() . 'paper_to_quiz_editor_tour_' . $type;
	}

	public function register(): void {
		register_setting(
			self::GROUP,
			self::OPTION,
			array(
				'type'              => 'object',
				'description'       => __('General Paper to Quiz settings.', 'paper-to-quiz'),
				'sanitize_callback' => array(self::class, 'sanitize'),
				'default'           => self::defaults(),
				'show_in_rest'      => false,
			)
		);
	}

	/** The raw PUT and encryption buffers need headroom per request, not per PDF. */
	public static function upload_issue(): ?string {
		if (! (bool) ini_get('file_uploads') || (int) ini_get('max_file_uploads') < 2 || ! (bool) ini_get('enable_post_data_reading')) {
			return __('Your site cannot receive question images. Ask your host to allow both the question image and its preview in one upload.', 'paper-to-quiz');
		}
		$memory = wp_convert_hr_to_bytes((string) ini_get('memory_limit'));
		// Reserve room for the 2 MiB body, simultaneous plain/encrypted blocks and WordPress overhead.
		if ($memory > 0 && $memory - memory_get_usage(true) < 12 * MB_IN_BYTES) {
			return __('Your site is running low on memory. If uploads fail, ask your host to increase the memory available to WordPress.', 'paper-to-quiz');
		}
		return null;
	}

	public static function defaults(): array {
		return self::defaults_for_limits(wp_max_upload_size(), wp_convert_hr_to_bytes((string) ini_get('memory_limit')));
	}

	/** PDF.js renders locally. Only question images and thumbnails use multipart uploads. */
	public static function defaults_for_limits(int $upload, int $memory): array {
		// The PDF is streamed in both directions. Keep the existing conservative fallback for unknown hosts.
		$pdf_mb = $memory > 0 && $memory < PHP_INT_MAX ? 50 : 16;
		// Estimate the browser canvas at four bytes per pixel, capped at 16 MP.
		// This is a quality preset, not an estimate of the compressed PNG size.
		$budget = $upload > 0 && $upload < PHP_INT_MAX ? $upload : 8 * MB_IN_BYTES;
		$edge = (int) floor(sqrt(min(16_000_000, $budget / 4)));
		return array(
			'max_pdf_mb'         => $pdf_mb,
			'retention_days'     => 365,
			'crop_dpi'           => $edge < 2400 ? 200 : 300,
			'max_image_edge'     => max(self::IMAGE_EDGE_MIN, $edge),
			'page_warning'       => 200,
			'network_grace'      => 30,
			'purge_on_uninstall' => false,
		);
	}

	public static function get(): array {
		return self::sanitize(get_option(self::OPTION, array()));
	}

	/** @return array<string,array{minimum:int,maximum:int}> */
	public static function constraints(): array {
		return array(
			'crop_dpi'       => array('minimum' => self::CROP_DPI_MIN, 'maximum' => self::CROP_DPI_MAX),
			'max_image_edge' => array('minimum' => self::IMAGE_EDGE_MIN, 'maximum' => self::IMAGE_EDGE_MAX),
			'page_warning'   => array('minimum' => self::PAGE_WARNING_MIN, 'maximum' => self::PAGE_WARNING_MAX),
		);
	}

	public static function sanitize(mixed $value): array {
		$value = is_array($value) ? $value : array();
		if (! isset($value['max_pdf_mb'], $value['crop_dpi'], $value['max_image_edge'])) {
			foreach (self::defaults() as $key => $default) {
				$value[$key] ??= $default;
			}
		}

		return array(
			'max_pdf_mb'        => max(1, min(500, absint($value['max_pdf_mb'] ?? 50))),
			'retention_days'    => max(1, min(3650, absint($value['retention_days'] ?? 365))),
			'crop_dpi'          => max(self::CROP_DPI_MIN, min(self::CROP_DPI_MAX, absint($value['crop_dpi'] ?? 300))),
			'max_image_edge'    => max(self::IMAGE_EDGE_MIN, min(self::IMAGE_EDGE_MAX, absint($value['max_image_edge'] ?? 4000))),
			'page_warning'      => max(self::PAGE_WARNING_MIN, min(self::PAGE_WARNING_MAX, absint($value['page_warning'] ?? 200))),
			'network_grace'     => max(0, min(120, absint($value['network_grace'] ?? 30))),
			'purge_on_uninstall' => (bool) ($value['purge_on_uninstall'] ?? false),
		);
	}
}
