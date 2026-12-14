import { useLayoutEffect, useRef, useState } from '@wordpress/element';
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import type { ReactNode } from 'react';
import type { AssessmentType } from '../types';

function stops( type: AssessmentType ) {
	return [
		{
			target: '#ptq-title',
			copy: __(
				'Choose a recognizable title. Here we use a short arithmetic exercise.',
				'paper-to-quiz'
			),
		},
		{
			target: '#ptq-class',
			copy: __(
				'Select the class this activity is for.',
				'paper-to-quiz'
			),
		},
		{
			target: '#ptq-subject-list',
			copy: __(
				'Select one or more subjects. Each question belongs to one of them.',
				'paper-to-quiz'
			),
		},
		{
			target: '#ptq-description',
			copy: __(
				'Give students a short instruction before they start.',
				'paper-to-quiz'
			),
		},
		{
			target: '#ptq-options',
			copy: __(
				'Match the answer choices to the PDF. Our questions use A through D.',
				'paper-to-quiz'
			),
		},
		{
			target: '#ptq-total-points',
			copy: __(
				'Set the total score. We will split 100 points between three questions.',
				'paper-to-quiz'
			),
		},
		...( type === 'exam'
			? [
					{
						target: '#ptq-duration',
						copy: __(
							'Each student has 20 minutes. The closing time can shorten that limit.',
							'paper-to-quiz'
						),
					},
				]
			: [] ),
		...( type === 'exam'
			? [
					{
						target: '#ptq-access',
						copy: __(
							'Allow guests to join by link or require a WordPress account.',
							'paper-to-quiz'
						),
					},
				]
			: [] ),
		...( type === 'exam'
			? [
					{
						target: '#ptq-window-start',
						copy: __(
							'Students can start at 09:00 in your device’s time zone.',
							'paper-to-quiz'
						),
					},
				]
			: [] ),
		...( type === 'exam'
			? [
					{
						target: '#ptq-window-end',
						copy: __(
							'Submissions close at 10:00, even for students who start late.',
							'paper-to-quiz'
						),
					},
				]
			: [] ),
		...( type === 'exam'
			? [
					{
						target: '#ptq-release',
						copy: __(
							'Hold results until 10:30 so nobody sees their score during the exam.',
							'paper-to-quiz'
						),
					},
				]
			: [] ),
		{
			target: '#ptq-feedback',
			copy: __(
				'Choose when to reveal correct answers. A scheduled release takes priority.',
				'paper-to-quiz'
			),
		},
		{
			target: '#ptq-visibility',
			copy: __(
				'Hide result confirms submission. Score only adds points and a percentage. Summary adds correct, wrong and blank counts. With answers adds each response. The answer key follows your feedback setting.',
				'paper-to-quiz'
			),
		},
		...( type === 'exam'
			? [
					{
						target: '.ptq-demo-repeat',
						copy: __(
							'Keep one attempt for this scheduled exam. Repeat attempts disable ranking.',
							'paper-to-quiz'
						),
					},
				]
			: [] ),
		...( type === 'exam'
			? [
					{
						target: '.ptq-demo-rank',
						copy: __(
							'Enable ranking to show eligible students their position.',
							'paper-to-quiz'
						),
					},
				]
			: [] ),
		...( type === 'exam'
			? [
					{
						target: '.ptq-demo-list',
						copy: __(
							'A public list also shows masked names, scores and times. Enable it only if appropriate.',
							'paper-to-quiz'
						),
					},
				]
			: [] ),
		{
			target: '.ptq-field-first_name',
			copy: __(
				'Ask for a first name. Mark it required only if everyone must provide it.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-field-last_name',
			copy: __(
				'A surname helps distinguish students with the same first name.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-field-school',
			copy: __(
				'Ask for the school only when students come from different schools.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-field-class_section',
			copy: __(
				'Use class and section to tell groups such as 6A and 6B apart.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-field-email',
			copy: __(
				'Only request an email address if needed. We leave it off here.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-field-phone',
			copy: __(
				'Leave phone numbers off unless you need to contact participants by phone.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-dropzone',
			copy: __(
				'Choose your PDF. Here is a sample page with three questions.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-sample-crop',
			copy: __(
				'Draw a separate frame around each question and its choices. Leave the answer key outside.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-answer-row__subject',
			copy: __(
				'Check the subject for each selection. All three here are mathematics questions.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-answer-row .components-radio-control',
			copy: __(
				'Mark the correct option for each question. The answers are B, C and A.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-answer-row input[type="number"]',
			copy: __(
				'Assign 30, 30 and 40 points. They add up to the 100 points set earlier.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-answer-row textarea',
			copy: __(
				'Open the optional image description to describe the question for screen readers. Leave it blank to use the question number. Never include the correct answer.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-section-heading button',
			copy: __(
				'To give each question the same weight, choose Distribute points evenly instead.',
				'paper-to-quiz'
			),
		},
		{
			target: '#ptq-preview-button',
			copy: __(
				'Open the preview to check that each question and all its options are readable.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-checklist',
			copy: __(
				'Review the questions, points and settings before publishing.',
				'paper-to-quiz'
			),
		},
		{
			target: '.ptq-publish-actions button',
			copy: __(
				'Publishing gives you a shortcode to add to a page or post. This example stays private and is discarded when you finish.',
				'paper-to-quiz'
			),
		},
	];
}

export function EditorTour( {
	type,
	close,
	children,
}: {
	type: AssessmentType;
	close: () => void;
	children: ( target: string, seen: string[] ) => ReactNode;
} ) {
	const [ index, setIndex ] = useState( 0 );
	const dialog = useRef< HTMLDialogElement >( null );
	const mask = useRef< HTMLDivElement >( null );
	const tip = useRef< HTMLDivElement >( null );
	const surface = useRef< HTMLDivElement >( null );
	const steps = stops( type );
	const { target, copy } = steps[ index ];
	useLayoutEffect( () => {
		const root = dialog.current!;
		surface.current!.inert = true;
		root.showModal();
		return () => root.close();
	}, [] );
	useLayoutEffect( () => {
		const root = dialog.current!;
		const card = tip.current!;
		const area = surface.current!;
		const anchor = area.querySelector< HTMLElement >( target ) || area;
		anchor.classList.add( 'ptq-highlight' );
		const place = () => {
			const rect = anchor.getBoundingClientRect();
			const width = card.offsetWidth;
			const height = card.offsetHeight;
			const top = rect.top + root.scrollTop;
			// WordPress resets box-shadow on native selects. Draw the cutout
			// outside the inert surface, including any clipped parents.
			Object.assign( mask.current!.style, {
				top: top + 'px',
				left: rect.left + 'px',
				width: rect.width + 'px',
				height: rect.height + 'px',
			} );
			const above =
				rect.bottom + height + 28 > innerHeight &&
				rect.top > height + 28;
			card.style.left =
				Math.max(
					12,
					Math.min( rect.left, root.clientWidth - width - 12 )
				) + 'px';
			card.style.top =
				( above ? top - height - 16 : top + rect.height + 16 ) + 'px';
			area.style.paddingBottom = height + 56 + 'px';
			const start = above ? top - height - 16 : top;
			root.scrollTop = Math.max(
				0,
				start -
					Math.max(
						20,
						( innerHeight - height - rect.height - 16 ) / 2
					)
			);
		};
		place();
		card.focus( { preventScroll: true } );
		const observer = new ResizeObserver( place );
		observer.observe( card );
		observer.observe( anchor );
		window.addEventListener( 'resize', place );
		return () => {
			observer.disconnect();
			window.removeEventListener( 'resize', place );
			anchor.classList.remove( 'ptq-highlight' );
		};
	}, [ target ] );
	return (
		<dialog
			className="ptq-training"
			ref={ dialog }
			aria-labelledby="ptq-tour-label"
			onCancel={ ( event ) => {
				event.preventDefault();
				close();
			} }
		>
			<div ref={ surface } className="ptq-training__surface">
				{ children(
					target,
					steps.slice( 0, index + 1 ).map( ( step ) => step.target )
				) }
			</div>
			<div ref={ mask } className="ptq-tour-mask" aria-hidden="true" />
			<div
				key={ target }
				className="ptq-training__tip"
				ref={ tip }
				tabIndex={ -1 }
				role="group"
				aria-labelledby="ptq-tour-label"
				aria-describedby="ptq-tour-copy"
			>
				<strong id="ptq-tour-label">
					{ sprintf(
						/* translators: 1: Current tutorial step, 2: Total steps. */
						__( 'Practice only · %1$d/%2$d', 'paper-to-quiz' ),
						index + 1,
						steps.length
					) }
				</strong>
				<p id="ptq-tour-copy" aria-live="polite">
					{ copy }
				</p>
				<div>
					{ index > 0 && (
						<Button
							variant="secondary"
							onClick={ () => setIndex( index - 1 ) }
						>
							{ __( 'Back', 'paper-to-quiz' ) }
						</Button>
					) }
					{ index < steps.length - 1 && (
						<Button
							variant="primary"
							onClick={ () => setIndex( index + 1 ) }
						>
							{ __( 'Next', 'paper-to-quiz' ) }
						</Button>
					) }
					<Button
						variant={
							index === steps.length - 1 ? 'primary' : 'link'
						}
						onClick={ close }
					>
						{ __( 'End tutorial', 'paper-to-quiz' ) }
					</Button>
				</div>
			</div>
		</dialog>
	);
}
