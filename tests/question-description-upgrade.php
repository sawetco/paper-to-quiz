<?php
/** Run seed with schema 1.2.0, then verify the candidate on the same disposable local site. */

use PaperToQuiz\Application\AssessmentService;
use PaperToQuiz\Application\AssetService;
use PaperToQuiz\Application\AttemptService;
use PaperToQuiz\Infrastructure\Crypto;
use PaperToQuiz\Infrastructure\Database;
use PaperToQuiz\Infrastructure\EncryptedStorage;

if (! defined('WP_CLI') || ! WP_CLI || 'local' !== wp_get_environment_type() || '1' !== getenv('PAPER_TO_QUIZ_ALLOW_REGRESSION')) {
	throw new RuntimeException('Requires disposable local WordPress.');
}
function ptq_description_check(bool $ok, string $message): void {
	if (! $ok) {
		throw new RuntimeException($message);
	}
}
function ptq_description_value($value) {
	if (is_wp_error($value)) {
		throw new RuntimeException($value->get_error_message() . ' ' . wp_json_encode($value->get_error_data()));
	}
	return $value;
}

$option = 'paper_to_quiz_question_description_fixture';
$phase = getenv('PTQ_UPGRADE_PHASE');
if (in_array($phase, array('retained', 'purged'), true)) {
	global $wpdb;
	$fixture = get_option($option);
	ptq_description_check(is_array($fixture) && ! defined('PAPER_TO_QUIZ_VERSION'), 'Requires the uninstalled synthetic fixture.');
	$table = $wpdb->prefix . 'paper_to_quiz_questions';
	if ('retained' === $phase) {
		$count = $wpdb->get_var($wpdb->prepare('SELECT COUNT(*) FROM %i WHERE alt_text IS NOT NULL', $table));
		ptq_description_check((int) $count >= 3, 'Uninstall without opt-in lost descriptions.');
	} else {
		$tables = $wpdb->get_col('SHOW TABLES');
		ptq_description_check(! empty($tables) && ! in_array($table, $tables, true), 'Opt-in did not remove questions and descriptions.');
	}
	echo "Uninstall check passed: " . $phase . "\n";
	return;
}

$db = new Database();
$storage = new EncryptedStorage();
$assets = new AssetService($db, $storage);
$assessments = new AssessmentService($db, $assets);
$attempts = new AttemptService($db, $assessments, new Crypto());
$descriptions = array(
	'Count the dots: one dot at left, one at center, one at right. A: 2, B: 3, C: 4, D: 5.',
	'Order the lengths: red 4 cm, blue 2 cm. Which is longer? A: red, B: blue, C: equal, D: unknown.',
	'Choose x where 2 < x < 4. A: 1, B: 2, C: 4, D: 3.',
	'Which shape has three sides? A: circle, B: square, C: triangle, D: pentagon.',
);
if ('seed' === $phase) {
	ptq_description_check('1.2.0' === PAPER_TO_QUIZ_DB_VERSION && ! get_option($option), 'Seed requires a fresh baseline.');
	$class = ptq_description_value($assessments->save_class('Alternative text fixture'));
	$subject = ptq_description_value($assessments->save_subject('Description fixture'));
	$settings = array('type' => 'exam', 'title' => 'Four image questions', 'class_id' => (int) $class['id'],
		'subject_ids' => array((int) $subject['id']), 'access_mode' => 'guest_allowed', 'options' => array('A','B','C','D'),
		'total_points' => 10000, 'allow_repeat' => true, 'result_visibility' => 'detailed', 'feedback_timing' => 'never',
		'window_start_utc' => gmdate('Y-m-d H:i:s', time() - HOUR_IN_SECONDS), 'window_end_utc' => gmdate('Y-m-d H:i:s', time() + DAY_IN_SECONDS));
	$record = ptq_description_value($assessments->save($settings, null, 1));
	$id = (int) $record['assessment']['id'];
	$revision = (int) $record['revision']['id'];
	ptq_description_value($assessments->set_source_asset($id, $assets->create_from_string("%PDF-1.4\n%%EOF", 'source_pdf', 'application/pdf')));
	$key = array();
	$hashes = array();
	foreach ($descriptions as $index => $description) {
		$image = imagecreatetruecolor(730, 85);
		$white = imagecolorallocate($image, 255, 255, 255);
		imagefill($image, 0, 0, $white);
		$ink = imagecolorallocate($image, 0, 0, 0);
		imagestring($image, 4, 5, 8, $description, $ink);
		ob_start();
		imagepng($image);
		$png = ob_get_clean();
		$q = ptq_description_value($assessments->save_question($revision, array('client_key' => wp_generate_uuid4(), 'ordinal' => $index + 1, 'page' => 1,
			'subject_id' => (int) $subject['id'], 'crop' => array('x' => 0, 'y' => 0, 'width' => 1, 'height' => 1)),
			$assets->create_from_string($png, 'question_image', 'image/png'), $assets->create_from_string($png, 'question_thumb', 'image/png')));
		$key[] = array('id' => (int) $q['id'], 'correct_option' => array('B','A','D','C')[$index], 'points' => 2500);
		$hashes[] = hash('sha256', $png);
	}
	ptq_description_value($assessments->update_answer_key($revision, $key));
	ptq_description_value($assessments->publish($id));
	$old = ptq_description_value($attempts->start($id, array()));
	$page = ptq_description_value(wp_insert_post(array('post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Local image descriptions', 'post_content' => '[paper_to_quiz id="' . $id . '"]'), true));
	ptq_description_check(add_option($option, compact('id','revision','settings','key','old','hashes','page'), '', false), 'Seed state was not saved.');
	echo "Baseline ready\n";
	return;
}

