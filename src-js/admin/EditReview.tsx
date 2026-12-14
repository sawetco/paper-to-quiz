import { formatDuration } from '../shared/format';
import { __ } from '@wordpress/i18n';
import type { AssessmentRecord } from '../types';

export type PublicationMode = 'current' | 'new_group' | 'separate';

const labels: Record< string, string > = {
	title: __( 'Title', 'paper-to-quiz' ),
	description: __( 'Description', 'paper-to-quiz' ),
	class_id: __( 'Class', 'paper-to-quiz' ),
	subject_ids: __( 'Subjects', 'paper-to-quiz' ),
	source_asset_id: __( 'Source PDF', 'paper-to-quiz' ),
	options: __( 'Answer options', 'paper-to-quiz' ),
	questions: __( 'Question content or order', 'paper-to-quiz' ),
	alt_text: __( 'Image descriptions', 'paper-to-quiz' ),
	points: __( 'Question points', 'paper-to-quiz' ),
	total_points: __( 'Total points', 'paper-to-quiz' ),
	correct_option: __( 'Answer key', 'paper-to-quiz' ),
	feedback_timing: __( 'Answer feedback', 'paper-to-quiz' ),
	result_visibility: __( 'Result details', 'paper-to-quiz' ),
	results_release_at_utc: __( 'Result release', 'paper-to-quiz' ),
	participant_fields: __( 'Participant information', 'paper-to-quiz' ),
	allow_repeat: __( 'Retakes', 'paper-to-quiz' ),
	ranking_enabled: __( 'Ranking', 'paper-to-quiz' ),
	ranking_list_enabled: __( 'Participant list', 'paper-to-quiz' ),
	duration_seconds: __( 'Duration', 'paper-to-quiz' ),
	window_start_utc: __( 'Start time', 'paper-to-quiz' ),
	window_end_utc: __( 'End time', 'paper-to-quiz' ),
	access_mode: __( 'Access', 'paper-to-quiz' ),
};

const timeKeys = [
	'window_start_utc',
	'window_end_utc',
	'duration_seconds',
	'results_release_at_utc',
] as const;
type Schedule = {
	window_start_utc: string;
	window_end_utc: string;
	duration_seconds: number | null;
	results_release_at_utc: string;
};

function scheduleLabel( value: string | number | null ) {
	if ( typeof value !== 'string' ) {
		return value
			? formatDuration( value )
			: __( 'No time limit', 'paper-to-quiz' );
	}
	return value
		? new Date( value ).toLocaleString(
				document.documentElement.lang || undefined,
				{
					day: 'numeric',
					month: 'short',
					year: 'numeric',
					hour: '2-digit',
					minute: '2-digit',
				}
			)
		: __( 'No scheduled time', 'paper-to-quiz' );
}

export function publicationClosed( record: AssessmentRecord ) {
	const end = record.revision.window_end_utc;
	return Boolean(
		record.impact === 'new_group' &&
		record.assessment.type === 'exam' &&
		record.revision.allow_repeat !== '1' &&
		end &&
		record.review &&
		end <= record.review.server_time
	);
}

