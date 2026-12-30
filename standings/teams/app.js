const GROUPS = [
  { id: "all", gender: "", group: 0, league: "Все команды", label: "Все", title: "Команды сезона", code: "" },
  { id: "men-1", gender: "men", group: 1, league: "Мужчины", label: "Группа 1", title: "Чемпионат города Перми", code: "01" },
  { id: "men-2", gender: "men", group: 2, league: "Мужчины", label: "Группа 2", title: "Первенство города Перми", code: "02" },
  { id: "men-3", gender: "men", group: 3, league: "Мужчины", label: "Группа 3", title: "Первенство города Перми", code: "03" },
  { id: "men-4", gender: "men", group: 4, league: "Мужчины", label: "Группа 4", title: "Первенство города Перми", code: "04" },
  { id: "women-1", gender: "women", group: 1, league: "Женщины", label: "Группа 1", title: "Чемпионат города Перми", code: "01" },
  { id: "women-2", gender: "women", group: 2, league: "Женщины", label: "Группа 2", title: "Первенство города Перми", code: "02" },
  { id: "women-3", gender: "women", group: 3, league: "Женщины", label: "Группа 3", title: "Первенство города Перми", code: "03" },
  { id: "women-4", gender: "women", group: 4, league: "Девушки", label: "Соревнование", title: "Девушки 16 лет и младше", code: "Д" },
];

const GROUP_INDEX = new Map(GROUPS.map((group) => [group.id, group]));
const STAFF_ROLE = /тренер|представител|директор|менеджер|врач|массаж|оператор|статистик|селекционер/i;

const state = {
  teams: [],
  groupId: "",
  query: "",
  ready: false,
};

const el = {
  groupView: document.getElementById("groupView"),
  teamScreen: document.getElementById("teamScreen"),
  nav: document.getElementById("nav"),
  groupSelect: document.getElementById("groupSelect"),
  allCount: document.getElementById("allCount"),
  groupCode: document.getElementById("groupCode"),
  eyebrow: document.getElementById("eyebrow"),
  title: document.getElementById("title"),
  lead: document.getElementById("lead"),
  summary: document.getElementById("summary"),
  search: document.getElementById("search"),
  resultCount: document.getElementById("resultCount"),
  status: document.getElementById("status"),
  teamGrid: document.getElementById("teamGrid"),
  backButton: document.getElementById("backButton"),
  printButton: document.getElementById("printButton"),
  teamScreenGroup: document.getElementById("teamScreenGroup"),
  teamScreenSource: document.getElementById("teamScreenSource"),
  teamRailLogo: document.getElementById("teamRailLogo"),
  teamRailName: document.getElementById("teamRailName"),
  teamRailMeta: document.getElementById("teamRailMeta"),
  teamScreenLogo: document.getElementById("teamScreenLogo"),
  teamScreenName: document.getElementById("teamScreenName"),
  teamScreenMeta: document.getElementById("teamScreenMeta"),
  teamScreenCount: document.getElementById("teamScreenCount"),
  teamScreenBreakdown: document.getElementById("teamScreenBreakdown"),
  teamScreenRosterCount: document.getElementById("teamScreenRosterCount"),
  teamScreenRoster: document.getElementById("teamScreenRoster"),
};

let lastGroupId = "all";

