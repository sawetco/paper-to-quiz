import React from 'react';
import '@testing-library/jest-dom';
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import { SharePanel, ShortcodeCopy } from './Shortcode';

jest.mock( '@wordpress/element', () => jest.requireActual( 'react' ) );

const target = { id: 42, title: 'Arithmetic' };
const code = '[paper_to_quiz id="42"]';
const clipboard = Object.getOwnPropertyDescriptor( navigator, 'clipboard' );
const command = Object.getOwnPropertyDescriptor( document, 'execCommand' );

function setClipboard( writeText?: ( value: string ) => Promise< void > ) {
	Object.defineProperty( navigator, 'clipboard', {
		configurable: true,
		value: writeText ? { writeText } : undefined,
	} );
}

afterEach( () => {
	Reflect.deleteProperty( navigator, 'clipboard' );
	Reflect.deleteProperty( document, 'execCommand' );
	if ( clipboard ) {
		Object.defineProperty( navigator, 'clipboard', clipboard );
	}
	if ( command ) {
		Object.defineProperty( document, 'execCommand', command );
	}
} );

it( 'confirms the exact code only after a successful copy and clears stale success on denial', async () => {
	const write = jest
		.fn()
		.mockResolvedValueOnce( undefined )
		.mockRejectedValueOnce( new Error( 'denied' ) );
	setClipboard( write );
	render( <ShortcodeCopy { ...target } compact /> );
	const button = screen.getByRole( 'button', {
		name: 'Copy shortcode for Arithmetic',
	} );
	fireEvent.click( button );
	expect( screen.getByRole( 'status' ) ).toBeEmptyDOMElement();
	await screen.findByText( 'Shortcode copied to the clipboard.' );
	expect( write ).toHaveBeenCalledWith( code );
	fireEvent.click( button );
	await screen.findByRole( 'alert' );
	expect( screen.getByRole( 'status' ) ).toBeEmptyDOMElement();
	const input = screen.getByRole( 'textbox' ) as HTMLInputElement;
	expect( input ).toHaveValue( code );
	expect( input ).toHaveFocus();
	expect( input.selectionStart ).toBe( 0 );
	expect( input.selectionEnd ).toBe( code.length );
} );

it( 'restores focus after a successful legacy copy', async () => {
	setClipboard();
	document.execCommand = jest.fn( () => true );
	render( <ShortcodeCopy { ...target } compact /> );
	const button = screen.getByRole( 'button' );
	button.focus();
	fireEvent.click( button );
	await screen.findByText( 'Shortcode copied to the clipboard.' );
	expect( button ).toHaveFocus();
	expect( document.querySelector( 'textarea' ) ).toBeNull();
} );

it.each( [ 'false', 'throw' ] )(
	'handles legacy copy returning %s without leaving a temporary field',
	async ( outcome ) => {
		setClipboard();
		document.execCommand = jest.fn( () => {
			if ( outcome === 'throw' ) {
				throw new Error( 'blocked' );
			}
			return false;
		} );
		render( <ShortcodeCopy { ...target } compact /> );
		const button = screen.getByRole( 'button' );
		button.focus();
		fireEvent.click( button );
		await screen.findByRole( 'alert' );
		expect( screen.getByRole( 'textbox' ) ).toHaveValue( code );
		expect( screen.getByRole( 'status' ) ).toBeEmptyDOMElement();
		expect( document.execCommand ).toHaveBeenCalledWith( 'copy' );
		expect( document.querySelector( 'textarea' ) ).toBeNull();
	}
);

it( 'explains adding the shortcode to a page or post, scopes Escape and keeps the code selectable on rejection', async () => {
	setClipboard( jest.fn().mockRejectedValue( new Error( 'denied' ) ) );
	const onClose = jest.fn();
	render( <SharePanel target={ target } onClose={ onClose } /> );
	expect(
		screen.getByRole( 'heading', { name: 'Add to a page or post' } )
	).toHaveFocus();
	expect(
		screen.getByText( /existing page or post, or create a new one/ )
	).toBeInTheDocument();
	expect(
		screen.getByText( /No page or post is changed automatically/ )
	).toBeInTheDocument();
	expect( screen.getByText( /site editor/ ) ).toBeInTheDocument();
	expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	expect( screen.getByText( /Shortcode block/ ) ).toBeInTheDocument();
	const input = screen.getByRole( 'textbox' );
	expect( input ).toHaveAttribute( 'readonly' );
	fireEvent.keyDown( document, { key: 'Escape' } );
	expect( onClose ).not.toHaveBeenCalled();
	fireEvent.click( screen.getByRole( 'button', { name: /Copy shortcode/ } ) );
	await waitFor( () => expect( input ).toHaveFocus() );
	fireEvent.keyDown( input, { key: 'Escape' } );
	expect( onClose ).toHaveBeenCalledTimes( 1 );
} );

it.each( [
	{
		pages: '/wp-admin/edit.php?post_type=page',
		posts: null,
		label: 'All pages',
	},
	{ pages: null, posts: '/wp-admin/edit.php', label: 'All posts' },
] )( 'shows the authorized $label link only', ( { pages, posts, label } ) => {
	render(
		<SharePanel
			target={ target }
			contentLists={ { pages, posts } }
			onClose={ jest.fn() }
		/>
	);
	const link = screen.getByRole( 'link' );
	expect( link ).toHaveAccessibleName( label );
	expect( link ).toHaveAttribute( 'href', pages || posts );
	expect( screen.queryByText( /site editor/ ) ).not.toBeInTheDocument();
} );

it( 'returns to the copy label after two seconds without opening instructions', async () => {
	jest.useFakeTimers();
	try {
		setClipboard( jest.fn().mockResolvedValue( undefined ) );
		render( <ShortcodeCopy { ...target } compact /> );
		await act( async () => {
			fireEvent.click( screen.getByRole( 'button' ) );
		} );
		expect( screen.getByText( 'Copied' ) ).toBeInTheDocument();
		expect( screen.getByText( code ) ).toBeInTheDocument();
		act( () => {
			jest.advanceTimersByTime( 2000 );
		} );
		expect( screen.getByText( 'Copy shortcode' ) ).toBeInTheDocument();
		expect( screen.getByRole( 'status' ) ).toBeEmptyDOMElement();
		expect( screen.queryByRole( 'heading' ) ).toBeNull();
	} finally {
		jest.useRealTimers();
	}
} );
