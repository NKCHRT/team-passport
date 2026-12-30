const $ = id => document.getElementById(id);
const fmt = new Intl.NumberFormat("ru-RU");
const order = ["Турнирные таблицы", "Расписание и результаты", "Статистика", "Судейство", "Заявки и переходы", "Школьная лига", "Ветераны", "Универсиада", "Игроки"];
const state = { catalog: null, category: "", source: null, workbook: null, sheet: 0, page: 1, query: "", sort: null, dir: 1, request: 0 };

function node(tag, className = "", text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function external(text, url, className = "") {
  const a = node("a", className, text);
  a.href = url; a.target = "_blank"; a.rel = "noopener";
  return a;
}

function dateLabel(value) {
  const date = new Date(value);
  return !value || Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Yekaterinburg" });
}

async function json(path, fallback) {
  const urls = location.hostname === "nkchrt.github.io"
    ? ["https://raw.githubusercontent.com/NKCHRT/team-passport/main/" + path + "?t=" + Date.now(), fallback] : [fallback];
  for (const url of urls) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (response.ok) return await response.json();
    } catch (error) { console.warn("Data unavailable", error); }
  }
  throw new Error("Не удалось загрузить данные");
}

function count(category) {
  return state.catalog.sources.filter(s => !category || s.category === category).length;
}

function categories() {
  return [...new Set([...order, ...state.catalog.sources.map(s => s.category)])].filter(c => count(c));
}

function route() {
  const [name, mode, param] = location.hash.slice(1).split("/");
  const active = ["home", "data", "news", "about"].includes(name) ? name : "home";
  for (const view of document.querySelectorAll(".view")) view.hidden = view.id !== active;
  if (active !== "data" || !state.catalog) return;
  if (mode === "sheet" && param) {
    const source = state.catalog.sources.find(s => s.id === param);
    if (source) { openSource(source); return; }
  }
  state.request++;
  state.source = null;
  $("viewer").hidden = true; $("catalogList").hidden = false;
  state.category = mode === "category" && param ? decodeURIComponent(param) : "";
  renderCategories(); renderSources();
}

function renderCategories() {
  const box = $("categories"); box.replaceChildren();
  for (const label of ["", ...categories()]) {
    const button = node("button", label === state.category ? "is-active" : "");
    button.type = "button";
    button.append(node("span", "", label || "Все категории"), node("span", "", String(count(label))));
    button.setAttribute("aria-pressed", String(label === state.category));
    button.onclick = () => { location.hash = label ? "data/category/" + encodeURIComponent(label) : "data"; };
    box.append(button);
  }
}

function renderSources() {
  const query = $("sourceSearch").value.trim().toLocaleLowerCase("ru");
  const gender = $("genderFilter").value;
  const sources = state.catalog.sources.filter(s =>
    (!state.category || s.category === state.category) &&
    (!gender || s.references.some(r => r.gender === gender)) &&
    (!query || [s.title, s.category, s.type, s.gender, ...s.references.map(r => r.title)].join(" ").toLocaleLowerCase("ru").includes(query))
  );
  const box = $("sources"); box.replaceChildren();
  $("catalogCount").textContent = fmt.format(sources.length) + " из " + fmt.format(state.catalog.sources.length) + " источников";
  for (const source of sources) {
    const button = node("button", "source-card"); button.type = "button";
    const icon = node("span", "source-icon", source.type === "Excel" ? "XLS" : "ТБЛ");
    const info = node("span", "source-info");
    info.append(node("strong", "", source.title), node("small", "", [source.category, source.gender, source.type].filter(Boolean).join(" · ")));
    const end = node("span", "source-end");
    if (source.status === "unavailable") {
      end.append(node("b", "restricted", "Открыть источник"), node("span", "", "Нет открытой выгрузки"));
    } else {
      const n = source.sheets.length;
      end.append(node("b", "", n + (n === 1 ? " лист" : n < 5 ? " листа" : " листов")), node("span", "", fmt.format(source.rows) + " строк"));
    }
    button.append(icon, info, end);
    button.onclick = () => { location.hash = "data/sheet/" + source.id; };
    box.append(button);
  }
  if (!sources.length) box.append(node("p", "empty", "Поиск не нашёл таблиц. Измените запрос или категорию."));
}

function directoryItem(page) {
  const a = external("", page.url, "directory-item");
  a.append(node("strong", "", page.title), node("span", "", "Открыть на сайте ПГФВ ↗"));
  return a;
}

