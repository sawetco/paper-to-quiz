<?php
/** Disposable WordPress regression. Uses only the synthetic browser fixtures. */

if ('local' !== wp_get_environment_type() || '1' !== getenv('PAPER_TO_QUIZ_ALLOW_E2E')) {
	throw new RuntimeException('Disposable local fixtures required.');
}

require __DIR__ . '/e2e-fixture.php';
global $wpdb;
$check = static function ($ok, string $label): void {
	if (! $ok || is_wp_error($ok)) {
		throw new RuntimeException($label . (is_wp_error($ok) ? ' ' . $ok->get_error_message() : ''));
	}
};
wp_set_current_user(0);
$id = (int) $wpdb->get_var($wpdb->prepare('SELECT assessment_id FROM %i WHERE title=%s AND lifecycle=%s', $db->table('revisions'), 'PTQ E2E Ranking public', 'published'));
$original = $service->get($id, true);
$rid = (int) $original['revision']['id'];
$clock = static function (array $fields) use ($wpdb, $db, $rid, $check): void {
	$check(false !== $wpdb->update($db->table('revisions'), $fields, array('id' => $rid)), 'Fixture clock');
};
$day = gmdate('Y-m-d', time() + DAY_IN_SECONDS);
$clock(array('results_release_at_utc' => $day . ' 17:00:00', 'result_visibility' => 'detailed'));
$start = static function ($name) use ($attempt_service, $id, $check) {
	$attempt = $attempt_service->start($id, array('first_name' => $name, 'last_name' => 'Example'));
	$check($attempt, 'Start');
	return $attempt;
};
$finish = static function ($a) use ($attempt_service, $original, $check) {
	$items = array_map(static fn ($q) => array('question_id' => (int) $q['id'], 'option' => 'A'), $original['questions']);
	$result = $attempt_service->submit($a['public_id'], $a['token'], false, wp_generate_uuid4(), $items);
	$check($result, 'Submit');
	return $result;
};
$finished = $start('Ada');
$finish($finished);
$ongoing = $start('Bora');
$late = $start('Cem');
$check($wpdb->update($db->table('attempts'), array('deadline_at' => gmdate('Y-m-d H:i:s', time() - HOUR_IN_SECONDS)), array('public_id' => $late['public_id'])), 'Late clock');
$check(! $finish($late)['ranking_eligible'], 'Late exclusion');
$save = static function (array $fields) use ($service, $id, $check) {
	$r = $service->get($id, true)['revision'];
	$draft = $service->save(array_replace($r, $fields), $id, 1);
	$check($draft, 'Save');
	return $draft;
};
$apply = static function (array $fields, string $impact) use ($save, $service, $check, $id, $rid) {
	$d = $save($fields);
	$check($impact === $service->edit_impact($d), 'Expected ' . $impact . ', got ' . $service->edit_impact($d));
	$saved = $service->publish_reviewed($id, $impact);
	$check($saved, 'Apply');
	$check((int) $saved['revision']['id'] === $rid && ! $saved['assessment']['current_draft_revision_id'], 'Group unchanged');
};
foreach (array(
	array('results_release_at_utc' => null, 'feedback_timing' => 'after_submit'),
	array('window_start_utc' => gmdate('Y-m-d H:i:s', time() - 300)),
	array('window_end_utc' => gmdate('Y-m-d H:i:s', time() + 300)),
	array('duration_seconds' => 1200, 'results_release_at_utc' => $day . ' 17:30:00'),
) as $separate) {
	$check('new_group' === $service->edit_impact($save($separate)), 'Schedule or access change cannot be a release correction');
	$check(is_wp_error($service->publish_reviewed($id, 'release')), 'Rejected stale release preview');
}
$check('invalid_release' === $service->edit_impact($save(array('results_release_at_utc' => gmdate('Y-m-d H:i:s', time() - 60)))), 'Immediate release is not a clock correction');
$check(is_wp_error($service->publish($id)), 'Early release cannot bypass checks with the legacy endpoint');
$review_a = $service->edit_review($save(array('results_release_at_utc' => $day . ' 17:15:00')));
$review_b = $service->edit_review($save(array('results_release_at_utc' => $day . ' 17:30:00')));
$check(array('results_release_at_utc') === $review_b['changes'], 'Only the release changes');
$check(is_wp_error($service->publish_reviewed($id, 'release', $review_a['token'], 'current')), 'Same-impact stale publish rejected');
$check(is_wp_error($service->publish_reviewed($id, 'release', $review_b['token'], 'new_group')), 'Time-only edit cannot split participants');
$check(is_wp_error($service->separate_draft($id, 1, $review_a['token'])), 'Stale separate draft rejected');
$check($service->publish_reviewed($id, 'release', $review_b['token'], 'current'), 'Pending release corrected');
$check((int) $service->get($id, true)['revision']['id'] === $rid, 'Same release group');
echo "PASS stale review with same impact and incompatible publication mode refused\n";
$finish($ongoing);
foreach (array($finished, $ongoing, $late) as $a) {
	$r = $attempt_service->result($a['public_id'], $a['token']);
	$check(strtotime($r['release_at']) === strtotime($day . ' 17:30:00 UTC') && $r['release_pending'] && ! isset($r['score']), 'All attempts observe the corrected time');
}
echo "PASS release removal, immediate disclosure, start, end, duration and mixed edits distinguished\n";

