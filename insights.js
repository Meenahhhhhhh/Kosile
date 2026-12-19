/* ==========================================
   KOSILE - insights.js
   Weekly profit and insights, worked out from the saved records.
   These are plain calculations (adding and comparing numbers).
   They are NOT AI. Needs data.js, store.js and app.js first.
   ========================================== */

const Insights = (function () {

  // The Monday of the week that holds this date (weeks run Monday to Sunday)
  function mondayOf(dateText) {
    const day = Store.weekday(dateText);            // 0 = Sunday
    return Store.addDays(dateText, day === 0 ? -6 : 1 - day);
  }

  function sum(list, field) {
    return list.reduce(function (t, x) { return t + (Number(x[field]) || 0); }, 0);
  }

  function hasCost(r) { return r.cost !== "" && r.cost !== undefined && r.cost !== null; }

  // Everything about one week. start = a Monday like "2026-12-14"
  function week(start) {
    const end = Store.addDays(start, 6);
    const data = Store.get();
    const inWeek = function (x) { return x.date >= start && x.date <= end; };

    const sales = data.records.filter(inWeek);
    const costed = sales.filter(hasCost);
    const expenses = data.expenses.filter(inWeek);

    const salesTotal = sum(sales, "amount");
    const costedSales = sum(costed, "amount");
    const goodsCost = sum(costed, "cost");
    const expenseTotal = sum(expenses, "amount");

    // Money that really came in: cash sales plus payments on debts this week
    const cashSales = sum(sales.filter(function (r) { return r.status !== "Owing"; }), "amount");
    let paymentsIn = 0;
    data.debts.forEach(function (d) {
      d.payments.forEach(function (p) { if (inWeek(p)) paymentsIn += p.amount; });
    });

    const creditSales = sales.filter(function (r) { return r.status === "Owing"; });
    let stillOwed = 0;
    creditSales.forEach(function (r) {
      const debt = data.debts.find(function (d) { return d.id === r.debtId; });
      if (debt) stillOwed += Store.balance(debt);
    });

    return {
      start: start, end: end, sales: sales, expenses: expenses,
      salesTotal: salesTotal, count: sales.length, costedCount: costed.length,
      goodsCost: goodsCost, expenseTotal: expenseTotal,
      profit: (costedSales - goodsCost) - expenseTotal,       // sales - cost of goods - expenses
      cashIn: cashSales + paymentsIn, creditTotal: sum(creditSales, "amount"), stillOwed: stillOwed
    };
  }

  // Simple "what stands out" notes. Each one says the numbers behind it.
  function insights(w, previous) {
    const notes = [];
    if (w.count === 0) return ["No sales were recorded this week."];

    // Best selling item and thinnest margin
    const byItem = {};
    w.sales.forEach(function (r) {
      const name = (r.item || "Unnamed").toLowerCase();
      const x = byItem[name] || (byItem[name] = { name: name, sales: 0, profit: 0, costedSales: 0 });
      x.sales += r.amount;
      if (hasCost(r)) { x.profit += r.amount - r.cost; x.costedSales += r.amount; }
    });
    const items = Object.keys(byItem).map(function (k) { return byItem[k]; });
    items.sort(function (a, b) { return b.sales - a.sales; });
    notes.push("Best seller: " + items[0].name + " brought in " + formatNaira(items[0].sales) + ".");

    const withMargin = items.filter(function (x) { return x.costedSales > 0; });
    if (withMargin.length > 1) {
      withMargin.sort(function (a, b) { return (a.profit / a.costedSales) - (b.profit / b.costedSales); });
      const low = withMargin[0];
      notes.push("Thinnest profit: " + low.name + " leaves about " + Math.round(low.profit / low.costedSales * 100) +
        "% after cost. Check its price.");
    }

    const creditShare = w.salesTotal > 0 ? Math.round(w.creditTotal / w.salesTotal * 100) : 0;
    notes.push(creditShare + "% of this week's sales (" + formatNaira(w.creditTotal) + ") were on credit.");

    const open = Store.openDebts();
    if (open.length) {
      open.sort(function (a, b) { return Store.balance(b) - Store.balance(a); });
      notes.push("Biggest balance owed now: " + open[0].customer + ", " + formatNaira(Store.balance(open[0])) + ".");
    }

    const byDay = {};
    w.sales.forEach(function (r) { byDay[r.date] = (byDay[r.date] || 0) + r.amount; });
    const bestDay = Object.keys(byDay).sort(function (a, b) { return byDay[b] - byDay[a]; })[0];
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    notes.push("Best day: " + dayNames[Store.weekday(bestDay)] + " with " + formatNaira(byDay[bestDay]) + ".");

    if (previous && previous.salesTotal > 0) {
      const change = Math.round((w.salesTotal - previous.salesTotal) / previous.salesTotal * 100);
      notes.push("Sales are " + (change >= 0 ? "up " : "down ") + Math.abs(change) + "% on the week before (" +
        formatNaira(previous.salesTotal) + ").");
    }
    return notes;
  }

  return { mondayOf: mondayOf, week: week, insights: insights };
})();


