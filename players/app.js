(function () {
  "use strict";

  let DATA = window.PLAYERS_DATA;
  if (!DATA) {
    document.body.innerHTML = "<p style='padding:24px'>Не удалось загрузить данные. Откройте файл players-export/index.html.</p>";
    return;
  }

  const state = {
    query: "",
    gender: "",
    group: "",
    team: "",
    sort: "team",
    dir: 1,
    page: 1,
    pageSize: 100,
  };

  const el = {
    updated: document.getElementById("updated"),
    footerUpdated: document.getElementById("footerUpdated"),
    statTeams: document.getElementById("statTeams"),
    statPlayers: document.getElementById("statPlayers"),
    statGender: document.getElementById("statGender"),
    statGroups: document.getElementById("statGroups"),
    search: document.getElementById("search"),
    gender: document.getElementById("gender"),
    group: document.getElementById("group"),
    team: document.getElementById("team"),
    reset: document.getElementById("reset"),
    count: document.getElementById("count"),
    rows: document.getElementById("rows"),
    empty: document.getElementById("empty"),
    emptyReset: document.getElementById("emptyReset"),
    range: document.getElementById("range"),
    pageLabel: document.getElementById("pageLabel"),
    firstPage: document.getElementById("firstPage"),
    prevPage: document.getElementById("prevPage"),
    nextPage: document.getElementById("nextPage"),
    lastPage: document.getElementById("lastPage"),
    exportExcel: document.getElementById("exportExcel"),
    exportCsv: document.getElementById("exportCsv"),
  };

  const number = new Intl.NumberFormat("ru-RU");
  const refreshButton = document.getElementById("refresh");
  const refreshStatus = document.getElementById("refreshStatus");

  function playerPhoto(player) {
    const avatar = document.createElement("span");
    avatar.className = "player-avatar";
    avatar.textContent = player.name.split(/\s+/).slice(0, 2).map(part => part[0]).join("");
    const urls = [...(player.photos || [])];
    if (urls.length) {
      const img = document.createElement("img");
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      let i = 0;
      img.addEventListener("error", () => {
        if (++i < urls.length) img.src = urls[i];
        else img.remove();
      });
      img.src = urls[0];
      avatar.appendChild(img);
    }
    return avatar;
  }

  function currentAge(birth) {
    if (!birth) return null;
    const [day, month, year] = birth.split(".").map(Number);
    const now = new Date();
    return now.getFullYear() - year - (now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day) ? 1 : 0);
  }

  function updateRegistry() {
    DATA.players.forEach(p => { p.age = currentAge(p.birth); });
    el.updated.textContent = DATA.updated;
    el.footerUpdated.textContent = DATA.updated;
    el.statTeams.textContent = number.format(DATA.stats.teams);
    el.statPlayers.textContent = number.format(DATA.stats.players);
    el.statGender.textContent = `${number.format(DATA.stats.men)} / ${number.format(DATA.stats.women)}`;
    el.statGroups.textContent = String(DATA.stats.groups);
    rebuildGroups();
    rebuildTeams();
    render();
  }

  async function refreshRegistry() {
    if (location.protocol === "file:") {
      refreshStatus.textContent = "Для обновления откройте страницу на GitHub Pages.";
      return;
    }
    refreshButton.disabled = true;
    refreshStatus.textContent = "Проверяем актуальность реестра…";
    try {
      const url = location.hostname === "nkchrt.github.io"
        ? "https://raw.githubusercontent.com/NKCHRT/team-passport/main/players/players.json"
        : "players.json";
      const response = await fetch(url + "?t=" + Date.now(), { cache: "no-store" });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const next = await response.json();
      if (!Array.isArray(next.players) || !next.players.length || !Array.isArray(next.teams) || !next.stats || !next.updated) throw new Error("Invalid registry");
      DATA = next;
      updateRegistry();
      const today = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Yekaterinburg" }).format(new Date());
      refreshStatus.textContent = DATA.updated === today
        ? "Реестр актуален на сегодня"
        : "Последний сбор: " + DATA.updated + ". Автоматический сбор выполняется каждый час.";
    } catch (error) {
      refreshStatus.textContent = "Не удалось проверить обновление. Показаны сохранённые данные на " + DATA.updated + ".";
    } finally {
      refreshButton.disabled = false;
    }
  }

  function uniqueGroups(gender) {
    const seen = new Map();
    for (const team of DATA.teams) {
      if (gender && team.gender !== gender) continue;
      const key = `${team.gender}|${team.group}`;
      if (!seen.has(key)) {
        seen.set(key, {
          key,
          gender: team.gender,
          genderLabel: team.genderLabel,
          group: team.group,
          label: team.groupLabel,
        });
      }
    }
    return [...seen.values()].sort((a, b) => {
      if (a.gender !== b.gender) return a.gender === "men" ? -1 : 1;
      return a.group - b.group;
    });
  }

  function rebuildGroups() {
    const current = state.group;
    const options = uniqueGroups(state.gender);
    el.group.replaceChildren();
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "Все";
    el.group.appendChild(all);
    for (const group of options) {
      const option = document.createElement("option");
      option.value = group.key;
      option.textContent = state.gender ? group.label : `${group.genderLabel} · ${group.label}`;
      el.group.appendChild(option);
    }
    if (options.some((group) => group.key === current)) {
      el.group.value = current;
    } else {
      state.group = "";
      el.group.value = "";
    }
  }

  function rebuildTeams() {
    const current = state.team;
    let teams = DATA.teams.slice();
    if (state.gender) teams = teams.filter((team) => team.gender === state.gender);
    if (state.group) {
      const [gender, group] = state.group.split("|");
      teams = teams.filter((team) => team.gender === gender && String(team.group) === group);
    }
    teams.sort((a, b) => a.name.localeCompare(b.name, "ru"));
    el.team.replaceChildren();
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "Все";
    el.team.appendChild(all);
    for (const team of teams) {
      const option = document.createElement("option");
      option.value = team.id;
      option.textContent = team.name;
      el.team.appendChild(option);
    }
    if (teams.some((team) => team.id === current)) {
      el.team.value = current;
    } else {
      state.team = "";
      el.team.value = "";
    }
  }

  function filtered() {
    const query = state.query.trim().toLowerCase();
    return DATA.players.filter((player) => {
      if (state.gender && player.gender !== state.gender) return false;
      if (state.group && !player.groupKeys.includes(state.group)) return false;
      if (state.team && !player.teamIds.includes(state.team)) return false;
      if (query) {
        const haystack = `${player.name} ${player.teamNames.join(" ")} ${player.last} ${player.roleSummary}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }

  function dateValue(value) {
    if (!value) return 0;
    const [day, month, year] = value.split(".").map(Number);
    return year * 10000 + month * 100 + day;
  }

  function sorted(rows) {
    const direction = state.dir;
    const key = state.sort;
    return rows.slice().sort((a, b) => {
      let result = 0;
      if (key === "name") {
        result = a.name.localeCompare(b.name, "ru");
      } else if (key === "birth") {
        result = dateValue(a.birth) - dateValue(b.birth);
      } else if (key === "age") {
        result = (a.age ?? 999) - (b.age ?? 999);
      } else if (key === "group") {
        const aKey = (a.groupKeys[0] || "").split("|");
        const bKey = (b.groupKeys[0] || "").split("|");
        if (aKey[0] !== bKey[0]) result = aKey[0] === "men" ? -1 : 1;
        else if (Number(aKey[1]) !== Number(bKey[1])) result = Number(aKey[1]) - Number(bKey[1]);
        else result = a.teamNames[0].localeCompare(b.teamNames[0], "ru") || a.name.localeCompare(b.name, "ru");
      } else if (key === "gender") {
        result = a.genderLabel.localeCompare(b.genderLabel, "ru") || a.teamNames[0].localeCompare(b.teamNames[0], "ru");
      } else {
        result = a.teamNames[0].localeCompare(b.teamNames[0], "ru") || a.name.localeCompare(b.name, "ru");
      }
      if (result === 0) result = a.name.localeCompare(b.name, "ru");
      return result * direction;
    });
  }

  function current() {
    return sorted(filtered());
  }

  function highlight(td, value, query) {
    if (!query) {
      td.textContent = value;
      return;
    }
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = value.split(new RegExp(`(${escaped})`, "ig"));
    for (const part of parts) {
      if (!part) continue;
      if (part.toLowerCase() === query.toLowerCase()) {
        const mark = document.createElement("mark");
        mark.textContent = part;
        td.appendChild(mark);
      } else {
        td.appendChild(document.createTextNode(part));
      }
    }
  }

  function updateHeaderSort() {
    for (const th of document.querySelectorAll("th[data-sort]")) {
      th.setAttribute("aria-sort", th.dataset.sort === state.sort ? (state.dir > 0 ? "ascending" : "descending") : "none");
    }
  }

  function render() {
    const rows = current();
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > pages) state.page = pages;
    const start = (state.page - 1) * state.pageSize;
    const end = Math.min(start + state.pageSize, total);
    const pageRows = rows.slice(start, end);

    el.rows.replaceChildren();
    pageRows.forEach((player, index) => {
      const tr = document.createElement("tr");
      const cells = [
        ["num", String(start + index + 1)],
        ["player", player.name],
        ["date", player.birth || "—"],
        ["age", player.age == null ? "—" : String(player.age)],
        ["team", player.teamNames.join("; ")],
        ["group", player.groupShorts.join("; ")],
        ["gender", player.genderLabel],
      ];
      cells.forEach(([className, value], cellIndex) => {
        const td = document.createElement("td");
        td.className = className;
        if (cellIndex === 1) {
          const details = document.createElement("span");
          details.className = "player-details";
          td.append(playerPhoto(player), details);
          highlight(details, value, state.query.trim());
          if (player.roleSummary && player.roleSummary !== "Игрок") {
            const role = document.createElement("span");
            role.className = "role" + (player.roles.includes("Капитан") ? " role--captain" : "");
            role.textContent = " " + player.roleSummary;
            details.appendChild(role);
          }
        } else {
          td.textContent = value;
        }
        tr.appendChild(td);
      });
      el.rows.appendChild(tr);
    });

    el.empty.hidden = total !== 0;
    document.querySelector("table").hidden = total === 0;
    el.count.textContent = total === 0
      ? "Ничего не найдено"
      : `Показано ${number.format(start + 1)}–${number.format(end)} из ${number.format(total)}`;
    el.range.textContent = total === 0 ? "" : `${number.format(start + 1)}–${number.format(end)} из ${number.format(total)}`;
    el.pageLabel.textContent = `Страница ${state.page} из ${pages}`;
    el.firstPage.disabled = state.page <= 1;
    el.prevPage.disabled = state.page <= 1;
    el.nextPage.disabled = state.page >= pages;
    el.lastPage.disabled = state.page >= pages;
    el.exportExcel.disabled = total === 0;
    el.exportCsv.disabled = total === 0;
    updateHeaderSort();
  }

  function resetPageAndRender() {
    state.page = 1;
    render();
  }

  function filterLabel() {
    const parts = [];
    if (state.gender) parts.push(state.gender === "men" ? "Мужчины" : "Женщины");
    if (state.group) {
      const [gender, group] = state.group.split("|");
      const label = DATA.teams.find((team) => team.gender === gender && String(team.group) === group);
      parts.push(label ? label.groupLabel : `Группа ${group}`);
    }
    if (state.team) {
      const team = DATA.teams.find((item) => item.id === state.team);
      if (team) parts.push(`Команда: ${team.name}`);
    }
    if (state.query.trim()) parts.push(`Поиск: «${state.query.trim()}»`);
    return parts.length ? parts.join(" · ") : "Все люди и команды";
  }

  function dateForExcel(value) {
    if (!value) return "";
    const [day, month, year] = value.split(".").map(Number);
    const date = new Date(year, month - 1, day);
    return Number.isNaN(date.getTime()) ? value : date;
  }

  function styleHeader(row) {
    row.height = 24;
    row.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1B1916" } };
      cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = { bottom: { style: "thin", color: { argb: "FF1B1916" } } };
    });
  }

  function styleBody(ws, rows) {
    for (let i = 2; i <= rows + 1; i += 1) {
      const row = ws.getRow(i);
      row.height = 18;
      row.eachCell((cell) => {
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF1B1916" } };
        cell.alignment = { vertical: "middle", horizontal: "left" };
        cell.border = { bottom: { style: "hair", color: { argb: "FFD8D1C5" } } };
      });
      if (i % 2 === 0) {
        row.eachCell((cell) => {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF7F4EE" } };
        });
      }
    }
  }

  function teamAggregate(rows) {
    const map = new Map();
    for (const person of rows) {
      for (const team of person.teams) {
        if (!map.has(team.id)) {
          map.set(team.id, {
            team: team.name,
            gender: team.genderLabel,
            group: team.groupShort,
            competition: team.competition,
            count: 0,
            cards: 0,
            ages: [],
            source: team.source,
          });
        }
        const entry = map.get(team.id);
        entry.count += 1;
        entry.cards += team.cards || 0;
        if (person.age != null) entry.ages.push(person.age);
      }
    }
    return [...map.values()]
      .map((entry) => ({
        ...entry,
        average: entry.ages.length ? Math.round((entry.ages.reduce((a, b) => a + b, 0) / entry.ages.length) * 10) / 10 : "",
      }))
      .sort((a, b) => a.team.localeCompare(b.team, "ru"));
  }

  function fileBase() {
    const suffix = state.gender || state.group || state.team || state.query.trim() ? "_выборка" : "_все";
    return `Люди_2026-27_${DATA.updated.replace(/\./g, "-")}${suffix}`;
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportExcel() {
    if (!window.ExcelJS) {
      alert("Не загрузилась библиотека Excel. Проверьте папку vendor.");
      return;
    }
    const rows = current();
    if (!rows.length) return;
    const original = el.exportExcel.textContent;
    el.exportExcel.disabled = true;
    el.exportExcel.textContent = "Готовим файл…";

    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = "Пермская городская федерация волейбола";
      wb.created = new Date();
      wb.modified = new Date();

      const ws = wb.addWorksheet("Люди", { views: [{ state: "frozen", ySplit: 1 }] });
      ws.columns = [
        { header: "№", key: "n", width: 6 },
        { header: "Фамилия", key: "last", width: 18 },
        { header: "Имя", key: "first", width: 18 },
        { header: "Дата рождения", key: "birth", width: 15 },
        { header: "Возраст", key: "age", width: 9 },
        { header: "Команды", key: "teams", width: 38 },
        { header: "Группы", key: "groups", width: 18 },
        { header: "Соревнования", key: "competitions", width: 34 },
        { header: "Пол", key: "gender", width: 11 },
        { header: "Роли", key: "roles", width: 24 },
        { header: "Карточек", key: "cards", width: 10 },
        { header: "Ссылки", key: "sources", width: 72 },
      ];
      rows.forEach((person, index) => {
        ws.addRow({
          n: index + 1,
          last: person.last,
          first: person.first,
          birth: dateForExcel(person.birth),
          age: person.age ?? "",
          teams: person.teamNames.join("; "),
          groups: person.groupShorts.join("; "),
          competitions: person.competitions.join("; "),
          gender: person.genderLabel,
          roles: person.roleSummary,
          cards: person.cards,
          sources: person.sources.join("; "),
        });
      });
      styleHeader(ws.getRow(1));
      styleBody(ws, rows.length);
      ws.getColumn(4).numFmt = "DD.MM.YYYY";
      ws.getColumn(5).alignment = { horizontal: "center" };
      ws.getColumn(1).alignment = { horizontal: "center" };
      ws.getColumn(11).alignment = { horizontal: "center" };
      ws.autoFilter = { from: "A1", to: `L${rows.length + 1}` };
      ws.views = [{ state: "frozen", ySplit: 1 }];
      ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };
      ws.headerFooter.oddFooter = "&LПГФВ · 2026/27&CЛюди сезона&RСтр. &P из &N";

      const teams = teamAggregate(rows);
      const ts = wb.addWorksheet("Команды", { views: [{ state: "frozen", ySplit: 1 }] });
      ts.columns = [
        { header: "Команда", key: "team", width: 34 },
        { header: "Пол", key: "gender", width: 12 },
        { header: "Группа", key: "group", width: 9 },
        { header: "Соревнование", key: "competition", width: 30 },
        { header: "Людей", key: "count", width: 10 },
        { header: "Карточек", key: "cards", width: 10 },
        { header: "Средний возраст", key: "average", width: 16 },
        { header: "Ссылка", key: "source", width: 72 },
      ];
      teams.forEach((team) => ts.addRow(team));
      styleHeader(ts.getRow(1));
      styleBody(ts, teams.length);
      ts.getColumn(5).alignment = { horizontal: "center" };
      ts.getColumn(6).alignment = { horizontal: "center" };
      ts.autoFilter = { from: "A1", to: `H${teams.length + 1}` };
      ts.views = [{ state: "frozen", ySplit: 1 }];

      const summary = wb.addWorksheet("Сводка");
      summary.getColumn(1).width = 26;
      summary.getColumn(2).width = 42;
      summary.getColumn(3).width = 16;
      summary.getColumn(4).width = 16;
      summary.getCell("A1").value = "Люди сезона 2026/27";
      summary.getCell("A1").font = { name: "Calibri", size: 18, bold: true, color: { argb: "FF1B1916" } };
      summary.getCell("A2").value = "Уникальные люди: команды и роли склеены";
      summary.getCell("A2").font = { name: "Calibri", size: 11, color: { argb: "FF6B645B" } };
      summary.getCell("A4").value = "Источник";
      summary.getCell("B4").value = DATA.source;
      summary.getCell("A5").value = "Данные на";
      summary.getCell("B5").value = DATA.updated;
      summary.getCell("A6").value = "Фильтр";
      summary.getCell("B6").value = filterLabel();
      summary.getCell("A7").value = "Людей в выгрузке";
      summary.getCell("B7").value = rows.length;
      for (const cell of ["A4", "A5", "A6", "A7"]) {
        summary.getCell(cell).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF6B645B" } };
        summary.getCell(cell).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF7F4EE" } };
      }

      summary.getCell("A9").value = "Показатель";
      summary.getCell("B9").value = "Значение";
      styleHeader(summary.getRow(9));
      const ages = rows.map((row) => row.age).filter((age) => age != null);
      const avg = ages.length ? Math.round((ages.reduce((a, b) => a + b, 0) / ages.length) * 10) / 10 : "";
      const statsRows = [
        ["Команд", new Set(rows.flatMap((row) => row.teamIds)).size],
        ["Людей", rows.length],
        ["Карточек", rows.reduce((sum, row) => sum + row.cards, 0)],
        ["Мужчин", rows.filter((row) => row.gender === "men").length],
        ["Женщин", rows.filter((row) => row.gender === "women").length],
        ["Капитанов", rows.filter((row) => row.roles.includes("Капитан")).length],
        ["Тренеров", rows.filter((row) => row.roles.some((role) => role.includes("тренер"))).length],
        ["Средний возраст", avg],
      ];
      statsRows.forEach(([label, value], index) => {
        const row = summary.getRow(10 + index);
        row.getCell(1).value = label;
        row.getCell(2).value = value;
        row.eachCell((cell) => {
          cell.font = { name: "Calibri", size: 10, color: { argb: "FF1B1916" } };
        });
      });

      const groupStart = 20;
      summary.getCell(`A${groupStart}`).value = "По соревнованиям";
      summary.getCell(`A${groupStart}`).font = { name: "Calibri", size: 12, bold: true, color: { argb: "FF1B1916" } };
      const groupHeader = summary.getRow(groupStart + 1);
      groupHeader.getCell(1).value = "Пол";
      groupHeader.getCell(2).value = "Категория";
      groupHeader.getCell(3).value = "Команд";
      groupHeader.getCell(4).value = "Людей";
      styleHeader(groupHeader);
      const groups = new Map();
      for (const person of rows) {
        for (const team of person.teams) {
          const key = `${team.genderLabel}|${team.groupShort}`;
          if (!groups.has(key)) groups.set(key, { gender: team.genderLabel, group: team.groupShort, teams: new Set(), people: new Set() });
          const entry = groups.get(key);
          entry.teams.add(team.id);
          entry.people.add(person.id);
        }
      }
      [...groups.values()]
        .sort((a, b) => a.gender.localeCompare(b.gender, "ru") || a.group.localeCompare(b.group, "ru"))
        .forEach((entry, index) => {
          const row = summary.getRow(groupStart + 2 + index);
          row.getCell(1).value = entry.gender;
          row.getCell(2).value = entry.group;
          row.getCell(3).value = entry.teams.size;
          row.getCell(4).value = entry.people.size;
          row.eachCell((cell) => {
            cell.font = { name: "Calibri", size: 10, color: { argb: "FF1B1916" } };
            cell.border = { bottom: { style: "hair", color: { argb: "FFD8D1C5" } } };
          });
        });

      const buffer = await wb.xlsx.writeBuffer();
      download(
        new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        `${fileBase()}.xlsx`
      );
    } catch (error) {
      console.error(error);
      alert("Не удалось собрать Excel. Попробуйте ещё раз или скачайте CSV.");
    } finally {
      el.exportExcel.disabled = false;
      el.exportExcel.textContent = original;
    }
  }

  function csvCell(value) {
    const text = value == null ? "" : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  }

  function exportCsv() {
    const rows = current();
    if (!rows.length) return;
    const header = ["№", "Фамилия", "Имя", "Дата рождения", "Возраст", "Команды", "Группы", "Соревнования", "Пол", "Роли", "Карточек", "Ссылки"];
    const lines = [header.map(csvCell).join(";")];
    rows.forEach((person, index) => {
      lines.push([
        index + 1,
        person.last,
        person.first,
        person.birth,
        person.age ?? "",
        person.teamNames.join("; "),
        person.groupShorts.join("; "),
        person.competitions.join("; "),
        person.genderLabel,
        person.roleSummary,
        person.cards,
        person.sources.join("; "),
      ].map(csvCell).join(";"));
    });
    download(new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), `${fileBase()}.csv`);
  }

  function init() {
    el.updated.textContent = DATA.updated;
    el.footerUpdated.textContent = DATA.updated;
    el.statTeams.textContent = number.format(DATA.stats.teams);
    el.statPlayers.textContent = number.format(DATA.stats.players);
    el.statGender.textContent = `${number.format(DATA.stats.men)} / ${number.format(DATA.stats.women)}`;
    el.statGroups.textContent = String(DATA.stats.groups);
    rebuildGroups();
    rebuildTeams();

    let timer = null;
    el.search.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.query = el.search.value;
        resetPageAndRender();
      }, 120);
    });

    el.gender.addEventListener("change", () => {
      state.gender = el.gender.value;
      rebuildGroups();
      rebuildTeams();
      resetPageAndRender();
    });
    el.group.addEventListener("change", () => {
      state.group = el.group.value;
      rebuildTeams();
      resetPageAndRender();
    });
    el.team.addEventListener("change", () => {
      state.team = el.team.value;
      resetPageAndRender();
    });

    const reset = () => {
      state.query = "";
      state.gender = "";
      state.group = "";
      state.team = "";
      state.page = 1;
      el.search.value = "";
      el.gender.value = "";
      rebuildGroups();
      rebuildTeams();
      render();
      el.search.focus();
    };
    el.reset.addEventListener("click", reset);
    el.emptyReset.addEventListener("click", reset);

    for (const th of document.querySelectorAll("th[data-sort]")) {
      th.addEventListener("click", () => {
        const key = th.dataset.sort;
        if (state.sort === key) state.dir *= -1;
        else {
          state.sort = key;
          state.dir = 1;
        }
        resetPageAndRender();
      });
    }

    el.firstPage.addEventListener("click", () => { state.page = 1; render(); });
    el.prevPage.addEventListener("click", () => { state.page = Math.max(1, state.page - 1); render(); });
    el.nextPage.addEventListener("click", () => { state.page += 1; render(); });
    el.lastPage.addEventListener("click", () => {
      state.page = Math.max(1, Math.ceil(current().length / state.pageSize));
      render();
    });

    el.exportExcel.addEventListener("click", exportExcel);
    el.exportCsv.addEventListener("click", exportCsv);

    render();
  }

  init();
  updateRegistry();
  refreshButton.addEventListener("click", refreshRegistry);
  if (location.protocol !== "file:") refreshRegistry();
})();


