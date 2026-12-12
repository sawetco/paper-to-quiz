import { useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

export type ShareTarget = { id: number; title: string };

async function copyText( value: string ): Promise< boolean > {
	try {
		if ( navigator.clipboard?.writeText ) {
			await navigator.clipboard.writeText( value );
			return true;
		}
		const input = document.createElement( 'textarea' );
		const previous = input.ownerDocument.activeElement;
		input.value = value;
		input.readOnly = true;
		input.style.position = 'fixed';
		input.style.opacity = '0';
		document.body.appendChild( input );
		try {
			input.select();
			return document.execCommand( 'copy' );
		} finally {
			input.remove();
			if ( previous instanceof HTMLElement ) {
				previous.focus( { preventScroll: true } );
			}
		}
	} catch {
		return false;
	}
}

export function ShortcodeCopy( {
	id,
	title,
	compact = false,
}: ShareTarget & { compact?: boolean } ) {
	const code = `[paper_to_quiz id="${ id }"]`;
	const field = useRef< HTMLInputElement >( null );
	const [ state, setState ] = useState<
		'idle' | 'busy' | 'copied' | 'manual'
	>( 'idle' );
	const manual = state === 'manual';

	useEffect( () => {
		if ( manual ) {
			field.current?.focus();
			field.current?.select();
		}
	}, [ manual ] );

	async function copy() {
		if ( state === 'busy' ) {
			return;
		}
		setState( 'busy' );
		setState( ( await copyText( code ) ) ? 'copied' : 'manual' );
	}

	return (
		<div className={ compact ? 'ptq-copy is-compact' : 'ptq-copy' }>
			{ ( ! compact || manual ) && (
				<input
					ref={ field }
					type="text"
					readOnly
					value={ code }
					aria-label={ sprintf(
						/* translators: %s: Assessment title. */
						__( 'Shortcode for %s', 'paper-to-quiz' ),
						title
					) }
					onFocus={ ( event ) => event.currentTarget.select() }
					onClick={ ( event ) => event.currentTarget.select() }
				/>
			) }
			<button
				type="button"
				className={
					compact && ! manual
						? 'ptq-shortcode-copy'
						: 'button button-primary'
				}
				aria-label={ sprintf(
					/* translators: %s: Assessment title. */
					__( 'Copy shortcode for %s', 'paper-to-quiz' ),
					title
				) }
				aria-disabled={ state === 'busy' }
				onClick={ copy }
			>
				{ compact && ! manual ? (
					<code>{ code }</code>
				) : (
					__( 'Copy shortcode', 'paper-to-quiz' )
				) }
			</button>
			<div role="status">
				{ state === 'copied' &&
					__(
						'Shortcode copied to the clipboard.',
						'paper-to-quiz'
					) }
			</div>
			{ manual && (
				<div role="alert">
					{ __(
						'Automatic copy failed. Select the shortcode and use Copy on your device, or press Ctrl+C or ⌘C.',
						'paper-to-quiz'
					) }
				</div>
			) }
		</div>
	);
}

export function SharePanel( {
	target,
	onClose,
}: {
	target: ShareTarget;
	onClose: () => void;
} ) {
	const heading = useRef< HTMLHeadingElement >( null );
	useEffect( () => {
		heading.current?.focus();
	}, [ target ] );

	const panel = useRef< HTMLElement >( null );
	useEffect( () => {
		const element = panel.current;
		function dismiss( event: KeyboardEvent ) {
			if ( event.key === 'Escape' && ! event.defaultPrevented ) {
				event.preventDefault();
				onClose();
			}
		}
		element?.addEventListener( 'keydown', dismiss );
		return () => element?.removeEventListener( 'keydown', dismiss );
	}, [ onClose ] );

	return (
		<section
			ref={ panel }
			className="ptq-share"
			aria-labelledby="ptq-share-title"
		>
			<h2 ref={ heading } tabIndex={ -1 } id="ptq-share-title">
				{ __( 'Share with students', 'paper-to-quiz' ) }
			</h2>
			<p>
				<strong>{ target.title }</strong>
			</p>
			<p>
				{ __(
					'Published in Paper to Quiz. This does not create or publish a WordPress page.',
					'paper-to-quiz'
				) }
			</p>
			<ShortcodeCopy { ...target } />
			<ol>
				<li>
					{ __(
						'Under Pages, open the page you want students to visit.',
						'paper-to-quiz'
					) }
				</li>
				<li>
					{ __(
						'Add a Shortcode block and paste the code above.',
						'paper-to-quiz'
					) }
				</li>
				<li>
					{ __(
						'Publish or update the page, then send its link to your students.',
						'paper-to-quiz'
					) }
				</li>
			</ol>
			<button type="button" className="button" onClick={ onClose }>
				{ __( 'Back to list', 'paper-to-quiz' ) }
			</button>
		</section>
	);
}
