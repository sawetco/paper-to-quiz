import { useEffect, useRef, useState } from '@wordpress/element';
import { Button, Notice, TextControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { api } from './api';
import type { GuideStep, Term } from '../types';

type Props = {
	focused: boolean;
	initial: Exclude< GuideStep, 'skipped' | 'completed' >;
	hasClasses: boolean;
	hasSubjects: boolean;
	loading: boolean;
	loadError: string;
	refresh: () => Promise< void >;
	onClose: () => void;
};

export function SetupGuide( {
	focused,
	initial,
	hasClasses,
	hasSubjects,
	loading,
	loadError,
	refresh,
	onClose,
}: Props ) {
	const Heading = focused ? 'h1' : 'h2';
	const skip = useRef< HTMLButtonElement >( null );
	useEffect( () => {
		function dismiss( event: KeyboardEvent ) {
			if (
				event.key === 'Escape' &&
				! event.defaultPrevented &&
				( focused ||
					skip.current
						?.closest( 'section' )
						?.matches( ':focus-within' ) )
			) {
				skip.current?.click();
			}
		}
		document.addEventListener( 'keydown', dismiss );
		return () => document.removeEventListener( 'keydown', dismiss );
	}, [ focused ] );
	const [ step, setStep ] = useState( initial );
	const [ className, setClassName ] = useState( '' );
	const [ subjectName, setSubjectName ] = useState( '' );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const lock = useRef( false );
	const heading = useRef< HTMLHeadingElement >( null );
	const problem = useRef< HTMLDivElement >( null );
	const moved = useRef( false );
	const ready = hasClasses && hasSubjects;
	const stage = step === 'ready' && ! ready && ! loading ? 'catalog' : step;
	const number = { welcome: 1, catalog: 2, ready: 3 }[ stage ];

	useEffect( () => {
		if ( moved.current ) {
			heading.current?.focus();
		}
	}, [ stage ] );
	useEffect( () => {
		if ( error ) {
			problem.current?.focus();
		}
	}, [ error ] );

	async function move( next: GuideStep, destination?: 'tests' | 'exams' ) {
		if ( lock.current ) {
			return;
		}
		lock.current = true;
		setBusy( true );
		setError( '' );
		const creating = next === 'ready' && stage === 'catalog' && ! ready;
		try {
			if ( creating ) {
				if ( ! hasClasses ) {
					await api< Term >( '/admin/classes', {
						method: 'POST',
						json: { name: className.trim() },
					} );
				}
				if ( ! hasSubjects ) {
					await api< Term >( '/admin/subjects', {
						method: 'POST',
						json: { name: subjectName.trim() },
					} );
				}
				await refresh();
			}
			await api( '/admin/onboarding', {
				method: 'PUT',
				json: { step: next },
			} );
			if ( destination ) {
				window.location.assign(
					'?page=paper-to-quiz-' +
						destination +
						'&action=new&from=setup'
				);
				return;
			}
			if ( next === 'skipped' ) {
				onClose();
				return;
			}
			if ( next === 'completed' ) {
				return;
			}
			moved.current = true;
			setStep( next );
		} catch ( caught ) {
			if ( creating ) {
				// A previous request may already have created one of the two records.
				await refresh();
			}
			setError(
				caught instanceof Error
					? caught.message
					: __( 'Please try again.', 'paper-to-quiz' )
			);
		} finally {
			lock.current = false;
			setBusy( false );
		}
	}

	const unavailable = busy || loading || Boolean( loadError );
	const title = {
		welcome: __( 'Turn your PDF into a quiz', 'paper-to-quiz' ),
		catalog: __( 'Set up your classroom', 'paper-to-quiz' ),
		ready: __( 'What would you like to create?', 'paper-to-quiz' ),
	};
	return (
		<section
			className="ptq-guide"
			aria-labelledby="ptq-guide-heading"
			aria-busy={ busy }
		>
			<div className="ptq-guide__bar">
				<strong>
					<span
						aria-hidden="true"
						className="dashicons dashicons-welcome-learn-more"
					/>
					Paper to Quiz
				</strong>
				<span className="ptq-guide__progress">
					{ sprintf(
						/* translators: %d: Current setup step. */
						__( 'Step %d of 3', 'paper-to-quiz' ),
						number
					) }
					<span aria-hidden="true">
						{ [ 1, 2, 3 ].map( ( n ) => (
							<i
								key={ n }
								className={ n <= number ? 'is-done' : '' }
							/>
						) ) }
					</span>
				</span>
			</div>
			<div className={ 'ptq-guide__body is-' + stage }>
				<div>
					<Heading
						id="ptq-guide-heading"
						ref={ heading }
						tabIndex={ -1 }
					>
						{ title[ stage ] }
					</Heading>
					{ stage === 'welcome' && (
						<p>
							{ __(
								'Start with a worksheet you already use. Select each question on the page, mark the answers and share it with your students.',
								'paper-to-quiz'
							) }
						</p>
					) }
					{ error && (
						<div tabIndex={ -1 } ref={ problem }>
							<Notice status="error" isDismissible={ false }>
								{ error }
							</Notice>
						</div>
					) }
					{ loadError && (
						<Notice status="error" isDismissible={ false }>
							{ loadError }{ ' ' }
							<Button variant="link" onClick={ refresh }>
								{ __( 'Try again', 'paper-to-quiz' ) }
							</Button>
						</Notice>
					) }
					{ stage === 'catalog' && ! loadError && (
						<form
							id="ptq-guide-form"
							onSubmit={ ( event ) => {
								event.preventDefault();
								if ( ! unavailable ) {
									void move( 'ready' );
								}
							} }
						>
							<p>
								{ __(
									'Use one class and one subject to organize your questions. You can add more later.',
									'paper-to-quiz'
								) }
							</p>
							<div className="ptq-guide__choices">
								{ hasClasses ? (
									<p>
										<span
											aria-hidden="true"
											className="dashicons dashicons-yes-alt"
										/>{ ' ' }
										{ __( 'Class ready', 'paper-to-quiz' ) }
									</p>
								) : (
									<TextControl
										label={ __(
											'Class name',
											'paper-to-quiz'
										) }
										placeholder={ __(
											'e.g. Grade 6',
											'paper-to-quiz'
										) }
										value={ className }
										onChange={ setClassName }
										disabled={ unavailable }
										maxLength={ 190 }
										required
									/>
								) }
								{ hasSubjects ? (
									<p>
										<span
											aria-hidden="true"
											className="dashicons dashicons-yes-alt"
										/>{ ' ' }
										{ __(
											'Subject ready',
											'paper-to-quiz'
										) }
									</p>
								) : (
									<TextControl
										label={ __(
											'Subject name',
											'paper-to-quiz'
										) }
										placeholder={ __(
											'e.g. Mathematics',
											'paper-to-quiz'
										) }
										value={ subjectName }
										onChange={ setSubjectName }
										disabled={ unavailable }
										maxLength={ 190 }
										required
									/>
								) }
							</div>
						</form>
					) }
					{ stage === 'ready' && (
						<>
							<p>
								{ __(
									'Next, give it a title and choose the PDF you want to use.',
									'paper-to-quiz'
								) }
							</p>
							<div className="ptq-guide__choices">
								<button
									type="button"
									disabled={ unavailable }
									onClick={ () =>
										void move( 'completed', 'tests' )
									}
								>
									<span
										className="dashicons dashicons-welcome-write-blog"
										aria-hidden="true"
									/>
									<strong>
										{ __(
											'Create a test',
											'paper-to-quiz'
										) }
									</strong>
									{ __(
										'Practice at any time with unlimited attempts.',
										'paper-to-quiz'
									) }
								</button>
								<button
									type="button"
									disabled={ unavailable }
									onClick={ () =>
										void move( 'completed', 'exams' )
									}
								>
									<span
										className="dashicons dashicons-clock"
										aria-hidden="true"
									/>
									<strong>
										{ __(
											'Create an exam',
											'paper-to-quiz'
										) }
									</strong>
									{ __(
										'Set a schedule, time limit or access rules.',
										'paper-to-quiz'
									) }
								</button>
							</div>
						</>
					) }
				</div>
				{ stage === 'welcome' && (
					<div className="ptq-guide__paper" aria-hidden="true">
						<span className="dashicons dashicons-yes" />
						<i />
						<i />
						<i />
					</div>
				) }
			</div>
			<div className="ptq-guide__actions">
				{ stage === 'welcome' ? (
					<Button
						variant="primary"
						disabled={ unavailable }
						onClick={ () => void move( 'catalog' ) }
					>
						{ __( 'Start setup', 'paper-to-quiz' ) }
					</Button>
				) : (
					<Button
						variant="secondary"
						disabled={ busy }
						onClick={ () =>
							void move(
								stage === 'catalog' ? 'welcome' : 'catalog'
							)
						}
					>
						{ __( 'Back', 'paper-to-quiz' ) }
					</Button>
				) }
				{ stage === 'catalog' && ! loadError && (
					<Button
						form="ptq-guide-form"
						type="submit"
						variant="primary"
						disabled={
							unavailable ||
							( ! hasClasses && ! className.trim() ) ||
							( ! hasSubjects && ! subjectName.trim() )
						}
					>
						{ ready
							? __( 'Continue', 'paper-to-quiz' )
							: __( 'Save and continue', 'paper-to-quiz' ) }
					</Button>
				) }
				<Button
					ref={ skip }
					variant="link"
					disabled={ busy }
					onClick={ () => void move( 'skipped' ) }
				>
					{ __( 'Skip setup', 'paper-to-quiz' ) }
				</Button>
			</div>
		</section>
	);
}
