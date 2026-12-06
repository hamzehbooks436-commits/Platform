import {
  ref, push, onValue, runTransaction, serverTimestamp, set
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-database.js";
import {
  db, creditRef, read, byId, rewardTypes, formatDate, formatCredits, statusText,
  element, action, renderList, notice, listen, start, busy
} from "./credits-data.js?v=achievements";
import { levels, levelTitle, trophies, trophyGroups } from "./credit-achievements.js";

const root = creditRef();
const empty = {};
const jordanDateTime = value => value ? Date.parse(value + "+03:00") : 0;
const toLocalInput = value => value ? new Date(value + 3 * 3600000).toISOString().slice(0, 16) : "";
const validAmount = value => Number.isSafeInteger(value) && value > 0 && value <= 1000000000;
const validLimit = value => value === 0 || validAmount(value);

async function transact(change) {
  let issue;
  const result = await runTransaction(root, value => {
    issue = null;
    try {
      const state = value || {};
      change(state);
      // The checkout marker describes a single sale, never an administrative transaction.
      delete state.checkout;
      return state;
    } catch (error) {
      issue = error;
      return undefined;
    }
  }, { applyLocally: false });
  if (!result.committed) throw issue || new Error("The change could not be saved. Try again.");
}

start(async user => {
  const selected = new Set();
  let users = empty;
  let shop = empty;
  let editingId = null;
  let orderAction = null;
  const editor = byId("editor");
  const adjust = byId("adjust");
  const orderDialog = byId("order-dialog");
  const orderForm = byId("order-form");
  const achievementAccount = byId("achievement-account");
  const levelForm = byId("assign-level");
  const trophyForm = byId("award-trophy");
  const clearLevel = byId("clear-level");
  const achievementStatus = message => { byId("achievement-status").textContent = message; };
  const awardRecord = note => ({ at: serverTimestamp(), ...(note ? { note } : {}) });
  const selectedAchievements = () => shop.achievements?.[achievementAccount.value] || empty;

  levelForm.elements.number.replaceChildren(new Option("Choose a level", ""), ...levels.map((_, index) =>
    new Option(levelTitle(index + 1), String(index + 1))));

  function accountName(uid) {
    const profile = users[uid]?.profile;
    if (!profile) return uid === user.uid ? "Your admin account" : uid;
    if (profile.name && profile.username) return `${profile.name} (@${profile.username})`;
    return profile.name || profile.username || uid;
  }

  function renderAccounts() {
    const query = byId("account-search").value.trim().toLowerCase();
    const ids = accountIds();
    const entries = ids.sort((a, b) => accountName(a).localeCompare(accountName(b)))
      .filter(uid => accountName(uid).toLowerCase().includes(query)).map(uid => {
        const label = element("label", null, "check");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = selected.has(uid);
        checkbox.addEventListener("change", () => {
          if (checkbox.checked) selected.add(uid);
          else selected.delete(uid);
          byId("selected").textContent = `${selected.size} selected`;
        });
        label.append(checkbox, element("span", `${accountName(uid)} · ${formatCredits(shop.accounts?.[uid]?.balance)}`));
        return label;
      });
    renderList("accounts", entries, "No matching accounts.");
    byId("selected").textContent = `${selected.size} selected`;
  }

  function accountIds() {
    return [...new Set([user.uid, ...Object.keys(users), ...Object.keys(shop.accounts || empty),
      ...Object.keys(shop.achievements || empty)])];
  }

  function renderAchievementAccounts() {
    const uid = achievementAccount.value;
    const ids = accountIds().sort((a, b) => accountName(a).localeCompare(accountName(b)));
    achievementAccount.replaceChildren(new Option("Choose an account", ""), ...ids.map(id => new Option(accountName(id), id)));
    achievementAccount.value = ids.includes(uid) ? uid : "";
    renderAchievements();
  }

  function renderAchievements() {
    const uid = achievementAccount.value;
    byId("achievement-controls").hidden = !uid;
    if (!uid) return;
    const { level, trophies: awarded = empty } = selectedAchievements();
    byId("assigned-level").textContent = level ? [levelTitle(level.number), formatDate(level.at), level.note].filter(Boolean).join(" · ") :
      "No level assigned.";
    clearLevel.hidden = !level;

    const picker = trophyForm.elements.trophy;
    const selectedTrophy = picker.value;
    picker.replaceChildren(new Option(trophies.every(trophy => awarded[trophy.id]) ? "All trophies awarded" : "Choose a trophy", ""));
    for (const group of trophyGroups) {
      const available = group.trophies.filter(trophy => !awarded[trophy.id]);
      if (!available.length) continue;
      const options = element("optgroup");
      options.label = group.name;
      options.append(...available.map(trophy => new Option(trophy.name, trophy.id)));
      picker.append(options);
    }
    if ([...picker.options].some(option => option.value === selectedTrophy)) picker.value = selectedTrophy;

    const cards = trophies.filter(trophy => awarded[trophy.id]).map(trophy => {
      const award = awarded[trophy.id];
      const card = row(trophy.name, [formatDate(award.at), award.note].filter(Boolean).join(" · "));
      card.append(action(`Remove ${trophy.name}`, button => {
        if (!window.confirm(`Remove ${trophy.name} from ${accountName(uid)}?`)) return;
        return busy(button, () => removeAchievement(uid, `trophies/${trophy.id}`, award, `${trophy.name} removed`), achievementStatus);
      }));
      return card;
    });
    renderList("awarded-trophies", cards, "This account has no trophies yet.");
  }

  async function removeAchievement(uid, path, expected, message) {
    const result = await runTransaction(creditRef(`achievements/${uid}/${path}`), current =>
      current?.at === expected.at && current.note === expected.note && current.number === expected.number ? null : undefined,
    { applyLocally: false });
    if (!result.committed) throw new Error("This award changed. Check its current details and try again.");
    achievementStatus(`${message} for ${accountName(uid)}.`);
  }

  achievementAccount.addEventListener("change", () => {
    levelForm.reset();
    trophyForm.reset();
    achievementStatus("");
    renderAchievements();
  });

  levelForm.addEventListener("submit", event => {
    event.preventDefault();
    void busy(event.submitter, async () => {
      const uid = achievementAccount.value;
      const number = Number(levelForm.elements.number.value);
      if (!uid || !levels[number - 1]) throw new Error("Choose an account and a level.");
      const note = levelForm.elements.note.value.trim();
      await set(creditRef(`achievements/${uid}/level`), { number, ...awardRecord(note) });
      if (uid === achievementAccount.value && note === levelForm.elements.note.value.trim()) levelForm.elements.note.value = "";
      achievementStatus(`${levelTitle(number)} assigned to ${accountName(uid)}.`);
    }, achievementStatus);
  });

  clearLevel.addEventListener("click", () => {
    const uid = achievementAccount.value;
    const { level } = selectedAchievements();
    if (!uid || !level || !window.confirm(`Clear the level for ${accountName(uid)}?`)) return;
    void busy(clearLevel, () => removeAchievement(uid, "level", level, "Level cleared"), achievementStatus);
  });

  trophyForm.addEventListener("submit", event => {
    event.preventDefault();
    void busy(event.submitter, async () => {
      const uid = achievementAccount.value;
      const trophy = trophies.find(item => item.id === trophyForm.elements.trophy.value);
      if (!uid || !trophy) throw new Error("Choose an account and a trophy.");
      const note = trophyForm.elements.note.value.trim();
      const result = await runTransaction(creditRef(`achievements/${uid}/trophies/${trophy.id}`),
        current => current ? undefined : awardRecord(note), { applyLocally: false });
      if (!result.committed) throw new Error("This account already has that trophy.");
      if (uid === achievementAccount.value && note === trophyForm.elements.note.value.trim()) trophyForm.elements.note.value = "";
      achievementStatus(`${trophy.name} awarded to ${accountName(uid)}.`);
    }, achievementStatus);
  });

  function row(title, info) {
    const card = element("article", null, "row");
    const description = element("div");
    description.append(element("h3", title), element("p", info, "muted"));
    card.append(description);
    return card;
  }

  function updateTypeFields() {
    const bg = editor.elements.type.value === "background";
    const revision = editor.elements.type.value === "revision";
    byId("background-fields").hidden = !bg;
    byId("revision-fields").hidden = !revision;
    editor.elements.url.disabled = !revision;
  }

  function closeEditor() {
    editingId = null;
    editor.reset();
    editor.elements.type.disabled = false;
    byId("editor-heading").textContent = "Add an item";
    byId("cancel-edit").hidden = true;
    updateTypeFields();
  }

  function editItem(id, item) {
    editingId = id;
    const reward = shop.rewards?.[id] || empty;
    for (const field of ["title", "description", "price", "type"]) editor.elements[field].value = item[field] ?? "";
    for (const field of ["stock", "limit"]) editor.elements[field].value = item[field] || "";
    for (const field of ["startsAt", "endsAt"]) editor.elements[field].value = toLocalInput(item[field]);
    editor.elements.active.checked = item.active;
    editor.elements.colorStart.value = reward.colorStart || "#fff1d6";
    editor.elements.colorEnd.value = reward.colorEnd || "#e0efff";
    editor.elements.material.value = reward.material || "";
    editor.elements.url.value = reward.url || "";
    editor.elements.type.disabled = (shop.sold?.[id] || 0) > 0;
    byId("editor-heading").textContent = "Edit item";
    byId("cancel-edit").hidden = false;
    updateTypeFields();
    editor.elements.title.focus();
  }

  function renderItems() {
    const items = Object.entries(shop.catalog || empty).sort(([, a], [, b]) => a.title.localeCompare(b.title));
    renderList("items", items.map(([id, item]) => {
      const now = Date.now();
      const status = !item.active ? "Hidden" : item.startsAt > now ? "Scheduled" :
        item.endsAt && item.endsAt <= now ? "Ended" : "Listed";
      const details = [
        status, rewardTypes[item.type], formatCredits(item.price),
        `${shop.sold?.[id] || 0}${item.stock ? `/${item.stock}` : ""} sold`,
        item.limit && `Limit ${item.limit} per account`,
        item.startsAt && `Starts ${formatDate(item.startsAt)}`,
        item.endsAt && `Ends ${formatDate(item.endsAt)}`
      ].filter(Boolean).join(" · ");
      const card = row(item.title, details);
      card.append(action("Edit", () => editItem(id, item)));
      return card;
    }), "No shop items yet.");
  }

  function openOrder(mode, uid, id, purchase) {
    orderAction = { mode, uid, id };
    orderForm.reset();
    byId("order-title").textContent = mode === "refund" ? "Refund purchase" : "Fulfill purchase";
    byId("order-summary").textContent = `${purchase.title} · ${accountName(uid)} · ${formatCredits(purchase.price)}`;
    byId("order-submit").textContent = mode === "refund" ? "Issue refund" : "Mark fulfilled";
    orderDialog.showModal();
  }

  function renderOrders() {
    const filter = byId("purchase-filter").value;
    const purchases = Object.entries(shop.accounts || empty).flatMap(([uid, account]) =>
      Object.entries(account.purchases || empty).map(([id, purchase]) => ({ uid, id, purchase })));
    purchases.sort((a, b) => b.purchase.at - a.purchase.at);
    const cards = purchases.filter(({ purchase }) => filter === "all" || purchase.status === filter)
      .map(({ uid, id, purchase }) => {
        const details = [
          accountName(uid), formatDate(purchase.at), statusText(purchase.status), formatCredits(purchase.price),
          purchase.fulfilledAt && `Fulfilled ${formatDate(purchase.fulfilledAt)}`,
          purchase.refundedAt && `Refunded ${formatDate(purchase.refundedAt)}`
        ].filter(Boolean).join(" · ");
        const card = row(purchase.title, details);
        for (const note of [purchase.note, purchase.refundNote]) {
          if (note) card.firstElementChild.append(element("p", note));
        }
        const controls = element("div", null, "actions");
        if (purchase.status === "pending") controls.append(action("Fulfill", () => openOrder("fulfill", uid, id, purchase)));
        if (purchase.status !== "refunded") controls.append(action("Refund", () => openOrder("refund", uid, id, purchase)));
        card.append(controls);
        return card;
      });
    renderList("orders", cards, "No purchases match this status.");
  }

  function renderAdjustments() {
    const entries = Object.entries(shop.accounts || empty).flatMap(([uid, account]) =>
      Object.values(account.adjustments || empty).map(entry => ({ uid, ...entry })));
    entries.sort((a, b) => b.at - a.at);
    renderList("adjustments", entries.map(entry => row(
      `${entry.amount > 0 ? "+" : ""}${formatCredits(entry.amount)} · ${accountName(entry.uid)}`,
      `${entry.reason} · ${formatDate(entry.at)} · By ${accountName(entry.adminUid)}`
    )), "No credit adjustments yet.");
  }

  byId("account-search").addEventListener("input", renderAccounts);
  byId("purchase-filter").addEventListener("change", renderOrders);
  editor.elements.type.addEventListener("change", updateTypeFields);
  byId("cancel-edit").addEventListener("click", closeEditor);
  byId("order-cancel").addEventListener("click", () => orderDialog.close());
  orderDialog.addEventListener("cancel", event => { if (byId("order-submit").disabled) event.preventDefault(); });
  updateTypeFields();

  adjust.addEventListener("submit", event => {
    event.preventDefault();
    void busy(event.submitter, async () => {
      const ids = [...selected];
      const amount = Number(adjust.elements.amount.value);
      const reason = adjust.elements.reason.value.trim();
      if (!ids.length) throw new Error("Select at least one account.");
      if (!validAmount(amount) || !reason) throw new Error("Enter a whole number of credits and a reason.");
      const delta = adjust.elements.action.value === "deduct" ? -amount : amount;
      const id = push(creditRef("accounts")).key;
      await transact(state => {
        state.accounts ||= {};
        for (const uid of ids) {
          const account = state.accounts[uid] ||= {};
          if (account.adjustments?.[id]) continue;
          const balance = (account.balance || 0) + delta;
          if (balance < 0) throw new Error(`${accountName(uid)} has insufficient credits. No balances were changed.`);
          if (!Number.isSafeInteger(balance)) throw new Error("The resulting balance is too large.");
          account.balance = balance;
          account.adjustments ||= {};
          account.adjustments[id] = { amount: delta, reason, at: serverTimestamp(), adminUid: user.uid };
        }
      });
      adjust.elements.amount.value = "";
      adjust.elements.reason.value = "";
      notice(`Balances updated for ${ids.length} ${ids.length === 1 ? "account" : "accounts"}.`);
    });
  });

  editor.addEventListener("submit", event => {
    event.preventDefault();
    void busy(event.submitter, async () => {
      const input = editor.elements;
      const id = editingId || push(creditRef("catalog")).key;
      const item = {
        title: input.title.value.trim(), description: input.description.value.trim(), type: input.type.value,
        price: Number(input.price.value), stock: Number(input.stock.value), limit: Number(input.limit.value),
        startsAt: jordanDateTime(input.startsAt.value), endsAt: jordanDateTime(input.endsAt.value),
        active: input.active.checked
      };
      if (!item.title || !validAmount(item.price) || !validLimit(item.stock) || !validLimit(item.limit)) {
        throw new Error("Enter an item name, a whole-number price, and valid stock and purchase limits.");
      }
      if (!Number.isFinite(item.startsAt) || !Number.isFinite(item.endsAt) ||
          (item.startsAt && item.endsAt && item.endsAt <= item.startsAt)) {
        throw new Error("The end time must be later than the start time.");
      }
      let reward = null;
      if (item.type === "background") reward = { colorStart: input.colorStart.value, colorEnd: input.colorEnd.value };
      if (item.type === "revision") {
        const material = input.material.value.trim();
        const url = input.url.value.trim();
        if (!material && !url) throw new Error("Add revision material or a link.");
        if (url && !/^https:\/\//i.test(url)) throw new Error("Use an HTTPS link for revision material.");
        reward = { material, url };
      }
      await transact(state => {
        const sold = state.sold?.[id] || 0;
        if (item.stock && item.stock < sold) throw new Error(`This item already has ${sold} sales. Increase its stock or hide it.`);
        if (sold && item.type !== state.catalog?.[id]?.type) throw new Error("Keep the original reward type while purchases are active.");
        state.catalog ||= {};
        state.rewards ||= {};
        state.catalog[id] = item;
        if (reward) state.rewards[id] = reward;
        else delete state.rewards[id];
      });
      closeEditor();
      notice(`${item.title} saved.`);
    });
  });

  orderForm.addEventListener("submit", event => {
    event.preventDefault();
    void busy(event.submitter, async () => {
      const { mode, uid, id } = orderAction;
      const note = orderForm.elements.note.value.trim();
      byId("order-cancel").disabled = true;
      try {
        await transact(state => {
          const account = state.accounts?.[uid];
          const purchase = account?.purchases?.[id];
          if (!purchase || purchase.status === "refunded") throw new Error("This purchase is no longer eligible.");
          if (mode === "fulfill") {
            if (purchase.status !== "pending") throw new Error("This purchase has already been fulfilled.");
            purchase.status = "fulfilled";
            purchase.fulfilledAt = serverTimestamp();
            if (note) purchase.note = note;
            return;
          }
          const { itemId, price } = purchase;
          const count = account.counts?.[itemId] || 0;
          const sold = state.sold?.[itemId] || 0;
          const balance = (account.balance || 0) + price;
          if (!count || !sold || !Number.isSafeInteger(balance)) throw new Error("The purchase and balance could not be reconciled.");
          account.balance = balance;
          account.counts[itemId] = count - 1;
          state.sold[itemId] = sold - 1;
          purchase.status = "refunded";
          purchase.refundedAt = serverTimestamp();
          if (note) purchase.refundNote = note;
        });
        orderDialog.close();
        notice(mode === "refund" ? "Purchase refunded and credits returned." : "Purchase marked fulfilled.");
      } catch (error) {
        orderDialog.close();
        throw error;
      } finally {
        byId("order-cancel").disabled = false;
      }
    });
  });

  users = await read(ref(db, "users")) || empty;
  // Keep this subscription active so transactions start with the current shop state.
  await new Promise((resolve, reject) => {
    onValue(root, snapshot => {
      shop = snapshot.val() || empty;
      renderAccounts();
      renderAchievementAccounts();
      renderItems();
      renderOrders();
      renderAdjustments();
      resolve();
    }, reject);
  });
  listen(ref(db, "users"), value => {
    users = value || empty;
    renderAccounts();
    renderAchievementAccounts();
    renderOrders();
    renderAdjustments();
  });
});
