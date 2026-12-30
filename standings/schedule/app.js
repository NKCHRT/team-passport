const SOURCE_BASE = "https://docs.google.com/spreadsheets/d/1orN8FV5yeM9RJjFHagte6QUqMecLXUZaWQJYR0Nutzk/gviz/tq?tqx=out:json";

let WEEKS = [
  { name: "23-29.11", code: "23–29", label: "23–29 ноября 2026", start: "2026-11-23", end: "2026-11-29" },
  { name: "30.11-06.12", code: "30–06", label: "30 ноября — 6 декабря 2026", start: "2026-11-30", end: "2026-12-06" },
  { name: "07-13.12", code: "07–13", label: "7–13 декабря 2026", start: "2026-12-07", end: "2026-12-13" },
  { name: "14-20.12", code: "14–20", label: "14–20 декабря 2026", start: "2026-12-14", end: "2026-12-20" },
  { name: "21-27.12", code: "21–27", label: "21–27 декабря 2026", start: "2026-12-21", end: "2026-12-27" },
  { name: "28.12-03.01", code: "28–03", label: "28 декабря 2026 — 3 января 2027", start: "2026-12-28", end: "2027-01-03" },
  { name: "04-10.01", code: "04–10", label: "4–10 января 2027", start: "2027-01-04", end: "2027-01-10" },
];

const state = {
  weekName: "",
  entries: [],
  cache: new Map(),
  group: "",
  day: "",
  query: "",
  loading: false,
  loadedAt: null,
};

const el = {
  weekCode: document.getElementById("weekCode"),
  weekLabel: document.getElementById("weekLabel"),
  weekSwitch: document.getElementById("weekSwitch"),
  updated: document.getElementById("updated"),
  source: document.getElementById("source"),
  search: document.getElementById("search"),
  group: document.getElementById("group"),
  dayFilter: document.getElementById("dayFilter"),
  status: document.getElementById("status"),
  days: document.getElementById("days"),
};

function weekConfig(name) {
  return WEEKS.find((week) => week.name === name) || WEEKS[0];
}

function weekFromHash() {
  const match = decodeURIComponent(location.hash).match(/^#week=(.+)$/);
  return WEEKS.some((week) => week.name === match?.[1]) ? match[1] : "";
}

function currentWeekName() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const current = WEEKS.find((week) => {
    const start = new Date(`${week.start}T00:00:00`);
    const end = new Date(`${week.end}T00:00:00`);
    return now >= start && now <= end;
  });
  if (current) return current.name;
  const past = [...WEEKS].reverse().find((week) => new Date(`${week.end}T00:00:00`) < now);
  return past?.name || WEEKS[0].name;
}

function cell(row, index) {
  const value = row?.c?.[index];
  if (!value) return "";
  return String(value.f ?? value.v ?? "").trim();
}

