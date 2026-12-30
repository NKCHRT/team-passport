"""Import publicly linked federation workbooks into browser-friendly JSON."""
import csv
import hashlib
import io
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlsplit, urlunsplit
from openpyxl import load_workbook
import xlrd
from bs4 import BeautifulSoup

from discover import fetch, main as discover

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
SHEETS = DATA / "sheets"
NOW = datetime.now(timezone(timedelta(hours=5))).isoformat(timespec="seconds")


def category(page, label):
    text = (page["title"] + " " + label).casefold()
    url = page["url"]
    if "судейск" in text or "судьи" in text or "судьями" in text or "sudejskaya" in url or "prisvoenie-sudejskih" in url:
        if "/raspisanie-igr/" not in url or "страничка" in text:
            return "Судейство"
    if "швл" in text:
        return "Школьная лига"
    if "ветеран" in text or "45+" in text:
        return "Ветераны"
    if "универсиада" in text:
        return "Универсиада"
    if "/news/" in url:
        return "Заявки и переходы" if "дни рождения" not in text else "Игроки"
    if "аналитик" in text or "единая таблица игр" in text:
        return "Статистика"
    if "/raspisanie-igr/" in url or "расписание игр" in label.casefold() or "назначение" in label.casefold():
        return "Расписание и результаты"
    return "Турнирные таблицы"


def canonical(url):
    p = urlsplit(url)
    query = parse_qs(p.query)
    fragment = parse_qs(p.fragment)
    gid = query.get("gid", fragment.get("gid", [""]))[0]
    match = re.search(r"/spreadsheets/d/(e/)?([^/]+)", p.path)
    if match:
        return f"google:{match.group(1) or ''}{match.group(2)}:{gid}"
    return urlunsplit(("https", p.netloc, p.path, p.query, ""))


def make_sources(pages):
    grouped = {}
    for page in pages:
        for link in page["links"]:
            key = canonical(link["url"])
            label = link["label"].strip()
            gender = "Мужчины" if "/muzhskaya-liga/" in page["url"] else "Женщины" if "/zhenskaya-liga/" in page["url"] else ""
            if key not in grouped:
                grouped[key] = {
                    "id": hashlib.sha256(key.encode()).hexdigest()[:16],
                    "title": label if label.casefold() == page["title"].casefold() else f"{page['title']} — {label}",
                    "label": label, "tournament": page["title"], "category": category(page, label),
                    "gender": gender, "source": link["url"].replace("http://perm-volley.ru", "https://perm-volley.ru"),
                    "references": [], "type": "Google Sheets" if key.startswith("google:") else "Excel",
                }
            reference = {"title":page["title"],"url":page["url"],"gender":gender}
            if reference not in grouped[key]["references"]:
                grouped[key]["references"].append(reference)
    return list(grouped.values())


def cell(value):
    if value is None:
        return ""
    if isinstance(value, datetime):
        if value.hour or value.minute or value.second:
            return value.strftime("%d.%m.%Y %H:%M")
        return value.strftime("%d.%m.%Y")
    if isinstance(value, date):
        return value.strftime("%d.%m.%Y")
    if isinstance(value, time):
        return value.strftime("%H:%M")
    if isinstance(value, timedelta):
        return str(value)
    return str(value).strip()


def pack(name, rows):
    matrix = []
    for values in rows:
        row = [cell(v) for v in values]
        while row and not row[-1]:
            row.pop()
        if row:
            matrix.append(row)
    return {"name":name, "rows":matrix, "columns":max((len(r) for r in matrix), default=0)}


def xlsx(content):
    book = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    try:
        return [pack(s.title, s.values) for s in book.worksheets if s.sheet_state == "visible"]
    finally:
        book.close()


def legacy(content):
    book = xlrd.open_workbook(file_contents=content, on_demand=True)
    result = []
    for sheet in book.sheets():
        def values():
            for row in sheet.get_rows():
                yield [xlrd.xldate_as_datetime(c.value, book.datemode) if c.ctype == xlrd.XL_CELL_DATE else c.value for c in row]
        result.append(pack(sheet.name, values()))
    return result


