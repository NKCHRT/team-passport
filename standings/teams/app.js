const GROUPS = [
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
  dialog: document.getElementById("teamDialog"),
  dialogLogo: document.getElementById("dialogLogo"),
  dialogGroup: document.getElementById("dialogGroup"),
  dialogName: document.getElementById("dialogName"),
  dialogMeta: document.getElementById("dialogMeta"),
  dialogBody: document.getElementById("dialogBody"),
  dialogSource: document.getElementById("dialogSource"),
  dialogCount: document.getElementById("dialogCount"),
  dialogClose: document.getElementById("dialogClose"),
};

let lastTrigger = null;

function plural(number, one, few, many) {
  const mod10 = number % 10;
  const mod100 = number % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

function groupFromHash() {
  const id = decodeURIComponent(location.hash.replace(/^#/, ""));
  return GROUP_INDEX.has(id) ? id : "men-1";
}

function logoPath(team) {
  return `../${team.logo}`;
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
    .filter((team) => team.gender === group.gender && team.group === group.group)
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

function buildNav() {
  el.nav.replaceChildren();
  el.groupSelect.replaceChildren();
  const sections = [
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
  meta.textContent = `${people.length} ${plural(people.length, "человек", "человека", "человек")} в заявке`;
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
  button.addEventListener("click", () => openTeam(team, group, button));
  return button;
}

function rosterRow(person, index) {
  const row = document.createElement("div");
  row.className = "roster-row";

  const photoLink = document.createElement(person.profile ? "a" : "span");
  photoLink.className = "roster-row__photo";
  if (person.profile) {
    photoLink.href = person.profile;
    photoLink.target = "_blank";
    photoLink.rel = "noopener";
    photoLink.setAttribute("aria-label", `Профиль: ${person.name}`);
  }
  if (person.photo) {
    const image = document.createElement("img");
    image.src = `../${person.photo}`;
    image.alt = "";
    image.loading = "lazy";
    image.width = 44;
    image.height = 54;
    image.addEventListener("error", () => {
      image.remove();
      photoLink.textContent = initials(person.name);
    });
    photoLink.appendChild(image);
  } else {
    photoLink.textContent = initials(person.name);
  }

  const number = document.createElement("span");
  number.className = "roster-row__num";
  number.textContent = String(index + 1).padStart(2, "0");
  const name = document.createElement("span");
  name.className = "roster-row__name";
  name.textContent = person.name;
  if (person.role) {
    const role = document.createElement("span");
    role.className = "roster-row__role";
    role.textContent = person.role;
    name.appendChild(role);
  }
  const birth = document.createElement("span");
  birth.className = "roster-row__date";
  birth.textContent = person.birth || "—";
  row.appendChild(photoLink);
  row.appendChild(number);
  row.appendChild(name);
  row.appendChild(birth);
  return row;
}

function initials(name) {
  const parts = String(name || "").split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] || "") + (parts[1]?.[0] || "");
}

function rosterSection(title, people) {
  const section = document.createElement("section");
  section.className = "roster-section";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const count = document.createElement("span");
  count.textContent = `${people.length}`;
  heading.appendChild(count);
  section.appendChild(heading);
  if (!people.length) {
    const empty = document.createElement("p");
    empty.className = "roster-empty";
    empty.textContent = "Нет данных";
    section.appendChild(empty);
    return section;
  }
  people.forEach((person, index) => section.appendChild(rosterRow(person, index)));
  return section;
}

function openTeam(team, group, trigger) {
  const people = peopleOf(team);
  const athletes = people.filter((person) => !person.staff);
  const staff = people.filter((person) => person.staff);
  lastTrigger = trigger || null;

  el.dialogLogo.src = logoPath(team);
  el.dialogLogo.alt = `Логотип ${team.name}`;
  el.dialogGroup.textContent = `${group.league} · ${group.label}`;
  el.dialogName.textContent = team.name;
  el.dialogMeta.textContent = `${people.length} ${plural(people.length, "человек", "человека", "человек")} · ${athletes.length} ${plural(athletes.length, "игрок", "игрока", "игроков")}${staff.length ? ` · штаб ${staff.length}` : ""}`;
  el.dialogSource.href = team.source;
  el.dialogCount.textContent = `${people.length} ${plural(people.length, "человек", "человека", "человек")} в заявке`;
  el.dialogBody.replaceChildren();
  el.dialogBody.appendChild(rosterSection("Игроки", athletes));
  if (staff.length) el.dialogBody.appendChild(rosterSection("Тренерский штаб", staff));

  if (typeof el.dialog.showModal === "function") el.dialog.showModal();
  else el.dialog.setAttribute("open", "");
  el.dialogClose.focus();
}

function render() {
  const group = GROUP_INDEX.get(state.groupId);
  const teams = teamsFor(group);
  const people = teams.reduce((sum, team) => sum + (team.players?.length || 0), 0);

  el.groupCode.hidden = false;
  el.groupCode.textContent = group.code;
  el.eyebrow.textContent = `${group.league} · ${group.label}`;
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
    const response = await fetch("../data/teams.json?v=2026-12-08f", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.teams = await response.json();
    state.ready = true;
    el.status.textContent = "";
    buildNav();
    state.groupId = groupFromHash();
    markActive(state.groupId);
    render();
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
el.dialogClose.addEventListener("click", () => el.dialog.close());
el.dialog.addEventListener("click", (event) => {
  if (event.target === el.dialog) el.dialog.close();
});
el.dialog.addEventListener("close", () => {
  lastTrigger?.focus();
});

state.groupId = groupFromHash();
loadTeams();