function parseGvizDate(value) {
  if (!value) return null;
  const source = String(value.v ?? value);
  const match = source.match(/^Date\((\d+),(\d+),(\d+)/);
  if (match) return new Date(Number(match[1]), Number(match[2]), Number(match[3]));
  const full = String(value.f || value.v || "").match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (full) return new Date(Number(full[3]),Number(full[2])-1,Number(full[1]));
  const short = String(value.f || "").match(/^(\d{1,2})\.(\d{1,2})$/);
  if (short) return new Date(2026, Number(short[2]) - 1, Number(short[1]));
  return null;
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function longDate(date) {
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" }).format(date);
}

function weekday(date) {
  return new Intl.DateTimeFormat("ru-RU", { weekday: "long" }).format(date);
}

function shortDay(date) {
  return new Intl.DateTimeFormat("ru-RU", { weekday: "short" }).format(date);
}

function parseScore(value) {
  const match = String(value || "").match(/^(\d+)\s*:\s*(\d+)$/);
  if (!match) return null;
  return { home: Number(match[1]), away: Number(match[2]) };
}

function normalizeGroup(value) {
  const source = String(value || "").replace(/\s+/g, " ").trim();
  if (/^Дев\.?\s*16$/i.test(source)) return "Дев. 16";
  return source || "—";
}

const GROUP_ORDER = ["1М", "2М", "3М", "4М", "1Ж", "2Ж", "3Ж", "Дев. 16"];

function groupRank(value) {
  const index = GROUP_ORDER.indexOf(value);
  return index === -1 ? 99 : index;
}

function toEntries(table) {
  const rows = table.rows || [];
  const entries = [];
  let currentDate = null;
  let currentDay = "";

  for (const row of rows) {
    const day = cell(row, 0);
    if (day) currentDay = day;
    const date = parseGvizDate(row.c?.[1]);
    if (date) currentDate = date;

    const team1 = cell(row, 6);
    const team2 = cell(row, 7);
    if (!team1 || !team2 || !currentDate) continue;

    const sets = [];
    for (let i = 12; i <= 16; i += 1) {
      const value = cell(row, i);
      if (value) sets.push(value);
    }

    entries.push({
      date: new Date(currentDate),
      day: currentDay || weekday(currentDate),
      group: normalizeGroup(cell(row, 2)),
      time: cell(row, 3),
      place: cell(row, 4),
      game: cell(row, 5),
      team1,
      team2,
      judge1: cell(row, 8),
      judge2: cell(row, 9),
      secretary: cell(row, 10),
      result: cell(row, 11),
      sets,
      ratio: cell(row, 17),
      note: cell(row, 18),
    });
  }

  entries.sort((a, b) => a.date - b.date || a.time.localeCompare(b.time, "ru"));
  return entries;
}

function sourceUrl(name) {
  return `${SOURCE_BASE}&sheet=${encodeURIComponent(name)}&_=${Date.now()}`;
}

function requestTable(name) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    let settled = false;
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("timeout"));
    }, 20000);

    function cleanup() {
      clearTimeout(timer);
      script.remove();
    }

    window.google = window.google || {};
    window.google.visualization = window.google.visualization || {};
    window.google.visualization.Query = window.google.visualization.Query || {};
    window.google.visualization.Query.setResponse = (payload) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (payload?.status !== "ok" || !payload.table) {
        reject(new Error(payload?.errors?.[0]?.message || "Нет данных"));
        return;
      }
      resolve(payload.table);
    };

    script.src = sourceUrl(name);
    script.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("network"));
    };
    document.head.appendChild(script);
  });
}

function loadWeek(name, force = false) {
  if (state.loading) return;
  const week = weekConfig(name);
  const cached = state.cache.get(name);
  if (cached && !force) {
    state.weekName = name;
    state.entries = cached.entries;
    state.loadedAt = cached.loadedAt;
    state.day = "";
    el.status.textContent = "";
    el.status.className = "status";
    render();
    return;
  }

  state.weekName = name;
  state.entries = cached?.entries || [];
  state.loadedAt = cached?.loadedAt || null;
  state.loading = true;
  state.day = "";
  if (!cached) el.status.textContent = "Загружаем расписание…";
  else el.status.textContent = "Обновляем расписание…";
  el.status.className = "status";
  render();

  requestTable(name)
    .then((table) => {
      const entries = toEntries(table);
      state.cache.set(name, { entries, loadedAt: new Date() });
      if (state.weekName === name) {
        state.entries = entries;
        state.loadedAt = new Date();
      }
      el.status.textContent = "";
    })
    .catch((error) => {
      console.error(error);
      el.status.className = "status is-error";
      el.status.textContent = `Не удалось загрузить неделю ${week.label}. Откройте источник или попробуйте ещё раз.`;
    })
    .finally(() => {
      state.loading = false;
      render();
    });
}

function renderWeekSwitch() {
  el.weekSwitch.replaceChildren();
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  for (const week of WEEKS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "week-button" + (week.name === state.weekName ? " is-active" : "");
    if (now >= new Date(`${week.start}T00:00:00`) && now <= new Date(`${week.end}T00:00:00`)) {
      button.classList.add("is-current");
    }
    button.textContent = week.code;
    button.title = week.label;
    button.setAttribute("aria-pressed", week.name === state.weekName ? "true" : "false");
    button.addEventListener("click", () => selectWeek(week.name));
    el.weekSwitch.appendChild(button);
  }
}