function plural(number, one, few, many) {
  const mod10 = number % 10;
  const mod100 = number % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

function groupFromHash() {
  const id = decodeURIComponent(location.hash.replace(/^#/, ""));
  return GROUP_INDEX.has(id) ? id : "all";
}

function logoPath(team) {
  return team.logo ? `../${team.logo}` : "../assets/fed-mark.png";
}

function peopleOf(team) {
  return (team.players || []).map((person) => {
    const source = (person.name || "").trim();
    const parsed = source.match(/^(.*?)\s*[—-]\s*(.+)$/);
    const name = parsed ? parsed[1].trim() : source;
    const role = parsed ? parsed[2].trim() : "";
    return {
      name,
      role,
      birth: person.birth || "",
      photo: person.photo || "",
      profile: person.profile || "",
      staff: STAFF_ROLE.test(role) || (!role && STAFF_ROLE.test(name)),
    };
  });
}

function teamsFor(group) {
  return state.teams
    .filter((team) => group.id === "all" || team.gender === group.gender && team.group === group.group)
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

function buildNav() {
  el.nav.replaceChildren();
  el.groupSelect.replaceChildren();
  const sections = [
    { label: "Каталог", groups: [GROUPS[0]] },
    { label: "Мужчины", groups: GROUPS.filter((group) => group.gender === "men") },
    { label: "Женщины", groups: GROUPS.filter((group) => group.gender === "women" && group.group <= 3) },
    { label: "Девушки 16 лет и младше", groups: GROUPS.filter((group) => group.gender === "women" && group.group === 4) },
  ];

  for (const section of sections) {
    if (!section.groups.length) continue;
    const wrapper = document.createElement("section");
    wrapper.className = "nav__league";
    const heading = document.createElement("p");
    heading.className = "nav__label";
    heading.textContent = section.label;
    wrapper.appendChild(heading);

    const optgroup = document.createElement("optgroup");
    optgroup.label = section.label;

    for (const group of section.groups) {
      const count = teamsFor(group).length;
      const link = document.createElement("a");
      link.className = "nav__link";
      link.href = `#${group.id}`;
      link.dataset.groupId = group.id;
      link.innerHTML = `<span>${group.label}</span><span class="nav__count" data-count="${group.id}">${count || ""}</span>`;
      link.addEventListener("click", (event) => {
        event.preventDefault();
        selectGroup(group.id);
      });
      wrapper.appendChild(link);

      const option = document.createElement("option");
      option.value = group.id;
      option.textContent = `${section.label} · ${group.label}`;
      optgroup.appendChild(option);
    }
    el.nav.appendChild(wrapper);
    el.groupSelect.appendChild(optgroup);
  }

  el.allCount.textContent = `${state.teams.length} команд`;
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
  state.query = "";
  el.search.value = "";
  markActive(groupId);
  el.teamScreen.hidden = true;
  el.groupView.hidden = false;
  document.body.classList.remove("team-open");
  if (push) history.replaceState(null, "", `#${groupId}`);
  render();
}

function cardFor(team, group) {
  const people = peopleOf(team);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "team-card";
  button.setAttribute("aria-label", `Открыть заявку: ${team.name}`);

  const logoBox = document.createElement("span");
  logoBox.className = "team-card__logo";
  const image = document.createElement("img");
  image.src = logoPath(team);
  image.alt = "";
  image.loading = "lazy";
  image.width = 64;
  image.height = 64;
  image.addEventListener("error", () => {
    image.remove();
    logoBox.textContent = team.name.slice(0, 1);
  });
  logoBox.appendChild(image);

  const body = document.createElement("span");
  body.className = "team-card__body";
  const name = document.createElement("span");
  name.className = "team-card__name";
  name.textContent = team.name;
  const meta = document.createElement("span");
  meta.className = "team-card__meta";
  meta.textContent = `${groupForTeam(team).league} · ${groupForTeam(team).label} · ${people.length} чел.`;
  body.appendChild(name);
  body.appendChild(meta);

  if (state.query) {
    const needle = state.query.toLowerCase();
    const found = people.find((person) => person.name.toLowerCase().includes(needle));
    if (found) {
      const match = document.createElement("span");
      match.className = "team-card__match";
      match.textContent = `Совпадение: ${found.name}`;
      body.appendChild(match);
    }
  }

  const arrow = document.createElement("span");
  arrow.className = "team-card__arrow";
  arrow.setAttribute("aria-hidden", "true");
  body.appendChild(arrow);

  button.appendChild(logoBox);
  button.appendChild(body);
  button.addEventListener("click", () => openTeam(team));
  return button;
}

function initials(name) {
  const parts = String(name || "").split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] || "") + (parts[1]?.[0] || "");
}

function groupForTeam(team) {
  return GROUPS.find((group) => group.gender === team.gender && group.group === team.group) || GROUPS[0];
}

function passportCard(person) {
  const card = document.createElement("article");
  card.className = "passport-player" + (person.staff ? " is-staff" : "");

  const photo = document.createElement(person.profile ? "a" : "div");
  photo.className = "passport-player__photo";
  if (person.profile) {
    photo.href = person.profile;
    photo.target = "_blank";
    photo.rel = "noopener";
    photo.setAttribute("aria-label", `Профиль: ${person.name}`);
  }
  if (person.photo) {
    const image = document.createElement("img");
    image.src = /^https?:/.test(person.photo) ? person.photo : `../${person.photo}`;
    image.alt = "";
    image.loading = "lazy";
    image.width = 220;
    image.height = 280;
    image.addEventListener("error", () => {
      image.remove();
      photo.textContent = initials(person.name);
    });
    photo.appendChild(image);
  } else {
    photo.textContent = initials(person.name);
  }

  const body = document.createElement("div");
  body.className = "passport-player__body";
  const role = document.createElement("span");
  role.className = "passport-player__role";
  role.textContent = person.role || (person.staff ? "Тренерский штаб" : "Игрок");
  const name = document.createElement("h3");
  name.textContent = person.name;
  const birth = document.createElement("span");
  birth.className = "passport-player__birth";
  birth.textContent = person.birth || "Дата рождения не указана";
  body.appendChild(role);
  body.appendChild(name);
  body.appendChild(birth);

  card.appendChild(photo);
  card.appendChild(body);
  return card;
}

function passportSection(title, people) {
  const section = document.createElement("section");
  section.className = "passport-section";
  const head = document.createElement("div");
  head.className = "passport-section__head";
  const heading = document.createElement("h2");
  heading.textContent = title;
  const count = document.createElement("span");
  count.textContent = `${people.length} ${plural(people.length, "человек", "человека", "человек")}`;
  head.appendChild(heading);
  head.appendChild(count);
  section.appendChild(head);
  if (!people.length) {
    const empty = document.createElement("p");
    empty.className = "passport-empty";
    empty.textContent = "Нет данных";
    section.appendChild(empty);
    return section;
  }
  const grid = document.createElement("div");
  grid.className = "passport-grid";
  for (const person of people) grid.appendChild(passportCard(person));
  section.appendChild(grid);
  return section;
}

function openTeam(team, updateHash = true) {
  const group = groupForTeam(team);
  const people = peopleOf(team);
  const athletes = people.filter((person) => !person.staff);
  const staff = people.filter((person) => person.staff);
  state.groupId = group.id;
  lastGroupId = group.id;

  el.teamScreenGroup.textContent = `${group.league} · ${group.label}`;
  el.teamScreenSource.href = team.source;
  el.teamScreenSource.textContent = "Источник ↗";
  el.teamScreenSource.className = "workspace-source";
  document.querySelector(".workspace-bar").insertBefore(el.teamScreenSource, el.printButton);
  el.teamRailLogo.src = logoPath(team);
  el.teamRailLogo.alt = `Логотип ${team.name}`;
  el.teamRailName.textContent = team.name;
  el.teamRailMeta.textContent = `${group.title} · ${group.label}`;
  el.teamScreenLogo.src = logoPath(team);
  el.teamScreenLogo.alt = `Логотип ${team.name}`;
  el.teamScreenName.textContent = team.name;
  el.teamScreenMeta.textContent = `${group.title} · ${group.label}`;
  el.teamScreenCount.textContent = `${people.length}`;
  el.teamScreenBreakdown.textContent = `${athletes.length} ${plural(athletes.length, "игрок", "игрока", "игроков")}${staff.length ? ` · штаб ${staff.length}` : ""}`;
  el.teamScreenRosterCount.textContent = `${people.length} ${plural(people.length, "человек", "человека", "человек")}`;

  el.teamScreenRoster.replaceChildren();
  el.teamScreenRoster.appendChild(passportSection("Игроки", athletes));
  if (staff.length) el.teamScreenRoster.appendChild(passportSection("Тренерский штаб", staff));

  el.groupView.hidden = true;
  el.teamScreen.hidden = false;
  document.body.classList.add("team-open");
  document.title = `${team.name} — Паспорт команды`;
  if (updateHash) {
    history.pushState({ team: team.id }, "", `#team/${encodeURIComponent(team.id)}`);
  }
  window.scrollTo(0, 0);
}

function showGroup(groupId, updateHash = true) {
  const group = GROUP_INDEX.get(groupId) || GROUP_INDEX.get("all");
  state.groupId = group.id;
  lastGroupId = group.id;
  el.teamScreen.hidden = true;
  el.groupView.hidden = false;
  document.body.classList.remove("team-open");
  document.title = "Составы команд — ПГФВ";
  markActive(group.id);
  if (updateHash) history.replaceState(null, "", `#${group.id}`);
  render();
}

function routeFromHash() {
  const match = location.hash.match(/^#team\/(.+)$/);
  if (match && state.ready) {
    const team = state.teams.find((item) => item.id === decodeURIComponent(match[1]));
    if (team) {
      openTeam(team, false);
      return;
    }
  }
  showGroup(groupFromHash(), false);
}

function render() {
  const group = GROUP_INDEX.get(state.groupId);
  const teams = teamsFor(group);
  const people = teams.reduce((sum, team) => sum + (team.players?.length || 0), 0);

  el.groupCode.hidden = group.id === "all";
  el.groupCode.textContent = group.code;
  el.eyebrow.textContent = group.id === "all" ? "Сезон 2026/27" : `${group.league} · ${group.label}`;
  el.title.textContent = group.title;
  el.lead.textContent = "Заявки команд сезона 2026/27";
  el.summary.textContent = `${teams.length} ${plural(teams.length, "команда", "команды", "команд")} · ${people} ${plural(people, "человек", "человека", "человек")}`;

  const query = state.query.trim().toLowerCase();
  const filtered = teams.filter((team) => {
    if (!query) return true;
    if (team.name.toLowerCase().includes(query)) return true;
    return peopleOf(team).some((person) => person.name.toLowerCase().includes(query));
  });

  el.teamGrid.replaceChildren();
  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "По этому запросу команд не найдено.";
    el.teamGrid.appendChild(empty);
    el.resultCount.textContent = "0 команд";
    return;
  }

  el.resultCount.textContent = query
    ? `Найдено: ${filtered.length} ${plural(filtered.length, "команда", "команды", "команд")}`
    : `${filtered.length} ${plural(filtered.length, "команда", "команды", "команд")}`;
  for (const team of filtered) el.teamGrid.appendChild(cardFor(team, group));
}

async function loadTeams() {
  try {
    const response = await fetch("../data/teams.json?v=2026-12-08k", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.teams = await response.json();
    const legacy = new Map(state.teams.map(team => [team.id, team]));
    try {
      const url = location.hostname === "nkchrt.github.io"
        ? "https://raw.githubusercontent.com/NKCHRT/team-passport/main/players/players.json"
        : "../../players/players.json";
      const registry = await fetch(url + "?t=" + Date.now(), { cache: "no-store" });
      if (registry.ok) {
        const data = await registry.json();
        const byTeam = new Map();
        for (const person of data.players) {
          for (const membership of person.teams) {
            const list = byTeam.get(membership.id) || [];
            const old = legacy.get(membership.id)?.players?.find(item =>
              item.name.split(/\s+[—–-]\s+/)[0].trim().toLowerCase() === person.name.toLowerCase() && item.birth === person.birth);
            const roles = membership.roles.filter(role => role !== "Игрок");
            list.push({ name: person.name + (roles.length ? " — " + roles.join(" · ") : ""), birth: person.birth, photo: person.photos?.[0] || old?.photo || "", profile: old?.profile || "" });
            byTeam.set(membership.id, list);
          }
        }
        state.teams = data.teams.map(team => ({...team, logo: legacy.get(team.id)?.logo, players: byTeam.get(team.id) || []}));
        el.status.textContent = "Составы на " + data.updated;
      }
    } catch (error) { console.warn("Используем сохранённые составы", error); }
    state.ready = true;
    if (!el.status.textContent) el.status.textContent = "";
    buildNav();
    routeFromHash();
  } catch (error) {
    console.error(error);
    el.status.className = "status is-error";
    el.status.textContent = "Не удалось загрузить составы команд. Обновите страницу или откройте источник.";
    el.teamGrid.replaceChildren();
  }
}

el.search.addEventListener("input", () => {
  state.query = el.search.value;
  render();
});
el.backButton.addEventListener("click", () => showGroup(lastGroupId));
el.printButton.addEventListener("click", () => window.print());
window.addEventListener("popstate", routeFromHash);
window.addEventListener("hashchange", routeFromHash);

loadTeams();


