# Team Passport Button (WordPress)

Replaces the print button on a team page with **Открыть паспорт команды**. The link opens the Team Passport app and passes the roster in a `teamData` parameter, so the app pre-fills:

- team name (the trailing year is removed);
- season (`2027` → `26/27`);
- player names, birth dates, and photo URLs;
- team logo from the team post's featured image, when one is set.

The app still needs numbers, positions, captain/libero marks, coach, and representative, because the federation team page does not publish them. They can be filled in the app before exporting the PDF.

## Install

1. Copy the `team-passport-button` folder into `wp-content/plugins/`.
2. Activate **Team Passport Button** in **Plugins**.
3. Open a team page. The old print link is replaced by **Открыть паспорт команды**.

No build step, no Composer, no database tables.

## Point it at another app address

By default the button opens the federation copy:

```text
https://perm-volley.ru/team-passport/
```

If the app is installed somewhere else, add this to a child theme or a small site plugin:

```php
add_filter('team_passport_app_url', function () {
    return 'https://example.ru/team-passport/';
});
```

Then the app and the site share an origin, and photos and the team logo work without CORS limits.

## How it works

The script runs only on `teams` post pages. It reads the already rendered team page:

- `h1` — team name;
- `.playerCard__item` — roster cards;
- `.playerCard__name` — player name;
- `.playerCard__bday` — birth date;
- `.playerCard__img img` — photo URL;
- the team post's featured image — logo URL (`medium` size).

It builds a JSON payload, base64url-encodes it, and replaces `.printfriendly` with a normal link to:

```text
https://nkchrt.github.io/team-passport/?teamData=…
```

This is the same public import API documented in `SITE-INTEGRATION.md`. A static app cannot read a POST body; the query parameter is the transport. The payload contains public team-page data only.

## Important limitations

- **Numbers and positions are not on the federation page.** The script will pass them if the markup later adds `.playerCard__number`, `.playerCard__position`, `.playerCard__amp`, or `data-number`/`data-position`.
- **Coach and representative are not on the federation page.** They are not passed; fill them in the app.
- **Photos and logo on GitHub Pages:** the page is on `perm-volley.ru`, the app on `github.io`; image fetches may be blocked by CORS. Hosting the app on `perm-volley.ru` avoids this. Without images the app still opens and uses initials/monogram.
- **URL length:** 17 players with photo URLs fit in a normal URL. For 60 players with data-URL photos, use a server-side endpoint or host the app on the same origin.
- The button data is generated in the browser from the visible page; it is not a signed server payload. Do not add private phone numbers or emails to it.

## Uninstall

Deactivate and delete the plugin. The app is untouched.
