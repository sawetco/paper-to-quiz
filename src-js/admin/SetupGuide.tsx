import { useEffect, useRef, useState } from '@wordpress/element';
import { Button, Notice, TextareaControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { api } from './api';
import { catalogSuggestions, selectedNames } from './catalogSuggestions';
import type { GuideStep } from '../types';

type Props = {
	initial: Exclude< GuideStep, 'skipped' | 'completed' >;
	loading: boolean;
	loadError: string;
	refresh: () => Promise< void >;
	onClose: () => void;
};

function Welcome() {
	const features = [
		[
			'dashicons-media-document',
			__( 'Use your own worksheets', 'paper-to-quiz' ),
			__(
				'Frame questions on a PDF, add image descriptions and set answers and points.',
				'paper-to-quiz'
			),
		],
		[
			'dashicons-clock',
			__( 'Practice or assess', 'paper-to-quiz' ),
			__(
				'Offer repeatable tests or schedule a timed exam for guests or members.',
				'paper-to-quiz'
			),
		],
		[
			'dashicons-chart-bar',
			__( 'Follow progress', 'paper-to-quiz' ),
			__(
				'Review scores by subject, schedule results and choose whether to show a ranking.',
				'paper-to-quiz'
			),
		],
	];
	return (
		<>
			<p>
				{ __(
					'Create interactive assessments from your PDFs. Add them to a WordPress page or post with a shortcode and share the link.',
					'paper-to-quiz'
				) }
			</p>
			<ul className="ptq-guide__features">
				{ features.map( ( [ icon, title, body ] ) => (
					<li key={ icon }>
						<span
							className={ 'dashicons ' + icon }
							aria-hidden="true"
						/>
						<strong>{ title }</strong>
						{ body }
					</li>
				) ) }
			</ul>
		</>
	);
}

export function SetupGuide( {
	initial,
	loading,
	loadError,
	refresh,
	onClose,
}: Props ) {
	const [ stage, setStage ] = useState(
		initial === 'catalog' ? 'classes' : initial
	);
	const [ selection, setSelection ] = useState< {
		classes: string[];
		subjects: string[];
	} >( { classes: [], subjects: [] } );
	const [ custom, setCustom ] = useState( { classes: '', subjects: '' } );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const lock = useRef( false );
	const heading = useRef< HTMLHeadingElement >( null );
	const problem = useRef< HTMLDivElement >( null );
	const exit = useRef< () => void >( () => undefined );
	const options = catalogSuggestions(
		window.paperToQuizAdmin.adminLocale || ''
	);
	const group = stage === 'classes' || stage === 'subjects' ? stage : null;
	const names = group
		? selectedNames( selection[ group ], custom[ group ] )
		: [];
	const number = { welcome: 1, classes: 2, subjects: 3, ready: 4 }[ stage ];
	const title = {
		welcome: __( 'Bring your worksheets to life', 'paper-to-quiz' ),
		classes: __( 'Which classes do you teach?', 'paper-to-quiz' ),
		subjects: __( 'Which subjects do you teach?', 'paper-to-quiz' ),
		ready: __( 'Setup complete', 'paper-to-quiz' ),
	};
	useEffect( () => {
		heading.current?.closest( '.ptq-setup-page' )?.scrollTo( 0, 0 );
		heading.current?.focus( { preventScroll: true } );
	}, [ stage ] );
	useEffect( () => {
		if ( error ) {
			problem.current?.focus();
		}
	}, [ error ] );
	useEffect( () => {
		function dismiss( event: KeyboardEvent ) {
			if ( event.key === 'Escape' && ! event.defaultPrevented ) {
				exit.current();
			}
		}
		document.addEventListener( 'keydown', dismiss );
		return () => document.removeEventListener( 'keydown', dismiss );
	}, [] );

	async function move(
		next: Exclude< GuideStep, 'catalog' | 'completed' >,
		create = false
	) {
		if ( lock.current ) {
			return;
		}
		lock.current = true;
		setBusy( true );
		setError( '' );
		let savingNames = false;
		try {
			const destination = next === 'ready' ? 'completed' : next;
			if ( create && group && names.length ) {
				if ( names.some( ( name ) => name.length > 100 ) ) {
					throw new Error(
						__(
							'Use at most 100 characters per name.',
							'paper-to-quiz'
						)
					);
				}
				savingNames = true;
				// Only advance site progress on the last successful batch. Retrying
				// after a lost response reuses the existing active terms by slug.
				for ( let i = 0; i < names.length; i += 10 ) {
					await api( '/admin/onboarding', {
						method: 'PUT',
						json: {
							step: i + 10 >= names.length ? destination : stage,
							[ group ]: names.slice( i, i + 10 ),
						},
					} );
				}
				await refresh();
			} else {
				await api( '/admin/onboarding', {
					method: 'PUT',
					json: { step: destination },
				} );
			}
			if ( next === 'skipped' ) {
				onClose();
				return;
			}
			setStage( next );
		} catch ( caught ) {
			const message =
				caught instanceof Error
					? caught.message
					: __( 'Please try again.', 'paper-to-quiz' );
			setError(
				savingNames
					? message +
							' ' +
							__(
								'Some names may already be saved. You can retry without creating duplicates.',
								'paper-to-quiz'
							)
					: message
			);
			if ( savingNames ) {
				await refresh();
			}
		} finally {
			setBusy( false );
			lock.current = false;
		}
	}
	useEffect( () => {
		exit.current = () => {
			if ( stage === 'ready' ) {
				onClose();
			} else {
				void move( 'skipped' );
			}
		};
	} );
	const forward = stage === 'classes' ? 'subjects' : 'ready';
	const toEditor = '?page=paper-to-quiz-exams&action=new&from=setup';
	return (
		<section
			className="ptq-guide"
			aria-labelledby="ptq-guide-heading"
			aria-busy={ busy }
		>
			<div className="ptq-guide__bar">
				<strong>
					<img
						width="36"
						height="36"
						src={
							window.paperToQuizAdmin.pluginUrl +
							'src-js/admin/mark.svg'
						}
						alt=""
					/>
					Paper to Quiz
				</strong>
				<span
					className="ptq-guide__progress"
					role="progressbar"
					aria-label={ __( 'Setup progress', 'paper-to-quiz' ) }
					aria-valuenow={ number }
					aria-valuemin={ 0 }
					aria-valuemax={ 4 }
				>
					{ [ 1, 2, 3, 4 ].map( ( n ) => (
						<i
							key={ n }
							className={ n <= number ? 'is-done' : '' }
						/>
					) ) }
					<b dir="ltr">{ number }/4</b>
				</span>
			</div>
			<div key={ stage } className={ 'ptq-guide__body is-' + stage }>
				{ stage === 'ready' && (
					<span
						className="dashicons dashicons-yes-alt"
						aria-hidden="true"
					/>
				) }
				<h1 id="ptq-guide-heading" ref={ heading } tabIndex={ -1 }>
					{ title[ stage ] }
				</h1>
				{ error && (
					<div tabIndex={ -1 } ref={ problem }>
						<Notice isDismissible={ false } status="error">
							{ error }
						</Notice>
					</div>
				) }
				{ stage === 'welcome' && <Welcome /> }
				{ group && (
					<>
						<p>
							{ __(
								'Select suggestions or enter your own names. You can change these later.',
								'paper-to-quiz'
							) }
						</p>
						{ loadError && (
							<Notice isDismissible={ false } status="error">
								{ loadError }{ ' ' }
								<Button variant="link" onClick={ refresh }>
									{ __( 'Try again', 'paper-to-quiz' ) }
								</Button>
							</Notice>
						) }
						<fieldset className="ptq-catalog" disabled={ busy }>
							<legend className="screen-reader-text">
								{ title[ group ] }
							</legend>
							{ options[ group ].map( ( name, index ) => {
								const id = 'ptq-' + group + '-' + index;
								return (
									<label htmlFor={ id } key={ name }>
										<input
											id={ id }
											type="checkbox"
											checked={ selection[
												group
											].includes( name ) }
											onChange={ ( event ) =>
												setSelection( {
													...selection,
													[ group ]: event.target
														.checked
														? [
																...selection[
																	group
																],
																name,
															]
														: selection[
																group
															].filter(
																( item ) =>
																	item !==
																	name
															),
												} )
											}
										/>
										{ name }
									</label>
								);
							} ) }
						</fieldset>
						<TextareaControl
							key={ group }
							rows={ 2 }
							label={
								group === 'classes'
									? __( 'Other classes', 'paper-to-quiz' )
									: __( 'Other subjects', 'paper-to-quiz' )
							}
							help={ __(
								'Enter as many names as you like, separated by commas or new lines. All entered names will be included.',
								'paper-to-quiz'
							) }
							value={ custom[ group ] }
							onChange={ ( value ) =>
								setCustom( { ...custom, [ group ]: value } )
							}
							disabled={ busy }
							__nextHasNoMarginBottom
						/>
					</>
				) }
				{ stage === 'ready' && (
					<p>
						{ __(
							'Start your first exam or follow a guided example. The tutorial will not save or publish anything.',
							'paper-to-quiz'
						) }
					</p>
				) }
			</div>
			<div className="ptq-guide__actions">
				{ stage === 'welcome' && (
					<>
						<Button
							variant="tertiary"
							disabled={ busy }
							onClick={ () => void move( 'skipped' ) }
						>
							{ __( 'Skip setup', 'paper-to-quiz' ) }
						</Button>
						<Button
							variant="primary"
							disabled={ busy }
							onClick={ () => void move( 'classes' ) }
						>
							{ __( 'Start setup', 'paper-to-quiz' ) }{ ' ' }
							<span aria-hidden="true">→</span>
						</Button>
					</>
				) }
				{ group && (
					<>
						<Button
							variant="tertiary"
							disabled={ busy }
							onClick={ () =>
								void move(
									group === 'classes' ? 'welcome' : 'classes'
								)
							}
						>
							{ __( 'Back', 'paper-to-quiz' ) }
						</Button>
						<Button
							variant="tertiary"
							disabled={ busy }
							onClick={ () => void move( forward ) }
						>
							{ __( 'Skip this step', 'paper-to-quiz' ) }
						</Button>
						<Button
							variant="primary"
							disabled={
								busy ||
								loading ||
								Boolean( loadError ) ||
								! names.length
							}
							onClick={ () => void move( forward, true ) }
						>
							{ busy
								? __( 'Saving…', 'paper-to-quiz' )
								: sprintf(
										/* translators: %d: Number of names to create. */
										__(
											'Create selected (%d)',
											'paper-to-quiz'
										),
										names.length
									) }
						</Button>
					</>
				) }
				{ stage === 'ready' && (
					<>
						<Button
							variant="secondary"
							href={ toEditor + '&tour=1' }
						>
							{ __(
								'Teach me to create an exam',
								'paper-to-quiz'
							) }
						</Button>
						<Button variant="primary" href={ toEditor }>
							{ __( 'Start creating an exam', 'paper-to-quiz' ) }
						</Button>
					</>
				) }
			</div>
		</section>
	);
}
