import { __, sprintf } from '@wordpress/i18n';

// Editable examples, not a claim of curriculum coverage. Use WordPress's
// active locale rather than guessing the school from an IP or timezone.
const subjects: Record< string, string[] > = {
	tr: [
		'Türkçe',
		'Matematik',
		'Fen Bilimleri',
		'Sosyal Bilgiler',
		'İngilizce',
		'Hayat Bilgisi',
		'Türk Dili ve Edebiyatı',
		'Tarih',
		'Coğrafya',
		'Fizik',
		'Kimya',
		'Biyoloji',
	],
	en_US: [
		'English Language Arts',
		'Mathematics',
		'Science',
		'Social Studies',
		'US History',
		'World History',
		'Geography',
		'Biology',
		'Chemistry',
		'Physics',
		'Computer Science',
		'Art',
	],
	en_GB: [
		'English',
		'Maths',
		'Science',
		'History',
		'Geography',
		'Computing',
		'Biology',
		'Chemistry',
		'Physics',
		'Design and Technology',
		'Art and Design',
		'Music',
	],
	de: [
		'Deutsch',
		'Mathematik',
		'Sachunterricht',
		'Englisch',
		'Geschichte',
		'Erdkunde',
		'Politik',
		'Biologie',
		'Physik',
		'Chemie',
		'Informatik',
		'Kunst',
	],
	fr: [
		'Français',
		'Mathématiques',
		'Histoire-Géographie',
		'Sciences de la vie et de la Terre',
		'Physique-Chimie',
		'Anglais',
		'Technologie',
		'Arts plastiques',
		'Musique',
		'Philosophie',
	],
	es: [
		'Lengua y Literatura',
		'Matemáticas',
		'Ciencias Naturales',
		'Ciencias Sociales',
		'Geografía e Historia',
		'Inglés',
		'Biología',
		'Física',
		'Química',
		'Tecnología',
		'Música',
	],
	it: [
		'Italiano',
		'Matematica',
		'Scienze',
		'Storia',
		'Geografia',
		'Inglese',
		'Tecnologia',
		'Arte e immagine',
		'Fisica',
		'Chimica',
		'Musica',
	],
	pt: [
		'Português',
		'Matemática',
		'Ciências',
		'História',
		'Geografia',
		'Inglês',
		'Biologia',
		'Física',
		'Química',
		'Artes',
		'Educação Física',
	],
	nl: [
		'Nederlands',
		'Wiskunde',
		'Engels',
		'Geschiedenis',
		'Aardrijkskunde',
		'Biologie',
		'Natuurkunde',
		'Scheikunde',
		'Muziek',
	],
	ar: [
		'اللغة العربية',
		'الرياضيات',
		'العلوم',
		'الدراسات الاجتماعية',
		'التاريخ',
		'الجغرافيا',
		'اللغة الإنجليزية',
		'الفيزياء',
		'الكيمياء',
		'الأحياء',
	],
	ja: [
		'国語',
		'算数',
		'数学',
		'理科',
		'社会',
		'英語',
		'地理',
		'歴史',
		'音楽',
		'美術',
		'情報',
	],
};
export function catalogSuggestions( locale: string ) {
	const code = locale.replace( '-', '_' );
	const language = code.split( '_' )[ 0 ];
	const grades = Array.from( { length: 12 }, ( _, i ) =>
		sprintf(
			/* translators: %d: School grade number from 1 to 12. */
			__( 'Grade %d', 'paper-to-quiz' ),
			i + 1
		)
	);
	return {
		classes: grades,
		subjects: subjects[ code ] ||
			subjects[ language ] || [
				__( 'Mathematics', 'paper-to-quiz' ),
				__( 'Language arts', 'paper-to-quiz' ),
				__( 'Science', 'paper-to-quiz' ),
				__( 'Social studies', 'paper-to-quiz' ),
				__( 'History', 'paper-to-quiz' ),
				__( 'Geography', 'paper-to-quiz' ),
				__( 'Biology', 'paper-to-quiz' ),
				__( 'Chemistry', 'paper-to-quiz' ),
				__( 'Physics', 'paper-to-quiz' ),
				__( 'Computer science', 'paper-to-quiz' ),
				__( 'Art', 'paper-to-quiz' ),
				__( 'Music', 'paper-to-quiz' ),
			],
	};
}

export function selectedNames( checked: string[], input: string ) {
	// WP-CLI's JS extractor cannot parse a spread directly before new Set.
	return Array.from(
		new Set( [
			...checked,
			...input
				.split( /[,;\n]+/ )
				.map( ( name ) => name.trim() )
				.filter( Boolean ),
		] )
	);
}
