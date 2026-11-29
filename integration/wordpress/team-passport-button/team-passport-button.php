<?php
/**
 * Plugin Name: Team Passport Button
 * Description: Replaces the print button on a team page with a link to the Team Passport app, passing the team roster in the URL.
 * Version: 1.1.1
 * Author: NKCHRT
 * License: MIT
 */

if (!defined('ABSPATH')) {
    exit;
}

/**
 * Address of the Team Passport app.
 *
 * The default is the GitHub Pages copy. The image proxy below still runs on
 * this WordPress host, so photos and the team logo work from github.io without
 * CORS errors. Override the app address in a child theme if needed:
 *
 * add_filter('team_passport_app_url', function () {
 *     return 'https://perm-volley.ru/team-passport/';
 * });
 */
function team_passport_app_url()
{
    return (string) apply_filters(
        'team_passport_app_url',
        'https://nkchrt.github.io/team-passport/'
    );
}

/**
 * Public read-only image proxy for the app on github.io.
 *
 * WordPress uploads on perm-volley.ru do not send CORS headers, so a browser on
 * another origin cannot read them. This endpoint serves the same bytes with
 * Access-Control-Allow-Origin: *. It accepts only images under this site's
 * /wp-content/uploads/ and refuses everything else.
 */
function team_passport_image_proxy()
{
    header('Access-Control-Allow-Origin: *');
    header('X-Content-Type-Options: nosniff');

    $url = isset($_GET['url']) ? wp_unslash($_GET['url']) : '';
    if (!is_string($url) || $url === '') {
        status_header(400);
        echo 'missing url';
        wp_die();
    }

    $url = wp_http_validate_url($url);
    if (!$url) {
        status_header(400);
        echo 'invalid url';
        wp_die();
    }

    $host = wp_parse_url($url, PHP_URL_HOST);
    $site_host = wp_parse_url(home_url('/'), PHP_URL_HOST);
    $path = (string) wp_parse_url($url, PHP_URL_PATH);
    if (
        !$host || !$site_host ||
        strcasecmp((string) $host, (string) $site_host) !== 0 ||
        strpos($path, '/wp-content/uploads/') !== 0
    ) {
        status_header(403);
        echo 'forbidden';
        wp_die();
    }

    $response = wp_remote_get($url, array(
        'timeout' => 15,
        'redirection' => 2,
        'limit_response_size' => 5 * 1024 * 1024,
    ));
    if (is_wp_error($response)) {
        status_header(502);
        echo 'fetch failed';
        wp_die();
    }

    $code = (int) wp_remote_retrieve_response_code($response);
    $content_type = (string) wp_remote_retrieve_header($response, 'content-type');
    $type_parts = explode(';', $content_type);
    $type = strtolower(trim($type_parts[0]));
    $allowed = array('image/jpeg', 'image/png', 'image/webp', 'image/gif');
    if ($code !== 200 || !in_array($type, $allowed, true)) {
        status_header(502);
        echo 'not an image';
        wp_die();
    }

    header('Content-Type: ' . $type);
    header('Cache-Control: public, max-age=86400');
    echo wp_remote_retrieve_body($response);
    exit;
}
add_action('wp_ajax_team_passport_image', 'team_passport_image_proxy');
add_action('wp_ajax_nopriv_team_passport_image', 'team_passport_image_proxy');

/**
 * Load the button only on team pages. The theme uses the `teams` post type
 * (body class `single-teams`); the script also no-ops on a page without a
 * roster, so a different template cannot break it.
 */
add_action('wp_enqueue_scripts', function () {
    if (!is_singular('teams')) {
        return;
    }

    wp_enqueue_script(
        'team-passport-button',
        plugins_url('team-passport-button.js', __FILE__),
        array(),
        '1.1.1',
        true
    );

    wp_add_inline_script(
        'team-passport-button',
        'window.TeamPassportButtonConfig = ' . wp_json_encode(array(
            'appUrl' => team_passport_app_url(),
            'logoUrl' => (string) (get_the_post_thumbnail_url(get_queried_object_id(), 'medium') ?: ''),
            'proxyUrl' => admin_url('admin-ajax.php') . '?action=team_passport_image&url=',
        )) . ';',
        'before'
    );
});
