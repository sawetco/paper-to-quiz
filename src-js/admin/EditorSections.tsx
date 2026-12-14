import { __ } from '@wordpress/i18n';
import type { AssessmentType } from '../types';

const sections = {
	'ptq-basic': {
		title: __( 'General', 'paper-to-quiz' ),
		path: 'M14 3H5v18h14V8zm0 0v5h5M9 12h6M9 16h4',
	},
	'ptq-score-settings': {
		title: __( 'Questions & points', 'paper-to-quiz' ),
		path: 'm3 6 2 2 4-4M12 6h9M3 13h5M12 13h9M3 19h5M12 19h9',
	},
	'ptq-time': {
		title: __( 'Schedule', 'paper-to-quiz' ),
		path: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 5h3m2 0h3',
	},
	'ptq-results': {
		title: __( 'Results', 'paper-to-quiz' ),
		path: 'M4 20V10m8 10V4m8 16v-7',
	},
	'ptq-people': {
		title: __( 'Participants', 'paper-to-quiz' ),
		path: 'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20a7 6 0 0 1 14 0M16 5a3.5 3.5 0 0 1 0 7m2 3q4 1 4 5',
	},
};

export type SectionId = keyof typeof sections;
const ids = Object.keys( sections ) as SectionId[];

export function initialSection( type: AssessmentType ): SectionId {
	const target = location.hash.slice( 1 );
	return (
		ids.find(
			( id ) => id === target && ( type === 'exam' || id !== 'ptq-time' )
		) || 'ptq-basic'
	);
}

export function fieldSection( field: string ): SectionId {
	if ( field === 'ptq-total-points' ) {
		return 'ptq-score-settings';
	}
	return field.startsWith( 'ptq-window-' ) || field === 'ptq-release'
		? 'ptq-time'
		: 'ptq-basic';
}

export function SectionIcon( { id }: { id: SectionId } ) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			width="20"
			height="20"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.8"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path d={ sections[ id ].path } />
		</svg>
	);
}

export function EditorSections( {
	type,
	active,
	select,
}: {
	type: AssessmentType;
	active: SectionId;
	select: ( id: SectionId ) => void;
} ) {
	const available = ids.filter(
		( id ) => type === 'exam' || id !== 'ptq-time'
	);
	const label = __( 'Edit assessment', 'paper-to-quiz' );
	return (
		<div className="ptq-sections">
			<div role="tablist" aria-label={ label }>
				{ available.map( ( id, index ) => (
					<button
						key={ id }
						type="button"
						id={ 'ptq-tab-' + id }
						role="tab"
						aria-selected={ active === id }
						aria-controls={ id }
						tabIndex={ active === id ? 0 : -1 }
						onClick={ () => select( id ) }
						onKeyDown={ ( event ) => {
							const direction = document.dir === 'rtl' ? -1 : 1;
							const next: Record< string, number > = {
								ArrowLeft: index - direction,
								ArrowRight: index + direction,
								Home: 0,
								End: available.length - 1,
							};
							if (
								! Object.prototype.hasOwnProperty.call(
									next,
									event.key
								)
							) {
								return;
							}
							event.preventDefault();
							const value =
								available[
									( next[ event.key ] + available.length ) %
										available.length
								];
							select( value );
							document
								.getElementById( 'ptq-tab-' + value )
								?.focus();
						} }
					>
						<SectionIcon id={ id } />
						{ sections[ id ].title }
					</button>
				) ) }
			</div>
			<div className="ptq-section-picker">
				<SectionIcon id={ active } />
				<select
					aria-label={ label }
					value={ active }
					onChange={ ( event ) =>
						select( event.target.value as SectionId )
					}
				>
					{ available.map( ( id ) => (
						<option key={ id } value={ id }>
							{ sections[ id ].title }
						</option>
					) ) }
				</select>
			</div>
		</div>
	);
}