function renderDirectory() {
  const news = $("newsList"); news.replaceChildren();
  for (const page of state.catalog.pages.filter(p => p.kind === "news")) news.append(directoryItem(page));
  const groups = [
    ["Документы и регламенты", p => p.kind === "pages" && p.url.includes("/dokumentatsiya/")],
    ["Судейская коллегия", p => p.kind === "pages" && p.url.includes("/sudejskaya-kollegiya-pgfv/")],
    ["О федерации и секциях", p => p.kind === "pages" && (p.url.includes("/o-nas/") && !p.url.includes("sudejskaya-kollegiya") || p.url.includes("sportivnye-sektsii") || p.url.includes("registratsiya-komand"))],
    ["История соревнований", p => p.kind === "pages" && p.url.includes("/istoricheskaya-stranichka/")],
    ["Фотогалерея", p => p.kind === "photogallery"]
  ];
  const box = $("directory"); box.replaceChildren();
  for (const [title, filter] of groups) {
    const pages = state.catalog.pages.filter(filter);
    if (!pages.length) continue;
    const section = node("section"), grid = node("div", "directory-grid");
    pages.forEach(p => grid.append(directoryItem(p)));
    section.append(node("h2", "", title), grid); box.append(section);
  }
}

function renderHome() {
  const box = $("homeCategories"); box.replaceChildren();
  for (const category of categories()) {
    const a = node("a", "category-row"); a.href = "#data/category/" + encodeURIComponent(category);
    a.append(node("strong", "", category), node("span", "", fmt.format(count(category)) + " источников   ↗"));
    box.append(a);
  }
  $("homeBooks").textContent = fmt.format(state.catalog.sources.length);
  const news = $("homeNews"); news.replaceChildren();
  for (const page of state.catalog.pages.filter(p => p.kind === "news").slice(0, 5)) {
    const a = external("", page.url, "news-row");
    a.append(node("strong", "", page.title), node("span", "", "На сайте ПГФВ ↗")); news.append(a);
  }
  renderDirectory();
}

async function loadCatalog() {
  $("refreshCatalog").disabled = true;
  $("catalogUpdated").textContent = "Загружаем данные…";
  try {
    state.catalog = await json("federation/data/catalog.json", "data/catalog.json");
    $("catalogUpdated").textContent = "Сбор " + dateLabel(state.catalog.updated);
    renderHome(); renderCategories(); route();
  } catch (error) {
    $("catalogUpdated").textContent = "Каталог недоступен";
    $("sources").replaceChildren(node("p", "empty", "Не удалось загрузить каталог. Попробуйте обновить страницу."));
  } finally { $("refreshCatalog").disabled = false; }
}

function clearViewer() {
  for (const id of ["sheetTabs", "rowTable", "references"]) $(id).replaceChildren();
  $("sheetControls").hidden = true; $("pager").hidden = true; $("viewerStatus").className = "status";
  state.workbook = null; state.sheet = 0; state.page = 1; state.query = ""; state.sort = null; $("rowSearch").value = "";
}

async function openSource(source) {
  state.source = source;
  const request = ++state.request;
  $("catalogList").hidden = true; $("viewer").hidden = false; clearViewer();
  $("viewerTitle").textContent = source.title;
  $("viewerCategory").textContent = [source.category, source.gender].filter(Boolean).join(" · ");
  $("viewerMeta").textContent = source.type;
  $("viewerOriginal").href = source.source;
  for (const ref of source.references) $("references").append(external(ref.title + " ↗", ref.url));
  if (source.status === "unavailable") {
    $("viewerStatus").className = "status error";
    $("viewerStatus").textContent = "Источник не предоставляет открытую выгрузку. Откройте оригинал для просмотра или доступа.";
    return;
  }
  $("viewerStatus").textContent = "Загружаем листы…";
  try {
    const workbook = await json("federation/data/sheets/" + source.id + ".json", "data/sheets/" + source.id + ".json");
    if (request !== state.request) return;
    state.workbook = workbook;
    $("viewerMeta").textContent = source.type + " · данные на " + dateLabel(workbook.updated);
    $("viewerStatus").textContent = source.status === "cached" ? "Показана последняя сохранённая версия. Источник временно недоступен." : "";
    showSheet(0);
  } catch (error) {
    if (request !== state.request) return;
    $("viewerStatus").className = "status error";
    $("viewerStatus").textContent = "Не удалось загрузить сохранённую таблицу. Откройте оригинал.";
  }
}

function columnLabel(index) {
  let label = "", n = index + 1;
  while (n) { n--; label = String.fromCharCode(65 + n % 26) + label; n = Math.floor(n / 26); }
  return label;
}

