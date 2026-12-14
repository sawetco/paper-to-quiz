import { catalogSuggestions, selectedNames } from './catalogSuggestions';
it( 'offers twelve grades and local school subjects without assuming a curriculum for unknown locales', () => {
	expect( catalogSuggestions( 'tr_TR' ).classes ).toEqual(
		Array.from( { length: 12 }, ( _, i ) => 'Grade ' + ( i + 1 ) )
	);
	expect( catalogSuggestions( 'tr-TR' ).subjects ).toContain(
		'Fen Bilimleri'
	);
	expect( catalogSuggestions( 'en_GB' ).subjects ).toContain( 'Maths' );
	expect( catalogSuggestions( 'en_US' ).subjects ).toContain( 'US History' );
	expect( catalogSuggestions( 'zz' ).subjects ).toContain( 'Mathematics' );
	for ( const lang of [
		'en_US',
		'tr_TR',
		'de',
		'ar',
		'ja',
		'es',
		'pt',
		'nl',
		'fr',
		'it',
		'zz',
	] ) {
		const { subjects } = catalogSuggestions( lang );
		expect( new Set( subjects ).size ).toBe( subjects.length );
		expect( subjects.length ).toBeLessThanOrEqual( 12 );
	}
} );
it( 'accepts multiple custom names, removes empty and repeated values and preserves order beyond one batch', () => {
	const list = catalogSuggestions( 'en_US' ).classes;
	expect(
		selectedNames( list, ' Grade 2 , Lab A; Lab B\nLab A, ,' )
	).toEqual( [ ...list, 'Lab A', 'Lab B' ] );
} );