/* ------------------------------------------
   THE WEEKLY PAGE
   ------------------------------------------ */

function startWeeklyPage() {
  const box = document.getElementById("week-box");
  if (!box) return;   // not the Weekly page

  const thisMonday = Insights.mondayOf(Store.today());
  let start = thisMonday;

  // One line: a label, a value and an optional small note
  function line(label, value, note) {
    const row = document.createElement("div");
    row.className = "week-row";
    const l = document.createElement("span");
    l.textContent = label;
    const v = document.createElement("strong");
    v.textContent = value;
    row.appendChild(l);
    row.appendChild(v);
    if (note) {
      const n = document.createElement("small");
      n.textContent = note;
      row.appendChild(n);
    }
    return row;
  }

  function unique(v, i, a) { return a.indexOf(v) === i; }

  function show() {
    const w = Insights.week(start);
    const previous = Insights.week(Store.addDays(start, -7));

    document.getElementById("week-title").textContent = "Week of " + w.start + " to " + w.end;
    document.getElementById("next-week").disabled = start >= thisMonday;

    const figures = document.getElementById("week-figures");
    figures.textContent = "";
    figures.appendChild(line("Sales", formatNaira(w.salesTotal), w.count + " sales recorded"));
    figures.appendChild(line("Cost of goods", "- " + formatNaira(w.goodsCost)));
    figures.appendChild(line("Running costs", "- " + formatNaira(w.expenseTotal),
      w.expenses.map(function (e) { return e.label; }).filter(unique).join(", ")));
    const profit = line("Profit", (w.profit < 0 ? "-" : "") + formatNaira(Math.abs(w.profit)));
    profit.classList.add("week-profit");
    figures.appendChild(profit);

    document.getElementById("week-formula").textContent =
      "Profit = sales - cost of goods - running costs. It counts " + w.costedCount + " of " + w.count +
      " sales that have a cost." + (w.costedCount < w.count ? " Sales with no cost are left out of profit." : "");

    const cash = document.getElementById("week-cash");
    cash.textContent = "";
    cash.appendChild(line("Cash received", formatNaira(w.cashIn), "Cash sales plus payments from customers"));
    cash.appendChild(line("Sold on credit", formatNaira(w.creditTotal)));
    cash.appendChild(line("Still owed from these", formatNaira(w.stillOwed)));

    const list = document.getElementById("week-notes");
    list.textContent = "";
    Insights.insights(w, previous).forEach(function (t) {
      const li = document.createElement("li");
      li.textContent = t;
      list.appendChild(li);
    });
  }

  document.getElementById("prev-week").addEventListener("click", function () {
    start = Store.addDays(start, -7);
    show();
  });
  document.getElementById("next-week").addEventListener("click", function () {
    start = Store.addDays(start, 7);
    show();
  });
  window.kosileWeekStart = function () { return start; };
  show();
}

startWeeklyPage();

