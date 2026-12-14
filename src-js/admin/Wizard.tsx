import type { ReactNode } from 'react';
import {
	EditorSections,
	SectionIcon,
	initialSection,
	fieldSection,
	type SectionId,
} from './EditorSections';
import { EditorTour } from './EditorTour';
import {
	createPortal,
	lazy,
	Suspense,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import {
	Button,
	CheckboxControl,
	Notice,
	RadioControl,
	SelectControl,
	Spinner,
	TextareaControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import type {
	AccessMode,
	AssessmentRecord,
	AssessmentType,
	FeedbackTiming,
	ResultVisibility,
	Term,
} from '../types';
import { api, ApiError, uploadPdf } from './api';
import { ConfirmationDialog } from './ConfirmationDialog';
import { BusyLabel, LoadingRegion } from './BusyLabel';
import { feedbackTimingForRelease, normalizeExamPolicy } from './policy';
import { formatDuration } from '../shared/format';
import { useAuthenticatedBlobUrl } from '../shared/useAuthenticatedBlobUrl';
import {
	EditImpactSummary,
	PublicationOptions,
	publicationClosed,
	type PublicationMode,
} from './EditReview';
import { loadActiveTerms } from './terms';

const LazyPdfEditor = lazy( () =>
	import(
		/* webpackChunkName: "admin-pdf-editor" */
		'./PdfEditor'
	).then( ( module ) => ( {
		default: module.PdfEditor,
	} ) )
);

const steps = [
	__( 'Information', 'paper-to-quiz' ),
	__( 'PDF upload', 'paper-to-quiz' ),
	__( 'Select questions', 'paper-to-quiz' ),
	__( 'Answer key', 'paper-to-quiz' ),
	__( 'Review and publish', 'paper-to-quiz' ),
];
const reviewStep = steps.length - 1;
const participantLabels: Record< string, string > = {
	first_name: __( 'First name', 'paper-to-quiz' ),
	last_name: __( 'Last name', 'paper-to-quiz' ),
	school: __( 'School name', 'paper-to-quiz' ),
	class_section: __( 'Class and section', 'paper-to-quiz' ),
	email: __( 'Email', 'paper-to-quiz' ),
	phone: __( 'Phone', 'paper-to-quiz' ),
};

type Draft = {
	type: AssessmentType;
	title: string;
	description: string;
	class_id: number;
	subject_ids: number[];
	access_mode: AccessMode;
	options: string[];
	total_points: number;
	duration_seconds: number | null;
	window_start_utc: string;
	window_end_utc: string;
	results_release_at_utc: string;
	allow_repeat: boolean;
	ranking_enabled: boolean;
	ranking_list_enabled: boolean;
	feedback_timing: FeedbackTiming;
	result_visibility: ResultVisibility;
	participant_fields: Record<
		string,
		{ enabled: boolean; required: boolean }
	>;
};

function emptyDraft( type: AssessmentType ): Draft {
	return {
		type,
		title: '',
		description: '',
		class_id: 0,
		subject_ids: [],
		access_mode: 'guest_allowed',
		options: [ 'A', 'B', 'C', 'D' ],
		total_points: 10000,
		duration_seconds: null,
		window_start_utc: '',
		window_end_utc: '',
		results_release_at_utc: '',
		allow_repeat: type === 'test',
		ranking_enabled: false,
		ranking_list_enabled: false,
		feedback_timing: 'after_submit',
		result_visibility: 'summary',
		participant_fields: Object.fromEntries(
			Object.keys( participantLabels ).map( ( key ) => [
				key,
				{ enabled: false, required: false },
			] )
		),
	};
}

function validateDraft(
	draft: Draft
): { message: string; field: string } | null {
	const contentName: string =
		draft.type === 'exam'
			? __( 'Exam', 'paper-to-quiz' )
			: __( 'Test', 'paper-to-quiz' );
	if ( ! draft.title.trim() ) {
		return {
			message: sprintf(
				/* translators: %s: Item type. */
				__( 'Enter a %s name.', 'paper-to-quiz' ),
				contentName
			),
			field: 'ptq-title',
		};
	}
	if ( draft.class_id < 1 ) {
		return {
			message: __( 'Select a class.', 'paper-to-quiz' ),
			field: 'ptq-class',
		};
	}
	if ( draft.subject_ids.length < 1 ) {
		return {
			message: __( 'Select at least one subject.', 'paper-to-quiz' ),
			field: 'ptq-subject-list',
		};
	}
	if ( ! Number.isFinite( draft.total_points ) || draft.total_points < 100 ) {
		return {
			message: __( 'Total points must be at least 1.', 'paper-to-quiz' ),
			field: 'ptq-total-points',
		};
	}
	if ( draft.type === 'exam' ) {
		if ( ! draft.allow_repeat && ! draft.window_start_utc ) {
			return {
				message: __( 'Enter the exam start date.', 'paper-to-quiz' ),
				field: 'ptq-window-start',
			};
		}
		if ( ! draft.allow_repeat && ! draft.window_end_utc ) {
			return {
				message: __( 'Enter the exam end date.', 'paper-to-quiz' ),
				field: 'ptq-window-end',
			};
		}
		if (
			! draft.allow_repeat &&
			new Date( draft.window_end_utc ).getTime() <=
				new Date( draft.window_start_utc ).getTime()
		) {
			return {
				message: __(
					'The exam end date must be after the start date.',
					'paper-to-quiz'
				),
				field: 'ptq-window-end',
			};
		}
	}
	return null;
}

export function Wizard( {
	assessmentId,
	initialType,
	initialStep = 0,
	onClose,
	onComplete,
}: {
	assessmentId?: number;
	initialType: AssessmentType;
	initialStep?: number;
	onClose: () => void;
	onComplete: ( message: string, published: AssessmentRecord ) => void;
} ) {
	const replay = useRef< HTMLButtonElement >( null );
	const [ training, setTraining ] = useState(
		! assessmentId &&
			new URLSearchParams( location.search ).get( 'tour' ) === '1'
	);
	const helpSlot = document.getElementById( 'screen-meta-links' );
	const replayButton = (
		<Button
			ref={ replay }
			className="ptq-replay"
			variant="secondary"
			onClick={ () => setTraining( true ) }
		>
			<span
				className="dashicons dashicons-controls-play"
				aria-hidden="true"
			/>
			{ __( 'Replay tutorial', 'paper-to-quiz' ) }
		</Button>
	);
	function endTraining() {
		setTraining( false );
		const url = new URL( location.href );
		url.searchParams.delete( 'tour' );
		window.history.replaceState( null, '', url );
		requestAnimationFrame( () => replay.current?.focus() );
	}
	const [ id, setId ] = useState( assessmentId );
	const [ step, setStep ] = useState( initialStep );
	const [ section, setSection ] = useState< SectionId >( () =>
		initialSection( initialType )
	);
	const editorHeading = useRef< HTMLHeadingElement >( null );
	const errorNotice = useRef< HTMLDivElement >( null );
	const [ termsReady, setTermsReady ] = useState( false );
	const lastStep = useRef( initialStep );
	useEffect( () => {
		if ( ! assessmentId ) {
			return;
		}
		const followLink = () => setSection( initialSection( initialType ) );
		window.addEventListener( 'hashchange', followLink );
		return () => window.removeEventListener( 'hashchange', followLink );
	}, [ assessmentId, initialType ] );
	function openSection( next: SectionId ) {
		setSection( next );
		if (
			assessmentId &&
			new URLSearchParams( location.search ).has( 'assessment' )
		) {
			const url = new URL( location.href );
			url.hash = next;
			window.history.replaceState( window.history.state, '', url );
		}
	}
	useEffect( () => {
		if ( lastStep.current === step ) {
			return;
		}
		lastStep.current = step;
		editorHeading.current?.focus( { preventScroll: true } );
		editorHeading.current?.scrollIntoView( { block: 'start' } );
	}, [ step ] );

	const [ draft, setDraft ] = useState< Draft >( emptyDraft( initialType ) );
	const [ record, setRecord ] = useState< AssessmentRecord | null >( null );
	const [ classes, setClasses ] = useState< Term[] >( [] );
	const [ subjects, setSubjects ] = useState< Term[] >( [] );
	const [ loading, setLoading ] = useState( Boolean( assessmentId ) );
	const [ savingStep, setSavingStep ] = useState< number | null >( null );
	const [ error, setError ] = useState( '' );
	useEffect( () => {
		if ( error ) {
			errorNotice.current?.scrollIntoView( { block: 'nearest' } );
		}
	}, [ error ] );
	const [ success, setSuccess ] = useState( '' );
	const [ dirty, setDirty ] = useState( false );
	const [ reviewFromInformation, setReviewFromInformation ] =
		useState( false );
	const [ regenerateQuestions, setRegenerateQuestions ] = useState( false );
	const [ leaveConfirmation, setLeaveConfirmation ] = useState<
		'list' | 'previous-step' | null
	>( null );
	const operationLock = useRef( false );
	const saving = savingStep !== null;
	const revision = record?.revision;
	const availableClasses =
		revision?.class_status === 'archived' &&
		revision.class_id &&
		revision.class_name &&
		! classes.some(
			( term ) => Number( term.id ) === Number( revision.class_id )
		)
			? [
					{
						id: revision.class_id,
						name: revision.class_name,
						type: 'class' as const,
					},
					...classes,
				]
			: classes;

	useEffect( () => {
		const controller = new AbortController();
		const { signal } = controller;
		Promise.all( [
			loadActiveTerms( 'classes', signal ),
			loadActiveTerms( 'subjects', signal ),
		] )
			.then( ( [ classItems, subjectItems ] ) => {
				if ( ! signal.aborted ) {
					setClasses( classItems );
					setSubjects( subjectItems );
					setTermsReady( true );
				}
			} )
			.catch( ( caught ) => {
				if ( ! signal.aborted ) {
					setError( caught.message );
					controller.abort();
				}
			} );
		return () => controller.abort();
	}, [ assessmentId ] );

	useEffect( () => {
		if ( ! assessmentId ) {
			return;
		}
		api< AssessmentRecord >( `/admin/assessments/${ assessmentId }` )
			.then( ( loaded ) => {
				setRecord( loaded );
				setDraft( fromRecord( loaded ) );
			} )
			.catch( ( caught ) => setError( caught.message ) )
			.finally( () => setLoading( false ) );
	}, [ assessmentId ] );

	useEffect( () => {
		const handler = ( event: BeforeUnloadEvent ) => {
			if ( ! dirty ) {
				return;
			}
			event.preventDefault();
		};
		window.addEventListener( 'beforeunload', handler );
		return () => window.removeEventListener( 'beforeunload', handler );
	}, [ dirty ] );

	const update = < K extends keyof Draft >( key: K, value: Draft[ K ] ) => {
		setDraft( ( current ) =>
			normalizeExamPolicy( { ...current, [ key ]: value } )
		);
		setDirty( true );
	};
	const updateMany = ( values: Partial< Draft > ) => {
		setDraft( ( current ) =>
			normalizeExamPolicy( { ...current, ...values } )
		);
		setDirty( true );
	};

	const changeStep = ( next: number ) => {
		setError( '' );
		setSuccess( '' );
		setStep( next );
	};

	async function saveInfo( nextStep: number ) {
		if ( operationLock.current ) {
			return;
		}
		const validation = validateDraft( draft );
		if ( validation ) {
			setError( validation.message );
			if ( assessmentId ) {
				openSection( fieldSection( validation.field ) );
			}
			window.requestAnimationFrame( () => {
				document.getElementById( validation.field )?.focus();
				document
					.getElementById( validation.field )
					?.scrollIntoView( { block: 'center' } );
			} );
			return;
		}
		operationLock.current = true;
		setSavingStep( nextStep );
		setError( '' );
		try {
			const payload = toPayload(
				draft,
				record?.revision,
				record?.review?.published
			);
			const saved = await api< AssessmentRecord >(
				id ? `/admin/assessments/${ id }` : '/admin/assessments',
				{
					method: id ? 'PUT' : 'POST',
					json: payload,
				}
			);
			if ( ! id ) {
				window.paperToQuizAdmin.offerTour = false;
			}
			setId( Number( saved.assessment.id ) );
			setRecord( saved );
			setDraft( fromRecord( saved ) );
			setDirty( false );
			setSuccess( __( 'Draft saved.', 'paper-to-quiz' ) );
			setReviewFromInformation(
				nextStep === reviewStep || nextStep === 3
			);
			setStep( nextStep );
		} catch ( caught ) {
			setError(
				caught instanceof Error
					? caught.message
					: __( 'The record could not be saved.', 'paper-to-quiz' )
			);
		} finally {
			operationLock.current = false;
			setSavingStep( null );
		}
	}

	async function refresh() {
		if ( ! id ) {
			return;
		}
		const loaded = await api< AssessmentRecord >(
			`/admin/assessments/${ id }`
		);
		const loadedDraft = fromRecord( loaded );
		setRecord( loaded );
		setDraft( loadedDraft );
	}

	if ( loading ) {
		return (
			<div className="ptq-page">
				<Spinner />
			</div>
		);
	}

	const isEditing = Boolean( assessmentId );
	const isPublished = record?.assessment.status === 'published';
	const failure = assessmentId && ! record;
	const kind =
		initialType === 'exam'
			? __( 'Exam', 'paper-to-quiz' )
			: __( 'Test', 'paper-to-quiz' );
	const canReview = Boolean(
		record?.revision.source_asset_id && record.questions.length
	);
	const reviewingFromInformation =
		( step === reviewStep || step === 3 ) && reviewFromInformation;
	const previousStep = reviewingFromInformation ? 0 : Math.max( 0, step - 1 );

	let statusLabel: string = __( 'Draft', 'paper-to-quiz' );
	if ( isPublished ) {
		statusLabel =
			revision?.lifecycle === 'draft'
				? __( 'Unpublished changes', 'paper-to-quiz' )
				: __( 'Published', 'paper-to-quiz' );
	}
	const continueLabel =
		isEditing && revision?.source_asset_id
			? __( 'Save and edit PDF', 'paper-to-quiz' )
			: __( 'Save and continue', 'paper-to-quiz' );
	const reviewAction = (
		<Button
			variant="primary"
			disabled={ saving || ! termsReady || Boolean( failure ) }
			onClick={ () => void saveInfo( canReview ? reviewStep : 1 ) }
		>
			{ savingStep === ( canReview ? reviewStep : 1 ) ? (
				<BusyLabel>{ __( 'Saving…', 'paper-to-quiz' ) }</BusyLabel>
			) : (
				<>
					{ canReview
						? __( 'Save and review', 'paper-to-quiz' )
						: continueLabel }
					<span aria-hidden="true">→</span>
				</>
			) }
		</Button>
	);
	const questionTools =
		canReview && record ? (
			<div className="ptq-question-tools">
				<div className="ptq-question-tools__heading">
					<strong>
						{ sprintf(
							/* translators: %d: Number of saved questions. */
							_n(
								'%d saved question',
								'%d saved questions',
								record.questions.length,
								'paper-to-quiz'
							),
							record.questions.length
						) }
					</strong>
					<QuestionPreview record={ record } />
				</div>
				<p>
					{ __(
						'Opening the PDF or the answer key saves these settings as a draft. You can review the changes before publishing.',
						'paper-to-quiz'
					) }
				</p>
				<div className="ptq-question-tools__buttons">
					<Button
						variant="secondary"
						disabled={ saving || ! termsReady }
						onClick={ () => void saveInfo( 1 ) }
					>
						{ __( 'Save and edit PDF', 'paper-to-quiz' ) }
					</Button>
					<Button
						variant="secondary"
						disabled={ saving || ! termsReady }
						onClick={ () => void saveInfo( 3 ) }
					>
						{ __( 'Edit answer key', 'paper-to-quiz' ) }
					</Button>
				</div>
			</div>
		) : null;
	return (
		<div
			className={
				'ptq-page ptq-wizard' + ( step === 2 ? ' is-cropping' : '' )
			}
		>
			<header className="ptq-editor-head">
				<div className="ptq-breadcrumb">
					<Button
						className="ptq-back-to-list"
						variant="tertiary"
						disabled={ saving }
						onClick={ () => {
							if ( ! dirty ) {
								onClose();
							} else {
								setLeaveConfirmation( 'list' );
							}
						} }
					>
						<span
							className="dashicons dashicons-arrow-left-alt2"
							aria-hidden="true"
						/>
						{ __( 'Back to list', 'paper-to-quiz' ) }
					</Button>
					<span aria-hidden="true">/</span>
					<span>{ kind }</span>
				</div>
				<div className="ptq-editor-title">
					<h1 tabIndex={ -1 } ref={ editorHeading }>
						{ id
							? record?.revision.title ||
								sprintf(
									/* translators: %s: Item type. */
									__( 'Edit %s', 'paper-to-quiz' ),
									draft.type === 'exam'
										? __( 'Exam', 'paper-to-quiz' )
										: __( 'Test', 'paper-to-quiz' )
								)
							: sprintf(
									/* translators: %s: Assessment type. */
									__( 'New %s', 'paper-to-quiz' ),
									initialType === 'exam'
										? __( 'Exam', 'paper-to-quiz' )
										: __( 'Test', 'paper-to-quiz' )
								) }
					</h1>
					{ id && (
						<span className="ptq-editor-status">
							{ dirty
								? __( 'Unsaved changes', 'paper-to-quiz' )
								: statusLabel }
						</span>
					) }
					{ ! assessmentId &&
						( helpSlot
							? createPortal( replayButton, helpSlot )
							: replayButton ) }
				</div>
			</header>
			{ isEditing ? (
				step === 0 &&
				! failure && (
					<EditorSections
						active={ section }
						select={ openSection }
						type={ initialType }
					/>
				)
			) : (
				<ol
					className="ptq-stepper"
					aria-label={ __( 'Creation steps', 'paper-to-quiz' ) }
				>
					{ steps.map( ( label, index ) => {
						let stepClass = '';
						if ( index === step ) {
							stepClass = 'is-active';
						} else if (
							index < step &&
							( ! reviewingFromInformation || index === 0 )
						) {
							stepClass = 'is-complete';
						}
						return (
							<li key={ label } className={ stepClass }>
								<div
									aria-current={
										index === step ? 'step' : undefined
									}
								>
									<span aria-hidden="true">
										{ stepClass === 'is-complete'
											? '✓'
											: index + 1 }
									</span>
									{ label }
								</div>
							</li>
						);
					} ) }
				</ol>
			) }
			{ error && (
				<div ref={ errorNotice } className="ptq-editor-error">
					<Notice status="error" onRemove={ () => setError( '' ) }>
						{ error }
					</Notice>
				</div>
			) }
			{ success && (
				<Notice status="success" onRemove={ () => setSuccess( '' ) }>
					{ success }
				</Notice>
			) }

			<div className="ptq-wizard__content" key={ step }>
				{ ! assessmentId && (
					<>
						{ training && (
							<EditorTour
								type={ initialType }
								close={ endTraining }
							>
								{ ( target, seen ) => (
									<Demo
										key={ target }
										type={ initialType }
										target={ target }
										seen={ seen }
									/>
								) }
							</EditorTour>
						) }
						{ ! training &&
							! id &&
							termsReady &&
							( ! classes.length || ! subjects.length ) && (
								<Notice status="info" isDismissible={ false }>
									{ __(
										'Before saving, add a class and a subject.',
										'paper-to-quiz'
									) }{ ' ' }
									<a href="?page=paper-to-quiz-classes">
										{ __( 'Classes', 'paper-to-quiz' ) }
									</a>{ ' ' }
									·{ ' ' }
									<a href="?page=paper-to-quiz-subjects">
										{ __( 'Subjects', 'paper-to-quiz' ) }
									</a>
								</Notice>
							) }
					</>
				) }
				{ step === 0 && ! training && ! failure && (
					<div className="ptq-workspace">
						<InformationStep
							draft={ draft }
							update={ update }
							updateMany={ updateMany }
							classes={ availableClasses }
							subjects={ subjects }
							active={ isEditing ? section : undefined }
							collapseParticipants={ ! isEditing }
							questionTools={ questionTools }
						/>
						<aside className="ptq-overview">
							<h2>
								{ initialType === 'exam'
									? __( 'Exam overview', 'paper-to-quiz' )
									: __( 'Test overview', 'paper-to-quiz' ) }
							</h2>
							<dl>
								<div>
									<dt>{ __( 'Class', 'paper-to-quiz' ) }</dt>
									<dd>
										{ availableClasses.find(
											( term ) =>
												Number( term.id ) ===
												draft.class_id
										)?.name || '—' }
									</dd>
								</div>
								<div>
									<dt>
										{ __( 'Subjects', 'paper-to-quiz' ) }
									</dt>
									<dd>
										{ subjects
											.filter( ( term ) =>
												draft.subject_ids.includes(
													Number( term.id )
												)
											)
											.map( ( term ) => term.name )
											.join( ', ' ) || '—' }
									</dd>
								</div>
								{ record && (
									<div>
										<dt>
											{ __(
												'Questions',
												'paper-to-quiz'
											) }
										</dt>
										<dd>{ record.questions.length }</dd>
									</div>
								) }
								<div>
									<dt>
										{ __(
											'Total points',
											'paper-to-quiz'
										) }
									</dt>
									<dd>{ draft.total_points / 100 }</dd>
								</div>
								{ initialType === 'exam' && (
									<div>
										<dt>
											{ __(
												'Duration',
												'paper-to-quiz'
											) }
										</dt>
										<dd>
											{ draft.duration_seconds
												? formatDuration(
														draft.duration_seconds
													)
												: __(
														'No time limit',
														'paper-to-quiz'
													) }
										</dd>
									</div>
								) }
								{ draft.results_release_at_utc && (
									<div>
										<dt>
											{ __(
												'Result release',
												'paper-to-quiz'
											) }
										</dt>
										<dd>
											<time
												dateTime={
													draft.results_release_at_utc
												}
											>
												{ new Date(
													draft.results_release_at_utc
												).toLocaleString(
													document.documentElement
														.lang || undefined,
													{
														day: 'numeric',
														month: 'short',
														year: 'numeric',
														hour: '2-digit',
														minute: '2-digit',
													}
												) }
											</time>
										</dd>
									</div>
								) }
							</dl>
							{ record && isPublished ? (
								<ChangeSummary
									record={ record }
									draft={ draft }
									step={ step }
									restore={ saving ? undefined : updateMany }
								/>
							) : (
								<p>
									{ canReview
										? __(
												'Review your questions and settings before publishing.',
												'paper-to-quiz'
											)
										: __(
												'Next, choose your PDF and select each question. Saving a draft does not publish it.',
												'paper-to-quiz'
											) }
								</p>
							) }
							{ reviewAction }
						</aside>
					</div>
				) }
				{ step === 1 && id && (
					<PdfStep
						record={ record }
						onUploaded={ async ( regenerate ) => {
							setRegenerateQuestions( regenerate );
							await refresh();
							changeStep( 2 );
						} }
						assessmentId={ id }
					/>
				) }
				{ step === 2 && record?.revision?.pdf_url && (
					<Suspense
						fallback={
							<LoadingRegion>
								{ __(
									'Loading question editor…',
									'paper-to-quiz'
								) }
							</LoadingRegion>
						}
					>
						<LazyPdfEditor
							record={ record }
							regenerateAll={ regenerateQuestions }
							onSaved={ async () => {
								setRegenerateQuestions( false );
								await refresh();
								changeStep( 3 );
							} }
							onError={ setError }
						/>
					</Suspense>
				) }
				{ step === 3 && record && (
					<AnswerKey
						record={ record }
						busy={ saving }
						onEdit={ () => setDirty( true ) }
						onBusyChange={ ( busy ) =>
							setSavingStep( busy ? 3 : null )
						}
						onSaved={ async () => {
							await refresh();
							setDirty( false );
							changeStep( reviewStep );
						} }
						onError={ setError }
					/>
				) }
				{ step === reviewStep && record && (
					<PublishStep
						showPreview
						record={ record }
						className={ record.revision.class_name || '—' }
						subjectName={
							( record.revision.subject_names || [] ).join(
								', '
							) || '—'
						}
						onPublish={ async ( mode ) => {
							if ( ! id || operationLock.current ) {
								return;
							}
							operationLock.current = true;
							try {
								setSavingStep( reviewStep );
								if ( mode === 'separate' ) {
									const copy = await api< AssessmentRecord >(
										'/admin/assessments/' +
											id +
											'/separate-draft',
										{
											method: 'POST',
											json: {
												review_token:
													record.review?.token,
											},
										}
									);
									const url = new URL( window.location.href );
									url.searchParams.set(
										'assessment',
										String( copy.assessment.id )
									);
									url.hash = '';
									window.location.assign( url.href );
									return;
								}
								await api(
									`/admin/assessments/${ id }/publish`,
									{
										method: 'POST',
										json: {
											expected_impact: record.impact,
											review_token: record.review?.token,
											publication_mode: mode,
										},
									}
								);
								const publishedMessage =
									record.assessment.type === 'exam'
										? __(
												'Exam saved and published.',
												'paper-to-quiz'
											)
										: __(
												'Test saved and published.',
												'paper-to-quiz'
											);
								onComplete(
									record.impact === 'unchanged'
										? __(
												'No changes were made.',
												'paper-to-quiz'
											)
										: publishedMessage,
									record
								);
							} catch ( caught ) {
								const apiError = caught as ApiError;
								const errors = ( apiError.data as any )?.data
									?.errors;
								setError(
									errors
										? `${
												apiError.message
											}\n${ errors.join( '\n' ) }`
										: apiError.message
								);
							} finally {
								operationLock.current = false;
								setSavingStep( null );
							}
						} }
						busy={ saving }
					/>
				) }
			</div>

			{ step > 0 && ! failure && (
				<div className="ptq-wizard__footer">
					<Button
						disabled={ saving }
						variant="secondary"
						onClick={ () => {
							if ( dirty ) {
								setLeaveConfirmation( 'previous-step' );
							} else {
								changeStep( previousStep );
							}
						} }
					>
						{ __( 'Back', 'paper-to-quiz' ) }
					</Button>
					{ step === 1 && record?.revision?.pdf_url && (
						<Button
							variant="primary"
							onClick={ () => changeStep( 2 ) }
						>
							{ __( 'Select questions', 'paper-to-quiz' ) }
						</Button>
					) }
				</div>
			) }
			{ leaveConfirmation && (
				<ConfirmationDialog
					isOpen
					title={ __( 'Leave this screen?', 'paper-to-quiz' ) }
					description={ __(
						'Unsaved changes will be lost. Leave this screen?',
						'paper-to-quiz'
					) }
					consequence={ __(
						'Any edits made since the last save will be discarded.',
						'paper-to-quiz'
					) }
					confirmLabel={ __( 'Leave screen', 'paper-to-quiz' ) }
					isDestructive
					onClose={ () => setLeaveConfirmation( null ) }
					onConfirm={ () => {
						if ( leaveConfirmation === 'list' ) {
							onClose();
						} else {
							setDirty( false );
							changeStep( previousStep );
						}
					} }
				/>
			) }
		</div>
	);
}

function ChangeSummary( {
	record,
	draft,
	step,
	separate = false,
	restore,
}: {
	record: AssessmentRecord;
	draft: Draft;
	step: number;
	separate?: boolean;
	restore?: ( values: Partial< Draft > ) => void;
} ) {
	const original = fromRecord( {
		...record,
		revision: record.review?.published || record.revision,
	} );
	const now = localDate( record.review?.server_time );
	const closed = Boolean(
		original.window_end_utc && original.window_end_utc <= now
	);
	let fields = record.review?.changes || [];
	let preview = record.impact || 'unavailable';
	// Before saving, compare local edits to the published values, including edits from a previous visit.
	// On the review screen the server's comparison is authoritative.
	if ( step === 0 && record.review && preview !== 'unavailable' ) {
		const local = ( Object.keys( draft ) as ( keyof Draft )[] ).filter(
			( key ) =>
				JSON.stringify( original[ key ] ) !==
				JSON.stringify( draft[ key ] )
		);
		fields = [
			...local,
			...fields.filter( ( key ) => ! ( key in draft ) ),
		];
		const release = draft.results_release_at_utc;
		if (
			fields.some(
				( key ) =>
					! [
						'title',
						'description',
						'results_release_at_utc',
					].includes( key )
			)
		) {
			preview = 'new_group';
		} else if ( fields.includes( 'results_release_at_utc' ) ) {
			if (
				! release ||
				! original.results_release_at_utc ||
				original.feedback_timing !== 'scheduled'
			) {
				preview = 'new_group';
			} else if (
				release < draft.window_end_utc ||
				release <= now ||
				original.results_release_at_utc <= now
			) {
				preview = 'invalid_release';
			} else {
				preview = 'release';
			}
		} else {
			preview = fields.length ? 'details' : 'unchanged';
		}
	}
	return (
		<EditImpactSummary
			record={ record }
			fields={ fields }
			closed={ closed }
			separate={ separate }
			ranked={ draft.ranking_enabled }
			hidden={ draft.result_visibility === 'hidden' }
			preview={ preview }
			schedule={ draft }
			original={ original }
			restore={
				restore && draft.allow_repeat === original.allow_repeat
					? () =>
							restore( {
								window_start_utc: original.window_start_utc,
								window_end_utc: original.window_end_utc,
								duration_seconds: original.duration_seconds,
							} )
					: undefined
			}
		/>
	);
}

// Isolated props only. Never mount the uploader, PDF storage or the real publish callback here.
function Demo( {
	type,
	target,
	seen,
}: {
	type: AssessmentType;
	target: string;
	seen: string[];
} ) {
	const exam = type === 'exam';
	const grade = __( 'Grade 6', 'paper-to-quiz' ),
		math = __( 'Mathematics', 'paper-to-quiz' );
	const title = __( 'Quick sums', 'paper-to-quiz' );
	const draft = emptyDraft( type );
	draft.title = title;
	if ( seen.includes( '#ptq-class' ) ) {
		draft.class_id = 1;
	}
	if ( seen.includes( '#ptq-subject-list' ) ) {
		draft.subject_ids = [ 2 ];
	}
	if ( exam && seen.includes( '#ptq-duration' ) ) {
		draft.duration_seconds = 1200;
	}
	if ( exam && seen.includes( '#ptq-window-start' ) ) {
		const day = new Date( Date.now() + 86400000 )
			.toISOString()
			.slice( 0, 10 );
		draft.window_start_utc = day + 'T09:00';
		if ( seen.includes( '#ptq-window-end' ) ) {
			draft.window_end_utc = day + 'T10:00';
		}
		if ( seen.includes( '#ptq-release' ) ) {
			draft.results_release_at_utc = day + 'T10:30';
			draft.feedback_timing = 'scheduled';
		}
	}
	if ( seen.includes( '#ptq-description' ) ) {
		draft.description = __(
			'Solve the three problems. Choose one answer for each.',
			'paper-to-quiz'
		);
	}
	draft.ranking_enabled = seen.includes( '.ptq-demo-rank' );
	draft.ranking_list_enabled = seen.includes( '.ptq-demo-list' );
	for ( const field of [ 'first_name', 'last_name' ] ) {
		if ( seen.includes( '.ptq-field-' + field ) ) {
			draft.participant_fields[ field ] = {
				enabled: true,
				required: field === 'first_name',
			};
		}
	}
	const questions = [
		[ '2 + 3 = ?', 'A) 4   B) 5   C) 6   D) 7', 'B', '3000' ],
		[ '4 × 3 = ?', 'A) 8   B) 10   C) 12   D) 14', 'C', '3000' ],
		[ '18 ÷ 2 = ?', 'A) 9   B) 6   C) 3   D) 12', 'A', '4000' ],
	];
	const sample: AssessmentRecord = {
		assessment: { id: '', type, status: 'draft', created_at: '' },
		revision: {
			...draft,
			id: '',
			assessment_id: '',
			revision_no: '1',
			lifecycle: 'draft',
			class_id: '1',
			source_asset_id: '1',
			total_points: '10000',
			duration_seconds: exam ? '1200' : undefined,
			allow_repeat: exam ? '0' : '1',
			ranking_enabled: exam ? '1' : '0',
			ranking_list_enabled: exam ? '1' : '0',
		},
		questions: questions.map(
			( [ text, choices, correct, points ], i ) => ( {
				id: String( i + 1 ),
				revision_id: '',
				ordinal: String( i + 1 ),
				source_page: '1',
				crop_x: '0',
				crop_y: '0',
				crop_width: '1',
				crop_height: '1',
				source_rotation: '0',
				subject_id: '2',
				subject_name: math,
				main_asset_id: '1',
				thumb_asset_id: '1',
				alt_text: text + ' ' + choices,
				correct_option: correct,
				points,
			} )
		),
	};
	const noop = () => undefined;
	if ( target === '.ptq-dropzone' || target === '.ptq-sample-crop' ) {
		const cropped = target === '.ptq-sample-crop';
		return (
			<div className="ptq-form-section">
				<h2>{ steps[ cropped ? 2 : 1 ] }</h2>
				{ ! cropped && (
					<div className="ptq-dropzone">
						<strong>Quick-sums.pdf</strong>
					</div>
				) }
				<div
					className={
						'ptq-sheet' + ( cropped ? ' ptq-sample-crop' : '' )
					}
				>
					<h3>{ title }</h3>
					{ questions.map( ( [ text, choices ], i ) => (
						<div key={ text }>
							<strong>
								{ i + 1 }. { text }
							</strong>
							<span>{ choices }</span>
						</div>
					) ) }
				</div>
			</div>
		);
	}
	if (
		target.startsWith( '.ptq-answer-row' ) ||
		target === '.ptq-section-heading button'
	) {
		return (
			<AnswerKey
				record={ sample }
				demonstrateDescription={ target === '.ptq-answer-row textarea' }
				busy={ false }
				onEdit={ noop }
				onBusyChange={ noop }
				onSaved={ async () => {} }
				onError={ noop }
			/>
		);
	}
	if (
		target === '#ptq-preview-button' ||
		target === '.ptq-checklist' ||
		target.startsWith( '.ptq-publish' )
	) {
		return (
			<PublishStep
				previewOnly
				record={ sample }
				className={ grade }
				subjectName={ math }
				busy={ false }
				onPublish={ noop }
				showPreview
			/>
		);
	}
	return (
		<InformationStep
			draft={ draft }
			update={ noop }
			updateMany={ noop }
			classes={ [ { id: '1', name: grade, type: 'class' } ] }
			subjects={ [ { id: '2', name: math, type: 'subject' } ] }
		/>
	);
}

function ParticipantOptions( {
	collapsible,
	fields,
	children,
}: {
	collapsible: boolean;
	fields: Draft[ 'participant_fields' ];
	children: ReactNode;
} ) {
	const title = (
		<div className="ptq-section-title">
			<SectionIcon id="ptq-people" />
			<h2>{ __( 'Participant information', 'paper-to-quiz' ) }</h2>
		</div>
	);
	if ( ! collapsible ) {
		return (
			<>
				{ title }
				{ children }
			</>
		);
	}
	const selected = Object.entries( participantLabels )
		.filter( ( [ key ] ) => fields[ key ]?.enabled )
		.map( ( [ , label ] ) => label );
	return (
		<details className="ptq-optional-fields">
			<summary>
				{ title }
				<span>
					{ selected.length
						? selected.join( ', ' )
						: __( 'No extra fields selected', 'paper-to-quiz' ) }
				</span>
			</summary>
			<div>{ children }</div>
		</details>
	);
}

function visibilityHelp( draft: Draft ) {
	switch ( draft.result_visibility ) {
		case 'hidden':
			return __(
				'Students see a submission receipt only. Scores, answers and rankings stay hidden.',
				'paper-to-quiz'
			);
		case 'score_only':
			return __(
				'Students see their score and percentage, without answer counts, question details or ranking.',
				'paper-to-quiz'
			);
		case 'summary':
			return __(
				'Shows the score, percentage, correct, wrong and blank counts, plus subject totals. Individual answers stay hidden.',
				'paper-to-quiz'
			);
		case 'detailed':
			return draft.feedback_timing === 'never'
				? __(
						'Includes the summary and each submitted answer. Correct answers, marking and points earned per question stay hidden.',
						'paper-to-quiz'
					)
				: __(
						'Includes the summary, each submitted answer, the correct option and points earned per question.',
						'paper-to-quiz'
					);
	}
}

function InformationStep( {
	draft,
	update,
	updateMany,
	classes,
	subjects,
	active,
	collapseParticipants = false,
	questionTools,
}: {
	draft: Draft;
	update: < K extends keyof Draft >( key: K, value: Draft[ K ] ) => void;
	updateMany: ( values: Partial< Draft > ) => void;
	classes: Term[];
	subjects: Term[];
	active?: SectionId;
	collapseParticipants?: boolean;
	questionTools?: ReactNode;
} ) {
	const [ repeatConfirmation, setRepeatConfirmation ] = useState< null | {
		value: boolean;
	} >( null );
	const optionPreset = draft.options.join( '' ) as 'ABC' | 'ABCD' | 'ABCDE';
	const contentName: string =
		draft.type === 'exam'
			? __( 'Exam', 'paper-to-quiz' )
			: __( 'Test', 'paper-to-quiz' );
	const feedbackOptions: Array< { label: string; value: FeedbackTiming } > =
		draft.type === 'exam' && draft.results_release_at_utc
			? [
					{
						label: __(
							'On the result release date',
							'paper-to-quiz'
						),
						value: 'scheduled',
					},
				]
			: [
					{
						label: __(
							'Do not show correct answers',
							'paper-to-quiz'
						),
						value: 'never',
					},
					{
						label: __( 'After each answer', 'paper-to-quiz' ),
						value: 'immediate',
					},
					{
						label:
							draft.type === 'test'
								? __(
										'At the end of the test',
										'paper-to-quiz'
									)
								: __(
										'After completing the exam',
										'paper-to-quiz'
									),
						value: 'after_submit',
					},
				];
	let rankingHelp: string = __(
		'Participants who submit on time are included in the ranking. Guest rankings count submissions, not verified individuals.',
		'paper-to-quiz'
	);
	if ( draft.allow_repeat ) {
		rankingHelp = __(
			'Repeatable exams cannot use ranking.',
			'paper-to-quiz'
		);
	}

	let participantListHelp: string =
		draft.access_mode === 'guest_allowed'
			? __(
					'After results are released, everyone can see masked names, scores, and durations.',
					'paper-to-quiz'
				)
			: __(
					'After results are released, signed-in members can see masked names, scores, and durations.',
					'paper-to-quiz'
				);
	if ( ! [ 'summary', 'detailed' ].includes( draft.result_visibility ) ) {
		participantListHelp = __(
			'Choose “Summary” or “With answers” to allow a participant list.',
			'paper-to-quiz'
		);
	}

	function applyRepeatAttempts( value: boolean ) {
		const values: Partial< Draft > = {
			allow_repeat: false,
		};
		if ( value ) {
			values.allow_repeat = true;
			values.ranking_enabled = false;
			values.ranking_list_enabled = false;
			values.window_start_utc = '';
			values.window_end_utc = '';
			values.results_release_at_utc = '';
			values.feedback_timing = draft.feedback_timing;
			if ( draft.feedback_timing === 'scheduled' ) {
				values.feedback_timing = 'after_submit';
			}
		}
		updateMany( values );
	}
	function panel( panelId: SectionId ) {
		return {
			id: panelId,
			className: 'ptq-information-group',
			role: active ? 'tabpanel' : undefined,
			'aria-labelledby': active ? 'ptq-tab-' + panelId : undefined,
			hidden: Boolean( active && active !== panelId ),
		};
	}
	return (
		<div className="ptq-form-section ptq-settings-form">
			<div className="ptq-information-groups">
				<section { ...panel( 'ptq-basic' ) }>
					<div className="ptq-section-title">
						<SectionIcon id="ptq-basic" />
						<h2>{ __( 'Basic information', 'paper-to-quiz' ) }</h2>
					</div>
					<p className="ptq-section-help">
						{ __(
							'Choose a title, class and subjects. Students see the description before they begin.',
							'paper-to-quiz'
						) }
					</p>
					<div className="ptq-form-grid">
						<TextControl
							id="ptq-title"
							label={ sprintf(
								/* translators: %s: Assessment type. */
								__( '%s title *', 'paper-to-quiz' ),
								contentName
							) }
							value={ draft.title }
							onChange={ ( value ) => update( 'title', value ) }
						/>
						<SelectControl
							id="ptq-class"
							label={ __( 'Class *', 'paper-to-quiz' ) }
							value={ String( draft.class_id ) }
							options={ [
								{
									label: __( 'Select', 'paper-to-quiz' ),
									value: '0',
								},
								...classes.map( ( term ) => ( {
									label: term.name,
									value: term.id,
								} ) ),
							] }
							onChange={ ( value ) =>
								update( 'class_id', Number( value ) )
							}
						/>
						<fieldset
							id="ptq-subject-list"
							className="ptq-subject-selector"
							tabIndex={ -1 }
						>
							<legend>
								{ __( 'Subjects *', 'paper-to-quiz' ) }
							</legend>
							<div>
								{ subjects.map( ( term ) => {
									const termId = Number( term.id );
									return (
										<CheckboxControl
											key={ term.id }
											label={ term.name }
											checked={ draft.subject_ids.includes(
												termId
											) }
											onChange={ ( checked ) =>
												update(
													'subject_ids',
													checked
														? [
																...draft.subject_ids,
																termId,
															]
														: draft.subject_ids.filter(
																( id ) =>
																	id !==
																	termId
															)
												)
											}
										/>
									);
								} ) }
							</div>
						</fieldset>
					</div>
					<TextareaControl
						id="ptq-description"
						label={ __( 'Description', 'paper-to-quiz' ) }
						value={ draft.description }
						onChange={ ( value ) => update( 'description', value ) }
					/>
				</section>

				<section { ...panel( 'ptq-score-settings' ) }>
					<div className="ptq-section-title">
						<SectionIcon id="ptq-score-settings" />
						<h2>
							{ __( 'Questions and scoring', 'paper-to-quiz' ) }
						</h2>
					</div>
					<p className="ptq-section-help">
						{ __(
							'Match the choices to your PDF and set the total score.',
							'paper-to-quiz'
						) }
					</p>
					<div className="ptq-form-grid">
						<SelectControl
							id="ptq-options"
							label={ __( 'Answer options', 'paper-to-quiz' ) }
							value={ optionPreset }
							options={ [
								{ label: 'A-B-C', value: 'ABC' },
								{ label: 'A-B-C-D', value: 'ABCD' },
								{
									label: 'A-B-C-D-E',
									value: 'ABCDE',
								},
							] }
							onChange={ ( value ) =>
								update( 'options', value.split( '' ) )
							}
						/>
						<TextControl
							id="ptq-total-points"
							type="number"
							min={ 1 }
							step={ 0.01 }
							label={ __( 'Total points', 'paper-to-quiz' ) }
							value={ String( draft.total_points / 100 ) }
							onChange={ ( value ) =>
								update(
									'total_points',
									Math.round( Number( value ) * 100 )
								)
							}
						/>
					</div>
					{ questionTools }
				</section>

				{ draft.type === 'exam' && (
					<section { ...panel( 'ptq-time' ) }>
						<div className="ptq-section-title">
							<SectionIcon id="ptq-time" />
							<h2>{ __( 'Exam schedule', 'paper-to-quiz' ) }</h2>
						</div>
						<p className="ptq-section-help">
							{ __(
								'Choose who can join and when. Times use your device’s time zone.',
								'paper-to-quiz'
							) }
						</p>
						<div className="ptq-form-grid">
							<TextControl
								id="ptq-duration"
								type="number"
								min={ 1 }
								label={ __(
									'Duration (minutes)',
									'paper-to-quiz'
								) }
								help={ __(
									'Leave blank for no time limit.',
									'paper-to-quiz'
								) }
								value={
									draft.duration_seconds
										? String( draft.duration_seconds / 60 )
										: ''
								}
								onChange={ ( value ) =>
									update(
										'duration_seconds',
										value ? Number( value ) * 60 : null
									)
								}
							/>
							<SelectControl
								id="ptq-access"
								label={ __( 'Access', 'paper-to-quiz' ) }
								value={ draft.access_mode }
								options={ [
									{
										label: __( 'Public', 'paper-to-quiz' ),
										value: 'guest_allowed',
									},
									{
										label: __(
											'Membership required',
											'paper-to-quiz'
										),
										value: 'login_required',
									},
								] }
								onChange={ ( value ) =>
									updateMany( {
										access_mode: value as AccessMode,
									} )
								}
							/>
						</div>
						<div className="ptq-toggle-group">
							<ToggleControl
								className="ptq-demo-repeat"
								label={ __(
									'Allow repeat attempts',
									'paper-to-quiz'
								) }
								checked={ draft.allow_repeat }
								onChange={ ( value ) => {
									if (
										value &&
										( draft.ranking_enabled ||
											draft.window_start_utc ||
											draft.window_end_utc ||
											draft.results_release_at_utc )
									) {
										setRepeatConfirmation( { value } );
										return;
									}
									applyRepeatAttempts( value );
								} }
							/>
						</div>
						{ draft.allow_repeat ? (
							<Notice status="info" isDismissible={ false }>
								{ __(
									'The schedule and ranking are unavailable while participants can retake this exam. Any time limit restarts with each attempt.',
									'paper-to-quiz'
								) }
							</Notice>
						) : (
							<div className="ptq-form-grid ptq-dates">
								<TextControl
									id="ptq-window-start"
									type="datetime-local"
									label={ __( 'Start *', 'paper-to-quiz' ) }
									value={ draft.window_start_utc }
									onChange={ ( value ) =>
										update( 'window_start_utc', value )
									}
								/>
								<TextControl
									id="ptq-window-end"
									type="datetime-local"
									label={ __( 'End *', 'paper-to-quiz' ) }
									value={ draft.window_end_utc }
									onChange={ ( value ) =>
										update( 'window_end_utc', value )
									}
								/>
								<TextControl
									id="ptq-release"
									type="datetime-local"
									label={ __(
										'Result release',
										'paper-to-quiz'
									) }
									value={ draft.results_release_at_utc }
									onChange={ ( value ) => {
										updateMany( {
											results_release_at_utc: value,
											feedback_timing:
												feedbackTimingForRelease(
													draft.feedback_timing,
													value
												),
										} );
									} }
								/>
							</div>
						) }
					</section>
				) }

				<section { ...panel( 'ptq-results' ) }>
					<div className="ptq-section-title">
						<SectionIcon id="ptq-results" />
						<h2>{ __( 'Results', 'paper-to-quiz' ) }</h2>
					</div>
					<p className="ptq-section-help">
						{ __(
							'Choose what students see after submitting their answers.',
							'paper-to-quiz'
						) }
					</p>
					<div className="ptq-form-grid">
						<SelectControl
							id="ptq-feedback"
							label={ __(
								'Show correct answers',
								'paper-to-quiz'
							) }
							value={ draft.feedback_timing }
							options={ feedbackOptions }
							disabled={ Boolean(
								draft.type === 'exam' &&
								draft.results_release_at_utc
							) }
							help={
								draft.type === 'exam' &&
								draft.results_release_at_utc
									? __(
											'The release date controls when results open. Only “With answers” can show the answer key in the result.',
											'paper-to-quiz'
										)
									: undefined
							}
							onChange={ ( value ) =>
								update(
									'feedback_timing',
									value as FeedbackTiming
								)
							}
						/>
						<SelectControl
							id="ptq-visibility"
							label={ __( 'Show in results', 'paper-to-quiz' ) }
							value={ draft.result_visibility }
							help={ visibilityHelp( draft ) }
							options={ [
								{
									label: __( 'Hide result', 'paper-to-quiz' ),
									value: 'hidden',
								},
								{
									label: __( 'Score only', 'paper-to-quiz' ),
									value: 'score_only',
								},
								{
									label: __( 'Summary', 'paper-to-quiz' ),
									value: 'summary',
								},
								{
									label: __(
										'With answers',
										'paper-to-quiz'
									),
									value: 'detailed',
								},
							] }
							onChange={ ( value ) =>
								update(
									'result_visibility',
									value as ResultVisibility
								)
							}
						/>
					</div>
					{ draft.type === 'exam' && (
						<div className="ptq-toggle-group">
							<ToggleControl
								className="ptq-demo-rank"
								label={ __(
									'Enable ranking',
									'paper-to-quiz'
								) }
								help={ rankingHelp }
								disabled={ draft.allow_repeat }
								checked={ draft.ranking_enabled }
								onChange={ ( value ) =>
									update( 'ranking_enabled', value )
								}
							/>
							<ToggleControl
								className="ptq-demo-list"
								label={ __(
									'Show participant list',
									'paper-to-quiz'
								) }
								help={ participantListHelp }
								disabled={
									! draft.ranking_enabled ||
									draft.allow_repeat ||
									! [ 'summary', 'detailed' ].includes(
										draft.result_visibility
									)
								}
								checked={ draft.ranking_list_enabled }
								onChange={ ( value ) =>
									update( 'ranking_list_enabled', value )
								}
							/>
						</div>
					) }
					{ draft.feedback_timing === 'immediate' &&
						( draft.ranking_enabled || draft.type === 'exam' ) && (
							<Notice
								className="ptq-feedback-notice"
								status="warning"
								isDismissible={ false }
							>
								{ __(
									'Showing correct answers immediately may give other participants an advantage.',
									'paper-to-quiz'
								) }
							</Notice>
						) }
				</section>

				<section { ...panel( 'ptq-people' ) }>
					<ParticipantOptions
						collapsible={ collapseParticipants }
						fields={ draft.participant_fields }
					>
						<p className="ptq-section-help">
							{ __(
								'Only ask for the details you need. Mark a field as required if everyone must fill it in.',
								'paper-to-quiz'
							) }
						</p>
						<div className="ptq-participant-fields">
							{ Object.entries( participantLabels ).map(
								( [ key, label ] ) => {
									const config = draft.participant_fields[
										key
									] || {
										enabled: false,
										required: false,
									};
									return (
										<div
											key={ key }
											className={ 'ptq-field-' + key }
										>
											<CheckboxControl
												label={ label }
												checked={ config.enabled }
												onChange={ ( enabled ) =>
													update(
														'participant_fields',
														{
															...draft.participant_fields,
															[ key ]: {
																...config,
																enabled,
																required:
																	enabled
																		? config.required
																		: false,
															},
														}
													)
												}
											/>
											<CheckboxControl
												label={ __(
													'Required',
													'paper-to-quiz'
												) }
												disabled={ ! config.enabled }
												checked={ config.required }
												onChange={ ( required ) =>
													update(
														'participant_fields',
														{
															...draft.participant_fields,
															[ key ]: {
																...config,
																required,
															},
														}
													)
												}
											/>
										</div>
									);
								}
							) }
						</div>
					</ParticipantOptions>
				</section>
				{ repeatConfirmation && (
					<ConfirmationDialog
						isOpen={ Boolean( repeatConfirmation ) }
						title={ __(
							'Allow participants to retake this exam?',
							'paper-to-quiz'
						) }
						description={ __(
							'The current exam dates, result release date, and ranking setting will be cleared.',
							'paper-to-quiz'
						) }
						consequence={ __(
							'Participants will be able to start this exam again after completing it.',
							'paper-to-quiz'
						) }
						confirmLabel={ __( 'Allow retakes', 'paper-to-quiz' ) }
						isDestructive
						onClose={ () => setRepeatConfirmation( null ) }
						onConfirm={ () => {
							const next = repeatConfirmation.value;
							applyRepeatAttempts( next );
						} }
					/>
				) }
			</div>
		</div>
	);
}

function PdfStep( {
	record,
	assessmentId,
	onUploaded,
}: {
	record: AssessmentRecord | null;
	assessmentId: number;
	onUploaded: ( regenerate: boolean ) => Promise< void >;
} ) {
	const [ progress, setProgress ] = useState( 0 );
	const [ error, setError ] = useState( '' );
	const [ busy, setBusy ] = useState( false );
	const [ pendingReplacement, setPendingReplacement ] = useState< {
		label: string;
		run: ( strategy: 'preserve' | 'clear' ) => Promise< void >;
	} | null >( null );
	const uploadLock = useRef( false );
	const beginReplacement = (
		label: string,
		run: ( strategy: 'preserve' | 'clear' ) => Promise< void >
	) => {
		if ( record?.revision?.pdf_url && record.questions.length ) {
			setPendingReplacement( { label, run } );
			return;
		}
		void run( 'clear' );
	};
	const runReplacement = async ( strategy: 'preserve' | 'clear' ) => {
		const pending = pendingReplacement;
		if ( ! pending ) {
			return;
		}
		await pending.run( strategy );
		// On success the ConfirmationDialog closes itself via onClose, so the
		// dialog stays mounted (and the buttons locked) while the upload runs.
	};
	const selectFromMedia = () => {
		if ( uploadLock.current ) {
			return;
		}
		const media = window.wp?.media;
		if ( ! media ) {
			setError(
				__(
					'The Media Library could not be opened. Please try again.',
					'paper-to-quiz'
				)
			);
			return;
		}
		const frame = media( {
			title: __( 'Select a PDF', 'paper-to-quiz' ),
			button: { text: __( 'Use this PDF', 'paper-to-quiz' ) },
			library: { type: 'application/pdf' },
			multiple: false,
		} );
		frame.on( 'select', async () => {
			if ( uploadLock.current ) {
				return;
			}
			const attachment = frame
				.state()
				.get( 'selection' )
				.first()
				.toJSON();
			beginReplacement(
				attachment.filename || __( 'Selected PDF', 'paper-to-quiz' ),
				async ( strategy ) => {
					uploadLock.current = true;
					setBusy( true );
					setError( '' );
					setProgress( 20 );
					try {
						await api(
							`/admin/assessments/${ assessmentId }/source-media`,
							{
								method: 'POST',
								json: {
									attachment_id: attachment.id,
									question_strategy: strategy,
								},
							}
						);
						setProgress( 100 );
						await onUploaded( strategy === 'preserve' );
					} catch ( caught ) {
						setError(
							caught instanceof Error
								? caught.message
								: __(
										'The PDF could not be selected.',
										'paper-to-quiz'
									)
						);
					} finally {
						uploadLock.current = false;
						setBusy( false );
					}
				}
			);
		} );
		frame.open();
	};
	return (
		<div className="ptq-form-section">
			<h2>{ __( 'PDF upload', 'paper-to-quiz' ) }</h2>
			{ record?.revision?.pdf_url && (
				<Notice status="info" isDismissible={ false }>
					{ __(
						'A PDF is already uploaded. Selecting a new PDF will replace the current source.',
						'paper-to-quiz'
					) }
				</Notice>
			) }
			{ error && <Notice status="error">{ error }</Notice> }
			<label
				className="ptq-dropzone"
				data-ptq-spotlight="upload"
				id="ptq-pdf-target"
				tabIndex={ -1 }
				htmlFor="ptq-pdf-upload"
			>
				<span
					aria-hidden="true"
					className="dashicons dashicons-upload"
				/>
				<input
					id="ptq-pdf-upload"
					type="file"
					accept="application/pdf,.pdf"
					disabled={ busy }
					onChange={ async ( event ) => {
						const file = event.target.files?.[ 0 ];
						if ( ! file || uploadLock.current ) {
							return;
						}
						event.target.value = '';
						beginReplacement( file.name, async ( strategy ) => {
							uploadLock.current = true;
							setBusy( true );
							setError( '' );
							setProgress( 0 );
							try {
								await uploadPdf(
									assessmentId,
									file,
									setProgress,
									strategy
								);
								await onUploaded( strategy === 'preserve' );
							} catch ( caught ) {
								setError(
									caught instanceof Error
										? caught.message
										: __(
												'The PDF could not be uploaded.',
												'paper-to-quiz'
											)
								);
							} finally {
								uploadLock.current = false;
								setBusy( false );
							}
						} );
					} }
				/>
				<strong>
					{ busy
						? __( 'Uploading PDF…', 'paper-to-quiz' )
						: __(
								'Select a PDF or drop it here',
								'paper-to-quiz'
							) }
				</strong>
				<span>
					{ sprintf(
						/* translators: %d: Maximum PDF size in megabytes. */
						__(
							'Select a PDF file. You can upload up to %d MB.',
							'paper-to-quiz'
						),
						window.paperToQuizAdmin.settings.max_pdf_mb || 50
					) }
				</span>
			</label>
			{ window.paperToQuizAdmin.uploadIssue && (
				<Notice status="warning" isDismissible={ false }>
					{ window.paperToQuizAdmin.uploadIssue }
				</Notice>
			) }
			<div className="ptq-media-divider">
				<span>{ __( 'or', 'paper-to-quiz' ) }</span>
			</div>
			<Button
				variant="secondary"
				disabled={ busy }
				onClick={ selectFromMedia }
			>
				{ __( 'Select from Media Library', 'paper-to-quiz' ) }
			</Button>
			{ busy && (
				<div className="ptq-progress">
					<span style={ { width: `${ progress }%` } } />
					<strong>{ progress }%</strong>
				</div>
			) }
			<ConfirmationDialog
				isOpen={ Boolean( pendingReplacement ) }
				title={ __( 'Replace PDF?', 'paper-to-quiz' ) }
				description={ sprintf(
					/* translators: %s: Selected PDF filename. */
					__(
						'%s will replace the current PDF. How should the selected questions be handled?',
						'paper-to-quiz'
					),
					pendingReplacement?.label || ''
				) }
				confirmLabel={ __(
					'Keep selections and regenerate images',
					'paper-to-quiz'
				) }
				secondaryAction={ {
					label: __( 'Replace and clear questions', 'paper-to-quiz' ),
					isDestructive: true,
					onAction: () => runReplacement( 'clear' ),
				} }
				onClose={ () => setPendingReplacement( null ) }
				onConfirm={ () => runReplacement( 'preserve' ) }
			/>
		</div>
	);
}

function questionNumber( number: number ) {
	return sprintf(
		/* translators: %d: Question number. */
		__( 'Question %d', 'paper-to-quiz' ),
		number
	);
}

function AnswerKey( {
	record,
	demonstrateDescription = false,
	busy,
	onEdit,
	onBusyChange,
	onSaved,
	onError,
}: {
	record: AssessmentRecord;
	demonstrateDescription?: boolean;
	busy: boolean;
	onEdit: () => void;
	onBusyChange: ( busy: boolean ) => void;
	onSaved: () => Promise< void >;
	onError: ( message: string ) => void;
} ) {
	const [ questions, setQuestions ] = useState(
		record.questions.map( ( question ) => ( { ...question } ) )
	);
	const saveLock = useRef( false );
	const target = Number( record.revision.total_points );
	const current = questions.reduce(
		( sum, question ) => sum + Number( question.points ),
		0
	);

	function editQuestion(
		id: string,
		changes: {
			correct_option?: string;
			points?: string;
			alt_text?: string;
		}
	) {
		setQuestions( ( currentQuestions ) =>
			currentQuestions.map( ( question ) =>
				question.id === id ? { ...question, ...changes } : question
			)
		);
		onEdit();
	}

	function distribute() {
		const base = Math.floor( target / questions.length );
		const remainder = target % questions.length;
		setQuestions(
			questions.map( ( question, index ) => ( {
				...question,
				points: String( base + ( index < remainder ? 1 : 0 ) ),
			} ) )
		);
	}

	useEffect( () => {
		if (
			questions.length &&
			questions.every( ( question ) => Number( question.points ) === 0 )
		) {
			distribute();
		}
		// Initial equal distribution only.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	return (
		<div className="ptq-form-section">
			<div className="ptq-section-heading">
				<div>
					<h2>{ __( 'Answer key', 'paper-to-quiz' ) }</h2>
					<p>
						{ sprintf(
							/* translators: 1: Current points. 2: Target points. */
							__( 'Total: %1$s / %2$s', 'paper-to-quiz' ),
							( current / 100 ).toFixed( 2 ),
							( target / 100 ).toFixed( 2 )
						) }
					</p>
				</div>
				<Button
					disabled={ busy }
					onClick={ () => {
						distribute();
						onEdit();
					} }
				>
					{ __( 'Distribute points evenly', 'paper-to-quiz' ) }
				</Button>
			</div>
			{ current !== target && (
				<Notice status="warning" isDismissible={ false }>
					{ __(
						'The points total does not match the target.',
						'paper-to-quiz'
					) }
				</Notice>
			) }
			<div
				className="ptq-answer-key"
				id={ record.assessment.id ? 'ptq-key-target' : undefined }
				tabIndex={ -1 }
				data-ptq-spotlight="answers"
			>
				{ questions.map( ( question, index ) => (
					<div className="ptq-answer-row" key={ question.id }>
						<strong>{ index + 1 }</strong>
						{ ! record.assessment.id && (
							<span>
								{ question.alt_text?.split( '?' )[ 0 ] }?
							</span>
						) }
						{ record.assessment.id &&
							( question.thumb_url ? (
								<AuthenticatedImage
									src={ question.thumb_url }
									alt={
										question.alt_text?.trim() ||
										questionNumber( index + 1 )
									}
								/>
							) : (
								<span>
									{ __( 'No image', 'paper-to-quiz' ) }
								</span>
							) ) }
						<span className="ptq-answer-row__subject">
							{ question.subject_name ||
								__( 'Subject not specified', 'paper-to-quiz' ) }
						</span>
						<RadioControl
							label={ __( 'Correct answer', 'paper-to-quiz' ) }
							disabled={ busy }
							selected={ question.correct_option || '' }
							options={ record.revision.options.map(
								( option ) => ( {
									label: option,
									value: option,
								} )
							) }
							onChange={ ( value ) =>
								editQuestion( question.id, {
									correct_option: value,
								} )
							}
						/>
						<TextControl
							type="number"
							min={ 0 }
							step={ 0.01 }
							label={ __( 'Points', 'paper-to-quiz' ) }
							disabled={ busy }
							value={ String( Number( question.points ) / 100 ) }
							onChange={ ( value ) =>
								editQuestion( question.id, {
									points: String(
										Math.round( Number( value ) * 100 )
									),
								} )
							}
						/>
						<details
							className="ptq-answer-row__description"
							open={
								demonstrateDescription && index === 0
									? true
									: undefined
							}
						>
							<summary>
								<span
									className="dashicons dashicons-format-image"
									aria-hidden="true"
								/>
								{ sprintf(
									/* translators: %d: Question number. */
									__(
										'Image description for question %d (optional)',
										'paper-to-quiz'
									),
									index + 1
								) }
								{ question.alt_text?.trim() && (
									<span
										className="dashicons dashicons-yes"
										aria-hidden="true"
									/>
								) }
							</summary>
							<TextareaControl
								hideLabelFromVision
								placeholder={ questionNumber( index + 1 ) }
								label={ sprintf(
									/* translators: %d: Question number. */
									__(
										'Image description for question %d (optional)',
										'paper-to-quiz'
									),
									index + 1
								) }
								help={ sprintf(
									/* translators: %s: Numbered image label, such as Question 1. */
									__(
										'Screen readers use this text. Describe the question and choices without giving the answer. If blank, the image is named “%s”.',
										'paper-to-quiz'
									),
									questionNumber( index + 1 )
								) }
								disabled={ busy }
								maxLength={ 4000 }
								value={ question.alt_text ?? '' }
								onChange={ ( value ) =>
									editQuestion( question.id, {
										alt_text: value,
									} )
								}
							/>
						</details>
					</div>
				) ) }
			</div>
			<Button
				variant="primary"
				disabled={
					busy ||
					current !== target ||
					questions.some( ( question ) => ! question.correct_option )
				}
				onClick={ async () => {
					if ( saveLock.current ) {
						return;
					}
					saveLock.current = true;
					onBusyChange( true );
					try {
						await api(
							`/admin/revisions/${ record.revision.id }/answer-key`,
							{
								method: 'PUT',
								json: {
									questions: questions.map(
										( question ) => ( {
											id: Number( question.id ),
											alt_text: question.alt_text ?? '',
											correct_option:
												question.correct_option,
											points: Number( question.points ),
										} )
									),
								},
							}
						);
						await onSaved();
					} catch ( caught ) {
						onError(
							caught instanceof Error
								? caught.message
								: __(
										'The answer key could not be saved.',
										'paper-to-quiz'
									)
						);
					} finally {
						saveLock.current = false;
						onBusyChange( false );
					}
				} }
			>
				{ busy ? (
					<BusyLabel>{ __( 'Saving…', 'paper-to-quiz' ) }</BusyLabel>
				) : (
					__( 'Save answer key', 'paper-to-quiz' )
				) }
			</Button>
		</div>
	);
}

function PublishStep( {
	previewOnly = false,
	showPreview,
	record,
	className,
	subjectName,
	onPublish,
	busy,
}: {
	record: AssessmentRecord;
	className: string;
	subjectName: string;
	showPreview: boolean;
	previewOnly?: boolean;
	onPublish: ( mode?: PublicationMode ) => void;
	busy: boolean;
} ) {
	const published = record.assessment.status === 'published';
	const [ mode, choose ] = useState< PublicationMode | undefined >(
		published && record.impact !== 'new_group' ? 'current' : undefined
	);
	const contentName: string =
		record.assessment.type === 'exam'
			? __( 'Exam', 'paper-to-quiz' )
			: __( 'Test', 'paper-to-quiz' );
	const selectedSubjectIds = new Set(
		( record.revision.subject_ids || [] ).map( Number )
	);
	const commonChecks = [
		[
			__( 'PDF uploaded', 'paper-to-quiz' ),
			Boolean( record.revision.source_asset_id ),
		],
		[
			__( 'At least one question selected', 'paper-to-quiz' ),
			record.questions.length > 0,
		],
		[
			__( 'All question images are ready', 'paper-to-quiz' ),
			record.questions.length > 0 &&
				record.questions.every(
					( question ) =>
						question.main_asset_id && question.thumb_asset_id
				),
		],
		[
			__( 'All questions have a valid subject', 'paper-to-quiz' ),
			record.questions.length > 0 &&
				selectedSubjectIds.size > 0 &&
				record.questions.every(
					( question ) =>
						question.subject_id &&
						selectedSubjectIds.has( Number( question.subject_id ) )
				),
		],
		[
			__(
				'All correct answers match the available options',
				'paper-to-quiz'
			),
			record.questions.length > 0 &&
				record.questions.every(
					( question ) =>
						question.correct_option &&
						record.revision.options.includes(
							question.correct_option
						)
				),
		],
		[
			__( 'Points total is correct', 'paper-to-quiz' ),
			record.questions.reduce(
				( sum, question ) => sum + Number( question.points ),
				0
			) === Number( record.revision.total_points ),
		],
		[
			__( 'Class and subject selected', 'paper-to-quiz' ),
			Boolean( record.revision.class_id && selectedSubjectIds.size ),
		],
	] as const;
	const repeatableExam = record.revision.allow_repeat === '1';
	const examChecks = repeatableExam
		? ( [
				[
					__( 'Exam schedule is disabled', 'paper-to-quiz' ),
					! record.revision.window_start_utc &&
						! record.revision.window_end_utc &&
						! record.revision.results_release_at_utc,
				],
				[
					__( 'Ranking is disabled', 'paper-to-quiz' ),
					record.revision.ranking_enabled !== '1',
				],
			] as const )
		: ( [
				[
					__( 'Exam dates are valid', 'paper-to-quiz' ),
					Boolean(
						record.revision.window_start_utc &&
						record.revision.window_end_utc &&
						record.revision.window_start_utc <
							record.revision.window_end_utc
					),
				],
				[
					__( 'Result release date is consistent', 'paper-to-quiz' ),
					! record.revision.results_release_at_utc ||
						! record.revision.window_end_utc ||
						record.revision.results_release_at_utc >=
							record.revision.window_end_utc,
				],
				[
					__(
						'Correct-answer timing matches the result release date',
						'paper-to-quiz'
					),
					Boolean( record.revision.results_release_at_utc )
						? record.revision.feedback_timing === 'scheduled'
						: record.revision.feedback_timing !== 'scheduled',
				],
			] as const );
	const checks =
		record.assessment.type === 'exam'
			? [ ...commonChecks, ...examChecks ]
			: commonChecks;
	const valid = checks.every( ( [ , status ] ) => status );
	let publishLabel: string =
		record.assessment.type === 'exam'
			? __( 'Publish exam', 'paper-to-quiz' )
			: __( 'Publish test', 'paper-to-quiz' );
	if ( published ) {
		publishLabel =
			record.impact === 'new_group'
				? __( 'Publish for new participants', 'paper-to-quiz' )
				: __( 'Apply changes', 'paper-to-quiz' );
		if ( mode === 'separate' ) {
			publishLabel = __( 'Save as a separate draft', 'paper-to-quiz' );
		}
		if ( record.impact === 'unchanged' ) {
			publishLabel = __( 'Close without changes', 'paper-to-quiz' );
		}
	}
	const durationLabel = record.revision.duration_seconds
		? sprintf(
				/* translators: %d: Number of minutes. */
				_n(
					'%d minute',
					'%d minutes',
					Math.ceil(
						Number( record.revision.duration_seconds ) / 60
					),
					'paper-to-quiz'
				),
				Math.ceil( Number( record.revision.duration_seconds ) / 60 )
			)
		: __( 'No time limit', 'paper-to-quiz' );
	const summary: Array< [ string, string | number ] > = [
		[
			sprintf(
				/* translators: %s: Content type, such as Exam or Test. */
				__( '%s title', 'paper-to-quiz' ),
				contentName
			),
			record.revision.title,
		],
		[ __( 'Class', 'paper-to-quiz' ), className ],
		[ __( 'Subjects', 'paper-to-quiz' ), subjectName ],
		[ __( 'Question count', 'paper-to-quiz' ), record.questions.length ],
		[
			__( 'Answer options', 'paper-to-quiz' ),
			record.revision.options.join( ' – ' ),
		],
		[
			__( 'Total points', 'paper-to-quiz' ),
			( Number( record.revision.total_points ) / 100 ).toFixed( 2 ),
		],
	];
	if ( record.assessment.type === 'exam' ) {
		summary.splice(
			3,
			0,
			[ __( 'Duration', 'paper-to-quiz' ), durationLabel ],
			[
				__( 'Access', 'paper-to-quiz' ),
				record.revision.access_mode === 'login_required'
					? __( 'Membership required', 'paper-to-quiz' )
					: __( 'Public', 'paper-to-quiz' ),
			]
		);
	}
	return (
		<div className="ptq-form-section">
			<h2>{ __( 'Review and publish', 'paper-to-quiz' ) }</h2>
			<p>
				{ __(
					'Review the information and preparation status before publishing.',
					'paper-to-quiz'
				) }
			</p>
			{ showPreview && record.questions.length > 0 && (
				<QuestionPreview record={ record } />
			) }
			<div className="ptq-publish-layout">
				<section>
					<h3>
						{ sprintf(
							/* translators: %s: Assessment type. */
							__( '%s summary', 'paper-to-quiz' ),
							contentName
						) }
					</h3>
					<dl className="ptq-publish-summary">
						{ summary.map( ( [ label, value ] ) => (
							<div key={ label }>
								<dt>{ label }</dt>
								<dd>{ value }</dd>
							</div>
						) ) }
					</dl>
				</section>
				<section>
					<h3>{ __( 'Publishing checks', 'paper-to-quiz' ) }</h3>
					<ul className="ptq-checklist">
						{ checks.map( ( [ label, status ] ) => (
							<li
								key={ label }
								className={ status ? 'is-valid' : 'is-invalid' }
							>
								{ status ? '✓' : '×' } { label }
							</li>
						) ) }
					</ul>
				</section>
			</div>
			{ published && (
				<div className="ptq-decision">
					<ChangeSummary
						record={ record }
						draft={ fromRecord( record ) }
						step={ reviewStep }
						separate={ mode === 'separate' }
					/>
					{ record.review &&
						[ 'details', 'release', 'new_group' ].includes(
							record.impact || ''
						) && (
							<PublicationOptions
								record={ record }
								mode={ mode }
								choose={ choose }
								busy={ busy }
							/>
						) }
				</div>
			) }
			<div className="ptq-publish-actions">
				<Button
					variant="primary"
					disabled={
						previewOnly ||
						busy ||
						record.impact === 'invalid_release' ||
						record.impact === 'unavailable' ||
						( published && ( ! mode || ! record.review ) ) ||
						( mode !== 'separate' &&
							( ! valid || publicationClosed( record ) ) )
					}
					onClick={ () => onPublish( mode ) }
				>
					{ busy ? (
						<BusyLabel>
							{ mode === 'separate'
								? __( 'Saving draft…', 'paper-to-quiz' )
								: __( 'Publishing…', 'paper-to-quiz' ) }
						</BusyLabel>
					) : (
						publishLabel
					) }
				</Button>
			</div>
		</div>
	);
}

function QuestionPreview( { record }: { record: AssessmentRecord } ) {
	const [ open, setOpen ] = useState( false );
	const [ index, setIndex ] = useState( 0 );
	const current = record.questions[ index ];
	const position = sprintf(
		/* translators: 1: Current question, 2: Number of questions. */
		__( 'Question %1$d of %2$d', 'paper-to-quiz' ),
		index + 1,
		record.questions.length
	);
	return (
		<div className="ptq-question-preview" data-ptq-spotlight="preview">
			<Button
				id="ptq-preview-button"
				variant="secondary"
				aria-expanded={ open }
				onClick={ () => setOpen( ! open ) }
			>
				{ open
					? __( 'Close preview', 'paper-to-quiz' )
					: __( 'Preview questions', 'paper-to-quiz' ) }
			</Button>
			{ open && (
				<div>
					<strong aria-live="polite">{ position }</strong>
					{ current.image_url ? (
						<AuthenticatedImage
							key={ current.id }
							src={ current.image_url }
							alt={
								current.alt_text?.trim() ||
								questionNumber( index + 1 )
							}
						/>
					) : (
						<p>{ __( 'No image', 'paper-to-quiz' ) }</p>
					) }
					<ul>
						{ record.revision.options.map( ( option ) => (
							<li key={ option }>{ option }</li>
						) ) }
					</ul>
					{ record.questions.length > 1 && (
						<div className="ptq-preview-actions">
							<Button
								variant="secondary"
								disabled={ index === 0 }
								onClick={ () => setIndex( index - 1 ) }
							>
								{ __( 'Previous question', 'paper-to-quiz' ) }
							</Button>
							<Button
								variant="secondary"
								disabled={
									index === record.questions.length - 1
								}
								onClick={ () => setIndex( index + 1 ) }
							>
								{ __( 'Next question', 'paper-to-quiz' ) }
							</Button>
						</div>
					) }
				</div>
			) }
		</div>
	);
}

function AuthenticatedImage( { src, alt }: { src: string; alt: string } ) {
	const nonce = window.paperToQuizAdmin.nonce;
	const options = useMemo(
		() => ( {
			credentials: 'same-origin' as const,
			headers: { 'X-WP-Nonce': nonce },
		} ),
		[ nonce ]
	);
	const { url, loading, error } = useAuthenticatedBlobUrl( src, options );

	if ( error ) {
		return (
			<span className="ptq-image-error" role="alert">
				{ __(
					'The image could not be loaded. Refresh the page and try again.',
					'paper-to-quiz'
				) }
			</span>
		);
	}
	return loading || ! url ? <Spinner /> : <img src={ url } alt={ alt } />;
}

function fromRecord( record: AssessmentRecord ): Draft {
	const revision = record.revision;
	return {
		type: record.assessment.type,
		title: revision.title,
		description: revision.description || '',
		class_id: Number( revision.class_id || 0 ),
		subject_ids:
			revision.subject_ids?.map( Number ) ||
			( revision.subject_id ? [ Number( revision.subject_id ) ] : [] ),
		access_mode: revision.access_mode,
		options: revision.options,
		total_points: Number( revision.total_points ),
		duration_seconds: revision.duration_seconds
			? Number( revision.duration_seconds )
			: null,
		window_start_utc: localDate( revision.window_start_utc ),
		window_end_utc: localDate( revision.window_end_utc ),
		results_release_at_utc: localDate( revision.results_release_at_utc ),
		allow_repeat: revision.allow_repeat === '1',
		ranking_enabled: revision.ranking_enabled === '1',
		ranking_list_enabled: revision.ranking_list_enabled === '1',
		feedback_timing: revision.feedback_timing,
		result_visibility: revision.result_visibility,
		participant_fields: {
			...emptyDraft( record.assessment.type ).participant_fields,
			...revision.participant_fields,
		},
	};
}

function toPayload(
	draft: Draft,
	original?: AssessmentRecord[ 'revision' ],
	published?: AssessmentRecord[ 'revision' ] | null
) {
	// Keep the server's seconds when the minute-resolution input was not edited.
	function date(
		key: 'window_start_utc' | 'window_end_utc' | 'results_release_at_utc'
	) {
		const stored = original?.[ key ];
		const live = published?.[ key ];
		// Restoring a published minute must also restore its original seconds.
		if (
			live &&
			localDate( live ) === policyDraft[ key ] &&
			policyDraft[ key ] !== localDate( stored )
		) {
			return live;
		}
		return stored && localDate( stored ) === policyDraft[ key ]
			? stored
			: utcDate( policyDraft[ key ] );
	}
	const policyDraft =
		draft.type === 'exam' ? normalizeExamPolicy( draft ) : draft;
	return {
		...policyDraft,
		window_start_utc: date( 'window_start_utc' ),
		window_end_utc: date( 'window_end_utc' ),
		results_release_at_utc: date( 'results_release_at_utc' ),
	};
}

function localDate( value?: string ): string {
	if ( ! value ) {
		return '';
	}
	const date = new Date( `${ value.replace( ' ', 'T' ) }Z` );
	const offset = date.getTimezoneOffset() * 60000;
	return new Date( date.getTime() - offset ).toISOString().slice( 0, 16 );
}

function utcDate( value: string ): string | null {
	return value ? new Date( value ).toISOString() : null;
}