$apply(array(), 'unchanged');
$apply(array('description' => 'Second edition', 'title' => 'PTQ E2E Ranking public corrected'), 'details');
$clock(array('window_end_utc' => gmdate('Y-m-d H:i:s', time() - 120)));
$apply(array('results_release_at_utc' => $day . ' 17:45:00'), 'release');
$check(is_wp_error($attempt_service->start($id, array('first_name' => 'Closed', 'last_name' => 'Example'))), 'Closed exam stayed closed');
$read = static fn ($a) => $attempt_service->result($a['public_id'], $a['token']);
$report = static fn () => (int) $attempt_service->admin_results(array('assessment_id' => $id))['subject_analytics'][0]['participant_count'];
$list = static fn () => $attempt_service->ranking_list($id, 1, 100, '');
foreach (array($finished, $ongoing, $late) as $a) {
	$r = $read($a);
	$check($r['release_pending'] && ! array_intersect(array('score', 'ranking', 'answers'), array_keys($r)) && ! $r['answer_key_visible'], 'No early disclosure');
}
$check(is_wp_error($list()) && 23 === $report(), 'Before release');
$clock(array('results_release_at_utc' => gmdate('Y-m-d H:i:s', time() - 30)));
foreach (array($finished, $ongoing) as $a) {
	$r = $read($a);
	$check(10000 === $r['score'] && 'A' === $r['answers'][0]['correct_option'] && 23 === (int) $r['ranking']['total'], 'Released score, answer and ranking');
}
$check(empty($read($late)['ranking']) && 23 === $report() && 23 === (int) $list()['total'], 'Consistent ranks');
echo "PASS 20:00 -> 20:30 TRT; details, unchanged, closed, hidden/released, 23 eligible + 1 late\n";
$clock(array('window_end_utc' => gmdate('Y-m-d H:i:s', time() + 900), 'results_release_at_utc' => $day . ' 17:00:00'));
$old = $start('Deniz');
$draft = $save(array('results_release_at_utc' => $day . ' 17:30:00'));
$items = array();
foreach ($draft['questions'] as $i => $question) {
	$items[] = array('id' => (int) $question['id'], 'correct_option' => 'B', 'points' => $i ? 4000 : 6000);
}
$check($service->update_answer_key((int) $draft['revision']['id'], $items), 'New key');
$check(is_wp_error($service->publish_reviewed($id, 'release')), 'Reject stale release-only review');
$review = $service->edit_review($service->get($id));
$check(in_array('correct_option', $review['changes'], true) && in_array('points', $review['changes'], true), 'Scoring changes listed');
$check(is_wp_error($service->publish_reviewed($id, 'new_group', $review['token'], 'current')), 'Mixed changes cannot overwrite');
// Fail after copying files and questions but before publishing the new draft pointer.
$fault_db = new \PaperToQuiz\Infrastructure\Database($wpdb, static fn ($operation, $write) => 'separate_draft_pointer' === $operation ? false : $write());
$fault = new \PaperToQuiz\Application\AssessmentService($fault_db, $assets, $terms, $purge);
$totals = static function () use ($db, $wpdb): array {
	return array(
		$wpdb->get_var($wpdb->prepare('SELECT COUNT(*) FROM %i', $db->table('assessments'))),
		$wpdb->get_var($wpdb->prepare('SELECT COUNT(*) FROM %i', $db->table('questions'))),
		$wpdb->get_var($wpdb->prepare('SELECT SUM(ref_count) FROM %i', $db->table('assets'))),
	);
};
$before = $totals();
$failure = $fault->separate_draft($id, 1, $review['token']);
$check(is_wp_error($failure) && 'paper_to_quiz_separate_failed' === $failure->get_error_code(), 'Fail draft pointer update safely');
$check($before === $totals() && $review['token'] === $service->edit_review($service->get($id))['token'], 'Rollback copy, file counts and original draft');
echo "PASS separate draft rollback after pointer write failure\n";
$separate = $service->separate_draft($id, 1, $review['token']);
$check($separate, 'Save reviewed changes separately');
$copy_id = (int) $separate['assessment']['id'];
$check($copy_id !== $id && 'draft' === $separate['assessment']['status'] && ! $separate['assessment']['published_revision_id'], 'Independent unpublished draft');
$check($separate['revision']['source_asset_id'] === $draft['revision']['source_asset_id'] && 'B' === $separate['questions'][0]['correct_option'] && (int) $separate['questions'][0]['points'] === 6000 && $separate['questions'][0]['main_asset_id'] === $draft['questions'][0]['main_asset_id'], 'PDF, crops, key and points retained');
$check(is_wp_error($service->separate_draft($id, 1, $review['token'])), 'Duplicate save prevented');
$check((int) $service->get($id)['revision']['id'] === $rid && 'A' === $service->get($id)['questions'][0]['correct_option'], 'Original still current');
$check($service->trash($copy_id), 'Trash independent copy');
$check($service->purge($copy_id), 'Independent copy removed safely');
$draft = $save(array('results_release_at_utc' => $day . ' 17:30:00'));
foreach ($draft['questions'] as $i => $question) {
	$items[$i]['id'] = (int) $question['id'];
}
$check($service->update_answer_key((int) $draft['revision']['id'], $items), 'New key after copy');
$review = $service->edit_review($service->get($id));
$new = $service->publish_reviewed($id, 'new_group', $review['token'], 'new_group');
echo "PASS reviewed separate draft, original retained, replay refused, independent purge\n";
$check($new, 'New group');
$check((int) $new['revision']['id'] !== $rid, 'Group changed');
$finish($old);
$check('A' === $service->questions($rid, true)[0]['correct_option'] && 'B' === $new['questions'][0]['correct_option'], 'Original questions retained');
$check(10000 === (int) $wpdb->get_var($wpdb->prepare('SELECT score FROM %i WHERE public_id=%s AND revision_id=%d', $db->table('attempts'), $old['public_id'], $rid)), 'In-progress score retained');
echo "PASS mixed release/key/points, separate group, original pending attempt scored against A\n";
