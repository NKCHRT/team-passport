import { LEAGUES, GROUP_INDEX } from "./sources.js?v=2026-12-07d";
import { parseStandings } from "./parser.js?v=2026-12-07d";

const state = {
  groupId: "",
  cache: new Map(),
  subtab: new Map(),
  loading: false,
  error: "",
  stale: false,
};

const el = {
  nav: document.getElementById("nav"),
  groupSelect: document.getElementById("groupSelect"),
  eyebrow: document.getElementById("eyebrow"),
  groupCode: document.getElementById("groupCode"),
  title: document.getElementById("title"),
  lead: document.getElementById("lead"),
  updated: document.getElementById("updated"),
  source: document.getElementById("source"),
  subtabs: document.getElementById("subtabs"),
  status: document.getElementById("status"),
  tables: document.getElementById("tables"),
  refresh: document.getElementById("refresh"),
  tooltip: document.getElementById("tooltip"),
};

const cellMatches = new WeakMap();
let tooltipCell = null;

function groupFromHash() {
  const id = decodeURIComponent(location.hash.replace(/^#/, ""));
  return GROUP_INDEX.has(id) ? id : "men-1";
}

function escape(value) {
  return String(value ?? "");
}

function number(value, digits = 0) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function setStatus(message, kind = "") {
  el.status.textContent = "";
  el.status.className = "status" + (kind ? ` is-${kind}` : "");
  if (!message) return;
  if (kind === "error") {
    const text = document.createElement("span");
    text.textContent = message;
    el.status.appendChild(text);
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "status__retry";
    retry.textContent = "Повторить";
    retry.addEventListener("click", () => loadGroup(true));
    el.status.appendChild(retry);
  } else {
    el.status.textContent = message;
  }
}

function buildNav() {
  el.nav.replaceChildren();
  el.groupSelect.replaceChildren();

  for (const league of LEAGUES) {
    const section = document.createElement("section");
    section.className = "nav__league";

    const label = document.createElement("p");
    label.className = "nav__label";
    label.textContent = league.label;
    section.appendChild(label);

    const optgroup = document.createElement("optgroup");
    optgroup.label = league.label;

    for (const group of league.groups) {
      const link = document.createElement("a");
      link.className = "nav__link";
      link.href = `#${group.id}`;
      link.dataset.groupId = group.id;
      link.innerHTML = `<span>${escape(group.label)}</span><span class="nav__count" data-count="${group.id}"></span>`;
      link.addEventListener("click", (event) => {
        event.preventDefault();
        selectGroup(group.id);
      });
      section.appendChild(link);

      const option = document.createElement("option");
      option.value = group.id;
      option.textContent = `${league.label} · ${group.label}`;
      optgroup.appendChild(option);
    }
    el.nav.appendChild(section);
    el.groupSelect.appendChild(optgroup);
  }

  el.groupSelect.addEventListener("change", () => selectGroup(el.groupSelect.value));
}

function markActive(groupId) {
  for (const link of el.nav.querySelectorAll(".nav__link")) {
    link.classList.toggle("is-active", link.dataset.groupId === groupId);
  }
  el.groupSelect.value = groupId;
}

function selectGroup(groupId, push = true) {
  if (!GROUP_INDEX.has(groupId)) return;
  state.groupId = groupId;
  state.error = "";
  state.stale = false;
  markActive(groupId);
  if (push && location.hash !== `#${groupId}`) {
    history.replaceState(null, "", `#${groupId}`);
  }
  loadGroup(false);
}

function updateCounts(groupId, blocks) {
  const node = el.nav.querySelector(`[data-count="${groupId}"]`);
  if (!node) return;
  node.textContent = blocks.length > 1 ? `${blocks.length} подгр.` : `${blocks[0]?.teams.length ?? ""}`;
}

function renderSubtabs(group, blocks) {
  el.subtabs.replaceChildren();
  if (blocks.length <= 1) {
    el.subtabs.hidden = true;
    return;
  }
  el.subtabs.hidden = false;
  let active = state.subtab.get(group.id) || "all";
  if (active !== "all" && !blocks[Number(active)]) active = "all";
  state.subtab.set(group.id, active);

  const values = [{ key: "all", label: "Все" }, ...blocks.map((block, index) => ({ key: String(index), label: block.label }))];
  for (const item of values) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "subtab" + (item.key === active ? " is-active" : "");
    button.textContent = item.label;
    button.addEventListener("click", () => {
      state.subtab.set(group.id, item.key);
      render(group);
    });
    el.subtabs.appendChild(button);
  }
}

function renderTable(block, group, showHead) {
  const section = document.createElement("section");
  section.className = "table-block";

  if (showHead) {
    const head = document.createElement("div");
    head.className = "table-block__head";
    const title = document.createElement("h2");
    title.textContent = block.label;
    const count = document.createElement("span");
    count.textContent = `${block.teams.length} команд`;
    head.appendChild(title);
    head.appendChild(count);
    section.appendChild(head);
  }

  const wrap = document.createElement("div");
  wrap.className = "table-wrap";
  const table = document.createElement("table");
  const caption = document.createElement("caption");
  caption.textContent = `${group.title}. ${block.label}`;
  table.appendChild(caption);

  const thead = document.createElement("thead");
  thead.innerHTML = `<tr>
    <th class="num" scope="col">#</th>
    <th class="team" scope="col">Команда</th>
    <th class="num col-games" scope="col">И</th>
    <th class="num col-wins" scope="col">В</th>
    <th class="num col-losses" scope="col">П</th>
    <th class="num col-sets" scope="col">С/П</th>
    <th class="num col-points" scope="col">Очки</th>
    <th class="num col-coef" scope="col">Коэф.</th>
  </tr>`;
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  for (const team of block.teams) {
    const tr = document.createElement("tr");
    if (team.place <= 3) tr.className = "is-top";
    if (team.place === 1) tr.classList.add("is-leader");
    const rank = document.createElement("span");
    rank.className = "rank";
    rank.textContent = String(team.place);
    const cells = [
      ["place", rank],
      ["team", team.team],
      ["num col-games", number(team.games)],
      ["num col-wins", number(team.wins)],
      ["num col-losses", number(team.losses)],
      ["num col-sets", team.setsWon === null || team.setsLost === null ? "—" : `${number(team.setsWon)}:${number(team.setsLost)}`],
      ["num points col-points", number(team.points)],
      ["num coef col-coef", team.coef || "—"],
    ];
    for (const [className, value] of cells) {
      const td = document.createElement("td");
      td.className = className;
      if (value instanceof Node) td.appendChild(value);
      else td.textContent = value;
      if (className.includes("col-wins") || className.includes("col-losses")) {
        const type = className.includes("col-wins") ? "wins" : "losses";
        const count = type === "wins" ? team.wins : team.losses;
        if (team.matches?.length) {
          td.classList.add("has-tooltip");
          td.tabIndex = 0;
          cellMatches.set(td, { team, type });
          td.setAttribute(
            "aria-label",
            `${type === "wins" ? "Победы" : "Поражения"}: ${count ?? "нет данных"}. Нажмите, чтобы увидеть счёт по соперникам.`
          );
        }
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  wrap.appendChild(table);
  section.appendChild(wrap);
  return section;
}

function render(group) {
  hideTooltip();
  const cached = state.cache.get(group.id);
  const blocks = cached?.blocks || [];

  el.eyebrow.textContent = `${group.leagueLabel} · ${group.label}`;
  const groupNumber = group.label.match(/\d+/);
  el.groupCode.hidden = !groupNumber;
  el.groupCode.textContent = groupNumber ? groupNumber[0].padStart(2, "0") : "";
  el.title.textContent = group.title;
  el.lead.textContent = blocks.length > 1
    ? `Текущее положение команд. Подгрупп: ${blocks.length}.`
    : "Текущее положение команд в группе.";
  el.source.href = group.page;
  el.source.textContent = "Таблица на сайте ПГФВ";

  if (cached) {
    const time = cached.fetchedAt.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    el.updated.textContent = `Загружено в ${time}`;
    updateCounts(group.id, blocks);
  } else {
    el.updated.textContent = state.loading ? "Загрузка…" : "Нет данных";
  }

  if (!cached) {
    renderSubtabs(group, []);
    el.tables.replaceChildren();
    if (state.loading) {
      const skeleton = document.createElement("div");
      skeleton.className = "skeleton";
      skeleton.innerHTML = Array.from({ length: 8 }, () => '<div class="skeleton__row"></div>').join("");
      el.tables.appendChild(skeleton);
    }
    return;
  }

  renderSubtabs(group, blocks);
  const selected = state.subtab.get(group.id) || "all";
  const visible = selected === "all" ? blocks : [blocks[Number(selected)]].filter(Boolean);
  el.tables.replaceChildren();
  const showHead = blocks.length > 1;
  for (const block of visible) {
    el.tables.appendChild(renderTable(block, group, showHead));
  }
}

async function loadGroup(force = false) {
  const group = GROUP_INDEX.get(state.groupId);
  if (!group || state.loading) return;
  const cached = state.cache.get(group.id);
  if (cached && !force) {
    state.error = "";
    state.stale = false;
    setStatus("");
    render(group);
    return;
  }

  state.loading = true;
  state.error = "";
  state.stale = false;
  el.refresh.disabled = true;
  setStatus(cached ? "Обновляем таблицу…" : "Загружаем таблицу…");
  render(group);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const response = await fetch(group.url, { cache: "no-store", signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    const blocks = parseStandings(text, "Основная таблица");
    if (!blocks.length) throw new Error("в таблице нет строк");
    state.cache.set(group.id, { blocks, fetchedAt: new Date() });
    setStatus("");
  } catch (error) {
    console.error(error);
    state.error = error.name === "AbortError" ? "Таблица не ответила за 20 секунд." : "Не удалось загрузить таблицу.";
    if (cached) {
      state.stale = true;
      setStatus(`${state.error} Показаны данные, загруженные ранее.`, "error");
    } else {
      setStatus(`${state.error} Откройте источник или попробуйте ещё раз.`, "error");
    }
  } finally {
    state.loading = false;
    el.refresh.disabled = false;
    render(group);
    if (state.stale) {
      setStatus(`${state.error} Показаны данные, загруженные ранее.`, "error");
    }
  }
}

function hideTooltip() {
  tooltipCell = null;
  el.tooltip.hidden = true;
  el.tooltip.removeAttribute("data-kind");
  el.tooltip.removeAttribute("data-placement");
}

function placeTooltip(cell) {
  const rect = cell.getBoundingClientRect();
  const width = el.tooltip.offsetWidth;
  const height = el.tooltip.offsetHeight;
  let top = rect.top - height - 9;
  let placement = "top";
  if (top < 8) {
    top = rect.bottom + 9;
    placement = "bottom";
  }
  let left = rect.left + rect.width / 2 - width / 2;
  left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
  el.tooltip.style.left = `${left}px`;
  el.tooltip.style.top = `${top}px`;
  el.tooltip.dataset.placement = placement;
  const arrow = Math.max(14, Math.min(width - 14, rect.left + rect.width / 2 - left));
  el.tooltip.style.setProperty("--arrow-left", `${arrow}px`);
  el.tooltip.style.visibility = "visible";
}

function showTooltip(cell) {
  const data = cellMatches.get(cell);
  if (!data) return;
  const matches = data.team.matches.filter((match) => (data.type === "wins" ? match.won : !match.won));
  const title = document.createElement("p");
  title.className = "tooltip__title";
  title.textContent = `${data.type === "wins" ? "Победы" : "Поражения"} · ${matches.length}`;
  el.tooltip.replaceChildren(title);

  if (matches.length) {
    for (const match of matches) {
      const row = document.createElement("div");
      row.className = "tooltip__row";
      const opponent = document.createElement("span");
      opponent.className = "tooltip__opponent";
      opponent.textContent = match.opponent;
      const score = document.createElement("span");
      score.className = "tooltip__score";
      score.textContent = match.score;
      row.appendChild(opponent);
      row.appendChild(score);
      el.tooltip.appendChild(row);
    }
  } else {
    const empty = document.createElement("p");
    empty.className = "tooltip__empty";
    empty.textContent = "Нет данных по отдельным играм";
    el.tooltip.appendChild(empty);
  }

  tooltipCell = cell;
  el.tooltip.dataset.kind = data.type;
  el.tooltip.hidden = false;
  el.tooltip.style.visibility = "hidden";
  placeTooltip(cell);
}

el.tables.addEventListener("mouseover", (event) => {
  const cell = event.target.closest("td.has-tooltip");
  if (cell && cell !== tooltipCell) showTooltip(cell);
});
el.tables.addEventListener("mouseout", (event) => {
  const cell = event.target.closest("td.has-tooltip");
  if (!cell) return;
  if (event.relatedTarget && cell.contains(event.relatedTarget)) return;
  hideTooltip();
});
el.tables.addEventListener("focusin", (event) => {
  const cell = event.target.closest("td.has-tooltip");
  if (cell) showTooltip(cell);
});
el.tables.addEventListener("focusout", (event) => {
  const cell = event.target.closest("td.has-tooltip");
  if (cell && !cell.contains(event.relatedTarget)) hideTooltip();
});
el.tables.addEventListener("click", (event) => {
  const cell = event.target.closest("td.has-tooltip");
  if (!cell) return;
  event.stopPropagation();
  if (tooltipCell === cell) hideTooltip();
  else showTooltip(cell);
});
el.tables.addEventListener("keydown", (event) => {
  const cell = event.target.closest("td.has-tooltip");
  if (!cell) return;
  if (event.key === "Escape") hideTooltip();
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    showTooltip(cell);
  }
});
document.addEventListener("click", (event) => {
  if (tooltipCell && !event.target.closest("td.has-tooltip") && !el.tooltip.contains(event.target)) hideTooltip();
});
window.addEventListener("scroll", hideTooltip, true);
window.addEventListener("resize", hideTooltip);

el.refresh.addEventListener("click", () => loadGroup(true));

window.addEventListener("hashchange", () => {
  const id = groupFromHash();
  if (id !== state.groupId) selectGroup(id, false);
});

window.addEventListener("visibilitychange", () => {
  if (!document.hidden) loadGroup(false);
});

setInterval(() => {
  if (!document.hidden) loadGroup(true);
}, 5 * 60 * 1000);

buildNav();
state.groupId = groupFromHash();
markActive(state.groupId);
selectGroup(state.groupId, false);
