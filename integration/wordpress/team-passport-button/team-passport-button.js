(function () {
  'use strict';

  var config = window.TeamPassportButtonConfig || {};
  var appUrl = config.appUrl || 'https://nkchrt.github.io/team-passport/';

  function clean(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function text(selector, root) {
    var element = root.querySelector(selector);
    return element ? clean(element.textContent) : '';
  }

  function seasonFrom(teamName) {
    var match = teamName.match(/\b(20\d{2})\b/);
    if (!match) return '';
    var year = Number(match[1]);
    var from = String((year - 1) % 100).padStart(2, '0');
    var to = String(year % 100).padStart(2, '0');
    return from + '/' + to;
  }

  function nameWithoutYear(teamName) {
    return clean(teamName.replace(/\s*\b20\d{2}\s*$/, ''));
  }

  function encodeBase64Url(value) {
    var bytes = new TextEncoder().encode(JSON.stringify(value));
    var binary = '';
    for (var i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function proxied(url) {
    if (!url) return '';
    return config.proxyUrl ? config.proxyUrl + encodeURIComponent(url) : url;
  }

  function collectPlayer(card) {
    var name = text('.playerCard__name', card);
    if (!name) return null;

    var player = { name: name };
    var birth = text('.playerCard__bday', card);
    var number = text('.playerCard__number, [data-number]', card);
    var position = text('.playerCard__position, .playerCard__amp, [data-position]', card);
    var photo = card.querySelector('.playerCard__img img, img');

    if (birth) player.birth = birth;
    if (number) player.number = number;
    if (position) player.position = position;
    if (photo && (photo.currentSrc || photo.src)) player.photo = proxied(photo.currentSrc || photo.src);

    return player;
  }

  function collectTeam() {
    var cards = Array.prototype.slice.call(document.querySelectorAll('.playerCard__item'));
    if (!cards.length) return null;

    var title = clean((document.querySelector('h1') || {}).textContent || document.title);
    var players = cards.map(collectPlayer).filter(Boolean);
    if (!players.length) return null;

    var team = {
      name: nameWithoutYear(title) || title,
      coach: text('.team-coach, .team__coach, [data-coach]', document),
      representative: text('.team-representative, .team__representative, [data-representative]', document),
      accent: '#D9251C'
    };
    if (config.logoUrl) team.logoUrl = proxied(config.logoUrl);
    var season = seasonFrom(title);
    if (season) team.season = season;

    return { team: team, players: players };
  }

  function appHref(payload) {
    var separator = appUrl.indexOf('?') === -1 ? '?' : '&';
    return appUrl + separator + 'teamData=' + encodeURIComponent(encodeBase64Url(payload));
  }

  function install() {
    var payload = collectTeam();
    if (!payload) return;

    var link = document.createElement('a');
    link.href = appHref(payload);
    link.target = '_blank';
    link.rel = 'noopener';
    link.className = 'uk-button uk-button-small uk-button-warning uk-border-rounded';
    link.textContent = 'Открыть паспорт команды';
    link.setAttribute('data-team-passport-button', '1');

    var oldButton = document.querySelector('.printfriendly');
    if (oldButton) {
      oldButton.replaceWith(link);
      return;
    }

    var actionRow = document.querySelector('.noprint');
    if (actionRow) {
      actionRow.appendChild(link);
      return;
    }

    var heading = document.querySelector('h1');
    if (heading && heading.parentElement) heading.parentElement.appendChild(link);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install);
  } else {
    install();
  }
})();
