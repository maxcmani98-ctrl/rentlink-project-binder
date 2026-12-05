import {actors, billingDay, daily, mutate, seed, view} from "./ledger.js";

// Project sites on the same github.io hostname share an origin. Include the path
// so a second Rentfolio repository starts with its own classroom records.
const site = new URL("../", import.meta.url).pathname;
const databaseName = "rentfolio-pages-v1:" + site;
export const roleKey = databaseName + ":role";
let connection;
function openStore() {
  if (!connection) {
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore("demo");
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        resolve(db);
      };
      request.onerror = () => reject(new Error("Allow browser storage for this site to open the demo."));
    }).catch(error => { connection = undefined; throw error; });
  }
  return connection;
}

// A read/write transaction serializes the balance check, payment and receipt
// across tabs. Only report success after IndexedDB confirms the commit.
export async function workspace(selected, action) {
  const db = await openStore();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("demo", "readwrite");
    const store = tx.objectStore("demo");
    const request = store.get("portfolio");
    let result, failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error("The browser could not save your changes."));
    request.onsuccess = () => {
      try {
        const now = new Date(), day = billingDay(now);
        let records = request.result || seed(day);
        const actorList = actors(records);
        const actor = selected ? actorList.find(a => a.id === selected.id && a.role === selected.role) : actorList[0];
        if (!actor) throw new Error("This demo role is no longer available. Retry to open the owner workspace.");
        if (action?.action === "reset") {
          if (actor.role !== "owner") throw new Error("Open the owner workspace to reset the demo.");
          records = seed(day);
          daily(records, day);
          result = {};
        } else {
          const newDay = records.lastCheck !== day;
          if (newDay && action?.action !== "run") daily(records, day);
          result = action ? mutate(records, actor, action, now, day) : view(records, actor, day);
          if (!action && !newDay && request.result) return;
        }
        store.put(records, "portfolio");
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
  });
}
