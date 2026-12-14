import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { AssessmentRecord } from '../../src-js/types';
import { restUrl } from '../../src-js/rest-url';

const restEndpoint = ( endpoint: string ) =>
	restUrl(
		process.env.PTQ_E2E_PLAIN_REST === '1'
			? '/?rest_route=/paper-to-quiz/v1/'
			: '/wp-json/paper-to-quiz/v1/',
		endpoint
	);

function runRankingFixture( action: 'process' | 'release' ) {
	if ( process.env.PTQ_TEST_WP_LOAD ) {
		execFileSync(
			process.env.PTQ_PHP_BINARY || 'php',
			[
				path.resolve( 'tests/sqlite/fixture.php' ),
				action === 'release' ? 'ranking-release' : 'worker',
			],
			{ env: process.env, stdio: 'pipe', timeout: 60_000 }
		);
		return;
	}
	execFileSync(
		process.execPath,
		[
			path.resolve( 'node_modules/@wordpress/env/bin/wp-env' ),
			'--config',
			process.env.PTQ_E2E_WP_CONFIG!,
			'run',
			'cli',
			'env',
			'WP_ENVIRONMENT_TYPE=local',
			'PAPER_TO_QUIZ_ALLOW_E2E=1',
			'PTQ_RANKING_ACTION=' + action,
			'wp',
			'eval-file',
			'wp-content/plugins/paper-to-quiz/tests/ranking-e2e-fixture.php',
		],
		{ env: process.env, stdio: 'pipe', timeout: 60_000 }
	);
}

async function completeExam( page: Page ) {
	await page
		.getByRole( 'button', { name: 'Start exam', exact: true } )
		.click();
	await page
		.getByLabel( 'Answer for question' )
		.getByRole( 'button', { name: 'A', exact: true } )
		.click();
	await page
		.getByRole( 'button', { name: 'Finish exam', exact: true } )
		.click();
	const receipt = page.waitForResponse(
		( response ) =>
			response.url().endsWith( '/submit' ) &&
			response.request().method() === 'POST'
	);
	await page.locator( '.ptq-modal-actions .ptq-primary' ).click();
	const accepted = await receipt;
	expect( accepted.status() ).toBe( 202 );
	expect( await accepted.json() ).toMatchObject( { status: 'processing' } );
	await expect(
		page.getByText( 'Answers received. Your result is being prepared.', {
			exact: true,
		} )
	).toBeVisible();
}

