import { byId, creditRef, element, formatDate, listen, start } from "./credits-data.js";
import { levels, levelTitle, trophies, trophyGroups } from "./credit-achievements.js";

function renderTrophies(awards = {}) {
  const earned = trophies.filter(trophy => awards[trophy.id]);
  byId("trophy-count").textContent = `${earned.length} of ${trophies.length} trophies awarded`;

  byId("trophy-groups").replaceChildren(...trophyGroups.map(group => {
    const box = element("div", null, "trophy-group");
    const list = element("ul");
    for (const trophy of group.trophies) {
      const award = awards[trophy.id];
      const item = element("li", null, award ? "awarded" : "");
      const title = element("h3");
      const icon = element("span", trophy.icon, "trophy-icon");
      icon.setAttribute("aria-hidden", "true");
      title.append(icon, trophy.name);
      item.append(title, element("p", award ? `Awarded ${formatDate(award.at)}` : "Not yet awarded", "muted"));
      if (award?.note) item.append(element("p", award.note, "award-note"));
      item.append(element("p", trophy.idea));
      list.append(item);
    }
    box.append(element("h2", group.name), list);
    return box;
  }));
}

function renderLevels(level) {
  const number = level?.number;
  const current = levels[number - 1] ? number : 0;
  byId("level-status").textContent = current ?
    `${levelTitle(current)} · Assigned ${formatDate(level.at)}` : "An admin can assign your level.";
  byId("level-note").textContent = level?.note || "";
  byId("level-note").hidden = !level?.note;
  byId("level-list").replaceChildren(...levels.map((title, index) => {
    const active = current === index + 1;
    const item = element("li", active ? `${title} (current)` : title);
    if (active) item.setAttribute("aria-current", "step");
    return item;
  }));
}

start(user => {
  const path = "achievements/" + user.uid;
  if (document.body.dataset.achievementsPage === "trophies") {
    listen(creditRef(path + "/trophies"), awards => renderTrophies(awards || undefined));
  } else {
    listen(creditRef(path + "/level"), renderLevels);
  }
});
