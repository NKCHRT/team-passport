const SOURCE_URL = "https://docs.google.com/spreadsheets/d/1orN8FV5yeM9RJjFHagte6QUqMecLXUZaWQJYR0Nutzk/gviz/tq?tqx=out:json&gid=2096677492";

const state = {
  entries: [],
  group: "",
  day: "",
  query: "",
  loading: false,
  loadedAt: null,
};

const el = {
  weekCode: document.getElementById("weekCode"),
  weekLabel: document.getElementById("weekLabel"),
  updated: document.getElementById("updated"),
  source: document.getElementById("source"),
  search: document.getElementById("search"),
  group: document.getElementById("group"),
  dayFilter: document.getElementById("dayFilter"),
  status: document.getElementById("status"),
  days: document.getElementById("days"),
};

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

function loadSchedule() {
  if (state.loading) return;
  state.loading = true;
  el.status.className = "status";
  el.status.textContent = state.entries.length ? "Обновляем расписание…" : "Загружаем расписание…";
  render();

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("timeout"));
    }, 20000);
    let settled = false;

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

    script.src = `${SOURCE_URL}&_=${Date.now()}`;
    script.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("network"));
    };
    document.head.appendChild(script);
  })
    .then((table) => {
      state.entries = toEntries(table);
      state.loadedAt = new Date();
      el.status.textContent = "";
    })
    .catch((error) => {
      console.error(error);
      el.status.className = "status is-error";
      el.status.textContent = "Не удалось загрузить расписание. Откройте источник или попробуйте ещё раз.";
    })
    .finally(() => {
      state.loading = false;
      render();
    });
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
  groupOptions();
  if (!state.entries.length) {
    el.days.replaceChildren();
    el.weekCode.textContent = "—";
    el.weekLabel.textContent = state.loading ? "Загрузка расписания…" : "Расписание не загрузилось";
    if (state.loading) {
      const skeleton = document.createElement("div");
      skeleton.className = "skeleton";
      skeleton.innerHTML = Array.from({ length: 7 }, () => '<div class="skeleton__row"></div>').join("");
      el.days.appendChild(skeleton);
    }
    return;
  }

  const all = state.entries;
  const first = all[0].date;
  const last = all[all.length - 1].date;
  el.weekCode.textContent = `${first.getDate()}–${last.getDate()}`;
  const sameMonth = first.getMonth() === last.getMonth();
  const monthName = longDate(last).replace(/^\d+\s+/, "");
  el.weekLabel.textContent = sameMonth
    ? `${first.getDate()}–${last.getDate()} ${monthName} ${last.getFullYear()}`
    : `${longDate(first)} — ${longDate(last)} ${last.getFullYear()}`;
  el.updated.textContent = state.loadedAt
    ? `Загружено в ${state.loadedAt.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`
    : "Загрузка…";

  dayOptions();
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

loadSchedule();
setInterval(() => {
  if (!document.hidden) loadSchedule();
}, 5 * 60 * 1000);