test( 'checks and publishes settings for a public ranked exam without opening the PDF', async ( {
	page,
} ) => {
	test.setTimeout( 90_000 );
	const id = process.env.PTQ_E2E_RANKING_REVIEW;
	expect( id ).toMatch( /^\d+$/ );
	await page.goto( '/wp-login.php' );
	// Wait for Core’s deferred focus before filling either field.
	await expect( page.locator( '#user_login' ) ).toBeFocused();
	await page.getByLabel( 'Username or Email Address' ).fill( 'admin' );
	await page
		.getByLabel( 'Password', { exact: true } )
		.fill( 'paper-to-quiz-integration' );
	await Promise.all( [
		page.waitForURL( /wp-admin/, { waitUntil: 'domcontentloaded' } ),
		page.getByRole( 'button', { name: 'Log In' } ).click(),
	] );
	const url = `/wp-admin/admin.php?page=paper-to-quiz-exams&assessment=${ id }`;
	const assessmentPath = `/paper-to-quiz/v1/admin/assessments/${ id }`;
	const originalResponse = page.waitForResponse( ( response ) => {
		const responseUrl = new URL( response.url() );
		const route =
			responseUrl.searchParams.get( 'rest_route' ) ||
			responseUrl.pathname;
		return (
			route.endsWith( assessmentPath ) &&
			response.request().method() === 'GET'
		);
	} );
	const pdfRequests: string[] = [];
	page.on( 'request', ( request ) => {
		if (
			request.url().includes( '/admin/assets/' ) ||
			request.url().includes( '/pdf.worker.' )
		) {
			pdfRequests.push( request.url() );
		}
	} );
	await page.goto( url );
	const original: AssessmentRecord = await ( await originalResponse ).json();
	const tab = ( name: string ) =>
		page.getByRole( 'tab', { name, exact: true } );
	await tab( 'General' ).focus();
	await page.keyboard.press( 'ArrowRight' );
	await expect( tab( 'Questions & points' ) ).toBeFocused();
	await expect( page.locator( '#ptq-total-points' ) ).toBeVisible();
	await tab( 'Results' ).click();
	const ranking = page.getByLabel( 'Enable ranking', { exact: true } );
	const list = page.getByLabel( 'Show participant list', { exact: true } );
	await expect( ranking ).toBeChecked();
	await expect( list ).not.toBeChecked();
	await tab( 'Schedule' ).click();
	// Restore an accidental change to the exam end, retaining the release correction.
	const endInput = page.locator( '#ptq-window-end' );
	const end = await endInput.inputValue();
	const releaseInput = page.locator( '#ptq-release' );
	const release = await releaseInput.inputValue();
	const later = ( stamp: string ) =>
		new Date( Date.parse( stamp + 'Z' ) + 30 * 60000 )
			.toISOString()
			.slice( 0, 16 );
	await endInput.fill( later( end ) );
	await releaseInput.fill( later( release ) );
	await expect( page.locator( '.ptq-time-change' ) ).toHaveCount( 2 );
	await expect( page.locator( '.ptq-impact' ) ).toContainText(
		'ranked separately'
	);
	await page
		.getByRole( 'button', { name: 'Restore end time' } )
		.press( 'Enter' );
	await expect( endInput ).toHaveValue( end );
	await expect( releaseInput ).toHaveValue( later( release ) );
	await expect( page.locator( '.ptq-impact' ) ).toContainText(
		'Scores and rankings stay together'
	);
	await page
		.getByRole( 'button', { name: 'Save and review', exact: true } )
		.click();
	await expect(
		page.getByRole( 'radio', { name: /Update the current version/ } )
	).toBeChecked();
	const correction = page.waitForResponse(
		( r ) =>
			r.url().includes( '/publish' ) && r.request().method() === 'POST'
	);
	await page.getByRole( 'button', { name: 'Apply changes' } ).click();
	const responseForCorrection = await correction;
	expect( responseForCorrection.ok() ).toBe( true );
	expect( responseForCorrection.request().postDataJSON() ).toMatchObject( {
		publication_mode: 'current',
		expected_impact: 'release',
		review_token: expect.stringMatching( /^[a-f0-9]{64}$/ ),
	} );
	const corrected: AssessmentRecord = await responseForCorrection.json();
	expect( corrected.revision.id ).toBe( original.revision.id );
	expect( corrected.revision.window_end_utc ).toBe(
		original.revision.window_end_utc
	);
	await expect( page.locator( '.wp-list-table' ) ).toBeVisible();
	await page.goto( url );
	await tab( 'Schedule' ).click();
	await page
		.getByLabel( 'Access', { exact: true } )
		.selectOption( 'login_required' );
	await page
		.getByLabel( 'Access', { exact: true } )
		.selectOption( 'guest_allowed' );
	await tab( 'Results' ).click();
	await expect( ranking ).toBeChecked();
	await ranking.uncheck();
	await expect( list ).not.toBeChecked();
	await expect( list ).toBeDisabled();
	await ranking.check();
	await list.check();
	const visibility = page.getByLabel( 'Show in results', { exact: true } );
	await visibility.selectOption( 'hidden' );
	await expect( visibility ).toHaveAccessibleDescription(
		/submission receipt only/
	);
	await visibility.selectOption( 'detailed' );
	await expect( visibility ).toHaveAccessibleDescription(
		/each submitted answer/
	);
	await visibility.selectOption( 'score_only' );
	await expect( visibility ).toHaveAccessibleDescription(
		/without answer counts/
	);
	await expect( list ).not.toBeChecked();
	await page
		.getByLabel( 'Show in results', { exact: true } )
		.selectOption( 'summary' );
	await expect( visibility ).toHaveAccessibleDescription(
		/Individual answers stay hidden/
	);
	await list.check();
	const check = page.getByRole( 'button', {
		name: 'Save and review',
		exact: true,
	} );
	const publish = page.getByRole( 'button', {
		name: 'Publish for new participants',
	} );
	const points = page.locator( '#ptq-total-points' );
	await tab( 'Questions & points' ).click();
	await points.fill( '90' );
	await check.click();
	await expect( publish ).toBeDisabled();
	await expect(
		page.locator( '.ptq-checklist' ).getByText( 'Points total is correct' )
	).toHaveClass( 'is-invalid' );
	await page.getByRole( 'button', { name: 'Back', exact: true } ).click();
	await tab( 'Results' ).click();
	await expect( ranking ).toBeChecked();
	await expect( list ).toBeChecked();
	await tab( 'Schedule' ).click();
	await expect( page.getByLabel( 'Access', { exact: true } ) ).toHaveValue(
		'guest_allowed'
	);
	await expect(
		page.getByLabel( 'Result release', { exact: true } )
	).not.toHaveValue( '' );
	await tab( 'Questions & points' ).click();
	await points.fill(
		String( Number( original.revision.total_points ) / 100 )
	);
	await check.click();
	await expect( publish ).toBeDisabled();
	await page
		.getByRole( 'radio', { name: /Save as a separate draft/ } )
		.check();
	await expect( page.locator( '.ptq-impact' ) ).toContainText(
		'The original link, results and participant list stay as they are.'
	);
	await expect(
		page.getByRole( 'button', {
			name: 'Save as a separate draft',
			exact: true,
		} )
	).toBeEnabled();
	await page.getByRole( 'radio', { name: /Publish a new version/ } ).check();
	await expect( publish ).toBeEnabled();
	const publishResponse = page.waitForResponse(
		( response ) =>
			response.url().endsWith( `${ assessmentPath }/publish` ) &&
			response.request().method() === 'POST'
	);
	await publish.click();
	const response = await publishResponse;
	expect( response.ok() ).toBe( true );
	const saved: AssessmentRecord = await response.json();
	expect( saved.revision.id ).not.toBe( original.revision.id );
	expect( saved.revision.source_asset_id ).toBe(
		original.revision.source_asset_id
	);
	expect( saved.revision.ranking_list_enabled ).toBe( '1' );
	expect( saved.questions ).toMatchObject(
		original.questions.map( ( question ) => ( {
			main_asset_id: question.main_asset_id,
			thumb_asset_id: question.thumb_asset_id,
			correct_option: question.correct_option,
			points: question.points,
		} ) )
	);
	expect( pdfRequests ).toEqual( [] );

	// Republishing leaves a compact copy action, including on small screens.
	const row = page
		.getByRole( 'row' )
		.filter( { hasText: saved.revision.title } )
		.first();
	await expect(
		row.getByRole( 'button', { name: /Add to a page or post/ } )
	).toHaveCount( 0 );
	const copy = row.getByRole( 'button', { name: /Copy shortcode for/ } );
	await expect( copy ).toBeVisible();
	await page.setViewportSize( { width: 320, height: 740 } );
	await expect( copy ).toBeVisible();
	await copy.scrollIntoViewIfNeeded();
	await expect( copy ).toBeInViewport( { ratio: 1 } );
	const code = '[paper_to_quiz id="' + id + '"]';
	await expect( copy ).toContainText( code );
	await page.evaluate( () => {
		Object.defineProperty( navigator, 'clipboard', {
			configurable: true,
			value: {
				writeText: async ( text: string ) => {
					document.body.dataset.clipboard = text;
				},
			},
		} );
	} );
	await copy.press( 'Enter' );
	await expect( copy ).toContainText( 'Copied' );
	await expect( page.locator( 'body' ) ).toHaveAttribute(
		'data-clipboard',
		code
	);
	await expect( copy ).toContainText( 'Copy shortcode' );
	await page.evaluate( () => {
		Object.defineProperty( navigator, 'clipboard', {
			value: {
				writeText: async () => {
					throw new Error( 'Denied' );
				},
			},
		} );
		document.execCommand = () => false;
	} );
	await copy.press( 'Enter' );
	const manual = row.getByRole( 'textbox' );
	await expect( manual ).toHaveValue( code );
	await expect( manual ).toBeFocused();
	await expect(
		page.getByRole( 'region', { name: 'Add to a page or post' } )
	).toHaveCount( 0 );
} );