def parse_csv(content, name):
    decoded = content.decode("utf-8-sig")
    if decoded.lstrip().startswith(("<html", "<!DOCTYPE", "<!doctype")):
        raise ValueError("HTML response instead of CSV")
    return [pack(name, csv.reader(io.StringIO(decoded)))]


def get_workbook(entry):
    url = entry["source"]
    p = urlsplit(url)
    query, fragment = parse_qs(p.query), parse_qs(p.fragment)
    gid = query.get("gid", fragment.get("gid", [""]))[0]
    match = re.search(r"/spreadsheets/d/(e/)?([^/]+)", p.path)
    if match:
        root = "https://docs.google.com/spreadsheets/d/" + (match.group(1) or "") + match.group(2)
        if match.group(1):
            csv_url = root + "/pub?output=csv" + (f"&gid={gid}&single=true" if gid else "")
            entry["csvUrl"] = csv_url
            try:
                return parse_csv(fetch(csv_url), entry["label"])
            except Exception:
                doc=BeautifulSoup(fetch(url),"html.parser")
                table=doc.select_one("table.waffle")
                if table is None:
                    raise
                return [pack(entry["label"], ([c.get_text(" ",strip=True) for c in tr.select("td")] for tr in table.select("tr")))]
        # Full exported workbook exposes every visible tab, including weekly schedule tabs.
        try:
            return xlsx(fetch(root + "/export?format=xlsx"))
        except Exception:
            csv_url = root + "/gviz/tq?tqx=out:csv" + (f"&gid={gid}" if gid else "")
            entry["csvUrl"] = csv_url
            return parse_csv(fetch(csv_url), entry["label"])
    content = fetch(url)
    suffix = p.path.rsplit(".",1)[-1].lower()
    if suffix == "xls":
        return legacy(content)
    if suffix == "csv":
        return parse_csv(content, entry["label"])
    return xlsx(content)


def import_source(entry):
    path = SHEETS / (entry["id"] + ".json")
    try:
        sheets = [s for s in get_workbook(entry) if s["rows"]]
        if not sheets:
            raise ValueError("Empty workbook")
        payload = {"updated":NOW,"sheets":sheets}
        path.write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
        entry["status"] = "ready"
    except Exception as exc:
        print("UNAVAILABLE",entry["title"],type(exc).__name__,str(exc)[:110],flush=True)
        if path.exists():
            payload=json.loads(path.read_text(encoding="utf-8"))
            entry["status"] = "cached"
        else:
            entry.update(status="unavailable",sheets=[],rows=0)
            return entry
    entry["updated"]=payload["updated"]
    entry["sheets"]=[{"name":s["name"],"rows":len(s["rows"]),"columns":s["columns"]} for s in payload["sheets"]]
    entry["rows"]=sum(s["rows"] for s in entry["sheets"])
    print(entry["status"],entry["title"],len(entry["sheets"]),entry["rows"],flush=True)
    return entry


def main():
    SHEETS.mkdir(exist_ok=True,parents=True)
    if "--discover" in __import__("sys").argv:
        discover()
    pages=json.loads((DATA/"discovery.json").read_text(encoding="utf-8"))
    sources=make_sources(pages)
    if "--retry-unavailable" in __import__("sys").argv and (DATA/"catalog.json").exists():
        previous={s["id"]:s for s in json.loads((DATA/"catalog.json").read_text(encoding="utf-8"))["sources"]}
        retry=[s for s in sources if previous.get(s["id"],{}).get("status") != "ready"]
        with ThreadPoolExecutor(max_workers=3) as pool:
            retried={s["id"]:s for s in pool.map(import_source,retry)}
        sources=[retried.get(s["id"],previous.get(s["id"],s)) for s in sources]
    else:
        with ThreadPoolExecutor(max_workers=5) as pool:
            sources=list(pool.map(import_source,sources))
    unique_pages=list({p["url"]:{"url":p["url"],"title":p["title"],"kind":p["kind"]} for p in pages}.values())
    payload={"updated":NOW,"sources":sources,"pages":unique_pages}
    (DATA/"catalog.json").write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("SOURCES",len(sources),"READY",sum(s["status"]=="ready" for s in sources),"TABS",sum(len(s["sheets"]) for s in sources),flush=True)


if __name__=="__main__":
    main()

