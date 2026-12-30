import json
import re
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from http.client import HTTPException
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent
TODAY = datetime.now(timezone(timedelta(hours=5))).date()
ROLE = re.compile(r"\s+[—–-]\s+(.+)$")


REQUEST_TIMEOUT = 45
MAX_ATTEMPTS = 4
MAX_WORKERS = 2
RETRYABLE_STATUS = {408, 429, 500, 502, 503, 504}
MAX_RETRY_DELAY = 120


def retry_after(error):
    value = error.headers.get("Retry-After") if error.headers else None
    if not value:
        return 0
    try:
        return max(0, int(value))
    except ValueError:
        try:
            return max(0, (parsedate_to_datetime(value) - datetime.now(timezone.utc)).total_seconds())
        except (ValueError, TypeError, OverflowError):
            return 0


def page(url):
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            with urlopen(Request(url, headers={"User-Agent": "TeamPassport/1.0"}), timeout=REQUEST_TIMEOUT) as response:
                html = response.read()
        except (HTTPError, URLError, TimeoutError, ConnectionError, HTTPException) as error:
            retryable = not isinstance(error, HTTPError) or error.code in RETRYABLE_STATUS
            delay = 5 * 2 ** (attempt - 1)
            if isinstance(error, HTTPError):
                delay = max(delay, retry_after(error))
            if not retryable or attempt == MAX_ATTEMPTS or delay > MAX_RETRY_DELAY:
                raise RuntimeError(f"Unable to fetch {url} after {attempt} attempt(s): {error}") from error
            print(f"Fetch failed ({attempt}/{MAX_ATTEMPTS}) for {url}: {error}; retrying in {delay:g}s", flush=True)
            time.sleep(delay)
        else:
            return BeautifulSoup(html, "html.parser")


def age(birth):
    if not birth:
        return None
    d = datetime.strptime(birth, "%d.%m.%Y").date()
    return TODAY.year - d.year - ((TODAY.month, TODAY.day) < (d.month, d.day))


def unique(values):
    return list(dict.fromkeys(values))


def get_cards(team):
    doc = page(team["source"])
    cards = []
    for card in doc.select(".playerCard__item"):
        name_node = card.select_one(".playerCard__name")
        if not name_node:
            continue
        raw = name_node.get_text(" ", strip=True)
        match = ROLE.search(raw)
        name = raw
        role = "Игрок"
        if match:
            suffix = match.group(1).casefold()
            for word, label in (("капитан", "Капитан"), ("тренер", "Тренер"), ("представител", "Представитель"),
                                ("директор", "Представитель"), ("менеджер", "Представитель")):
                if word in suffix:
                    name = raw[:match.start()].strip()
                    role = label
                    break
        if raw.casefold().startswith("представитель команды, директор ск пгфа "):
            name = raw[len("Представитель команды, директор СК ПГФА "):].strip()
            role = "Представитель"
        birth_node = card.select_one(".playerCard__bday")
        birth = birth_node.get_text(" ", strip=True) if birth_node else ""
        try:
            age(birth)
        except ValueError:
            birth = ""
        img = card.select_one(".playerCard__img img")
        photo = (img.get("data-src") or img.get("data-lazy-src") or img.get("src") or "") if img else ""
        photo = urljoin(team["source"], photo) if photo and not re.search(r"noimage|placeholder", photo, re.I) else ""
        if urlsplit(photo).scheme not in {"https", "http"}:
            photo = ""
        if name:
            cards.append((name, birth, role, photo))
    if not cards:
        raise ValueError(f"No visible player cards: {team['source']}")
    return team, cards


