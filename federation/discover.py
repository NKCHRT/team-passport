import json
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen
from bs4 import BeautifulSoup
from pathlib import Path

BASE = "https://perm-volley.ru/"
ROOT = Path(__file__).resolve().parent

def fetch(url):
    with urlopen(Request(url, headers={"User-Agent":"Mozilla/5.0 Federation portal"}), timeout=35) as r:
        return r.read()

def clean(s):
    return " ".join(BeautifulSoup(s or "", "html.parser").get_text(" ", strip=True).split())

def wp(kind):
    url = BASE + "wp-json/wp/v2/" + kind + "?per_page=100&_fields=id,link,title,content,date,parent"
    return json.loads(fetch(url))

def is_sheet(url):
    p = urlsplit(url)
    return "docs.google.com/spreadsheets/" in url or p.path.lower().endswith((".xlsx",".xls",".xlsm",".csv",".ods"))

def inspect(item):
    url, title, kind, html = item
    try:
        doc = BeautifulSoup(fetch(url), "html.parser")
    except Exception as e:
        print("Failed", url, type(e).__name__)
        doc = BeautifulSoup(html, "html.parser")
    main = doc.select_one("main .content-area") or doc.select_one("main") or doc.select_one(".content-area") or doc
    links = []
    for a in doc.select("a[href], iframe[src], embed[src], object[data]"):
        target = urljoin(url, a.get("href") or a.get("src") or a.get("data"))
        if is_sheet(target):
            links.append({"url":target, "label":clean(str(a)) or a.get("title") or a.name})
    return {"url":url, "title":title, "kind":kind, "links":list({x["url"]:x for x in links}.values())}

def main():
    items = []
    for kind in ("pages","tournament_tables","news","photogallery"):
        for p in wp(kind):
            if p.get("content",{}).get("protected"):
                continue
            items.append((p["link"], clean(p["title"]["rendered"]),kind,p.get("content",{}).get("rendered","")))
    items += [(BASE,"Главная","home",""), (BASE+"turnirnaya-tablitsa/","Таблицы","tables",""),(BASE+"raspisanie-igr/","Расписание игр","schedule","")]
    with ThreadPoolExecutor(max_workers=5) as pool:
        out=list(pool.map(inspect,items))
    (ROOT/"data"/"discovery.json").write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding="utf-8")
    for p in out:
        if p["links"]:
            print(p["title"],p["url"],len(p["links"]))
            for l in p["links"]:
                print(" ",l["label"][:85],l["url"][:180])
    print("PAGES",len(out),"LINKS",sum(len(p["links"]) for p in out))

if __name__=="__main__":
    main()
