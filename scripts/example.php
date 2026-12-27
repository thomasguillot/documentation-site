<?php
/**
 * Prints one example, and nothing else, in the theme that is asked for.
 *
 * Loaded as a must-use plugin by examples.mjs, on a throwaway site.
 */

if ( empty( $_GET['example'] ) || empty( $_GET['theme'] ) || empty( $_GET['plugin'] ) ) {
	return;
}

$example_theme = sanitize_key( $_GET['theme'] );
foreach ( array( 'template', 'stylesheet' ) as $option ) {
	add_filter(
		'pre_option_' . $option,
		static function () use ( $example_theme ) {
			return $example_theme;
		}
	);
}
add_filter(
	'pre_option_active_plugins',
	static function () {
		$plugin = sanitize_key( $_GET['plugin'] );
		return array( "$plugin/$plugin.php" );
	}
);
add_filter( 'redirect_canonical', '__return_false' );
add_filter( 'show_admin_bar', '__return_false' );
add_filter( 'should_load_separate_core_block_assets', '__return_true' );
remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
remove_action( 'wp_print_styles', 'print_emoji_styles' );

add_action(
	'template_redirect',
	static function () {
		$file = WP_CONTENT_DIR . '/examples/' . sanitize_file_name( $_GET['example'] ) . '.html';
		if ( ! is_readable( $file ) ) {
			status_header( 404 );
			exit;
		}
		$markup = file_get_contents( $file );
		/** For an example that needs more than its markup. */
		do_action( 'site_example', $markup );
		$blocks = do_blocks( $markup );
		echo '<!doctype html><html lang="en-US"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>' . esc_html( ucwords( str_replace( '-', ' ', sanitize_key( $_GET['example'] ) ) ) ) . ' example</title>';
		wp_head();
		echo '</head><body class="' . esc_attr( implode( ' ', get_body_class() ) ) . '"><div class="wp-site-blocks"><main class="example">' . $blocks . '</main></div>';
		wp_footer();
		echo '</body></html>';
		exit;
	}
);