function selectWeek(name) {
  if (state.weekName === name && state.entries.length) return;
  history.replaceState(null, "", `#week=${encodeURIComponent(name)}`);
  loadWeek(name);
}

function groupOptions() {
  const groups = [...new Set(state.entries.map((entry) => entry.group))]
    .sort((a, b) => groupRank(a) - groupRank(b) || a.localeCompare(b, "ru"));
  el.group.replaceChildren();
  const all = document.createElement("option");
  all.value = "";
  all.textContent = "Все группы";
  el.group.appendChild(all);
  for (const group of groups) {
    const option = document.createElement("option");
    option.value = group;
    option.textContent = group;
    el.group.appendChild(option);
  }
  el.group.value = groups.includes(state.group) ? state.group : "";
  state.group = el.group.value;
}

function dayOptions() {
  const days = [...new Set(state.entries.map((entry) => dateKey(entry.date)))];
  el.dayFilter.replaceChildren();
  const all = document.createElement("button");
  all.type = "button";
  all.className = "day-button" + (state.day === "" ? " is-active" : "");
  all.textContent = "Все дни";
  all.addEventListener("click", () => {
    state.day = "";
    dayOptions();
    render();
  });
  el.dayFilter.appendChild(all);

  for (const key of days) {
    const date = state.entries.find((entry) => dateKey(entry.date) === key).date;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "day-button" + (state.day === key ? " is-active" : "");
    button.textContent = `${shortDay(date)} ${date.getDate()}`;
    button.addEventListener("click", () => {
      state.day = key;
      dayOptions();
      render();
    });
    el.dayFilter.appendChild(button);
  }
}