export function EditImpactSummary( {
	record,
	fields,
	schedule,
	original,
	restore,
	preview,
	closed,
	separate,
	ranked,
	hidden,
}: {
	record: AssessmentRecord;
	fields: string[];
	schedule: Schedule;
	original: Schedule;
	restore?: () => void;
	preview: NonNullable< AssessmentRecord[ 'impact' ] >;
	closed: boolean;
	separate: boolean;
	ranked: boolean;
	hidden: boolean;
} ) {
	const exam = record.assessment.type === 'exam';
	const changedTime = fields.includes( 'results_release_at_utc' );
	const split = preview === 'new_group';
	const listOpen =
		( record.review?.published || record.revision ).ranking_list_enabled ===
		'1';
	const release = schedule.results_release_at_utc;
	const times = timeKeys.filter( ( key ) => fields.includes( key ) );
	const other = fields.filter(
		( key ) => ! times.some( ( time ) => time === key )
	);
	const canRestore = times.filter(
		( key ) => key !== 'results_release_at_utc'
	);
	let restoreLabel: string = __(
		'Restore the published schedule and duration',
		'paper-to-quiz'
	);
	if ( canRestore.length === 1 ) {
		const actions = {
			window_start_utc: __( 'Restore start time', 'paper-to-quiz' ),
			window_end_utc: __( 'Restore end time', 'paper-to-quiz' ),
			duration_seconds: __( 'Restore duration', 'paper-to-quiz' ),
		};
		restoreLabel = actions[ canRestore[ 0 ] ];
	}
	const messages: string[] = [];
	if ( separate ) {
		messages.push(
			__(
				'The changes will be saved in a new draft. The original link, results and participant list stay as they are. Students will not see the draft until you publish and share it.',
				'paper-to-quiz'
			)
		);
	} else if ( preview === 'unavailable' ) {
		messages.push(
			__(
				'The comparison is unavailable. Reload before publishing.',
				'paper-to-quiz'
			)
		);
	} else if ( preview === 'invalid_release' ) {
		messages.push(
			__(
				'Only a pending release can be moved. Choose a future time at or after the end of the exam.',
				'paper-to-quiz'
			)
		);
	} else if ( preview === 'unchanged' ) {
		messages.push(
			__(
				'No changes to the published activity. Scores and rankings stay as they are.',
				'paper-to-quiz'
			)
		);
	} else if ( ! split ) {
		if ( preview === 'release' ) {
			messages.push(
				hidden
					? __(
							'The scheduled time changes for everyone in this group. Results will remain hidden while “Hide results” is selected.',
							'paper-to-quiz'
						)
					: __(
							'Students who finished and those still working will see results at the new time. Scores and rankings stay together.',
							'paper-to-quiz'
						)
			);
			messages.push(
				closed
					? __(
							'The exam stays closed. Students cannot submit again.',
							'paper-to-quiz'
						)
					: __(
							'The exam end time and individual deadlines stay the same.',
							'paper-to-quiz'
						)
			);
		} else {
			messages.push(
				exam
					? __(
							'This updates the existing exam. Scores, rankings and deadlines stay the same.',
							'paper-to-quiz'
						)
					: __(
							'This updates the existing test. Previous answers and scores stay the same.',
							'paper-to-quiz'
						)
			);
		}
	} else {
		messages.push(
			exam && ranked
				? __(
						'New participants will be ranked separately. They cannot be added to the previous ranking.',
						'paper-to-quiz'
					)
				: __(
						'New attempts use the new version. Earlier scores stay in their original group.',
						'paper-to-quiz'
					)
		);
		messages.push(
			__(
				'Students already working keep their questions, scoring and deadlines. Previous scores are not recalculated.',
				'paper-to-quiz'
			)
		);
		if ( fields.includes( 'ranking_enabled' ) && ! ranked ) {
			messages.push(
				__( 'New attempts will not be ranked.', 'paper-to-quiz' )
			);
		}
		if ( listOpen ) {
			messages.push(
				__(
					'The current shortcode will stop showing the old participant list.',
					'paper-to-quiz'
				)
			);
		}
		if ( changedTime && ! release ) {
			messages.push(
				__(
					'New students no longer have a scheduled release. Earlier submissions remain subject to the original release time.',
					'paper-to-quiz'
				)
			);
		} else if ( changedTime ) {
			messages.push(
				__(
					'Earlier releases cannot be brought forward by a new version. A later release can delay earlier results.',
					'paper-to-quiz'
				)
			);
		}
		if (
			fields.some( ( key ) =>
				[
					'result_visibility',
					'feedback_timing',
					'ranking_enabled',
				].includes( key )
			)
		) {
			messages.push(
				__(
					'The new display settings also apply when past students reopen their results.',
					'paper-to-quiz'
				)
			);
		}
		if ( fields.includes( 'access_mode' ) ) {
			messages.push(
				__(
					'The new access rule also applies to the current link.',
					'paper-to-quiz'
				)
			);
		}
	}
	return (
		<div className="ptq-impact" tabIndex={ -1 }>
			<strong>
				{ separate
					? __( 'What will be copied?', 'paper-to-quiz' )
					: __( 'What happens on this link?', 'paper-to-quiz' ) }
			</strong>
			{ other.length > 0 && (
				<p className="ptq-change-fields">
					{ other
						.map(
							( key ) =>
								labels[ key ] ||
								__( 'Other settings', 'paper-to-quiz' )
						)
						.join( ' · ' ) }
				</p>
			) }
			{ times.map( ( key ) => (
				<div className="ptq-time-change" key={ key }>
					<span>{ labels[ key ] }</span>
					<s>
						<span className="screen-reader-text">
							{ __( 'Published value', 'paper-to-quiz' ) }{ ' ' }
						</span>
						{ scheduleLabel( original[ key ] ) }
					</s>
					<span aria-hidden="true">→</span>
					<b>
						<span className="screen-reader-text">
							{ __( 'New value', 'paper-to-quiz' ) }{ ' ' }
						</span>
						{ scheduleLabel( schedule[ key ] ) }
					</b>
				</div>
			) ) }
			{ restore && canRestore.length > 0 && (
				<button
					type="button"
					className="ptq-restore-time"
					onClick={ ( event ) => {
						event.currentTarget
							.closest< HTMLElement >( '.ptq-impact' )
							?.focus( { preventScroll: true } );
						restore();
					} }
				>
					{ restoreLabel }
				</button>
			) }
			<div role="status">
				{ messages.map( ( message ) => (
					<p key={ message }>{ message }</p>
				) ) }
			</div>
		</div>
	);
}

