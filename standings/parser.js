function normalize(value) {
  return String(value || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const source = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((item) => item.map(normalize));
}

function asNumber(value) {
  const source = normalize(value).replace(",", ".");
  if (!source || source === "#N/A" || source === "—") return null;
  const number = Number(source);
  return Number.isFinite(number) ? number : null;
}

function findHeader(rows, from = 0) {
  for (let i = from; i < rows.length; i += 1) {
    const cells = rows[i];
    if (cells.includes("Команда") && cells.includes("Место")) return i;
  }
  return -1;
}

function groupLabel(cells) {
  for (const cell of cells) {
    const match = normalize(cell).match(/^(ГРУППА|ПОДГРУППА|ФИНАЛ)\s+(.+)$/i);
    if (match) {
      const kind = match[1].toUpperCase();
      return kind === "ФИНАЛ" ? `Финал ${match[2].trim()}` : `Подгруппа ${match[2].trim()}`;
    }
  }
  return "";
}

export function parseStandings(text, fallbackLabel = "Общая таблица") {
  const rows = parseCsv(text);
  const headers = [];
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i].includes("Команда") && rows[i].includes("Место")) headers.push(i);
  }
  if (!headers.length) throw new Error("В таблице не найден заголовок с командами");

  const blocks = [];
  for (let h = 0; h < headers.length; h += 1) {
    const headerIndex = headers[h];
    const nextHeader = headers[h + 1] ?? rows.length;
    const cells = rows[headerIndex];
    const teamCol = cells.indexOf("Команда");
    const placeColumns = cells
      .map((cell, index) => (cell === "Место" ? index : -1))
      .filter((index) => index >= 0);
    const placeCol = placeColumns.length > 1 && cells.includes("№")
      ? cells.indexOf("№")
      : placeColumns[0] ?? -1;
    const gamesCol = cells.indexOf("Кол-во игр");
    const winsCol = cells.indexOf("Кол-во побед");
    const setsCol = cells.indexOf("С/П");
    const pointsCol = cells.indexOf("Очки");
    const coefCol = cells.indexOf("Коэф.", pointsCol);
    const numberCol = cells.indexOf("№");
    const opponentColumns = [];
    const headerLimit = gamesCol >= 0 ? gamesCol : cells.length;
    for (let i = teamCol + 1; i < headerLimit; i += 1) {
      if (/^\d+$/.test(cells[i])) opponentColumns.push({ number: Number(cells[i]), col: i });
    }

    // Ближайшая подпись «ГРУППА А» перед этим заголовком.
    let label = "";
    for (let i = headerIndex - 1; i >= 0 && i >= headerIndex - 5; i -= 1) {
      label = groupLabel(rows[i]);
      if (label) break;
    }

    const teams = [];
    for (let i = headerIndex + 1; i < nextHeader; i += 1) {
      const row = rows[i];
      if (row.some((cell) => /^(ГРУППА|ПОДГРУППА)\s+/i.test(cell))) break;
      const team = row[teamCol] || "";
      const place = asNumber(row[placeCol]);
      if (!team || place === null) continue;
      if (/^(№|Команда)$/i.test(team)) continue;
      const games = gamesCol >= 0 ? asNumber(row[gamesCol]) : null;
      const wins = winsCol >= 0 ? asNumber(row[winsCol]) : null;
      const setsWon = setsCol >= 0 ? asNumber(row[setsCol]) : null;
      const setsLost = setsCol >= 0 ? asNumber(row[setsCol + 2]) : null;
      const points = pointsCol >= 0 ? asNumber(row[pointsCol]) : null;
      const coef = coefCol >= 0 ? normalize(row[coefCol]) : "";
      const matches = [];
      for (const opponent of opponentColumns) {
        const score = normalize(row[opponent.col]);
        const parsed = score.match(/^(\d+)\s*:\s*(\d+)$/);
        if (!parsed) continue;
        const setsFor = Number(parsed[1]);
        const setsAgainst = Number(parsed[2]);
        matches.push({
          opponentNumber: opponent.number,
          score,
          setsFor,
          setsAgainst,
          won: setsFor > setsAgainst,
        });
      }
      teams.push({
        number: numberCol >= 0 ? asNumber(row[numberCol]) : null,
        place: Math.trunc(place),
        team,
        games,
        wins,
        losses: games !== null && wins !== null ? Math.max(0, games - wins) : null,
        setsWon,
        setsLost,
        points,
        coef: coef && coef !== "999,00" ? coef : coef === "999,00" ? "—" : coef,
        matches,
      });
    }
    if (!teams.length) continue;
    const byNumber = new Map(teams.filter((team) => team.number !== null).map((team) => [team.number, team.team]));
    for (const team of teams) {
      team.matches = team.matches.map((match) => ({
        ...match,
        opponent: byNumber.get(match.opponentNumber) || `Команда ${match.opponentNumber}`,
      }));
    }
    teams.sort((a, b) => a.place - b.place || (b.points ?? 0) - (a.points ?? 0) || a.team.localeCompare(b.team, "ru"));
    blocks.push({
      label: label || (h === 0 ? fallbackLabel : `Таблица ${h + 1}`),
      teams,
    });
  }
  return blocks;
}
