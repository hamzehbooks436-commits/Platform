import {
  ref, push, update, increment, serverTimestamp, set
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-database.js";
import {
  db, creditRef, read, byId, rewardTypes, formatDate, formatCredits, statusText,
  element, action, renderList, notice, listen, start, busy
} from "./credits-data.js";
import { creditsToDollars, levels, levelTitle, trophies, trophyGroups } from "./credit-achievements.js";

const empty = {};
const newest = (left, right) => right.at - left.at;
const significantTimes = purchase => [
  purchase.fulfilledAt && `Fulfilled ${formatDate(purchase.fulfilledAt)}`,
  purchase.refundedAt && `Refunded ${formatDate(purchase.refundedAt)}`
].filter(Boolean);

start(async user => {
  const accountPath = `accounts/${user.uid}`;
  let account = empty;
  let catalog = empty;
  let sold = empty;
  let offset = 0;
  let activeBackground = "";
  let processing = false;
  let nextBoundary = Infinity;
  const preferences = ref(db, `users/${user.uid}/preferences`);
  const converter = byId("convert-credits");

  function renderConversion() {
    const result = creditsToDollars(converter.valueAsNumber);
    const emptyInput = !converter.value && !converter.validity.badInput;
    byId("conversion-result").textContent = result ? `${result} USD` :
      emptyInput ? "Enter an amount in credits." : "Enter a whole number of credits in range.";
  }

  converter.addEventListener("input", renderConversion);
  byId("use-balance").addEventListener("click", () => {
    converter.value = account.balance || 0;
    renderConversion();
  });

  function renderAchievements(achievements) {
    const awards = achievements?.trophies || empty;
    const earned = trophies.filter(trophy => awards[trophy.id]);
    const latest = earned.reduce((current, trophy) =>
      !current || awards[trophy.id].at > awards[current.id].at ? trophy : current, null);
    byId("latest-trophy").textContent = latest?.name || "No trophies yet";
    byId("trophy-count").textContent = `${earned.length} of ${trophies.length} trophies awarded`;

    byId("trophy-groups").replaceChildren(...trophyGroups.map(group => {
      const box = element("div", null, "trophy-group");
      const list = element("ul");
      for (const trophy of group.trophies) {
        const award = awards[trophy.id];
        const item = element("li", null, award ? "awarded" : "");
        const title = element("h4");
        const icon = element("span", trophy.icon, "trophy-icon");
        icon.setAttribute("aria-hidden", "true");
        title.append(icon, trophy.name);
        item.append(title, element("p", award ? `Awarded ${formatDate(award.at)}` : "Not yet awarded", "muted"));
        if (award?.note) item.append(element("p", award.note, "award-note"));
        item.append(element("p", trophy.idea));
        list.append(item);
      }
      box.append(element("h3", group.name), list);
      return box;
    }));

    const level = achievements?.level;
    const number = level?.number;
    const current = levels[number - 1] ? number : 0;
    byId("current-level").textContent = current ? levelTitle(current) : "No level assigned";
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

  function clock() {
    return Date.now() + offset;
  }

  async function buy(itemId, item) {
    if (processing || !window.confirm(`Spend ${formatCredits(item.price)} on ${item.title}?`)) return;
    const orderId = push(creditRef(`${accountPath}/purchases`)).key;
    const receipt = `${accountPath}/purchases/${orderId}`;
    processing = true;
    renderShop();
    try {
      await update(creditRef(), {
        checkout: { uid: user.uid, id: orderId, itemId },
        [`${accountPath}/balance`]: increment(-item.price),
        [`${accountPath}/counts/${itemId}`]: increment(1),
        [`sold/${itemId}`]: increment(1),
        [receipt]: {
          itemId, price: item.price, title: item.title, type: item.type,
          status: item.type === "manual" ? "pending" : "fulfilled", at: serverTimestamp()
        }
      });
      notice(`Purchased ${item.title}.`);
    } catch {
      const existing = await read(creditRef(receipt)).catch(() => null);
      notice(existing ? `Purchased ${item.title}.` :
        "Checkout could not be confirmed. Check your purchase history and the latest price, stock, and balance before retrying.");
    } finally {
      processing = false;
      renderShop();
    }
  }

  function renderShop() {
    const now = clock();
    nextBoundary = Object.values(catalog).reduce((next, item) => {
      if (!item.active) return next;
      for (const time of [item.startsAt, item.endsAt]) {
        if (time > now) next = Math.min(next, time);
      }
      return next;
    }, Infinity);
    const available = Object.entries(catalog)
      .filter(([, item]) => item.active && (!item.endsAt || item.endsAt > now))
      .sort(([, a], [, b]) => a.title.localeCompare(b.title));
    const cards = available.map(([id, item]) => {
      const card = element("article", null, "card");
      const left = item.stock ? Math.max(0, item.stock - (sold[id] || 0)) : null;
      const reachedLimit = item.limit && (account.counts?.[id] || 0) >= item.limit;
      const comingSoon = item.startsAt > now;
      card.append(element("h3", item.title), element("p", rewardTypes[item.type], "muted"));
      if (item.description) card.append(element("p", item.description));
      card.append(element("p", formatCredits(item.price), "amount"));
      const details = [
        left !== null && `${left} left`,
        item.limit && `Limit ${item.limit} per account`,
        comingSoon && `Starts ${formatDate(item.startsAt)}`,
        item.endsAt && `Ends ${formatDate(item.endsAt)}`
      ].filter(Boolean);
      if (details.length) card.append(element("p", details.join(" · "), "muted"));
      const reason = processing ? "Processing…" : comingSoon ? "Coming soon" : left === 0 ? "Sold out" :
        reachedLimit ? "Limit reached" : (account.balance || 0) < item.price ? "Insufficient credits" : "";
      const button = action(reason || "Buy", () => buy(id, item));
      button.disabled = Boolean(reason);
      card.append(button);
      return card;
    });
    renderList("shop", cards, "There are no shop items right now.");
  }

  function historyRow(title, detail, trailing, note) {
    const row = element("article", null, "row");
    const description = element("div");
    description.append(element("h3", title), element("p", detail, "muted"));
    for (const line of [note].flat().filter(Boolean)) description.append(element("p", line));
    row.append(description, element("span", trailing, "amount"));
    return row;
  }

  function renderHistory() {
    const purchases = Object.values(account.purchases || empty).sort(newest);
    renderList("purchases", purchases.map(purchase => historyRow(
      purchase.title,
      [formatDate(purchase.at), statusText(purchase.status), ...significantTimes(purchase)].join(" · "),
      formatCredits(purchase.price), [purchase.note, purchase.refundNote]
    )), "You have no purchases yet.");

    const activity = Object.values(account.adjustments || empty).map(adjustment => ({
      at: adjustment.at, title: adjustment.amount > 0 ? "Credit grant" : "Balance correction",
      amount: adjustment.amount, note: adjustment.reason
    }));
    for (const purchase of purchases) {
      activity.push({ at: purchase.at, amount: -purchase.price, title: `Purchase · ${purchase.title}` });
      if (purchase.refundedAt) {
        activity.push({ at: purchase.refundedAt, amount: purchase.price, title: `Refund · ${purchase.title}` });
      }
    }
    renderList("activity", activity.sort(newest).map(entry => historyRow(
      entry.title, formatDate(entry.at), `${entry.amount > 0 ? "+" : ""}${formatCredits(entry.amount)}`, entry.note
    )), "Grants, purchases, and refunds will appear here.");
  }

  function renderRewards() {
    const owned = new Map();
    for (const purchase of Object.values(account.purchases || empty).sort(newest)) {
      if (purchase.status === "fulfilled" && !owned.has(purchase.itemId)) owned.set(purchase.itemId, purchase);
    }
    const cards = Array.from(owned.values(), purchase => {
      const card = element("article", null, "card");
      card.append(element("h3", purchase.title), element("p", rewardTypes[purchase.type], "muted"));
      if (purchase.type === "revision") card.append(action("Open revision material", button => busy(button, async () => {
        const reward = await read(creditRef(`rewards/${purchase.itemId}`));
        if (!reward) throw new Error("This material is no longer available.");
        byId("reward-title").textContent = purchase.title;
        byId("reward-text").textContent = reward.material || "";
        const link = byId("reward-link");
        link.hidden = !/^https:\/\//i.test(reward.url || "");
        link.href = link.hidden ? "" : reward.url;
        byId("reward-dialog").showModal();
      })));
      if (purchase.type === "background") {
        const applied = purchase.itemId === activeBackground;
        card.append(action(applied ? "Use plain background" : "Apply background", button => busy(button, async () => {
          await set(ref(db, `users/${user.uid}/preferences/creditBackground`), applied ? null : purchase.itemId);
          notice(applied ? "Plain background restored." : "Background applied to your Platform account.");
        })));
      }
      if (purchase.note) card.append(element("p", purchase.note));
      return card;
    });
    renderList("rewards", cards, "Your fulfilled rewards will appear here.");
  }

  const isAdmin = await read(ref(db, `admins/${user.uid}`));
  byId("manage").hidden = isAdmin !== true;
  listen(creditRef(accountPath), value => {
    account = value || empty;
    byId("balance").textContent = formatCredits(account.balance);
    byId("use-balance").disabled = false;
    renderShop();
    renderRewards();
    renderHistory();
  });
  listen(creditRef(`achievements/${user.uid}`), renderAchievements);
  listen(creditRef("catalog"), value => {
    catalog = value || empty;
    renderShop();
  });
  listen(creditRef("sold"), value => {
    sold = value || empty;
    renderShop();
  });
  listen(ref(db, ".info/serverTimeOffset"), value => {
    offset = Number(value || 0);
    renderShop();
  });
  listen(preferences, value => {
    activeBackground = value?.creditBackground || "";
    renderRewards();
  });
  window.setInterval(() => { if (clock() >= nextBoundary) renderShop(); }, 1000);
});
