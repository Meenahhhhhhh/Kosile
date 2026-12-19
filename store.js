/* ==========================================
   KOSILE - store.js
   Saves everything in the browser (LocalStorage). No server.
   On first visit it makes about 12 weeks of dated SAMPLE records from
   data.js. After that, the saved copy is used.
   Needs data.js to be loaded first.
   ========================================== */

const Store = (function () {
  const KEY = "kosile.v1";   // the "kosile." start keeps us apart from other sites on the same address
  const VERSION = 1;

  let cache = null;          // the data, kept in memory while the page is open
  let memory = null;         // used only if the browser will not let us save
  let canSave = false;
  let notice = "";           // a message to show the user, if any

  // Test once whether the browser lets us save (private mode may not)
  try {
    window.localStorage.setItem(KEY + ".test", "1");
    window.localStorage.removeItem(KEY + ".test");
    canSave = true;
  } catch (e) {
    canSave = false;
  }


  /* ---------- Dates ----------
     Dates are text like "2026-12-18". Noon is used so clock changes
     never move a date by a day. */

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function dateToText(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function textToDate(s) {
    const p = s.split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12);
  }

  function todayText() { return dateToText(new Date()); }

  function addDays(s, n) {
    const d = textToDate(s);
    d.setDate(d.getDate() + n);
    return dateToText(d);
  }

  // How many days from a to b (negative if b is earlier)
  function daysBetween(a, b) {
    return Math.round((textToDate(b) - textToDate(a)) / 86400000);
  }

  // 0 = Sunday ... 6 = Saturday
  function weekday(s) { return textToDate(s).getDay(); }


  /* ---------- Sample history ----------
     A fixed "random" number maker, so the sample data is the same
     every time you reset. Judges see the same numbers you tested. */

  function makeRandom(seed) {
    let a = seed;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A whole number from min to max, both included
  function between(rand, min, max) {
    return min + Math.floor(rand() * (max - min + 1));
  }

  // Picks a product. Products with a bigger "weight" are picked more often.
  function pickProduct(rand) {
    let total = 0;
    SAMPLE_PRODUCTS.forEach(function (p) { total += p.weight; });
    let r = rand() * total;
    for (let i = 0; i < SAMPLE_PRODUCTS.length; i++) {
      r -= SAMPLE_PRODUCTS[i].weight;
      if (r <= 0) return SAMPLE_PRODUCTS[i];
    }
    return SAMPLE_PRODUCTS[0];
  }

  function upperFirst(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function pickFrom(rand, list) {
    return list[Math.floor(rand() * list.length)];
  }

  function earlier(a, b) { return a < b ? a : b; }   // dates as text compare correctly


  /* ---------- Building the sample data ----------
     records  = every sale. status is how the sale was made:
                "Paid" (cash) or "Owing" (on credit).
     debts    = one per credit sale, with its payments. The balance is
                always worked out: amount minus the payments.
     expenses = costs of running the stall (transport, levy ...)
     All money is whole naira. */

  function buildSample() {
    const today = todayText();
    const rand = makeRandom(20260);
    const data = { version: VERSION, seededOn: today, counter: 0, records: [], debts: [], expenses: [] };

    function newId(prefix) {
      data.counter += 1;
      return prefix + data.counter;
    }

    // 1. The debts people still owe now (from SAMPLE_DEBTS in data.js)
    SAMPLE_DEBTS.forEach(function (s) {
      const dueDate = addDays(today, -s.daysOverdue);
      const created = addDays(dueDate, -14);
      const m = s.item.match(/^(\d+)\s+(.*)$/);          // "2 bags of rice" -> 2 + "bags of rice"
      const debtId = newId("d");
      const payments = [];
      if (s.alreadyPaid) {
        payments.push({ id: newId("p"), date: earlier(addDays(created, 3), today), amount: s.alreadyPaid });
      }
      data.debts.push({ id: debtId, customer: s.customer, item: s.item, amount: s.amount,
                        createdDate: created, dueDate: dueDate, payments: payments });
      data.records.push({ id: newId("r"), date: created, item: upperFirst(m ? m[2] : s.item),
                          qty: m ? Number(m[1]) : "", amount: s.amount, cost: Math.round(s.amount * 0.82),
                          customer: s.customer, status: "Owing", debtId: debtId });
    });

    // 2. About 12 weeks of daily sales
    for (let ago = SAMPLE_WEEKS * 7 - 1; ago >= 0; ago--) {
      const date = addDays(today, -ago);
      if (weekday(date) === 0) continue;   // Sunday: market closed
      if (rand() < 0.08) continue;         // a day she forgot to write her records

      const salesToday = between(rand, 3, 6);
      for (let i = 0; i < salesToday; i++) {
        const p = pickProduct(rand);
        const qty = between(rand, p.minQty, p.maxQty);
        const amount = p.price * qty;
        // Credit sales only on older days, so those debts are already settled
        const onCredit = ago >= 30 && rand() < 0.12;
        const customer = (onCredit || rand() < 0.3) ? pickFrom(rand, SAMPLE_CUSTOMERS) : "";
        const record = { id: newId("r"), date: date, item: upperFirst(p.item), qty: qty, amount: amount,
                         cost: p.cost * qty, customer: customer, status: onCredit ? "Owing" : "Paid" };

        if (onCredit) {
          const late = rand() < 0.3;           // about 3 in 10 pay after the due date
          const twoParts = rand() < 0.25;      // about 1 in 4 pay in two parts
          const lastPaid = addDays(date, late ? between(rand, 16, 26) : between(rand, 4, 14));
          const payments = [];
          if (twoParts) {
            const first = Math.round(amount / 2);
            payments.push({ id: newId("p"), date: addDays(date, between(rand, 2, 3)), amount: first });
            payments.push({ id: newId("p"), date: lastPaid, amount: amount - first });
          } else {
            payments.push({ id: newId("p"), date: lastPaid, amount: amount });
          }
          record.debtId = newId("d");
          data.debts.push({ id: record.debtId, customer: customer, item: qty + " " + p.item, amount: amount,
                            createdDate: date, dueDate: addDays(date, 14), payments: payments });
        }
        data.records.push(record);
      }
    }

    // 3. Weekly running costs
    for (let ago = SAMPLE_WEEKS * 7 - 1; ago >= 0; ago--) {
      const date = addDays(today, -ago);
      SAMPLE_EXPENSES.forEach(function (e) {
        if (weekday(date) === e.weekday) {
          data.expenses.push({ id: newId("e"), date: date, label: e.label, amount: e.amount });
        }
      });
    }

    data.records.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
    return data;
  }

  /* ---------- Loading and saving ---------- */

  // Checks that saved data has the shape we expect
  function looksValid(d) {
    return d && d.version === VERSION &&
      Array.isArray(d.records) && Array.isArray(d.debts) && Array.isArray(d.expenses);
  }

  function writeToBrowser() {
    if (!canSave) { memory = cache; return false; }
    try {
      window.localStorage.setItem(KEY, JSON.stringify(cache));
      return true;
    } catch (e) {
      canSave = false;   // storage is full or blocked
      notice = "Your browser would not save the changes. They will be lost when you close this page.";
      return false;
    }
  }

  function load() {
    if (cache) return cache;

    let saved = null;
    if (canSave) {
      let text = null;
      try { text = window.localStorage.getItem(KEY); } catch (e) { text = null; }
      if (text) {
        try { saved = JSON.parse(text); } catch (e) { saved = null; }
        if (!looksValid(saved)) {
          // Keep a copy of what we could not read, then start fresh
          try { window.localStorage.setItem(KEY + ".backup", text); } catch (e) { /* ignore */ }
          saved = null;
          notice = "Your saved records could not be read, so the sample data was put back.";
        }
      }
    } else {
      notice = "This browser is not allowing saving (private mode?). You can still look around, but changes will be lost when you close the page.";
    }

    cache = saved || buildSample();
    if (!saved) writeToBrowser();
    return cache;
  }

  // Call after you change anything
  function save() {
    load();
    return writeToBrowser();
  }

  // Throw away everything and make the sample data again
  function reset() {
    cache = buildSample();
    writeToBrowser();
    return cache;
  }


  /* ---------- Debt helpers ----------
     The paid and balance amounts are always worked out from the payment
     list, never stored. That way they cannot get out of step. */

  function amountPaid(debt) {
    return debt.payments.reduce(function (sum, p) { return sum + p.amount; }, 0);
  }

  function balance(debt) {
    return Math.max(0, debt.amount - amountPaid(debt));
  }

  // Days late. Positive = late, 0 = due today, negative = not due yet.
  function daysOverdue(debt) {
    return daysBetween(debt.dueDate, todayText());
  }

  // Debts that still have a balance
  function openDebts() {
    return load().debts.filter(function (d) { return balance(d) > 0; });
  }


  /* ---------- Adding and changing records ---------- */

  function nextId(prefix) {
    const d = load();
    d.counter += 1;
    return prefix + d.counter;
  }

  // Adds one sale. If it is a credit sale (Owing) with an amount, a debt
  // is made too, due in 14 days. Call save() afterwards.
  function addRecord(r) {
    const d = load();
    const amount = Number(r.amount) || 0;
    const rec = {
      id: nextId("r"), date: r.date || todayText(), item: r.item || "",
      qty: r.qty === "" || r.qty === undefined ? "" : Number(r.qty),
      amount: amount, cost: r.cost === "" || r.cost === undefined ? "" : Number(r.cost),
      customer: r.customer || "", status: r.status === "Owing" ? "Owing" : "Paid"
    };
    if (rec.status === "Owing" && amount > 0) {
      rec.debtId = nextId("d");
      d.debts.push({ id: rec.debtId, customer: rec.customer || "Customer", item: rec.item || "goods",
                     amount: amount, createdDate: rec.date, dueDate: addDays(rec.date, 14), payments: [] });
    }
    d.records.push(rec);
    return rec;
  }

  // Removes a record (and its debt, if it has one). Call save() afterwards.
  function removeRecord(id) {
    const d = load();
    const rec = d.records.find(function (r) { return r.id === id; });
    if (!rec) return;
    d.records = d.records.filter(function (r) { return r.id !== id; });
    if (rec.debtId) d.debts = d.debts.filter(function (x) { return x.id !== rec.debtId; });
  }

  // Adds a payment to a debt. Returns an error text, or "" if all is fine.
  function addPayment(debtId, amount) {
    const d = load();
    const debt = d.debts.find(function (x) { return x.id === debtId; });
    amount = Number(amount);
    if (!debt) return "Debt not found.";
    if (!(amount > 0)) return "Type an amount above zero.";
    if (amount > balance(debt)) return "That is more than the balance of " + balance(debt) + ".";
    debt.payments.push({ id: nextId("p"), date: todayText(), amount: Math.round(amount) });
    return "";
  }

  // Takes away the last payment of a debt
  function undoPayment(debtId) {
    const debt = load().debts.find(function (x) { return x.id === debtId; });
    if (debt && debt.payments.length) debt.payments.pop();
  }


  /* ---------- A small bar at the bottom of every page ---------- */

  function showFooterControls() {
    const footer = document.querySelector(".site-footer");
    if (!footer) return;

    const bar = document.createElement("div");
    bar.className = "store-bar";

    const status = document.createElement("p");
    status.className = "store-status";
    status.setAttribute("role", "status");
    status.textContent = canSave
      ? "Records are saved on this phone or computer only."
      : "Saving is not available in this browser.";
    bar.appendChild(status);

    if (notice) {
      const warn = document.createElement("p");
      warn.className = "store-warning";
      warn.setAttribute("role", "alert");
      warn.textContent = notice;
      bar.appendChild(warn);
    }

    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn-link";
    button.textContent = "Reset to sample data";
    button.addEventListener("click", function () {
      if (window.confirm("Put back the sample data? Anything you added will be removed.")) {
        reset();
        window.location.reload();
      }
    });
    bar.appendChild(button);

    footer.appendChild(bar);
  }

  // The footer exists by the time this script runs (scripts sit at the bottom of the page)
  load();
  showFooterControls();


  /* ---------- What other files can use ---------- */

  return {
    get: load,
    save: save,
    reset: reset,
    canSave: function () { return canSave; },
    newId: function (prefix) { const d = load(); d.counter += 1; return prefix + d.counter; },
    today: todayText,
    addDays: addDays,
    daysBetween: daysBetween,
    weekday: weekday,
    amountPaid: amountPaid,
    balance: balance,
    daysOverdue: daysOverdue,
    openDebts: openDebts,
    addRecord: addRecord,
    removeRecord: removeRecord,
    addPayment: addPayment,
    undoPayment: undoPayment
  };
})();