function tableData() {
  const sheet = state.workbook.sheets[state.sheet], width = sheet.columns;
  const rows = sheet.rows.map((row, index) => ({ row, index }));
  const headerIndex = rows.slice(0, 6).findIndex(({ row }) => row.filter(v => /^(?:дата|группа|время|место|команды?|№|фамилия|фио|судья|соперник|результат|наименование|категория|название|номер|игры|очки)/i.test(v)).length >= 2);
  const header = Array.from({ length: width }, (_, i) => headerIndex >= 0 ? rows[headerIndex].row[i] || columnLabel(i) : columnLabel(i));
  const filtered = rows.filter(({ row, index }) => index !== headerIndex && (!state.query || row.join(" ").toLocaleLowerCase("ru").includes(state.query)));
  if (state.sort !== null) {
    const key = state.sort;
    filtered.sort((a, b) => (a.row[key] || "").localeCompare(b.row[key] || "", "ru", { numeric: true }) * state.dir || a.index - b.index);
  }
  return { header, filtered, width };
}

function showSheet(index) {
  state.sheet = index; state.page = 1; state.sort = null; state.query = ""; $("rowSearch").value = "";
  const tabs = $("sheetTabs"); tabs.replaceChildren();
  state.workbook.sheets.forEach((sheet, i) => {
    const button = node("button", "", sheet.name); button.type = "button"; button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(i === index)); button.onclick = () => showSheet(i); tabs.append(button);
  });
  $("sheetControls").hidden = false; $("pager").hidden = false; renderTable();
}

function renderTable() {
  const { header, filtered, width } = tableData(), size = Number($("pageSize").value);
  const pages = Math.max(1, Math.ceil(filtered.length / size)); state.page = Math.min(pages, state.page);
  const start = (state.page - 1) * size, rows = filtered.slice(start, start + size);
  const table = node("table", "data-table"), thead = node("thead"), head = node("tr");
  head.append(node("th", "", "№"));
  for (let i = 0; i < width; i++) {
    const th = node("th", "", header[i] + (state.sort === i ? state.dir === 1 ? " ↑" : " ↓" : "")); th.scope = "col"; th.tabIndex = 0;
    const sort = () => { if (state.sort === i) state.dir *= -1; else { state.sort = i; state.dir = 1; } state.page = 1; renderTable(); };
    th.onclick = sort; th.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sort(); } };
    th.setAttribute("aria-sort", state.sort === i ? state.dir === 1 ? "ascending" : "descending" : "none"); head.append(th);
  }
  thead.append(head); table.append(thead);
  const body = node("tbody");
  for (const { row, index } of rows) {
    const tr = node("tr"); tr.append(node("td", "", String(index + 1)));
    for (let i = 0; i < width; i++) tr.append(node("td", "", row[i] || ""));
    body.append(tr);
  }
  table.append(body); $("rowTable").replaceChildren(table);
  $("rowCount").textContent = filtered.length ? fmt.format(start + 1) + "–" + fmt.format(start + rows.length) + " из " + fmt.format(filtered.length) : "Нет строк";
  $("pageLabel").textContent = state.page + " / " + pages;
  $("previous").disabled = state.page <= 1; $("next").disabled = state.page >= pages; $("exportRows").disabled = !filtered.length;
}

function exportRows() {
  const { header, filtered, width } = tableData();
  const line = row => row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(";");
  const content = [line(header), ...filtered.map(({ row }) => line(Array.from({ length: width }, (_, i) => row[i] || "")))].join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8" }));
  const a = node("a"); a.href = url; a.download = "Таблица ПГФВ.csv"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$("sourceSearch").addEventListener("input", () => { if (state.source) { location.hash = "data"; return; } if (state.catalog) renderSources(); });
$("genderFilter").addEventListener("change", () => state.catalog && renderSources());
$("refreshCatalog").addEventListener("click", loadCatalog);
$("backToList").addEventListener("click", () => location.hash = state.category ? "data/category/" + encodeURIComponent(state.category) : "data");
$("rowSearch").addEventListener("input", () => { state.query = $("rowSearch").value.trim().toLocaleLowerCase("ru"); state.page = 1; renderTable(); });
$("pageSize").addEventListener("change", () => { state.page = 1; renderTable(); });
$("previous").addEventListener("click", () => { state.page--; renderTable(); });
$("next").addEventListener("click", () => { state.page++; renderTable(); });
$("exportRows").addEventListener("click", exportRows);
window.addEventListener("hashchange", route);
route(); loadCatalog();
json("players/players.json", "../players/players.json").then(data => {
  $("homeTeams").textContent = fmt.format(data.stats.teams);
  $("homePeople").textContent = fmt.format(data.stats.people);
}).catch(() => {});
