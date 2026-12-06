import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { getDatabase, ref, get, onValue } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export const creditRef = (path = "") => ref(db, path ? `credits/${path}` : "credits");
export const read = async reference => (await get(reference)).val();
export const byId = id => document.getElementById(id);

export const rewardTypes = {
  badge: "Profile badge",
  background: "Account background",
  revision: "Revision material",
  manual: "Admin fulfillment"
};

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Amman"
});
export const formatDate = value => dateFormat.format(value);
export const formatCredits = value => `${Number(value || 0).toLocaleString("en-GB")} credits`;
export const statusText = status => ({
  pending: "Awaiting fulfillment", fulfilled: "Fulfilled", refunded: "Refunded"
}[status] || status);

export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function action(label, onClick) {
  const button = element("button", label);
  button.type = "button";
  button.addEventListener("click", () => onClick(button));
  return button;
}

export function renderList(id, nodes, empty) {
  byId(id).replaceChildren(...(nodes.length ? nodes : [element("p", empty, "muted")]));
}

export function notice(message) {
  byId("notice").textContent = message;
}

export function listen(reference, callback) {
  return onValue(reference, snapshot => callback(snapshot.val()), () => {
    notice("Could not load Credits. Reload the page to try again.");
  });
}

export function start(setup, adminOnly = false) {
  onAuthStateChanged(getAuth(app), async user => {
    if (!user) return location.replace("index.html");
    try {
      if (adminOnly && (await read(ref(db, `admins/${user.uid}`))) !== true) {
        return location.replace("credits.html");
      }
      await setup(user);
      byId("content").hidden = false;
    } catch {
      notice("Could not open Credits. Reload the page to try again.");
    }
  });
}

export async function busy(button, task, report = notice) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    await task();
  } catch (error) {
    report(error.message || "The change could not be saved. Try again.");
  } finally {
    button.disabled = false;
  }
}