def main():
    old = json.loads((ROOT / "players.json").read_text(encoding="utf-8"))
    groups = {}
    teams = []
    keys = ("gender", "genderLabel", "group", "groupLabel", "groupShort", "competition")
    for team in old["teams"]:
        group_url = team["source"].rstrip("/").rsplit("/", 1)[0] + "/"
        groups[group_url] = {k: team[k] for k in keys}
    for group_url, meta in groups.items():
        links = page(group_url).select(".teamList__title[href]")
        if not links:
            raise ValueError(f"No teams: {group_url}")
        for link in links:
            source = urljoin(group_url, link["href"])
            if not source.startswith(group_url) or source == group_url:
                continue
            slug = source.rstrip("/").rsplit("/", 1)[-1]
            team = dict(meta, id=f"{meta['gender']}-g{meta['group']}-{slug}", name=link.get_text(" ", strip=True), source=source)
            if team["id"] not in {t["id"] for t in teams}:
                teams.append(team)
    by_name = defaultdict(list)
    # Preserve the input order while limiting simultaneous requests to the source.
    # Cancel queued work if a team fails so we don't continue scraping unnecessarily.
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        futures = [pool.submit(get_cards, team) for team in teams]
        try:
            for future in futures:
                team, cards = future.result()
                team["cards"] = len(cards)
                for name, birth, role, photo in cards:
                    by_name[(team["gender"], name.casefold())].append((team, name, birth, role, photo))
        except BaseException:
            for future in futures:
                future.cancel()
            raise
    people = []
    for (gender, _), cards in by_name.items():
        births = {c[2] for c in cards if c[2]}
        buckets = defaultdict(list)
        for card in cards:
            buckets[card[2] or (next(iter(births)) if len(births) == 1 else "")].append(card)
        for birth, records in buckets.items():
            first_team, name, _, _, _ = records[0]
            memberships = {}
            for team, _, _, role, _ in records:
                member = memberships.setdefault(team["id"], {k: team[k] for k in (*keys, "id", "name", "source")})
                member["cards"] = member.get("cards", 0) + 1
                member["roles"] = unique(member.get("roles", []) + [role])
            ts = list(memberships.values())
            roles = unique([c[3] for c in records])
            photos = unique([c[4] for c in records if c[4]])
            last, _, first = name.partition(" ")
            sources = unique([t["source"] for t in ts])
            people.append(dict(name=name, last=last, first=first, gender=gender, genderLabel=first_team["genderLabel"],
                birth=birth, age=age(birth), roles=roles, roleSummary=" · ".join(roles), cards=len(records),
                teams=ts, teamIds=[t["id"] for t in ts], teamNames=unique([t["name"] for t in ts]),
                groupKeys=unique([f"{t['gender']}|{t['group']}" for t in ts]), groupLabels=unique([t["groupLabel"] for t in ts]),
                groupShorts=unique([t["groupShort"] for t in ts]), competitions=unique([t["competition"] for t in ts]),
                sources=sources, source=sources[0], season=old["season"], photos=photos))
    people.sort(key=lambda p: (p["name"].casefold(), p["birth"]))
    for index, person in enumerate(people, 1):
        person["id"] = f"person-{index:04}"
    for team in teams:
        members = [p for p in people if team["id"] in p["teamIds"]]
        ages = [p["age"] for p in members if p["age"] is not None]
        team.update(players=len(members), ageAvg=round(sum(ages) / len(ages), 1) if ages else None)
    if len(teams) < len(old["teams"]) * .75 or len(people) < len(old["players"]) * .75:
        raise ValueError("Unexpected roster reduction; previous snapshot retained.")
    payload = dict(old, updated=TODAY.strftime("%d.%m.%Y"), teams=teams, players=people,
        stats=dict(teams=len(teams), people=len(people), players=len(people), cards=sum(t["cards"] for t in teams),
            groups=len(groups), competitions=len(groups), men=sum(p["gender"] == "men" for p in people),
            women=sum(p["gender"] == "women" for p in people), captains=sum("Капитан" in p["roles"] for p in people),
            coaches=sum("Тренер" in p["roles"] for p in people), representatives=sum("Представитель" in p["roles"] for p in people)))
    serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    (ROOT / "players.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (ROOT / "players.js").write_text("window.PLAYERS_DATA = " + serialized + ";\n", encoding="utf-8")
    print(f"{len(teams)} teams, {len(people)} people, {sum(bool(p['photos']) for p in people)} with photos")


if __name__ == "__main__":
    main()


