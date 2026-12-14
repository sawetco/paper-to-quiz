import { expect, test } from '@playwright/test';

test( 'loads settings and saves a PDF crop and keyboard-selected answer', async ( {
	page,
} ) => {
	test.setTimeout( 90_000 );
	const saveTimeout = 20_000;
	const assessmentId = process.env.PTQ_E2E_ASSESSMENT_ID;
	expect( assessmentId ).toMatch( /^\d+$/ );
	const runtimeErrors: string[] = [];
	const unavailableUrls = new Set< string >();
	page.on( 'pageerror', ( error ) => runtimeErrors.push( error.message ) );
	page.on( 'console', ( message ) => {
		if (
			message.type() === 'error' &&
			! (
				unavailableUrls.has( message.location().url ) &&
				/\b503\b/.test( message.text() )
			)
		) {
			runtimeErrors.push( message.text() );
		}
	} );
	let cropPosts = 0;
	let failNextOrder = false;
	const savedQuestionIds: number[] = [];
	const orderPuts: number[][] = [];
	await page.route(
		( url ) =>
			/\/paper-to-quiz\/v1\/admin\/revisions\/\d+\/(questions|answer-key)$/.test(
				url.searchParams.get( 'rest_route' ) ?? url.pathname
			),
		async ( route ) => {
			const request = route.request();
			const unavailable = () => {
				unavailableUrls.add( request.url() );
				return route.fulfill( {
					status: 503,
					json: { message: 'Synthetic temporary save failure' },
				} );
			};
			if ( request.method() === 'POST' ) {
				cropPosts++;
				if ( cropPosts === 2 ) {
					await unavailable();
					return;
				}
				const response = await route.fetch();
				if ( response.ok() ) {
					savedQuestionIds.push(
						Number( ( await response.json() ).id )
					);
				}
				await route.fulfill( { response } );
				return;
			}
			if ( request.method() === 'PUT' ) {
				const body = request.postDataJSON();
				if ( body.prune_missing ) {
					orderPuts.push(
						body.questions.map(
							( question: { id: number } ) => question.id
						)
					);
					if ( failNextOrder ) {
						failNextOrder = false;
						await unavailable();
						return;
					}
				}
			}
			await route.continue();
		}
	);

	await page.goto( '/wp-login.php' );
	// Wait for Core’s deferred focus before filling either field.
	await expect( page.locator( '#user_login' ) ).toBeFocused();
	await page.getByLabel( 'Username or Email Address' ).fill( 'admin' );
	await page
		.getByLabel( 'Password', { exact: true } )
		.fill( 'paper-to-quiz-integration' );
	await Promise.all( [
		page.waitForURL( /wp-admin/ ),
		page.getByRole( 'button', { name: 'Log In' } ).click(),
	] );

	await page.goto( '/wp-admin/admin.php?page=paper-to-quiz-settings' );
	await expect(
		page.getByRole( 'heading', { name: 'Settings' } )
	).toBeVisible();

	await page.goto(
		`/wp-admin/admin.php?page=paper-to-quiz-tests&assessment=${ assessmentId }`
	);
	await expect(
		page.getByRole( 'heading', { name: 'PTQ E2E Synthetic Fixture' } )
	).toBeVisible();
	await expect(
		page.getByRole( 'button', { name: 'Save and review', exact: true } )
	).toHaveCount( 0 );
	await page.getByRole( 'tab', { name: 'Questions & points' } ).click();
	await page.getByRole( 'button', { name: 'Save and edit PDF' } ).click();
	await page.getByRole( 'button', { name: 'Select questions' } ).click();

	await expect(
		page.getByRole( 'button', { name: 'Selection tool' } )
	).toBeVisible( { timeout: 60_000 } );
	const stage = page.locator( '.konvajs-content' ).first();
	const drawCrop = async ( x: number ) => {
		await expect( stage ).toBeVisible( { timeout: 60_000 } );
		const box = await stage.boundingBox();
		if ( ! box ) {
			throw new Error( 'The PDF canvas size is unavailable.' );
		}
		await page.mouse.move( box.x + x, box.y + 30 );
		await page.mouse.down();
		await page.mouse.move( box.x + x + 150, box.y + 130, { steps: 5 } );
		await page.mouse.up();
	};
	await drawCrop( 30 );
	await drawCrop( 210 );
	for ( const subject of await page
		.getByRole( 'combobox', { name: 'Subject', exact: true } )
		.all() ) {
		await subject.selectOption( { label: 'PTQ E2E Subject' } );
	}
	const saveSelections = page.getByRole( 'button', {
		name: 'Save selections',
	} );
	const partialSave = page
		.locator( '#ptq-admin-root' )
		.getByText( /1 questions were saved successfully/ );
	await expect( saveSelections ).toBeEnabled();
	await saveSelections.click();
	await expect( partialSave ).toBeVisible( { timeout: saveTimeout } );
	expect( cropPosts ).toBe( 2 );
	expect( savedQuestionIds ).toHaveLength( 1 );
	expect( orderPuts ).toHaveLength( 0 );
	await saveSelections.click();

	const answerKey = page.getByRole( 'heading', {
		name: 'Answer key',
		exact: true,
	} );
	await expect( answerKey ).toBeVisible( { timeout: saveTimeout } );
	expect( cropPosts ).toBe( 3 );
	expect( savedQuestionIds ).toHaveLength( 2 );
	expect( new Set( savedQuestionIds ).size ).toBe( 2 );
	expect( orderPuts ).toEqual( [ savedQuestionIds ] );
	const thumbnail = page.getByRole( 'img', { name: 'Question 1' } );
	await expect( thumbnail ).toBeVisible( { timeout: saveTimeout } );
	await expect
		.poll( () =>
			thumbnail.evaluate(
				( image: HTMLImageElement ) => image.naturalWidth
			)
		)
		.toBeGreaterThan( 0 );

	const answersA = page.getByRole( 'radio', { name: 'A', exact: true } );
	const answerA = answersA.first();
	const answerB = page
		.getByRole( 'radio', { name: 'B', exact: true } )
		.first();
	const saveAnswerKey = page.getByRole( 'button', {
		name: 'Save answer key',
	} );
	const readFocusIndicators = () =>
		answerB.evaluate( ( radio ) => {
			const style = getComputedStyle( radio );
			const hasVisibleColor = ( color: string ) =>
				color !== 'transparent' &&
				! /^rgba\([^)]*,\s*0(?:\.0+)?\)$/.test( color ) &&
				! /\/\s*0(?:\.0+)?\)$/.test( color );
			const outline =
				! [ 'none', 'hidden' ].includes( style.outlineStyle ) &&
				Number.parseFloat( style.outlineWidth ) > 0 &&
				hasVisibleColor( style.outlineColor )
					? [ style.outline, style.outlineOffset ].join( ' ' )
					: '';

			// Split shadow layers without splitting their color channels.
			const boxShadow = style.boxShadow
				.split( /,\s*(?![^()]*\))/ )
				.filter( ( shadow ) => {
					const color =
						shadow.match( /[a-z][\w-]*\([^)]*\)/i )?.[ 0 ];
					if ( ! color || ! hasVisibleColor( color ) ) {
						return false;
					}
					const lengths = (
						shadow
							.replace( color, '' )
							.match( /-?\d+(?:\.\d+)?px/g ) || []
					).map( Number.parseFloat );
					const [ x = 0, y = 0, blur = 0, spread = 0 ] = lengths;
					const reach =
						Math.max( Math.abs( x ), Math.abs( y ) ) +
						blur +
						spread;
					return reach > 0;
				} )
				.join( ', ' );

			return { outline, boxShadow };
		} );
	await expect( saveAnswerKey ).toBeDisabled();
	await page
		.getByRole( 'button', { name: 'Distribute points evenly' } )
		.focus();
	await page.keyboard.press( 'Tab' );
	await expect( answerA ).toBeFocused();
	const unfocused = await readFocusIndicators();
	await page.keyboard.press( 'ArrowRight' );
	await expect( answerB ).toBeChecked();
	await expect( answerB ).toBeFocused();
	await expect(
		answerB.and( page.locator( ':focus-visible' ) )
	).toBeInViewport();
	const focused = await readFocusIndicators();
	const changedIndicators = ( [ 'outline', 'boxShadow' ] as const ).filter(
		( indicator ) =>
			focused[ indicator ] !== '' &&
			focused[ indicator ] !== unfocused[ indicator ]
	);
	expect(
		changedIndicators,
		'Keyboard focus adds a visible outline or box shadow'
	).not.toHaveLength( 0 );
	await page.keyboard.press( 'Tab' );
	await expect(
		page.getByRole( 'spinbutton', { name: 'Points', exact: true } ).first()
	).toBeFocused();
	await expect( answerB ).toBeChecked();
	await expect
		.poll( async () => {
			const blurred = await readFocusIndicators();
			return changedIndicators.map(
				( indicator ) => blurred[ indicator ]
			);
		} )
		.toEqual(
			changedIndicators.map( ( indicator ) => unfocused[ indicator ] )
		);
	await page.keyboard.press( 'Tab' );
	const disclosure = page
		.locator( '.ptq-answer-row__description summary' )
		.first();
	await expect( disclosure ).toBeFocused();
	await expect(
		page.locator( '.ptq-answer-row textarea:visible' )
	).toHaveCount( 0 );
	await disclosure.press( 'Enter' );
	await page.keyboard.press( 'Tab' );
	const description = page.getByRole( 'textbox', {
		name: 'Image description for question 1 (optional)',
	} );
	await expect( description ).toBeFocused();
	await expect( description ).toHaveAttribute( 'placeholder', 'Question 1' );
	await page.keyboard.type( 'A row of three dots.' );
	await disclosure.press( 'Enter' );
	await expect( description ).toBeHidden();
	await answersA.nth( 1 ).check();

	const savedDescription = page.waitForResponse(
		( response ) =>
			response.request().method() === 'PUT' &&
			response.url().includes( 'answer-key' ) &&
			response.ok()
	);
	await saveAnswerKey.click();
	expect( ( await ( await savedDescription ).json() )[ 0 ].alt_text ).toBe(
		'A row of three dots.'
	);
	await expect(
		page.getByRole( 'heading', { name: 'Review and publish' } )
	).toBeVisible( { timeout: saveTimeout } );

	await page.reload();
	await page.getByRole( 'tab', { name: 'Questions & points' } ).click();
	await page.getByRole( 'button', { name: 'Save and edit PDF' } ).click();
	await page.getByRole( 'button', { name: 'Select questions' } ).click();
	await expect( stage ).toBeVisible( { timeout: 60_000 } );
	await expect(
		page.getByRole( 'button', { name: /^Question 1\b/ } )
	).toBeVisible();
	await drawCrop( 390 );
	await expect(
		page.getByRole( 'button', { name: /^Question 3\b/ } )
	).toBeVisible();
	await page
		.getByRole( 'combobox', { name: 'Subject', exact: true } )
		.nth( 2 )
		.selectOption( { label: 'PTQ E2E Subject' } );
	failNextOrder = true;
	await saveSelections.click();
	await expect( partialSave ).toBeVisible( { timeout: saveTimeout } );
	expect( cropPosts ).toBe( 4 );
	expect( savedQuestionIds ).toHaveLength( 3 );
	expect( orderPuts ).toHaveLength( 2 );
	await saveSelections.click();
	await expect( answerKey ).toBeVisible( { timeout: saveTimeout } );
	expect( cropPosts ).toBe( 4 );
	expect( orderPuts ).toEqual( [
		savedQuestionIds.slice( 0, 2 ),
		savedQuestionIds,
		savedQuestionIds,
	] );
	await expect( answerB ).toBeChecked();
	await expect( answerA ).not.toBeChecked();

	const back = page.getByRole( 'button', { name: 'Back', exact: true } );
	const leave = page.getByRole( 'dialog', { name: 'Leave this screen?' } );
	const answerC = page
		.getByRole( 'radio', { name: 'C', exact: true } )
		.first();
	const points = page
		.getByRole( 'spinbutton', { name: 'Points', exact: true } )
		.first();
	const savedPoints = await points.inputValue();
	await answerC.check();
	await points.fill( '55' );
	await page
		.getByRole( 'button', { name: 'Back to list', exact: true } )
		.click();
	await expect( leave ).toBeVisible();
	await leave.getByRole( 'button', { name: 'Cancel' } ).click();
	await expect( answerC ).toBeChecked();
	await expect( points ).toHaveValue( '55' );
	await back.click();
	await expect( leave ).toBeVisible();
	await leave.getByRole( 'button', { name: 'Leave screen' } ).click();
	await saveSelections.click();
	await expect( answerB ).toBeChecked();
	await expect( points ).toHaveValue( savedPoints );
	await back.click();

	await page.setViewportSize( { width: 390, height: 844 } );
	await page.getByRole( 'button', { name: 'Fit to screen' } ).click();
	const stageContainer = page.locator( '.ptq-page-stage' );
	const canvasWidth = () =>
		stage.evaluate( ( element ) => element.getBoundingClientRect().width );
	const horizontalOverflow = () =>
		stageContainer.evaluate(
			( element ) => element.scrollWidth - element.clientWidth
		);
	await expect.poll( canvasWidth ).toBeLessThan( 390 );
	await expect.poll( horizontalOverflow ).toBeLessThanOrEqual( 1 );
	const narrowWidth = await canvasWidth();
	await page.setViewportSize( { width: 430, height: 844 } );
	await expect.poll( canvasWidth ).toBeGreaterThan( narrowWidth );
	await expect.poll( horizontalOverflow ).toBeLessThanOrEqual( 1 );
	expect( runtimeErrors ).toEqual( [] );
} );