export function PublicationOptions( {
	record,
	mode,
	choose,
	busy,
}: {
	record: AssessmentRecord;
	mode: PublicationMode | undefined;
	choose: ( value: PublicationMode ) => void;
	busy: boolean;
} ) {
	const split = record.impact === 'new_group';
	const closed = publicationClosed( record );
	const sameLink = split ? 'new_group' : 'current';
	const exam = record.assessment.type === 'exam';
	const live = record.review?.published;
	const reopens =
		exam &&
		live?.window_end_utc &&
		live.window_end_utc <= record.review!.server_time &&
		! closed &&
		split;
	let sameDescription: string = __(
		'Keep this shortcode and the existing result group.',
		'paper-to-quiz'
	);
	if ( split ) {
		sameDescription = exam
			? __(
					'Keep the shortcode. New attempts form a separate result group.',
					'paper-to-quiz'
				)
			: __(
					'Keep the shortcode. Future attempts use the changed test.',
					'paper-to-quiz'
				);
	}
	if ( closed ) {
		sameDescription = __(
			'This exam has ended. Set a future end time or save a separate draft.',
			'paper-to-quiz'
		);
	}
	if ( reopens ) {
		sameDescription = __(
			'This reopens the current link for new attempts, subject to the new schedule. Previous scores stay separate.',
			'paper-to-quiz'
		);
	}
	return (
		<fieldset className="ptq-publication-choices" disabled={ busy }>
			<legend>
				{ __(
					'How do you want to save these changes?',
					'paper-to-quiz'
				) }
			</legend>
			<div>
				<label htmlFor="ptq-mode-main">
					<input
						id="ptq-mode-main"
						type="radio"
						name="ptq-mode"
						checked={ mode === sameLink }
						disabled={ closed }
						onChange={ () => choose( sameLink ) }
					/>
					<strong>
						{ split
							? __( 'Publish a new version', 'paper-to-quiz' )
							: __(
									'Update the current version',
									'paper-to-quiz'
								) }
					</strong>
					<span>{ sameDescription }</span>
				</label>
				<label htmlFor="ptq-mode-copy">
					<input
						id="ptq-mode-copy"
						type="radio"
						name="ptq-mode"
						checked={ mode === 'separate' }
						onChange={ () => choose( 'separate' ) }
					/>
					<strong>
						{ __( 'Save as a separate draft', 'paper-to-quiz' ) }
					</strong>
					<span>
						{ __(
							'Leave the live version and its results untouched. Keep the PDF, questions and edits in a new draft with its own shortcode.',
							'paper-to-quiz'
						) }
					</span>
				</label>
			</div>
		</fieldset>
	);
}
