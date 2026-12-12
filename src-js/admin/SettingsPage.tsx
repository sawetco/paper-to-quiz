import { useEffect, useRef, useState } from '@wordpress/element';
import { Notice, Spinner, ToggleControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { api } from './api';
import { BusyLabel } from './BusyLabel';

type Settings = {
	max_pdf_mb: number;
	retention_days: number;
	network_grace: number;
	storage_writable?: boolean;
	openssl?: boolean;
	max_upload_bytes?: number;
	purge_on_uninstall: boolean;
	encryption_migration?: {
		status: 'pending' | 'running' | 'complete';
		failures: number;
	};
};

const fields: Array< {
	key: 'max_pdf_mb' | 'retention_days' | 'network_grace';
	label: string;
	description: string;
	unit: string;
	min: number;
	max: number;
} > = [
	{
		key: 'max_pdf_mb',
		unit: __( 'MB', 'paper-to-quiz' ),
		label: __( 'Maximum PDF size', 'paper-to-quiz' ),
		description: __(
			'Limits the size of each PDF you can upload while preparing an exam or test.',
			'paper-to-quiz'
		),
		min: 1,
		max: 500,
	},
	{
		key: 'retention_days',
		unit: __( 'days', 'paper-to-quiz' ),
		label: __( 'Participant data retention', 'paper-to-quiz' ),
		description: __(
			'Participant names and contact details are anonymized after this many days. Scores and aggregate reports remain available.',
			'paper-to-quiz'
		),
		min: 1,
		max: 3650,
	},
	{
		key: 'network_grace',
		unit: __( 'seconds', 'paper-to-quiz' ),
		label: __( 'Submission connection allowance', 'paper-to-quiz' ),
		description: __(
			'Allows this many extra seconds only when a timed exam is being submitted during a brief connection problem. It does not extend the exam duration.',
			'paper-to-quiz'
		),
		min: 0,
		max: 120,
	},
];

export function SettingsPage() {
	const [ settings, setSettings ] = useState< Settings | null >( null );
	const [ saved, setSaved ] = useState( false );
	const [ saving, setSaving ] = useState( false );
	const [ error, setError ] = useState( '' );
	const saveLock = useRef( false );
	const original = useRef< Settings | null >( null );

	useEffect( () => {
		api< Settings >( '/admin/settings' )
			.then( ( loaded ) => {
				original.current = loaded;
				setSettings( loaded );
			} )
			.catch( ( caught ) => setError( caught.message ) );
	}, [] );

	if ( ! settings ) {
		return (
			<div className="ptq-page">
				{ error ? (
					<Notice status="error">{ error }</Notice>
				) : (
					<Spinner />
				) }
			</div>
		);
	}

	let migrationMessage = '';
	let migrationNoticeStatus: 'warning' | 'error' = 'warning';
	if (
		settings.encryption_migration &&
		( settings.encryption_migration.status === 'pending' ||
			settings.encryption_migration.status === 'running' )
	) {
		if ( settings.encryption_migration.failures > 0 ) {
			migrationNoticeStatus = 'error';
			migrationMessage = __(
				'Some encrypted records need attention. Paper to Quiz will keep retrying the secure upgrade automatically. Do not rotate WordPress salts until the upgrade is complete.',
				'paper-to-quiz'
			);
		} else if ( settings.encryption_migration.status === 'running' ) {
			migrationMessage = __(
				'Encryption upgrade is running in the background. Your existing data remains available. Do not rotate WordPress salts until the upgrade is complete.',
				'paper-to-quiz'
			);
		} else {
			migrationMessage = __(
				'Encryption upgrade is queued and will continue automatically in the background. Do not rotate WordPress salts until the upgrade is complete.',
				'paper-to-quiz'
			);
		}
	}

	return (
		<div className="ptq-page paper-to-quiz-settings-page">
			<h1>{ __( 'Settings', 'paper-to-quiz' ) }</h1>
			{ window.paperToQuizAdmin.guide && (
				<p className="ptq-guide-link">
					{ __( 'Need help getting started?', 'paper-to-quiz' ) }{ ' ' }
					<a href="?page=paper-to-quiz-exams&setup=1">
						{ __( 'Open setup guide', 'paper-to-quiz' ) }
					</a>
				</p>
			) }
			{ saved && (
				<Notice status="success" onRemove={ () => setSaved( false ) }>
					{ __( 'Settings saved.', 'paper-to-quiz' ) }
				</Notice>
			) }
			{ error && (
				<Notice status="error" onRemove={ () => setError( '' ) }>
					{ error }
				</Notice>
			) }
			{ ! settings.storage_writable && (
				<Notice status="error" isDismissible={ false }>
					{ __(
						'File storage is unavailable. Ask your server administrator to check the upload directory write permissions.',
						'paper-to-quiz'
					) }
				</Notice>
			) }
			{ ! settings.openssl && (
				<Notice status="error" isDismissible={ false }>
					{ __(
						'File security is unavailable. Do not upload PDFs until the server configuration is fixed.',
						'paper-to-quiz'
					) }
				</Notice>
			) }
			{ migrationMessage && (
				<Notice
					status={ migrationNoticeStatus }
					isDismissible={ false }
				>
					{ migrationMessage }
				</Notice>
			) }
			<form
				onSubmit={ async ( event ) => {
					event.preventDefault();
					if ( saveLock.current ) {
						return;
					}
					saveLock.current = true;
					setSaving( true );
					setError( '' );
					setSaved( false );
					try {
						const payload: Partial< Settings > = {};
						for ( const { key } of fields ) {
							if (
								settings[ key ] !== original.current?.[ key ]
							) {
								payload[ key ] = settings[ key ];
							}
						}
						if (
							settings.purge_on_uninstall !==
							original.current?.purge_on_uninstall
						) {
							payload.purge_on_uninstall =
								settings.purge_on_uninstall;
						}
						const updated = await api< Settings >(
							'/admin/settings',
							{
								method: 'PUT',
								json: payload,
							}
						);
						original.current = { ...settings, ...updated };
						setSettings( original.current );
						setSaved( true );
					} catch ( caught ) {
						setError(
							caught instanceof Error
								? caught.message
								: __(
										'Settings could not be saved.',
										'paper-to-quiz'
									)
						);
					} finally {
						saveLock.current = false;
						setSaving( false );
					}
				} }
			>
				<section className="ptq-preferences">
					<h2>{ __( 'Assessment preferences', 'paper-to-quiz' ) }</h2>
					{ fields.map( ( field ) => (
						<div className="ptq-preferences__row" key={ field.key }>
							<div>
								<label htmlFor={ 'ptq-' + field.key }>
									{ field.label }
								</label>
								<p id={ 'help-' + field.key }>
									{ field.description }
								</p>
							</div>
							<div>
								<input
									id={ 'ptq-' + field.key }
									aria-describedby={
										'unit-' +
										field.key +
										' help-' +
										field.key
									}
									required
									type="number"
									min={ field.min }
									max={ field.max }
									disabled={ saving }
									value={
										Number.isNaN( settings[ field.key ] )
											? ''
											: settings[ field.key ]
									}
									onChange={ ( event ) => {
										setSaved( false );
										setSettings( {
											...settings,
											[ field.key ]:
												event.target.valueAsNumber,
										} );
									} }
								/>
								<span id={ 'unit-' + field.key }>
									{ field.unit }
								</span>
							</div>
						</div>
					) ) }
				</section>
				{ ( window.paperToQuizAdmin.limitedUploads ||
					! settings.max_upload_bytes ||
					settings.max_upload_bytes < 2 * 1048576 ) && (
					<Notice status="warning" isDismissible={ false }>
						{ __(
							'Your site may limit larger uploads. Try a smaller PDF or ask your host to increase the upload limit.',
							'paper-to-quiz'
						) }
					</Notice>
				) }
				<section
					className="ptq-danger-zone"
					aria-labelledby="ptq-danger-zone-title"
				>
					<h2 id="ptq-danger-zone-title">
						{ __( 'When deleting the plugin', 'paper-to-quiz' ) }
					</h2>
					<Notice status="warning" isDismissible={ false }>
						{ __(
							'Your exams, tests, participant results, and uploaded files are preserved when you deactivate Paper to Quiz.',
							'paper-to-quiz'
						) }
					</Notice>
					<ToggleControl
						label={ __(
							'Delete all Paper to Quiz data when the plugin is deleted',
							'paper-to-quiz'
						) }
						help={ __(
							'Use this only when you are finished with Paper to Quiz. Deleting the plugin will also permanently delete every exam, test, participant result, setting, and private file created by it.',
							'paper-to-quiz'
						) }
						checked={ Boolean( settings.purge_on_uninstall ) }
						disabled={ saving }
						onChange={ ( value ) => {
							setSaved( false );
							setSettings( {
								...settings,
								purge_on_uninstall: value,
							} );
						} }
					/>
				</section>
				<p className="submit">
					<button
						type="submit"
						className="button button-primary"
						disabled={ saving }
					>
						{ saving ? (
							<BusyLabel>
								{ __( 'Saving…', 'paper-to-quiz' ) }
							</BusyLabel>
						) : (
							__( 'Save changes', 'paper-to-quiz' )
						) }
					</button>
				</p>
			</form>
		</div>
	);
}