ptq_description_check('verify' === $phase && '1.3.0' === get_option('paper_to_quiz_db_version'), 'Upgrade required.');
$fixture = get_option($option);
ptq_description_check(is_array($fixture), 'Baseline fixture missing.');
$id = $fixture['id'];
$old = $fixture['old'];
foreach ($assessments->questions($fixture['revision'], true) as $q) {
	ptq_description_check(array_key_exists('alt_text', $q) && null === $q['alt_text'], 'Existing row did not upgrade to NULL.');
}
$draft = ptq_description_value($assessments->save($fixture['settings'], $id, 1));
$revision = (int) $draft['revision']['id'];
$key = $fixture['key'];
foreach ($draft['questions'] as $index => $q) {
	$key[$index]['id'] = (int) $q['id'];
}
$save_key = static function (array $items) use ($revision): WP_REST_Response {
	wp_set_current_user(1);
	$request = new WP_REST_Request('PUT', '/paper-to-quiz/v1/admin/revisions/' . $revision . '/answer-key');
	$request->set_header('X-WP-Nonce', wp_create_nonce('wp_rest'));
	$request->set_header('Content-Type', 'application/json');
	$request->set_body(wp_json_encode(array('questions' => $items)));
	try {
		return rest_do_request($request);
	} finally {
		wp_set_current_user(0);
	}
};
$authored = $key;
foreach ($descriptions as $i => $text) {
	$authored[$i]['alt_text'] = $text;
}
$saved = $save_key($authored);
ptq_description_check(200 === $saved->get_status(), 'Teacher save failed: ' . wp_json_encode($saved->get_data()));
$invalid = $authored;
$invalid[0]['alt_text'] = 'Must roll back';
$invalid[3]['alt_text'] = array('not text');
ptq_description_check($save_key($invalid)->get_status() >= 400, 'Invalid type accepted.');
$key[3]['alt_text'] = '';
ptq_description_check(200 === $save_key($key)->get_status(), 'Omission/clear failed.');
ptq_description_value($assessments->publish($id));
$started = ptq_description_value($attempts->start($id, array()));
foreach ($started['questions'] as $i => $q) {
	ptq_description_check(($q['altText'] ?? null) === ($i < 3 ? $descriptions[$i] : null), 'Published text mismatch.');
	ptq_description_check(! array_key_exists('correctOption', $q) && ! array_key_exists('correct_option', $q), 'Answer key exposed.');
}
$next = ptq_description_value($assessments->save($fixture['settings'], $id, 1));
ptq_description_check($next['questions'][0]['alt_text'] === $descriptions[0], 'Draft clone lost the description.');
// Publish a later description and a different key. The previous attempt must still grade and render against its own revision.
$new_key = $key;
foreach ($next['questions'] as $i => $question) {
	$new_key[$i]['id'] = (int) $question['id'];
}
$new_key[0]['alt_text'] = 'Count the dots at left, center and right. A: 2, B: 3, C: 4, D: 5.';
$new_key[0]['correct_option'] = 'C';
ptq_description_value($assessments->update_answer_key((int) $next['revision']['id'], $new_key));
ptq_description_value($assessments->publish($id));
$attempts = new AttemptService($db, $assessments, new Crypto());
$previous = ptq_description_value($attempts->state($started['public_id'], $started['token']));
ptq_description_check($started['revision_id'] === $previous['revision_id'] && $started['questions'] === $previous['questions'], 'Authored attempt changed after publication.');
$previous_answers = array();
foreach ($key as $item) {
	$previous_answers[] = array('question_id' => $item['id'], 'option' => $item['correct_option']);
}
$review = ptq_description_value($attempts->submit($started['public_id'], $started['token'], false, wp_generate_uuid4(), $previous_answers));
ptq_description_check(10000 === $review['score'] && $descriptions[0] === $review['answers'][0]['alt_text'] && null === $review['answers'][0]['correct_option'], 'The earlier description, score or key visibility changed.');
$answers = array();
$state = ptq_description_value($attempts->state($old['public_id'], $old['token']));
ptq_description_check($state['revision_id'] === $old['revision_id'] && $state['questions'] === $old['questions'], 'Old attempt state changed.');
foreach ($fixture['key'] as $i => $item) {
	$file = ptq_description_value($attempts->question_asset($old['public_id'], $old['token'], $item['id']));
	ptq_description_check(hash('sha256', $storage->get_contents($file['storage_key'], 'question_image')) === $fixture['hashes'][$i], 'Original image changed.');
	$answers[] = array('question_id' => $item['id'], 'option' => $item['correct_option']);
}
$result = ptq_description_value($attempts->submit($old['public_id'], $old['token'], false, wp_generate_uuid4(), $answers));
ptq_description_check(10000 === $result['score'] && ! $result['answer_key_visible'] && 4 === count($result['answers']), 'Old result mismatch.');
foreach ($result['answers'] as $row) {
	ptq_description_check(null === $row['alt_text'] && null === $row['correct_option'] && null === $row['awarded_points'], 'Old review disclosed new text or grading.');
}
echo 'PTQ_DESCRIPTION_PAGE=' . (int) $fixture['page'] . "\n";
