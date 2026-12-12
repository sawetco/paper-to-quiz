import { expect, test } from '@playwright/test';

test( 'optional setup resumes and reuses the existing classroom', async ( {
	page,
	baseURL,
} ) => {
	// The local browser runner provisions an active class and subject.
	expect( process.env.PTQ_E2E_ASSESSMENT_ID ).toMatch( /^\d+$/ );
	await page.route(
		( url ) => url.origin !== new URL( baseURL! ).origin,
		( route ) => route.abort()
	);
	await page.goto( '/wp-login.php' );
	await page.getByLabel( 'Username or Email Address' ).fill( 'admin' );
	await page
		.getByLabel( 'Password', { exact: true } )
		.fill( 'paper-to-quiz-integration' );
	await page.getByRole( 'button', { name: 'Log In' } ).click();
	await page.waitForURL( /wp-admin/ );

	const button = ( name: string | RegExp ) =>
		page.getByRole( 'button', { name, exact: typeof name === 'string' } );
	const settings = '/wp-admin/admin.php?page=paper-to-quiz-settings';
	await page.goto( settings );
	await expect( page.getByRole( 'spinbutton' ) ).toHaveCount( 3 );
	await expect( page.getByLabel( 'Maximum PDF size' ) ).toBeVisible();
	const open = page.getByRole( 'link', { name: 'Open setup guide' } );
	await open.press( 'Enter' );
	await button( 'Skip setup' ).press( 'Enter' );
	await expect(
		page.getByRole( 'heading', { name: 'Exams' } )
	).toBeFocused();
	await page.reload();
	await expect(
		page.getByRole( 'heading', { name: 'Exams' } )
	).toBeVisible();
	await expect( button( 'Start setup' ) ).toHaveCount( 0 );

	await page.setViewportSize( { width: 390, height: 844 } );
	await page.goto( settings );
	await open.press( 'Enter' );
	await button( 'Start setup' ).press( 'Enter' );
	const classroom = page.getByRole( 'heading', {
		name: 'Set up your classroom',
	} );
	await expect( classroom ).toBeFocused();
	await expect( page.getByText( 'Class ready' ) ).toBeVisible();
	await expect( page.getByText( 'Subject ready' ) ).toBeVisible();
	await button( 'Back' ).press( 'Enter' );
	await button( 'Start setup' ).press( 'Enter' );
	await button( 'Continue' ).press( 'Enter' );
	const exam = button( /Create an exam/ );
	await expect( exam ).toBeEnabled();
	await page.reload();
	await expect( exam ).toBeEnabled();
	for ( const width of [ 320, 390 ] ) {
		await page.setViewportSize( { width, height: 844 } );
		expect(
			await page.evaluate( () => document.documentElement.scrollWidth )
		).toBeLessThanOrEqual( width );
	}
	await exam.press( 'Enter' );
	await expect( page ).toHaveURL(
		/paper-to-quiz-exams&action=new&from=setup/
	);
	await expect(
		page.getByRole( 'heading', { name: 'New Exam' } )
	).toBeVisible();
	const help = button( 'Show editor tips' );
	if ( await help.isVisible() ) {
		await help.press( 'Enter' );
	}
	await button( 'Show me' ).press( 'Enter' );
	await expect( page.locator( '#ptq-duration' ) ).toBeFocused();
	const saved = page.waitForResponse( ( response ) =>
		response.url().includes( '/admin/editor-tour/exam' )
	);
	await page.keyboard.press( 'Escape' );
	expect( ( await saved ).ok() ).toBe( true );
	await expect( help ).toBeFocused();
	await page.reload();
	await expect( help ).toBeVisible();
	await help.press( 'Enter' );
	await expect( button( 'Skip tour' ) ).toBeVisible();
	await button( 'Back to list' ).press( 'Enter' );
	await expect( page ).not.toHaveURL( /action=new/ );
	await page.reload();
	await expect(
		page.getByRole( 'heading', { name: 'Exams' } )
	).toBeVisible();
	await expect( button( 'Start setup' ) ).toHaveCount( 0 );
} );
