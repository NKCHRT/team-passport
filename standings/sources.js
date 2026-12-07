const SHEET = "https://docs.google.com/spreadsheets/d/e/2PACX-1vS9DPbEHvWObQ7L_P2oDOm1VF69zAvZWfEBJ9NXH134iNMk4ZgOtMaFvrquIuIrnupwtvQ-RS8ZeOsY";
const MEN_PAGE = "https://perm-volley.ru/tournament_tables/muzhskaya-liga/chempionat-i-pervenstvo-g-permi-2019-goda/";
const WOMEN_PAGE = "https://perm-volley.ru/tournament_tables/zhenskaya-liga/chempionat-i-pervenstvo-g-permi-20220-goda/";

function csv(base, gid) {
  return `${base}/pub?gid=${gid}&single=true&output=csv`;
}

export const SEASON = "2026/27";

export const LEAGUES = [
  {
    id: "men",
    label: "Мужчины",
    groups: [
      { id: "men-1", label: "Группа 1", title: "Чемпионат города Перми · Группа 1", page: MEN_PAGE, url: csv(SHEET, "266219878") },
      { id: "men-2", label: "Группа 2", title: "Чемпионат города Перми · Группа 2", page: MEN_PAGE, url: csv(SHEET, "233707274") },
      { id: "men-3", label: "Группа 3", title: "Чемпионат города Перми · Группа 3", page: MEN_PAGE, url: csv(SHEET, "1783111392") },
      { id: "men-4", label: "Группа 4", title: "Чемпионат города Перми · Группа 4", page: MEN_PAGE, url: csv(SHEET, "1724591272") },
    ],
  },
  {
    id: "women",
    label: "Женщины",
    groups: [
      { id: "women-1", label: "Группа 1", title: "Чемпионат города Перми · Группа 1", page: WOMEN_PAGE, url: csv(SHEET, "1240121563") },
      { id: "women-2", label: "Группа 2", title: "Чемпионат города Перми · Группа 2", page: WOMEN_PAGE, url: csv(SHEET, "409896989") },
      { id: "women-3", label: "Группа 3", title: "Чемпионат города Перми · Группа 3", page: WOMEN_PAGE, url: csv(SHEET, "1517174150") },
    ],
  },
  {
    id: "girls",
    label: "Девушки 16 лет и младше",
    groups: [
      {
        id: "girls-1",
        label: "Соревнование",
        title: "Соревнования ПГФВ среди девушек 16 лет и младше · 2027",
        page: "https://perm-volley.ru/tournament_tables/zhenskaya-liga/pervenstvo-g-permi-devushki-do-16-let/",
        url: csv(SHEET, "760645257"),
      },
    ],
  },
  {
    id: "boys",
    label: "Юноши 16 лет и младше",
    groups: [
      {
        id: "boys-1",
        label: "Соревнование",
        title: "Соревнования ПГФВ среди юношей 16 лет и младше",
        page: "https://perm-volley.ru/tournament_tables/muzhskaya-liga/pervenstvo-g-permi-yunoshi-do-16-let/",
        url: csv(
          "https://docs.google.com/spreadsheets/d/e/2PACX-1vSKR_EkrG-Zod2EaMWY8rWvzGdnCaCLivEXsT7bChAgrw7Gi_tDw4SKsOQ0W1INmg7mrL6S02mnwTNY",
          "1906210708"
        ),
      },
    ],
  },
];

export const GROUP_INDEX = new Map(
  LEAGUES.flatMap((league) =>
    league.groups.map((group) => [
      group.id,
      { ...group, leagueId: league.id, leagueLabel: league.label },
    ])
  )
);
