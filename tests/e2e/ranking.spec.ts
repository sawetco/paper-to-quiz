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
	const ranking = page.getByLabel( 'Enable ranking', { exact: true } );
	const list = page.getByLabel( 'Show participant list', { exact: true } );
	await expect( ranking ).toBeChecked();
	await expect( list ).not.toBeChecked();
	await page
		.getByLabel( 'Access', { exact: true } )
		.selectOption( 'login_required' );
	await page
		.getByLabel( 'Access', { exact: true } )
		.selectOption( 'guest_allowed' );
	await expect( ranking ).toBeChecked();
	await ranking.uncheck();
	await expect( list ).not.toBeChecked();
	await expect( list ).toBeDisabled();
	await ranking.check();
	await list.check();
	await page
		.getByLabel( 'Show in results', { exact: true } )
		.selectOption( 'score_only' );
	await expect( list ).not.toBeChecked();
	await page
		.getByLabel( 'Show in results', { exact: true } )
		.selectOption( 'summary' );
	await list.check();
	const check = page.getByRole( 'button', { name: 'Check', exact: true } );
	const publish = page.getByRole( 'button', { name: 'Publish new version' } );
	const points = page.locator( '#ptq-total-points' );
	await points.fill( '90' );
	await check.click();
	await expect( publish ).toBeDisabled();
	await expect(
		page.locator( '.ptq-checklist' ).getByText( 'Points total is correct' )
	).toHaveClass( 'is-invalid' );
	await page.getByRole( 'button', { name: 'Back', exact: true } ).click();
	await expect( ranking ).toBeChecked();
	await expect( list ).toBeChecked();
	await expect( page.getByLabel( 'Access', { exact: true } ) ).toHaveValue(
		'guest_allowed'
	);
	await expect(
		page.getByLabel( 'Result release', { exact: true } )
	).not.toHaveValue( '' );
	await points.fill(
		String( Number( original.revision.total_points ) / 100 )
	);
	await check.click();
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

	// Republishing keeps the normal list. Teachers can still reopen the handoff.
	const row = page
		.getByRole( 'row' )
		.filter( { hasText: saved.revision.title } )
		.first();
	const share = row.getByRole( 'button', { name: /Add to a page or post/ } );
	await expect( share ).toBeVisible();
	const panel = page.getByRole( 'region', { name: 'Add to a page or post' } );
	await expect( panel ).toHaveCount( 0 );
	await page.setViewportSize( { width: 320, height: 740 } );
	await share.press( 'Enter' );
	await expect( panel.getByRole( 'heading' ) ).toBeFocused();
	await expect(
		panel.getByRole( 'link', { name: 'All pages' } )
	).toHaveAttribute( 'href', /\/edit\.php\?post_type=page$/ );
	await expect(
		panel.getByRole( 'link', { name: 'All posts' } )
	).toHaveAttribute( 'href', /\/edit\.php$/ );
	await expect( panel.getByRole( 'textbox' ) ).toHaveValue(
		'[paper_to_quiz id="' + id + '"]'
	);
	await page.keyboard.press( 'Escape' );
	await expect( panel ).toHaveCount( 0 );
	await expect( share ).toBeFocused();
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
		await completeExam( memberPage );

		runRankingFixture( 'release' );

		await page.reload();
		await expect(
			page.getByRole( 'heading', { name: 'Overall ranking' } )
		).toBeVisible( { timeout: 30_000 } );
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