function filtered() {
  const query = state.query.trim().toLowerCase();
  return state.entries.filter((entry) => {
    if (state.group && entry.group !== state.group) return false;
    if (state.day && dateKey(entry.date) !== state.day) return false;
    if (query) {
      const haystack = `${entry.team1} ${entry.team2} ${entry.place} ${entry.group}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

function detailsCell(label, value) {
  const wrapper = document.createElement("div");
  const key = document.createElement("b");
  key.textContent = label;
  const text = document.createElement("span");
  text.textContent = value || "—";
  wrapper.appendChild(key);
  wrapper.appendChild(text);
  return wrapper;
}

function renderMatch(entry) {
  const item = document.createElement("details");
  item.className = "match";
  const summary = document.createElement("summary");

  const score = parseScore(entry.result);
  const time = document.createElement("span");
  time.className = "match__time";
  time.textContent = entry.time || "—";

  const group = document.createElement("span");
  group.className = "match__group";
  group.textContent = entry.group;

  const teams = document.createElement("span");
  teams.className = "match__teams";
  const home = document.createElement("span");
  home.textContent = entry.team1;
  const away = document.createElement("span");
  away.textContent = entry.team2;
  if (score && score.home > score.away) home.classList.add("is-winner");
  if (score && score.away > score.home) away.classList.add("is-winner");
  teams.appendChild(home);
  teams.appendChild(away);

  const place = document.createElement("span");
  place.className = "match__place";
  place.textContent = entry.place || "—";

  const result = document.createElement("span");
  result.className = "match__score" + (score ? "" : " is-empty");
  result.textContent = entry.result || "—";

  const chevron = document.createElement("span");
  chevron.className = "match__chevron";
  chevron.setAttribute("aria-hidden", "true");

  summary.appendChild(time);
  summary.appendChild(group);
  summary.appendChild(teams);
  summary.appendChild(place);
  summary.appendChild(result);
  summary.appendChild(chevron);
  item.appendChild(summary);

  const body = document.createElement("div");
  body.className = "match__details";
  body.appendChild(detailsCell("1-й судья", entry.judge1));
  body.appendChild(detailsCell("2-й судья", entry.judge2));
  body.appendChild(detailsCell("Секретарь", entry.secretary));
  body.appendChild(detailsCell("Партии", entry.sets.join(" · ")));
  body.appendChild(detailsCell("Соотношение мячей", entry.ratio));
  if (entry.game) body.appendChild(detailsCell("№ игры", entry.game));
  if (entry.note) {
    const note = document.createElement("div");
    note.className = "match__note";
    note.textContent = entry.note;
    body.appendChild(note);
  }
  item.appendChild(body);
  return item;
}

function render() {
  const week = weekConfig(state.weekName);
  renderWeekSwitch();
  el.weekCode.textContent = week.code;
  el.weekLabel.textContent = week.label;
  groupOptions();
  dayOptions();

  if (!state.entries.length) {
    el.days.replaceChildren();
    if (state.loading) {
      const skeleton = document.createElement("div");
      skeleton.className = "skeleton";
      skeleton.innerHTML = Array.from({ length: 7 }, () => '<div class="skeleton__row"></div>').join("");
      el.days.appendChild(skeleton);
    } else if (!el.status.classList.contains("is-error")) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "На эту неделю матчей пока нет.";
      el.days.appendChild(empty);
    }
    el.updated.textContent = state.loadedAt
      ? `Загружено в ${state.loadedAt.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`
      : "Нет данных";
    return;
  }

  el.updated.textContent = state.loadedAt
    ? `Загружено в ${state.loadedAt.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`
    : "Загрузка…";

  const rows = filtered();
  el.days.replaceChildren();
  if (!rows.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "По этому фильтру матчей нет.";
    el.days.appendChild(empty);
    return;
  }

  let current = "";
  let section = null;
  for (const entry of rows) {
    const key = dateKey(entry.date);
    if (key !== current) {
      current = key;
      section = document.createElement("section");
      section.className = "day";
      const head = document.createElement("div");
      head.className = "day__head";
      const num = document.createElement("span");
      num.className = "day__num";
      num.textContent = String(entry.date.getDate()).padStart(2, "0");
      const name = document.createElement("span");
      name.className = "day__name";
      name.textContent = entry.day || weekday(entry.date);
      const date = document.createElement("span");
      date.className = "day__date";
      date.textContent = longDate(entry.date);
      const count = document.createElement("span");
      count.className = "day__count";
      count.textContent = `${rows.filter((row) => dateKey(row.date) === key).length} матчей`;
      head.appendChild(num);
      head.appendChild(name);
      head.appendChild(date);
      head.appendChild(count);
      section.appendChild(head);
      el.days.appendChild(section);
    }
    section.appendChild(renderMatch(entry));
  }
}

let searchTimer = null;
el.search.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = el.search.value;
    render();
  }, 120);
});
el.group.addEventListener("change", () => {
  state.group = el.group.value;
  render();
});

async function fetchPublishedWeeks() {
  const local = "../../federation/data/sheets/1747d661591fb859.json";
  const raw = "https://raw.githubusercontent.com/NKCHRT/team-passport/main/federation/data/sheets/1747d661591fb859.json";
  for (const path of location.hostname === "nkchrt.github.io" ? [raw, local] : [local]) {
    try {
      const response = await fetch(path + "?t=" + Date.now(), {cache:"no-store"});
      if (!response.ok) continue;
      const data = await response.json();
      const weeks = data.sheets.map(sheet => {
        const dates = sheet.rows.map(row => parseGvizDate({f:row[1]})).filter(Boolean).sort((a,b)=>a-b);
        if (!dates.length) return null;
        const start = dates[0], end = dates[dates.length-1];
        return {name:sheet.name,code:sheet.name.split(".").join("").replace("-","–"),label:longDate(start)+" — "+longDate(end)+" "+end.getFullYear(),start:dateKey(start),end:dateKey(end)};
      }).filter(Boolean);
      WEEKS = [...new Map([...WEEKS,...weeks].map(week=>[week.name,week])).values()].sort((a,b)=>a.start.localeCompare(b.start));
      return;
    } catch (error) { console.warn(error); }
  }
}
async function start() {
  await fetchPublishedWeeks();
  state.weekName = weekFromHash() || currentWeekName();
  history.replaceState(null, "", `#week=${encodeURIComponent(state.weekName)}`);
  loadWeek(state.weekName);
  setInterval(() => { if (!document.hidden) loadWeek(state.weekName, true); }, 5 * 60 * 1000);
}
start();
