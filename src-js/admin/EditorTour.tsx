import { useEffect, useRef, useState } from '@wordpress/element';
import { Button, Notice } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import type { AssessmentType } from '../types';
import { api } from './api';

function tips( type: AssessmentType ) {
	return [
		type === 'exam'
			? {
					title: __( 'Who can take this exam?', 'paper-to-quiz' ),
					text: __(
						'Set a time limit and choose public or member access. Set the opening and closing dates under Exam schedule.',
						'paper-to-quiz'
					),
					target: 'ptq-duration',
				}
			: {
					title: __( 'Set up a practice test', 'paper-to-quiz' ),
					text: __(
						'Students can repeat this public test without a timer. Choose the answer options and total points.',
						'paper-to-quiz'
					),
					target: 'ptq-total-points',
				},
		{
			title: __( 'Choose your worksheet', 'paper-to-quiz' ),
			text: __(
				'Drop a PDF here or select one from the Media Library. The question editor opens after upload.',
				'paper-to-quiz'
			),
			target: 'ptq-pdf-target',
		},
		{
			title: __( 'Select one question at a time', 'paper-to-quiz' ),
			text: __(
				'Drag around the question and its choices. Check the subject for each selection, then save.',
				'paper-to-quiz'
			),
			target: 'ptq-select-tool',
		},
		{
			title: __( 'Mark the correct answers', 'paper-to-quiz' ),
			text: __(
				'Choose one answer per question. Assign points yourself or distribute them evenly to match the total.',
				'paper-to-quiz'
			),
			target: 'ptq-key-target',
		},
		{
			title: __( 'Check the student view', 'paper-to-quiz' ),
			text: __(
				'Preview the questions and review the checks. After publishing, add the shortcode to a WordPress page or post.',
				'paper-to-quiz'
			),
			target: 'ptq-preview-button',
		},
	];
}

export function EditorTour( {
	type,
	step,
}: {
	type: AssessmentType;
	step: number;
} ) {
	const config = window.paperToQuizAdmin;
	const [ active, setActive ] = useState( Boolean( config.offerTour ) );
	const [ error, setError ] = useState( false );
	const [ missing, setMissing ] = useState( false );
	const help = useRef< HTMLButtonElement >( null );
	const close = useRef< HTMLButtonElement >( null );
	const panel = useRef< HTMLElement >( null );
	const replay = useRef( false );
	const pending = useRef( false );
	const tip = tips( type )[ step ];
	const last = step === 4;
	useEffect( () => {
		setMissing( false );
		if ( ! active ) {
			return;
		}
		if ( replay.current || step > 0 ) {
			panel.current?.focus();
			panel.current?.scrollIntoView( {
				block: 'nearest',
				behavior: 'instant',
			} );
		}
		function escape( event: KeyboardEvent ) {
			if (
				event.key === 'Escape' &&
				! event.defaultPrevented &&
				! document.querySelector( '[aria-modal="true"], .media-modal' )
			) {
				close.current?.click();
			}
		}
		document.addEventListener( 'keydown', escape );
		return () => document.removeEventListener( 'keydown', escape );
	}, [ active, step ] );

	async function dismiss() {
		if ( pending.current ) {
			return;
		}
		pending.current = true;
		config.offerTour = false;
		setActive( false );
		window.requestAnimationFrame( () => help.current?.focus() );
		try {
			await api( '/admin/editor-tour/' + type, {
				method: 'PUT',
				json: { state: last ? 'completed' : 'skipped' },
			} );
		} catch {
			setError( true );
		} finally {
			pending.current = false;
		}
	}

	if ( ! active ) {
		return (
			<div className="ptq-tour-help">
				<Button
					ref={ help }
					variant="link"
					onClick={ () => {
						replay.current = true;
						setError( false );
						setActive( true );
					} }
				>
					{ __( 'Show editor tips', 'paper-to-quiz' ) }
				</Button>
				{ error && (
					<Notice status="warning" isDismissible={ false }>
						{ __(
							'Tips closed for now. Your preference could not be saved.',
							'paper-to-quiz'
						) }
					</Notice>
				) }
			</div>
		);
	}

	return (
		<aside
			className="ptq-tip"
			tabIndex={ -1 }
			aria-labelledby="ptq-tip-title"
			aria-describedby="ptq-tip-description"
			ref={ panel }
		>
			<div>
				<span className="ptq-tip__step">
					{ sprintf(
						/* translators: %d: Current authoring step. */
						__( 'Tip %d of 5', 'paper-to-quiz' ),
						step + 1
					) }
				</span>
				<h2 id="ptq-tip-title">{ tip.title }</h2>
				<p id="ptq-tip-description">{ tip.text }</p>
				{ missing && (
					<p role="status">
						{ __(
							'This control is not available yet. You can keep working and try again later.',
							'paper-to-quiz'
						) }
					</p>
				) }
			</div>
			<div className="ptq-tip__actions">
				<Button
					variant="secondary"
					onClick={ () => {
						const target = document.getElementById( tip.target );
						if (
							! target ||
							! target.getClientRects().length ||
							target.matches( ':disabled' )
						) {
							setMissing( true );
							return;
						}
						setMissing( false );
						target.focus( { preventScroll: true } );
						target.scrollIntoView( {
							block: 'center',
							behavior: 'instant',
						} );
					} }
				>
					{ __( 'Show me', 'paper-to-quiz' ) }
				</Button>
				<Button
					ref={ close }
					variant="link"
					onClick={ () => void dismiss() }
				>
					{ last
						? __( 'Finish tour', 'paper-to-quiz' )
						: __( 'Skip tour', 'paper-to-quiz' ) }
				</Button>
			</div>
		</aside>
	);
}
