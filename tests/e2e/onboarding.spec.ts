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
	// Wait for Core’s deferred focus before filling either field.
	await expect( page.locator( '#user_login' ) ).toBeFocused();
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
		name: 'Which classes do you teach?',
	} );
	await expect( classroom ).toBeFocused();
	await expect( page.getByLabel( 'Grade 6' ) ).toBeVisible();
	await expect( page.locator( '.ptq-catalog input' ) ).toHaveCount( 12 );
	await button( 'Back' ).press( 'Enter' );
	await button( 'Start setup' ).press( 'Enter' );
	await page.getByLabel( 'Grade 6', { exact: true } ).check();
	// Interrupt only the last batch, then replay the first batch by retrying.
	const entered = Array.from(
		{ length: 11 },
		( _, i ) => 'Workshop ' + ( i + 1 )
	);
	await page
		.getByLabel( 'Other classes' )
		.fill( 'Grade 6, ' + entered.join( '\n' ) );
	const sizes: number[] = [];
	await page.route( '**/*', async ( route ) => {
		const request = route.request();
		if (
			request.method() === 'PUT' &&
			request.url().includes( '/admin/onboarding' )
		) {
			const classes = request.postDataJSON().classes;
			if ( classes ) {
				sizes.push( classes.length );
				if ( sizes.length === 2 ) {
					await route.fulfill( {
						status: 503,
						json: { message: 'Try again.' },
					} );
					return;
				}
			}
		}
		await route.fallback();
	} );
	const create = button( 'Create selected (12)' );
	await create.press( 'Enter' );
	await expect(
		page.locator( '.ptq-guide .components-notice' )
	).toContainText( 'retry without creating duplicates' );
	await expect( page.getByLabel( 'Grade 6', { exact: true } ) ).toBeChecked();
	await create.press( 'Enter' );
	await expect(
		page.getByLabel( 'Mathematics', { exact: true } )
	).toBeVisible();
	expect( sizes ).toEqual( [ 10, 2, 10, 2 ] );
	await page.reload();
	await expect(
		page.getByLabel( 'Mathematics', { exact: true } )
	).toBeVisible();
	await button( 'Skip this step' ).press( 'Enter' );
	const exam = page.getByRole( 'link', { name: 'Start creating an exam' } );
	await expect( exam ).toBeVisible();
	await expect( page.locator( '.ptq-guide__actions a' ) ).toHaveCount( 2 );
	await expect( page.locator( '.ptq-guide__actions button' ) ).toHaveCount(
		0
	);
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
	const optional = page.locator( '.ptq-optional-fields' );
	const summary = optional.locator( 'summary' );
	await expect( summary ).toContainText( 'No extra fields selected' );
	await summary.press( 'Enter' );
	const firstName = optional.getByRole( 'checkbox', { name: 'First name' } );
	await firstName.press( 'Space' );
	await summary.press( 'Enter' );
	await expect( summary ).toContainText( 'First name' );
	const help = button( 'Replay tutorial' );
	const writes: string[] = [];
	page.on( 'request', ( request ) => {
		if (
			request.method() !== 'GET' &&
			request.url().includes( 'paper-to-quiz/v1' )
		) {
			writes.push( request.url() );
		}
	} );
	const title = page.locator( '#ptq-title' );
	await title.fill( 'Keep this title' );
	await help.press( 'Enter' );
	await expect( page.getByRole( 'dialog' ) ).toBeVisible();
	await page.keyboard.press( 'Escape' );
	await expect( help ).toBeFocused();
	await expect( title ).toHaveValue( 'Keep this title' );
	await help.press( 'Enter' );
	await page.emulateMedia( { reducedMotion: 'reduce' } );
	await expect( page.locator( '.ptq-training__tip' ) ).toHaveCSS(
		'animation-name',
		'none'
	);
	const highlightedSelects: string[] = [];
	let framed = false;
	for ( let n = 0; n < 40; n++ ) {
		const tip = page.locator( '.ptq-training__tip' );
		await expect( tip ).toBeVisible();
		await expect(
			page.locator( '.ptq-training__surface.ptq-highlight' )
		).toHaveCount( 0 );
		const select = page.locator( 'select.ptq-highlight' );
		if ( await select.isVisible() ) {
			highlightedSelects.push(
				( await select.getAttribute( 'id' ) ) || ''
			);
			const mask = page.locator( '.ptq-tour-mask' );
			await expect( mask ).not.toHaveCSS( 'box-shadow', 'none' );
			await expect
				.poll( async () => {
					const control = await select.boundingBox();
					const cutout = await mask.boundingBox();
					if ( ! control || ! cutout ) {
						return false;
					}
					return ( [ 'x', 'y', 'width', 'height' ] as const ).every(
						( prop ) =>
							Math.abs( control[ prop ] - cutout[ prop ] ) < 1
					);
				} )
				.toBe( true );
		}
		if ( await page.locator( '.ptq-sample-crop' ).isVisible() ) {
			await expect(
				page.locator( '.ptq-sample-crop > div' )
			).toHaveCount( 3 );
			framed = true;
		}
		if ( ! ( await button( 'Next' ).isVisible() ) ) {
			break;
		}
		await button( 'Next' ).press( 'Enter' );
	}
	expect( highlightedSelects ).toEqual( [
		'ptq-class',
		'ptq-options',
		'ptq-access',
		'ptq-feedback',
		'ptq-visibility',
	] );
	expect( framed ).toBe( true );
	await expect(
		page.locator( '.ptq-training .ptq-publish-actions button' )
	).toBeDisabled();
	await button( 'End tutorial' ).press( 'Enter' );
	await expect( title ).toHaveValue( 'Keep this title' );
	await expect( summary ).toContainText( 'First name' );
	expect( writes ).toEqual( [] );
	page.once( 'dialog', ( dialog ) => dialog.accept() );
	await page.reload();
	await button( 'Back to list' ).press( 'Enter' );
	await expect( page ).not.toHaveURL( /action=new/ );
	await page.reload();
	await expect(
		page.getByRole( 'heading', { name: 'Exams' } )
	).toBeVisible();
	await expect( button( 'Start setup' ) ).toHaveCount( 0 );
} );
