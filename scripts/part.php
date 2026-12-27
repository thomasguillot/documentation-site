<?php
/**
 * Prints one pattern of the active theme, and nothing else.
 *
 * Loaded as a must-use plugin by scripts/render-parts.mjs, on a throwaway site.
 */

if ( empty( $_GET['part'] ) ) {
	return;
}

add_filter( 'redirect_canonical', '__return_false' );
add_filter( 'show_admin_bar', '__return_false' );
remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
remove_action( 'wp_print_styles', 'print_emoji_styles' );

add_action(
	'template_redirect',
	static function () {
		$pattern = WP_Block_Patterns_Registry::get_instance()->get_registered( get_stylesheet() . '/' . sanitize_key( $_GET['part'] ) );
		if ( ! $pattern ) {
			status_header( 404 );
			exit;
		}
		$blocks = do_blocks( '<!-- wp:group {"tagName":"main","layout":{"type":"constrained"}} --><main class="wp-block-group">' . $pattern['content'] . '</main><!-- /wp:group -->' );
		echo '<!doctype html><html lang="en-US"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">';
		wp_head();
		echo '</head><body class="' . esc_attr( implode( ' ', get_body_class() ) ) . '"><div class="wp-site-blocks">' . $blocks . '</div>';
		wp_footer();
		echo '</body></html>';
		exit;
	}
);
