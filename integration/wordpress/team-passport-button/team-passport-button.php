<?php
/**
 * Plugin Name: Team Passport Button
 * Description: Replaces the print button on a team page with a link to the Team Passport app, passing the team roster in the URL.
 * Version: 1.0.0
 * Author: NKCHRT
 * License: MIT
 */

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Address of the Team Passport app.
 *
 * The default is the federation-hosted copy at /team-passport/. Override it in
 * a child theme or a small site plugin if the app moves:
 *
 * add_filter('team_passport_app_url', function () {
 *     return 'https://example.ru/team-passport/';
 * });
 */
function team_passport_app_url(): string
{
    return (string) apply_filters(
        'team_passport_app_url',
        'https://perm-volley.ru/team-passport/'
    );
}

/**
 * Load the button only on team pages. The theme uses the `teams` post type
 * (body class `single-teams`); the script also no-ops on a page without a
 * roster, so a different template cannot break it.
 */
add_action('wp_enqueue_scripts', function (): void {
    if (!is_singular('teams')) {
        return;
    }

    wp_enqueue_script(
        'team-passport-button',
        plugins_url('team-passport-button.js', __FILE__),
        [],
        '1.0.0',
        true
    );

    wp_add_inline_script(
        'team-passport-button',
        'window.TeamPassportButtonConfig = ' . wp_json_encode([
            'appUrl' => team_passport_app_url(),
            'logoUrl' => (string) (get_the_post_thumbnail_url(get_queried_object_id(), 'medium') ?: ''),
        ]) . ';',
        'before'
    );
});
