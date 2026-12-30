(function () {
  "use strict";
  const script = document.currentScript;
  const base = new URL("../", script.src);
  const portal = new URL("federation/", base);
  const path = location.pathname;
  const current = script.dataset.active || (path.includes("/standings/teams/") ? "teams" : path.includes("/standings/schedule/") ? "schedule" : path.includes("/standings/") ? "standings" : path.includes("/players/") ? "players" : "home");
  const links = [
    ["home", "Главная", portal.href + "#home"],
    ["standings", "Турнирные таблицы", new URL("standings/", base).href],
    ["schedule", "Расписание", new URL("standings/schedule/", base).href],
    ["teams", "Команды", new URL("standings/teams/", base).href],
    ["players", "Игроки", new URL("players/", base).href],
    ["data", "Все таблицы", portal.href + "#data"],
    ["news", "Новости", portal.href + "#news"],
    ["about", "Федерация", portal.href + "#about"]
  ];
  if (!document.querySelector('link[href*="federation/nav.css"]') && !document.querySelector('link[href^="nav.css"]')) {
    const css = document.createElement("link"); css.rel="stylesheet"; css.href=new URL("nav.css?v=20261229", portal).href; document.head.append(css);
  }
  const nav=document.createElement("nav"); nav.className="federation-nav"; nav.setAttribute("aria-label","Разделы портала");
  const inner=document.createElement("div"); inner.className="federation-nav__inner";
  links.forEach(([id,label,url]) => {const a=document.createElement("a");a.href=url;a.textContent=label;a.dataset.section=id;inner.append(a);});
  nav.append(inner);
  const header=document.querySelector("#portalHeader, .masthead, .top");
  if (header) header.insertAdjacentElement("afterend",nav); else document.body.prepend(nav);
  function active() {
    const id=script.dataset.active==="home" ? (location.hash.slice(1).split("/")[0] || "home") : current;
    for (const a of inner.querySelectorAll("a")) { if (a.dataset.section===id) a.setAttribute("aria-current","page"); else a.removeAttribute("aria-current"); }
  }
  active(); window.addEventListener("hashchange",active);
})();
