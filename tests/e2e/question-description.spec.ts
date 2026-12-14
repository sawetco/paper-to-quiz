import { expect, test, type Locator } from '@playwright/test';

// The upgrade fixture creates a real shortcode page on the disposable site.
test( 'four question images expose authored names and preserve the numbered fallback', async ( {
	page,
} ) => {
	const pageId = process.env.PTQ_DESCRIPTION_PAGE;
	test.skip( ! pageId, 'Run tests/question-description-upgrade.php first.' );
	expect( pageId ).toMatch( /^\d+$/ );
	await page.goto( '/?page_id=' + pageId );
	const root = page.locator( '.ptq-student-root[data-assessment-id]' );
	const keyboardActivate = async ( control: Locator ) => {
		await expect( control ).toBeVisible();
		for ( let i = 0; i < 80; i++ ) {
			if (
				await control.evaluate( ( element ) =>
					element.matches( ':focus' )
				)
			) {
				await page.keyboard.press( 'Enter' );
				return;
			}
			await page.keyboard.press( 'Tab' );
		}
		throw new Error( 'Control was unreachable with Tab.' );
	};
	const response = page.waitForResponse(
		( r ) =>
			r.url().includes( 'attempts' ) && r.request().method() === 'POST'
	);
	await keyboardActivate(
		root.getByRole( 'button', { name: 'Start exam' } )
	);
	const { questions } = await ( await response ).json();
	expect( questions ).toHaveLength( 4 );
	const names = [
		'Count the dots at left, center and right. A: 2, B: 3, C: 4, D: 5.',
		'Order the lengths: red 4 cm, blue 2 cm. Which is longer? A: red, B: blue, C: equal, D: unknown.',
		'Choose x where 2 < x < 4. A: 1, B: 2, C: 4, D: 3.',
		'Question 4',
	];
	const session = await page.context().newCDPSession( page );
	for ( const [ i, name ] of names.entries() ) {
		expect( questions[ i ] ).not.toHaveProperty( 'correctOption' );
		expect( questions[ i ] ).not.toHaveProperty( 'correct_option' );
		await expect(
			root.getByRole( 'img', { name, exact: true } )
		).toBeVisible();
		// Chromium can expose the new DOM image before its accessibility tree updates.
		await expect
			.poll( async () => {
				const tree = await session.send(
					'Accessibility.getFullAXTree'
				);
				return tree.nodes.some(
					( node ) =>
						! node.ignored &&
						node.role?.value === 'image' &&
						node.name?.value === name
				);
			} )
			.toBe( true );
		const answer = root
			.locator( '.ptq-answer-buttons' )
			.getByRole( 'button', { name: 'ABCD'[ i ], exact: true } );
		await keyboardActivate( answer );
		await expect( answer ).toHaveAttribute( 'aria-pressed', 'true' );
		if ( i < names.length - 1 ) {
			await keyboardActivate(
				root.getByRole( 'button', { name: /^Next/ } )
			);
		}
	}
} );
