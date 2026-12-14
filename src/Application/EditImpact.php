<?php

declare(strict_types=1);

namespace PaperToQuiz\Application;

/** Compare persisted content, never a client assertion about the edited fields. */
final class EditImpact {
	public static function compare(array $published, array $draft, string $now): string {
		$before = $published['revision'];
		$after  = $draft['revision'];
		if (! $before || ! $after || ! $published['questions'] || ! $draft['questions']) {
			throw new \RuntimeException('Incomplete publication snapshot.');
		}
		if (self::content($before) !== self::content($after)
			|| self::questions($published['questions']) !== self::questions($draft['questions'])) {
			return 'new_group';
		}

		$old = $before['results_release_at_utc'];
		$new = $after['results_release_at_utc'];
		if ($old !== $new) {
			if (! $old || ! $new || 'scheduled' !== $before['feedback_timing']) {
				return 'new_group';
			}
			if ($old <= $now || $new <= $now || $new < $before['window_end_utc']) {
				return 'invalid_release';
			}
			return 'release';
		}
		return $before['title'] === $after['title'] && (string) $before['description'] === (string) $after['description'] ? 'unchanged' : 'details';
	}

	/** Return field names only. Question content and answer keys stay out of the diff. */
	public static function changes(array $published, array $draft): array {
		$before = self::content($published['revision']);
		$after  = self::content($draft['revision']);
		foreach (array('title', 'description', 'results_release_at_utc') as $field) {
			$before[$field] = (string) $published['revision'][$field];
			$after[$field]  = (string) $draft['revision'][$field];
		}
		$fields = array_keys(array_filter($after, static fn ($value, $key): bool => ($before[$key] ?? null) !== $value, ARRAY_FILTER_USE_BOTH));
		$old = self::questions($published['questions']);
		$new = self::questions($draft['questions']);
		if (count($old) !== count($new)) {
			$fields[] = 'questions';
		} else {
			foreach ($new as $index => $question) {
				foreach ($question as $key => $value) {
					if ($value !== ($old[$index][$key] ?? null)) {
						$fields[] = in_array($key, array('correct_option', 'points', 'alt_text'), true) ? $key : 'questions';
					}
				}
			}
		}
		return array_values(array_unique($fields));
	}

	/** Two edits can have the same impact but different questions or release times. */
	public static function token(array $record, ?array $published): string {
		$payload = wp_json_encode(array(
			$record['assessment']['status'],
			$record['revision'],
			$record['questions'],
			$published['revision'] ?? null,
			$published['questions'] ?? null,
		));
		if (false === $payload) {
			throw new \RuntimeException('Review data unavailable.');
		}
		return hash('sha256', $payload);
	}

	private static function content(array $row): array {
		// Ignore only identity, timestamps, derived labels and explicitly amendable fields.
		foreach (array('id', 'revision_no', 'lifecycle', 'created_at', 'published_at', 'title', 'description', 'results_release_at_utc',
			'class_name', 'class_color', 'class_status', 'subject_names', 'options_json', 'participant_fields_json', 'subject_ids_json') as $key) {
			unset($row[$key]);
		}
		// The editor materializes unchecked fields even on older records.
		$row['participant_fields'] = array_filter($row['participant_fields'], static fn ($field): bool => ! empty($field['enabled']) || ! empty($field['required']));
		ksort($row['participant_fields']);
		return $row;
	}

	private static function questions(array $questions): array {
		foreach ($questions as &$row) {
			unset($row['id'], $row['revision_id'], $row['client_key'], $row['created_at'], $row['updated_at'], $row['subject_name'], $row['subject_status']);
		}
		return $questions;
	}
}