test( 'reconnects after a failed opening request and restores the saved exam', async ( {
	page,
	context,
} ) => {
	test.setTimeout( 90_000 );
	const id = process.env.PTQ_E2E_RANKING_PUBLIC;
	expect( id ).toMatch( /^\d+$/ );
	const matchesEndpoint = ( url: URL, endpoint: string ) =>
		( url.searchParams.get( 'rest_route' ) ?? url.pathname ).endsWith(
			`/paper-to-quiz/v1/${ endpoint }`
		);
	const bootstrapEndpoint = `assessments/${ id }/bootstrap`;
	const startEndpoint = `assessments/${ id }/attempts`;
	let bootstrapRequests = 0;
	let startRequests = 0;
	page.on( 'request', ( request ) => {
		const url = new URL( request.url() );
		if ( matchesEndpoint( url, bootstrapEndpoint ) ) {
			bootstrapRequests++;
		}
		if (
			request.method() === 'POST' &&
			matchesEndpoint( url, startEndpoint )
		) {
			startRequests++;
		}
	} );
	const failNextBootstrap = () =>
		page.route(
			( url ) => matchesEndpoint( url, bootstrapEndpoint ),
			( route ) => route.abort( 'internetdisconnected' ),
			{ times: 1 }
		);
	const reconnect = async () => {
		await expect( page.getByRole( 'alert' ) ).toHaveText(
			'Failed to fetch'
		);
		await context.setOffline( true );
		await page.waitForFunction( () => ! navigator.onLine );
		await context.setOffline( false );
	};

	await failNextBootstrap();
	await page.goto( '/?pagename=ptq-e2e-ranking-public', {
		waitUntil: 'domcontentloaded',
	} );
	await reconnect();
	const start = page.getByRole( 'button', {
		name: 'Start exam',
		exact: true,
	} );
	await expect( start ).toBeVisible();
	await page.getByLabel( 'First name', { exact: false } ).fill( 'Resume' );
	await page.getByLabel( 'Last name', { exact: false } ).fill( 'Browser' );
	const started = page.waitForResponse( ( response ) =>
		matchesEndpoint( new URL( response.url() ), startEndpoint )
	);
	await start.click();
	const attempt = await ( await started ).json();
	expect( attempt.public_id ).toBeTruthy();
	const answerB = page
		.getByLabel( 'Answer for question 1', { exact: true } )
		.getByRole( 'button', { name: 'B', exact: true } );
	await answerB.click();
	await page.getByRole( 'button', { name: /^Next/ } ).click();
	await page.waitForFunction(
		( assessmentId ) =>
			new Promise< boolean >( ( resolve, reject ) => {
				const open = indexedDB.open( 'ptq-student-drafts' );
				open.onerror = () => reject( open.error );
				open.onsuccess = () => {
					const database = open.result;
					const transaction = database.transaction(
						'drafts',
						'readonly'
					);
					const saved = transaction
						.objectStore( 'drafts' )
						.get( assessmentId );
					transaction.oncomplete = () => {
						database.close();
						resolve( saved.result?.active === 1 );
					};
				};
			} ),
		Number( id )
	);

	const attemptEndpoint = `attempts/${ attempt.public_id }`;
	let releaseAttempt = () => {};
	const pendingAttempt = new Promise< void >( ( resolve ) => {
		releaseAttempt = resolve;
	} );
	await page.route(
		( url ) => matchesEndpoint( url, attemptEndpoint ),
		async ( route ) => {
			await pendingAttempt;
			await route.continue();
		},
		{ times: 1 }
	);
	await failNextBootstrap();
	page.once( 'dialog', ( dialog ) => dialog.accept() );
	await page.reload( { waitUntil: 'domcontentloaded' } );
	const restoring = page.waitForRequest( ( request ) =>
		matchesEndpoint( new URL( request.url() ), attemptEndpoint )
	);
	try {
		await reconnect();
		await restoring;
		await expect( start ).toHaveCount( 0 );
		// A second online notification must not cause another initialization.
		await page.evaluate( () =>
			window.dispatchEvent( new Event( 'online' ) )
		);
	} finally {
		releaseAttempt();
	}
	await page.getByRole( 'button', { name: 'Return to exam' } ).click();
	await expect(
		page.getByRole( 'heading', { name: 'Question 2', exact: true } )
	).toBeVisible();
	await page.getByRole( 'button', { name: /Previous/ } ).click();
	await expect( answerB ).toHaveAttribute( 'aria-pressed', 'true' );
	expect( bootstrapRequests ).toBe( 4 );
	expect( startRequests ).toBe( 1 );

	const desktopFinish = page.getByRole( 'button', {
		name: 'Finish exam',
		exact: true,
	} );
	await desktopFinish.focus();
	await page.keyboard.press( 'Enter' );
	const finishDialog = page.getByRole( 'dialog', { name: 'Finish exam' } );
	const close = finishDialog.getByRole( 'button', {
		name: 'Close',
		exact: true,
	} );
	const confirm = finishDialog.getByRole( 'button', {
		name: 'Confirm and finish',
	} );
	await expect( close ).toBeFocused();
	await page.keyboard.press( 'Shift+Tab' );
	await expect( confirm ).toBeFocused();
	const timer = page.locator( '.ptq-timer strong' );
	await expect( timer ).toHaveText( /\d+:\d{2}/ );
	const timeBefore = await timer.textContent();
	await expect( timer ).not.toHaveText( timeBefore! );
	await expect( confirm ).toBeFocused();
	await page.keyboard.press( 'Tab' );
	await expect( close ).toBeFocused();
	await page.keyboard.press( 'Escape' );
	await expect( finishDialog ).toBeHidden();
	await expect( desktopFinish ).toBeFocused();

	await page.getByRole( 'button', { name: 'Exit full screen' } ).click();
	await page.waitForFunction( () => ! document.fullscreenElement );
	await page.setViewportSize( { width: 390, height: 844 } );
	await page.getByRole( 'button', { name: 'Return to exam' } ).click();
	const answerForm = page.getByRole( 'button', { name: /^Answer form \(/ } );
	const formClose = page
		.locator( '.ptq-optical' )
		.getByRole( 'button', { name: 'Close', exact: true } );
	await expect( formClose ).toBeHidden();
	await page.getByRole( 'button', { name: /^Next/ } ).focus();
	await page.keyboard.press( 'Tab' );
	await expect( answerForm ).toBeFocused();
	await page.keyboard.press( 'Enter' );
	await expect( formClose ).toBeFocused();
	await expect( answerForm ).toHaveAttribute( 'aria-expanded', 'true' );
	// Native fullscreen exit can consume Escape before a keyboard event reaches WordPress.
	if ( await page.evaluate( () => Boolean( document.fullscreenElement ) ) ) {
		await page.evaluate( () => document.exitFullscreen() );
		await page.getByRole( 'button', { name: 'Return to exam' } ).click();
		await expect( answerForm ).toHaveAttribute( 'aria-expanded', 'false' );
		await expect( formClose ).toBeHidden();
		await answerForm.press( 'Enter' );
		await expect( formClose ).toBeFocused();
	}
	await page.keyboard.press( 'Escape' );
	await expect( formClose ).toBeHidden();
	await expect( answerForm ).toBeFocused();
	await page.keyboard.press( 'Enter' );
	await expect( formClose ).toBeFocused();
	await page.keyboard.press( 'Enter' );
	await expect( formClose ).toBeHidden();
	await expect( answerForm ).toBeFocused();
} );

test( 'two browser tabs submit one attempt and receive one final result', async ( {
	page,
	context,
} ) => {
	test.setTimeout( 90_000 );
	const id = process.env.PTQ_E2E_RANKING_PUBLIC!;
	await page.goto( '/?pagename=ptq-e2e-ranking-public' );
	await page.getByLabel( 'First name', { exact: false } ).fill( 'Twin' );
	await page.getByLabel( 'Last name', { exact: false } ).fill( 'Tabs' );
	const started = page.waitForResponse(
		( response ) =>
			response.url().endsWith( '/assessments/' + id + '/attempts' ) &&
			response.request().method() === 'POST'
	);
	await page
		.getByRole( 'button', { name: 'Start exam', exact: true } )
		.click();
	const state = await ( await started ).json();
	const second = await context.newPage();
	await second.goto( '/?pagename=ptq-e2e-ranking-public' );
	const body = {
		submission_id: await page.evaluate( () => crypto.randomUUID() ),
		deferred: true,
		answers: [ { question_id: state.questions[ 0 ].id, option: 'A' } ],
	};
	const route = restEndpoint( 'attempts/' + state.public_id + '/submit' );
	const send = ( tab: Page ) =>
		tab.evaluate(
			async ( input ) => {
				const response = await fetch( input.route, {
					method: 'POST',
					credentials: 'same-origin',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify( input.body ),
				} );
				return { status: response.status, data: await response.json() };
			},
			{ route, body }
		);
	const responses = await Promise.all( [ send( page ), send( second ) ] );
	responses.forEach( ( response ) => {
		expect( response.status ).toBe( 202 );
		expect( response.data.status ).toBe( 'processing' );
	} );
	runRankingFixture( 'process' );
	const final = await page.request.get(
		restEndpoint( 'attempts/' + state.public_id + '/result' )
	);
	expect( final.ok() ).toBe( true );
	expect( ( await final.json() ).status ).toBe( 'submitted' );
	const duplicate = await send( second );
	expect( duplicate.status ).toBe( 200 );
	expect( duplicate.data.status ).toBe( 'submitted' );
} );

test( 'guest and member submissions respect release, access, masking, search, and pagination', async ( {
	page,
	browser,
}, testInfo ) => {
	test.setTimeout( 180_000 );
	const publicId = process.env.PTQ_E2E_RANKING_PUBLIC!;
	const memberId = process.env.PTQ_E2E_RANKING_MEMBER!;
	expect( publicId ).toMatch( /^\d+$/ );
	expect( memberId ).toMatch( /^\d+$/ );
	const runtimeErrors: string[] = [];
	page.on( 'pageerror', ( error ) => runtimeErrors.push( error.message ) );
	await page.goto( '/?pagename=ptq-e2e-ranking-public' );
	await page.getByLabel( 'First name', { exact: false } ).fill( 'Can Ali' );
	await page.getByLabel( 'Last name', { exact: false } ).fill( 'Demir' );
	await completeExam( page );
	const pending = await page.request.get(
		restEndpoint( `assessments/${ publicId }/ranking` )
	);
	expect( pending.status() ).toBe( 403 );
	expect( await pending.json() ).not.toHaveProperty( 'items' );
	expect( pending.headers()[ 'cache-control' ] ).toContain( 'no-store' );

	const memberContext = await browser.newContext( {
		baseURL: process.env.PTQ_BASE_URL,
	} );
	const visitorContext = await browser.newContext( {
		baseURL: process.env.PTQ_BASE_URL,
		viewport: { width: 375, height: 812 },
	} );
	try {
		const memberPage = await memberContext.newPage();
		memberPage.on( 'pageerror', ( error ) =>
			runtimeErrors.push( error.message )
		);
		// Use the exam's return URL so a subscriber goes straight back to the exam.
		// Ipsum opts into cross-document transitions but wp-login.php does
		// not. Exercise the login round trip with reduced motion in Chromium.
		await memberPage.emulateMedia( { reducedMotion: 'reduce' } );
		await memberPage.goto( '/?pagename=ptq-e2e-ranking-member' );
		await memberPage
			.getByRole( 'link', { name: 'Log in', exact: true } )
			.click();
		await memberPage
			.getByLabel( 'Username or Email Address' )
			.fill( 'ptq_e2e_ranking_member' );
		await memberPage
			.getByLabel( 'Password', { exact: true } )
			.fill( 'paper-to-quiz-integration' );
		await memberPage.getByRole( 'button', { name: 'Log In' } ).click();
		await memberPage
			.getByRole( 'button', { name: 'Start exam' } )
			.waitFor();
		await memberPage.emulateMedia( { reducedMotion: 'no-preference' } );
		await completeExam( memberPage );

		runRankingFixture( 'release' );

		await page.reload();
		await expect(
			page.getByRole( 'heading', { name: 'Overall ranking' } )
		).toBeVisible( { timeout: 30_000 } );
		// A desktop theme can constrain the shortcode to a tablet-sized column.
		const tables = page.locator( '.ptq-result-table--metrics' );
		await expect( tables ).toHaveCount( 2 );
		const grid = await tables.evaluateAll( ( nodes ) => {
			const root =
				nodes[ 0 ].closest< HTMLElement >( '.ptq-student-root' )!;
			const original = root.style.cssText;
			try {
				root.style.setProperty( 'width', '640px', 'important' );
				root.style.setProperty( 'max-width', 'none', 'important' );
				return nodes.map( ( table ) => {
					const cells = Array.from( table.querySelectorAll( 'td' ) );
					return {
						labels: cells.every( ( cell ) =>
							getComputedStyle(
								cell,
								'::before'
							).content.includes( cell.dataset.label! )
						),
						rows: new Set( cells.map( ( cell ) => cell.offsetTop ) )
							.size,
					};
				} );
			} finally {
				root.style.cssText = original;
			}
		} );
		expect( grid ).toEqual( [
			{ labels: true, rows: 2 },
			{ labels: true, rows: 1 },
		] );
		await page
			.getByRole( 'button', { name: 'Ranking', exact: true } )
			.click();
		await page.getByRole( 'searchbox' ).fill( 'Can' );
		await expect(
			page.getByRole( 'cell', { name: 'Can A. D.', exact: true } )
		).toBeVisible();
		await memberPage.reload();
		await expect(
			memberPage.getByRole( 'heading', { name: 'Overall ranking' } )
		).toBeVisible( { timeout: 30_000 } );
		await memberPage
			.getByRole( 'button', { name: 'Ranking', exact: true } )
			.click();
		await expect(
			memberPage.getByRole( 'cell', { name: 'Deniz Y.', exact: true } )
		).toBeVisible();
		const nonce = await memberPage
			.locator( '.ptq-student-root[data-nonce]' )
			.getAttribute( 'data-nonce' );
		const forbiddenEdit = await memberPage.request.put(
			restEndpoint( `admin/assessments/${ publicId }` ),
			{
				headers: { 'X-WP-Nonce': nonce || '' },
				data: { ranking_list_enabled: true },
			}
		);
		expect( forbiddenEdit.status() ).toBe( 403 );

		const visitor = await visitorContext.newPage();
		visitor.on( 'pageerror', ( error ) =>
			runtimeErrors.push( error.message )
		);
		await visitor.goto( '/?pagename=ptq-e2e-ranking-public' );
		await expect(
			visitor.getByText( 'The exam has ended.', { exact: true } )
		).toHaveCount( 1 );
		await expect(
			visitor.getByText( /Your first name, other name initials/ )
		).toHaveCount( 0 );
		await expect(
			visitor.locator( '.ptq-start > button.ptq-primary' )
		).toHaveCount( 0 );
		const visitorRanking = visitor.waitForResponse(
			( response ) =>
				response
					.url()
					.includes( `/assessments/${ publicId }/ranking` ) &&
				/ranking[?&]/.test( response.url() )
		);
		await visitor
			.getByRole( 'button', { name: 'Ranking', exact: true } )
			.focus();
		await visitor.keyboard.press( 'Enter' );
		expect( ( await visitorRanking ).ok() ).toBe( true );
		await expect( visitor.getByRole( 'table' ) ).toBeVisible();
		const region = visitor.getByRole( 'region', {
			name: 'Participant ranking',
		} );
		for ( const width of [ 320, 390, 375 ] ) {
			await visitor.setViewportSize( { width, height: 812 } );
			await expect( region.getByRole( 'columnheader' ) ).toHaveCount( 4 );
			expect(
				await region.evaluate(
					( element ) => element.scrollWidth <= element.clientWidth
				)
			).toBe( true );
		}
		await visitor.screenshot( {
			path: testInfo.outputPath( 'ranking-mobile.png' ),
			fullPage: true,
		} );
		await visitor
			.getByRole( 'button', { name: 'Next', exact: true } )
			.click();
		await expect( visitor.getByText( 'Page 2 of 2' ) ).toBeVisible();
		await visitor.getByRole( 'searchbox' ).fill( 'ipek' );
		await expect(
			visitor.getByRole( 'cell', { name: 'İpek M. Y.', exact: true } )
		).toBeVisible();
		await visitor.getByRole( 'searchbox' ).fill( 'Yılmaz' );
		await expect(
			visitor.getByText( 'No results found.', { exact: true } )
		).toBeVisible();
		const blocked = await visitor.request.get(
			restEndpoint( `assessments/${ memberId }/ranking` )
		);
		expect( blocked.status() ).toBe( 401 );
		expect( await blocked.json() ).not.toHaveProperty( 'items' );
		await visitor.goto( '/?pagename=ptq-e2e-ranking-member' );
		await expect(
			visitor.getByRole( 'link', { name: 'Log in', exact: true } )
		).toBeVisible();
		expect( runtimeErrors ).toEqual( [] );
	} finally {
		await memberContext.close();
		await visitorContext.close();
	}
} );
