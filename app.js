/* ==========================================
   KOSILE - app.js
   Screen 1: Add Records
   Reads a sentence (English or Pidgin) and fills an editable table.
   This is simple word-matching, NOT real AI. The trader can always fix
   any box in the table.
   ========================================== */


/* ------------------------------------------
   PART 1: WORD LISTS
   Add more words to these lists to teach Kosile new words.
   ------------------------------------------ */

// Words that measure things: "3 bags", "2 congo", "5 tubers"
const UNITS = [
  "bag", "bags", "congo", "congos", "tin", "tins", "paint", "derica",
  "basket", "baskets", "piece", "pieces", "pcs", "carton", "cartons",
  "crate", "crates", "kg", "bunch", "bunches", "tuber", "tubers",
  "pack", "packs", "sachet", "sachets", "bottle", "bottles", "cup", "cups",
  "mudu", "dozen", "set", "sets", "yard", "yards", "bundle", "bundles",
  "gallon", "gallons", "litre", "litres", "liter", "liters"
];

// If the sentence matches any of these, the status is "Owing".
// (Everything else is "Paid".)
const OWING_PATTERNS = [
  /\bowe[sd]?\b/,          // owe, owes, owed (also "dey owe" in Pidgin)
  /\bowing\b/,
  /\bcredit\b/,            // "on credit"
  /\bdebt\b/,
  /\bbalance\b/,
  /\bborrow/,
  /\bnever (don )?pay/,    // Pidgin: "e never pay"
  /\bno (don )?pay/,       // Pidgin: "e no pay"
  /\bnot pay/,
  /\byet to pay/,
  /\bgo pay\b/,            // Pidgin: "he go pay later"
  /\bpay later/,
  /\bpay back/,
  /\bremain/,              // Pidgin: "e remain 5,000"
  /\bnever finish/         // Pidgin: "e never finish pay"
];

// Words that show where the customer's name ends: "Mama Tunde OWES"
const CUSTOMER_VERB = /\b(?:owes?|owed|owing|paid|pays?|borrow\w*|bought|buys?|collect\w*|remain\w*)\b/i;

// Small words that are NOT part of a customer's name
const NAME_STRIP = [
  "sold", "sell", "sells", "selling", "i", "we", "dey", "de", "don", "still",
  "never", "no", "e", "he", "she", "na", "and", "also", "am", "say", "wey",
  "has", "have", "is", "was", "me", "my", "just", "go", "please", "abeg",
  "for", "to", "on", "credit", "cash"
];

// Small words that are NOT part of the item name
const ITEM_STRIP = [
  "sold", "sell", "sells", "selling", "sale", "bought", "buy", "buys",
  "i", "we", "me", "my", "us", "for", "to", "at", "on", "from", "with",
  "credit", "cash", "dey", "de", "don", "na", "am", "wey", "say", "give",
  "paid", "pay", "pays", "owe", "owes", "owed", "owing", "never", "no",
  "e", "he", "she", "still", "balance", "later", "yet", "go", "only",
  "remaining", "remain", "collect", "collected", "borrow", "borrowed",
  "naira", "ngn", "also", "please", "abeg", "some", "just", "each", "apiece"
];

// Finds numbers like 3, 45,000, N45000, ₦45,000, 5k, 20000 naira
const NUMBER_REGEX = /(₦|\bn(?=\d))?\s?(\d[\d,]*(?:\.\d+)?)\s?(k\b|naira\b)?/gi;

// Where to cut a sentence into pieces: comma (but not inside 45,000), ";",
// full stop, new line, or the words "and", "but", "den", "then", "plus"
const CLAUSE_SPLIT = /,(?!\d{3})|;|\.(?!\d)|\n|\s+(?:and|but|den|then|plus)\s+/i;

// A price per item: "15,000 each", "15,000 per bag". Kosile saves the TOTAL.
const PER_PRICE = /\b(?:each|apiece|per\s+[a-z]+)\b/i;

// Selling words. Used to join "sold rice" + "beans 5000" into "rice and beans".
const SALE_WORDS = /\b(?:sold|sell|sells|selling|bought|buy|buys)\b/i;


/* ------------------------------------------
   PART 2: THE SENTENCE READER
   ------------------------------------------ */

// Turns "mama tunde" into "Mama Tunde"
function titleCase(word) {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/* ------------------------------------------
   PART 1b: PIDGIN AND YORUBA HELPER
   Before reading, the sentence is "normalised": tone marks and dots are
   removed (e.g. "ẹ" becomes "e") and a short list of Yoruba words and
   number words is swapped for English ones. This is a word list, NOT AI.
   Customer names lose their tone marks too. Have a native speaker check
   and extend these lists.
   ------------------------------------------ */

const YO_NUMBERS = { kan: 1, meji: 2, meta: 3, merin: 4, marun: 5, mefa: 6, meje: 7, mejo: 8, mesan: 9, mewa: 10 };
const YO_TENS = { ogun: 20, ogbon: 30, ogoji: 40, aadota: 50 };
const EN_NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

// [pattern, replacement]. Longer phrases come first.
const YO_WORDS = [
  [/\bmo ta\b/gi, "sold"], [/\bmo ra\b/gi, "bought"], [/\bta\b/gi, "sold"], [/\bra\b/gi, "bought"],
  [/\bko ti san\b/gi, "never pay"], [/\bje mi ni\b/gi, "owes me"], [/\b(?:o |e )?ti san\b/gi, "paid"],
  [/\bepo pupa\b/gi, "palm oil"], [/\bapo\b/gi, "bags"], [/\biresi\b/gi, "rice"], [/\bewa\b/gi, "beans"],
  [/\bisu\b/gi, "yam"], [/\bogede\b/gi, "plantain"], [/\beyin\b/gi, "eggs"], [/\beja\b/gi, "fish"],
  [/\btomati\b/gi, "tomatoes"], [/\bata\b/gi, "pepper"], [/\bagbado\b/gi, "maize"]
];

function normalizeSentence(text) {
  // 1. Remove tone marks and under-dots: ẹ -> e, ọ -> o, ṣ -> s, à -> a
  let s = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  // 2. English number words: "twenty thousand" -> 20000, "twenty five thousand" -> 25000
  const enNames = Object.keys(EN_NUMBERS).join("|");
  s = s.replace(new RegExp("\\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -](one|two|three|four|five|six|seven|eight|nine)\\s+thousand\\b", "gi"),
    function (m, a, b) { return String((EN_NUMBERS[a.toLowerCase()] + EN_NUMBERS[b.toLowerCase()]) * 1000); });
  s = s.replace(new RegExp("\\b(" + enNames + ")\\s+thousand\\b", "gi"),
    function (m, a) { return String(EN_NUMBERS[a.toLowerCase()] * 1000); });

  // 3. Yoruba thousands: "ogun egberun" = 20000, "egberun marun" = 5000, "egberun" = 1000
  const yoNums = Object.keys(YO_NUMBERS).join("|");
  s = s.replace(new RegExp("\\b(ogun|ogbon|ogoji|aadota)\\s+egberun\\b", "gi"),
    function (m, a) { return String(YO_TENS[a.toLowerCase()] * 1000); });
  s = s.replace(new RegExp("\\begberun\\s+(" + yoNums + ")\\b", "gi"),
    function (m, a) { return String(YO_NUMBERS[a.toLowerCase()] * 1000); });
  s = s.replace(/\begberun\b/gi, "1000");

  // 4. Yoruba words
  YO_WORDS.forEach(function (pair) { s = s.replace(pair[0], pair[1]); });

  // 5. Yoruba puts the number after the item: "bags rice meta" -> "3 bags rice"
  s = s.replace(new RegExp("\\b(" + UNITS.join("|") + ")\\s+(?:([a-z]+)\\s+)?(" + yoNums + ")\\b", "gi"),
    function (m, unit, mid, num) {
      return YO_NUMBERS[num.toLowerCase()] + " " + unit + (mid ? " " + mid : "");
    });
  // Same, for product names: "yam marun" -> "5 yam"
  s = s.replace(new RegExp("\\b(rice|beans|yam|plantain|eggs|fish|tomatoes|pepper|maize|garri)\\s+(" + yoNums + ")\\b", "gi"),
    function (m, product, num) { return YO_NUMBERS[num.toLowerCase()] + " " + product; });
  return s;
}

// Takes the whole sentence and returns a list of records.
// Each record looks like: { item, qty, amount, customer, status }
function parseSentence(sentence) {
  sentence = normalizeSentence(sentence);
  const pieces = sentence.split(CLAUSE_SPLIT);
  const records = [];

  let carry = "";   // a "sold rice" piece waiting to be joined to the next piece

  pieces.forEach(function (piece) {
    if (!piece || !piece.trim()) return;
    let text = piece.trim();

    // "sold rice" + "beans 5000" -> "sold rice and beans 5000"
    if (carry && !CUSTOMER_VERB.test(text)) text = carry + " and " + text;
    carry = "";

    const record = parseClause(text);
    const nameOnly = record && record.amount === "" && record.qty === "" && !record.item && record.customer;
    if (nameOnly && records.length > 0 && !records[records.length - 1].customer) {
      // "sold rice 20,000, Baba Seun paid": the name belongs to the sale before it
      const previous = records[records.length - 1];
      previous.customer = record.customer;
      if (record.status === "Owing") previous.status = "Owing";
    } else if (record) {
      records.push(record);
    } else if (records.length > 0 && isOwingText(text)) {
      // A clause like "she go pay later" has no numbers and no customer.
      // It belongs to the record before it, so mark that record as Owing.
      records[records.length - 1].status = "Owing";
    } else if (SALE_WORDS.test(text)) {
      carry = text;   // a sale with no number yet, so wait for the next piece
    }
  });

  return records;
}

// True if the text says someone owes or will pay later
function isOwingText(text) {
  const lower = text.toLowerCase();
  return OWING_PATTERNS.some(function (pattern) { return pattern.test(lower); });
}

// Reads ONE piece, e.g. "Mama Tunde owes 20,000"
function parseClause(clause) {
  // Step A: find all numbers and replace each with " | " so we
  // remember where it was.
  const numbers = [];
  let textWithBars = clause.replace(NUMBER_REGEX, function (match, symbol, digits, suffix, offset, whole) {
    let value = parseFloat(digits.replace(/,/g, ""));
    if (suffix && suffix.toLowerCase() === "k") value = value * 1000;   // 5k = 5000

    // The word right after the number (e.g. "bags" in "3 bags")
    const nextWord = whole.slice(offset + match.length).trim().split(/\s+/)[0]
      .toLowerCase().replace(/[^\p{L}]/gu, "");

    numbers.push({
      value: value,
      // "marked" = clearly money: has a comma, ₦, N, k or "naira"
      marked: Boolean(symbol || suffix || digits.indexOf(",") !== -1),
      nextIsUnit: UNITS.indexOf(nextWord) !== -1
    });
    return " | ";
  });

  // Step B: decide which number is the quantity and which is the amount
  let qty = "";
  let amount = "";
  const others = [];   // numbers that are not "a number + unit word"
  numbers.forEach(function (n) {
    if (n.nextIsUnit && !n.marked && qty === "") {
      qty = n.value;                                 // "3 bags"  -> quantity
    } else {
      others.push(n);
    }
  });

  const marked = others.filter(function (n) { return n.marked; });
  const plain = others.filter(function (n) { return !n.marked; });

  if (marked.length > 0) {
    amount = marked[0].value;                        // "5,000" or "8k" -> amount
    if (qty === "" && plain.length > 0) qty = plain[0].value;   // "200 oranges 5,000"
  } else if (plain.length >= 2) {
    if (qty === "") qty = plain[0].value;            // "200 oranges 5000": first = qty
    amount = plain[plain.length - 1].value;          // last = amount
  } else if (plain.length === 1) {
    if (plain[0].value >= 100) amount = plain[0].value;   // big number -> amount
    else if (qty === "") qty = plain[0].value;            // small number -> quantity
  }

  // "3 bags rice 15,000 each" -> the amount saved is the total (3 x 15,000)
  const isPerItemPrice = PER_PRICE.test(clause);
  if (isPerItemPrice && qty !== "" && amount !== "") amount = qty * amount;
  textWithBars = textWithBars.replace(PER_PRICE, " ");

  // Step C: paid or owing?
  const status = isOwingText(clause) ? "Owing" : "Paid";

  // Step D: customer and item
  const customer = findCustomer(textWithBars);
  let item = findItem(textWithBars, customer);

  // An amount and a customer but no item, e.g. "Mama Tunde owes 20,000"
  if (!item && amount !== "" && customer) item = "Previous balance";

  // No numbers and no customer name? It is probably just chat. Skip it.
  if (numbers.length === 0 && !customer) return null;

  return { item: item, qty: qty, amount: amount, customer: customer, status: status };
}

// Finds the customer's name.
// Looks for the name just before "owes" / "paid" / "bought" etc.,
// or the name after "to" ("sold rice to Mama Tunde").
function findCustomer(textWithBars) {
  const verb = textWithBars.match(CUSTOMER_VERB);

  if (verb) {
    // Take the text before the verb, but only the part after the last number
    let before = textWithBars.slice(0, verb.index).split("|").pop();
    // Remove small words stuck to the end: "Mama Tunde DEY owe", "Chika NEVER pay"
    before = before.replace(/(\s+(?:dey|de|don|still|never|no|e|he|she|na|go|also|just))+\s*$/i, "");
    // If the name has capital letters, keep just those words
    const capitals = before.match(/((?:[A-Z][A-Za-z']*\s*)+)$/);
    const name = cleanName(capitals ? capitals[1] : before, true);
    if (name) return name;   // found one. Otherwise try the "to" rule below.
  }

  const toMatch = textWithBars.match(/\b(?:to|give)\s+([^|]+)/i);
  if (toMatch) return cleanName(toMatch[1], false);

  return "";
}

// Removes small words and keeps at most 3 words for a name
function cleanName(text, fromEnd) {
  const words = text.split(/\s+/).filter(function (w) {
    return w && NAME_STRIP.indexOf(w.toLowerCase()) === -1;
  });
  const kept = fromEnd ? words.slice(-3) : words.slice(0, 3);
  return kept.map(titleCase).join(" ");
}

// Finds the item: whatever is left after removing numbers, the customer's
// name and the small "filler" words.
function findItem(textWithBars, customer) {
  let text = textWithBars.replace(/\|/g, " ");

  // Remove the customer's name from the text
  if (customer) {
    customer.split(" ").forEach(function (word) {
      text = text.replace(new RegExp("\\b" + word + "\\b", "i"), " ");
    });
  }

  const words = text.toLowerCase().split(/[^\p{L}']+/u).filter(function (w) {
    return w.length > 1 && ITEM_STRIP.indexOf(w) === -1;
  });

  // "3 bags rice" -> "bags of rice"
  const result = [];
  words.forEach(function (w, i) {
    result.push(w);
    if (UNITS.indexOf(w) !== -1 && words[i + 1] && words[i + 1] !== "of") result.push("of");
  });
  // Remove "of" / "and" left at the start or end of the item
  function isEdgeWord(w) { return w === "of" || w === "and"; }
  while (result.length && isEdgeWord(result[0])) result.shift();
  while (result.length && isEdgeWord(result[result.length - 1])) result.pop();

  const item = result.join(" ");
  return item.charAt(0).toUpperCase() + item.slice(1);
}


/* ------------------------------------------
   PART 3: THE PAGE (button, table, editing)
   ------------------------------------------ */

function startAddRecordsPage() {
  const input = document.getElementById("sentence-input");
  if (!input) return;   // This is not the Add Records page, so do nothing.

  const addButton = document.getElementById("extract-btn");
  const message = document.getElementById("message");
  const table = document.getElementById("records-table");
  const tbody = table.querySelector("tbody");
  const emptyNote = document.getElementById("empty-note");

  // Show or hide the table depending on whether it has rows
  function updateEmptyState() {
    const hasRows = tbody.children.length > 0;
    table.hidden = !hasRows;
    emptyNote.hidden = hasRows;
    document.getElementById("save-btn").hidden = !hasRows;
  }

  // Same as makeInput, but with a name that screen readers read out
  function makeLabelledInput(value, mode, label) {
    const box = document.createElement("input");
    box.type = "text";
    box.value = value;
    box.setAttribute("aria-label", label);
    if (mode) box.inputMode = mode;
    return box;
  }

  const saveButton = document.getElementById("save-btn");
  const savedList = document.getElementById("saved-list");
  const savedEmpty = document.getElementById("saved-empty");

  // Turns "45,000" or "₦45,000" into 45000 ("" if there is no number)
  function toNumber(text) {
    const n = parseFloat(String(text).replace(/[^\d.]/g, ""));
    return isNaN(n) ? "" : n;
  }

  // Shows the latest 15 saved records
  function showSaved() {
    savedList.textContent = "";
    const all = Store.get().records;
    savedEmpty.hidden = all.length > 0;
    all.slice(-15).reverse().forEach(function (r) {
      const li = document.createElement("li");
      const text = document.createElement("span");
      text.textContent = r.date + ": " + (r.qty !== "" ? r.qty + " " : "") + (r.item || "(no item)") +
        " - " + formatNaira(r.amount) + (r.customer ? " - " + r.customer : "") +
        " - " + (r.status === "Owing" ? "Owing" : "Paid");
      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn-remove";
      del.textContent = "Delete";
      del.setAttribute("aria-label", "Delete record: " + (r.item || "no item") + " " + formatNaira(r.amount));
      del.addEventListener("click", function () {
        Store.removeRecord(r.id);
        Store.save();
        showSaved();
        message.textContent = "Record deleted.";
      });
      li.appendChild(text);
      li.appendChild(del);
      savedList.appendChild(li);
    });
  }

  // Saves every row of the table
  saveButton.addEventListener("click", function () {
    const rows = tbody.querySelectorAll("tr");
    let saved = 0;
    rows.forEach(function (tr) {
      const boxes = tr.querySelectorAll("input");
      const status = tr.querySelector("select").value;
      Store.addRecord({
        item: boxes[0].value.trim(), qty: toNumber(boxes[1].value), amount: toNumber(boxes[2].value),
        cost: toNumber(boxes[3].value), customer: boxes[4].value.trim(), status: status
      });
      saved += 1;
    });
    const ok = Store.save();
    tbody.textContent = "";
    updateEmptyState();
    showSaved();
    message.textContent = "Saved " + saved + (saved === 1 ? " record." : " records.") +
      (ok ? "" : " Warning: this browser would not keep them after you close the page.");
  });

  // A box the trader can type in
  function makeInput(value, mode, label) {
    if (label) return makeLabelledInput(value, mode, label);
    const box = document.createElement("input");
    box.type = "text";
    box.value = value;
    if (mode) box.inputMode = mode;   // shows the number keypad on phones
    return box;
  }

  // One table cell. The label is shown on phones (where rows become cards).
  function makeCell(label, content) {
    const td = document.createElement("td");
    td.setAttribute("data-label", label);
    td.appendChild(content);
    return td;
  }

  // Build one row of the table
  function addRow(record) {
    const tr = document.createElement("tr");

    const amountText = record.amount === "" ? "" : record.amount.toLocaleString("en-US");

    const statusBox = document.createElement("select");
    ["Paid", "Owing"].forEach(function (option) {
      const o = document.createElement("option");
      o.value = option;
      o.textContent = option;
      statusBox.appendChild(o);
    });
    statusBox.value = record.status;

    // Gold highlight when the row is "Owing"
    function paintRow() {
      tr.className = statusBox.value === "Owing" ? "owing" : "";
    }
    statusBox.addEventListener("change", paintRow);
    paintRow();

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "btn-remove";
    removeButton.textContent = "Remove";
    removeButton.addEventListener("click", function () {
      tr.remove();
      updateEmptyState();
    });

    statusBox.setAttribute("aria-label", "Paid or owing");
    removeButton.setAttribute("aria-label", "Remove this row");
    tr.appendChild(makeCell("Item", makeInput(record.item, "", "Item")));
    tr.appendChild(makeCell("Qty", makeInput(String(record.qty), "numeric", "Quantity")));
    tr.appendChild(makeCell("Amount (₦)", makeInput(amountText, "numeric", "Amount in naira")));
    tr.appendChild(makeCell("Cost (₦, optional)", makeInput("", "numeric", "Cost in naira, optional")));
    tr.appendChild(makeCell("Customer", makeInput(record.customer, "", "Customer")));
    tr.appendChild(makeCell("Status", statusBox));
    tr.appendChild(makeCell("", removeButton));

    tbody.appendChild(tr);
  }

  // When the button is pressed
  addButton.addEventListener("click", function () {
    const records = parseSentence(input.value);

    if (records.length === 0) {
      message.textContent = "I could not find anything to add. Try: sold 3 bags rice 45,000";
      return;
    }

    records.forEach(addRow);
    updateEmptyState();
    message.textContent = "Added " + records.length + (records.length === 1 ? " row" : " rows") +
      ". Tap any box to fix it.";
    input.value = "";
  });

  // The example buttons fill the text box
  document.querySelectorAll("[data-example]").forEach(function (chip) {
    chip.addEventListener("click", function () {
      input.value = chip.getAttribute("data-example");
      input.focus();
    });
  });

  updateEmptyState();
  showSaved();
}

startAddRecordsPage();


/* ------------------------------------------
   PART 4: DEBTS PAGE (list + reminder messages)
   Uses SAMPLE_DEBTS and BUSINESS from data.js
   ------------------------------------------ */

// 45000 -> "₦45,000"
function formatNaira(number) {
  return "₦" + Math.round(number).toLocaleString("en-US");
}

// The three reminder messages. {name}, {amount}, {item}, {me} and {market}
// are swapped for real details. Have a native speaker check the Pidgin and
// Yoruba wording before real use.
const REMINDER_TEXT = {
  english:
    "Good day {name},\n\n" +
    "This is {me} from {market}. I hope you are well.\n\n" +
    "This is a friendly reminder about your balance of {amount} for {item}. " +
    "Please settle it when you can.\n\n" +
    "Thank you very much for your support.",

  pidgin:
    "Good day {name},\n\n" +
    "Na me {me} from {market}. I hope say you dey well.\n\n" +
    "I just dey remind you small about the {amount} wey you owe me for {item}. " +
    "Abeg, when you fit, make you settle am.\n\n" +
    "Thank you well well for your support.",

  yoruba:
    "Ẹ kú iṣẹ́ {name},\n\n" +
    "Èmi ni {me} láti {market}. Mo nírètí pé ẹ wà ní àlàáfíà.\n\n" +
    "Mo fẹ́ rán yín létí owó {amount} tí ẹ jẹ mí fún {item}. " +
    "Ẹ jọ̀ọ́, tí ó bá ṣeé ṣe fún yín, ẹ san án.\n\n" +
    "Ẹ ṣeun púpọ̀ fún ìtìlẹ́yìn yín."
};

// Fills in the message for one debt in the chosen language
function buildReminder(language, debt) {
  const details = {
    "{name}": debt.customer,
    "{me}": BUSINESS.tradeName,
    "{market}": BUSINESS.market.split(",")[0],   // "Mile 12 Market"
    "{amount}": formatNaira(debt.amount),
    "{item}": debt.item
  };
  let message = REMINDER_TEXT[language];
  Object.keys(details).forEach(function (key) {
    message = message.split(key).join(details[key]);
  });
  // If part was already paid, say so and thank them (the amount above is the balance)
  if (debt.paid > 0) {
    const paidText = formatNaira(debt.paid);
    const thanks = {
      english: "Thank you for the " + paidText + " you already paid.",
      pidgin: "Thank you for the " + paidText + " wey you don pay already.",
      yoruba: "Ẹ ṣeun fún " + paidText + " tí ẹ ti san."
    };
    message = message.replace("\n\nThank you", "\n\n" + thanks[language] + "\n\nThank you")
      .replace("\n\nẸ ṣeun púpọ̀", "\n\n" + thanks[language] + "\n\nẸ ṣeun púpọ̀");
  }
  return message;
}

// "21 days overdue", "Due today", "Due in 4 days"
function dueText(days) {
  if (days > 0) return days + (days === 1 ? " day overdue" : " days overdue");
  if (days === 0) return "Due today";
  return "Due in " + Math.abs(days) + (Math.abs(days) === 1 ? " day" : " days");
}

function startDebtsPage() {
  const list = document.getElementById("debt-list");
  if (!list) return;   // not the Debts page

  // Open debts from the saved records, longest overdue first.
  // "amount" is what is still owed (the balance), so totals and reminders
  // use the remaining amount.
  function makeDebtView(d) {
    return {
      id: d.id,
      customer: d.customer,
      item: d.item,
      amount: Store.balance(d),
      total: d.amount,
      paid: Store.amountPaid(d),
      payments: d.payments,
      daysOverdue: Store.daysOverdue(d)
    };
  }

  // The reminder box parts
  const overlay = document.getElementById("reminder-overlay");
  const title = document.getElementById("reminder-title");
  const textBox = document.getElementById("reminder-text");
  const copyNote = document.getElementById("copy-note");
  const langButtons = document.querySelectorAll(".lang-btn");
  let currentDebt = null;
  let currentLang = "english";

  function showMessage() {
    textBox.value = buildReminder(currentLang, currentDebt);
    langButtons.forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-lang") === currentLang);
    });
    copyNote.textContent = "";
  }

  let reminderOpener = null;

  function openReminder(debt, opener) {
    reminderOpener = opener || null;
    currentDebt = debt;
    currentLang = "english";
    title.textContent = "Reminder for " + debt.customer;
    showMessage();
    overlay.hidden = false;
  }

  function closeReminder() {
    overlay.hidden = true;
    if (reminderOpener) reminderOpener.focus();
  }

  // Draws the totals, the debt cards and the settled list.
  // Called once at the start and again after every payment.
  function render() {
  list.textContent = "";
  const debts = Store.openDebts().map(makeDebtView)
    .sort(function (a, b) { return b.daysOverdue - a.daysOverdue; });

  if (debts.length === 0) {
    const none = document.createElement("p");
    none.className = "card";
    none.textContent = "Nobody owes you anything right now.";
    list.appendChild(none);
  }

  let total = 0;
  let late = 0;
  debts.forEach(function (d) {
    total += d.amount;
    if (d.daysOverdue > 0) late += d.amount;
  });
  document.getElementById("total-owed").textContent = formatNaira(total);
  document.getElementById("total-late").textContent = formatNaira(late);

  // Settled debts (balance is zero), newest first, in a folded box
  const settled = Store.get().debts.filter(function (d) { return Store.balance(d) === 0; })
    .slice(-10).reverse();
  document.getElementById("settled-box").hidden = settled.length === 0;
  document.getElementById("settled-count").textContent = settled.length;
  const settledList = document.getElementById("settled-list");
  settledList.textContent = "";
  settled.forEach(function (d) {
    const li = document.createElement("li");
    li.textContent = d.customer + " - " + formatNaira(d.amount) + " for " + d.item + " - Fully paid";
    settledList.appendChild(li);
  });

  // One card per debt
  debts.forEach(function (debt) {
    let level = "ok";                                  // not late yet
    if (debt.daysOverdue > 30) level = "severe";       // more than 30 days late
    else if (debt.daysOverdue > 0) level = "late";

    const card = document.createElement("div");
    card.className = "debt-card " + level;

    const info = document.createElement("div");
    info.className = "debt-info";

    const name = document.createElement("strong");
    name.className = "debt-name";
    name.textContent = debt.customer;

    const amount = document.createElement("span");
    amount.className = "debt-amount";
    amount.textContent = formatNaira(debt.amount);

    const item = document.createElement("span");
    item.className = "debt-item";
    item.textContent = "For " + debt.item;
    if (debt.paid > 0) {
      item.textContent += " (" + formatNaira(debt.paid) + " of " + formatNaira(debt.total) + " already paid)";
    }

    const badge = document.createElement("span");
    badge.className = "badge " + level;
    badge.textContent = dueText(debt.daysOverdue);

    info.appendChild(name);
    info.appendChild(amount);
    info.appendChild(item);
    info.appendChild(badge);

    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-gold";
    button.textContent = "Send reminder";
    button.setAttribute("aria-label", "Send reminder to " + debt.customer);
    button.addEventListener("click", function (e) { openReminder(debt, e.currentTarget); });

    const payButton = document.createElement("button");
    payButton.type = "button";
    payButton.className = "btn";
    payButton.textContent = "Record payment";
    payButton.setAttribute("aria-label", "Record payment from " + debt.customer);
    payButton.addEventListener("click", function (e) { openPayment(debt, e.currentTarget); });

    card.appendChild(info);

    // Progress bar and payment history (only when part has been paid)
    if (debt.paid > 0) {
      const percent = Math.round((debt.paid / debt.total) * 100);
      const track = document.createElement("div");
      track.className = "bar-track";
      track.setAttribute("role", "progressbar");
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", "100");
      track.setAttribute("aria-valuenow", String(percent));
      track.setAttribute("aria-label", percent + " percent paid");
      const fill = document.createElement("div");
      fill.className = "bar-fill";
      fill.style.width = percent + "%";
      track.appendChild(fill);
      card.appendChild(track);

      const history = document.createElement("p");
      history.className = "hint";
      history.textContent = percent + "% paid. Payments: " + debt.payments.map(function (p) {
        return formatNaira(p.amount) + " on " + p.date;
      }).join(", ");
      card.appendChild(history);

      const undo = document.createElement("button");
      undo.type = "button";
      undo.className = "btn-link";
      undo.textContent = "Undo last payment";
      undo.setAttribute("aria-label", "Undo last payment from " + debt.customer);
      undo.addEventListener("click", function () {
        Store.undoPayment(debt.id);
        Store.save();
        render();
      });
      card.appendChild(undo);
    }

    card.appendChild(button);
    card.appendChild(payButton);
    list.appendChild(card);
  });
  }   // end of render()

  // The payment box
  const payOverlay = document.getElementById("payment-overlay");
  const payAmount = document.getElementById("payment-amount");
  const payError = document.getElementById("payment-error");
  let payDebt = null;
  let lastButton = null;

  function openPayment(debt, opener) {
    payDebt = debt;
    lastButton = opener;
    document.getElementById("payment-title").textContent = "Payment from " + debt.customer;
    document.getElementById("payment-info").textContent = "Balance: " + formatNaira(debt.amount);
    payAmount.value = "";
    payError.textContent = "";
    payOverlay.hidden = false;
    payAmount.focus();
  }

  function closePayment() {
    payOverlay.hidden = true;
    if (lastButton && document.body.contains(lastButton)) lastButton.focus();
  }

  function savePayment(amount) {
    const error = Store.addPayment(payDebt.id, amount);
    if (error) {
      payError.textContent = error;
      return;
    }
    Store.save();
    closePayment();
    render();
  }

  document.getElementById("payment-save").addEventListener("click", function () {
    savePayment(payAmount.value.replace(/[^\d.]/g, ""));
  });
  document.getElementById("payment-full").addEventListener("click", function () {
    savePayment(payDebt.amount);
  });
  document.getElementById("payment-cancel").addEventListener("click", closePayment);
  payOverlay.addEventListener("click", function (e) { if (e.target === payOverlay) closePayment(); });
  payAmount.addEventListener("keydown", function (e) {
    if (e.key === "Enter") savePayment(payAmount.value.replace(/[^\d.]/g, ""));
  });

  render();

  // Language buttons
  langButtons.forEach(function (b) {
    b.addEventListener("click", function () {
      currentLang = b.getAttribute("data-lang");
      showMessage();
    });
  });

  // Copy button (with a fallback for older phones)
  document.getElementById("copy-btn").addEventListener("click", function () {
    function done() { copyNote.textContent = "Copied. Now paste it in WhatsApp or SMS."; }
    function fallback() {
      textBox.select();
      textBox.setSelectionRange(0, 99999);
      try { document.execCommand("copy"); done(); }
      catch (e) { copyNote.textContent = "Press and hold the message, then tap Copy."; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textBox.value).then(done, fallback);
    } else {
      fallback();
    }
  });

  // Close: the button, tapping outside the box, or the Escape key
  document.getElementById("close-btn").addEventListener("click", closeReminder);
  overlay.addEventListener("click", function (e) { if (e.target === overlay) closeReminder(); });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (!overlay.hidden) closeReminder();
    if (!payOverlay.hidden) closePayment();
  });
}

startDebtsPage();



/* ------------------------------------------
   PART 5: TRUST PROFILE PAGE
   Score out of 100, worked out from SALES_BY_MONTH and BUSINESS (data.js).
   The formula is in plain sight so a lender can see how it works.
   ------------------------------------------ */

// Keeps a number between 0 and 1
function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function addUp(list, field) {
  return list.reduce(function (sum, m) { return sum + m[field]; }, 0);
}

// Returns the four parts of the score and the total
function calculateTrustScore() {
  const months = SALES_BY_MONTH;

  // 1. Records kept regularly (30 points): days written / market days
  const avgDays = addUp(months, "daysRecorded") / months.length;
  const consistency = clamp01(avgDays / MARKET_DAYS_PER_MONTH);

  // 2. Credit collected on time (40 points)
  const collection = clamp01(addUp(months, "collectedOnTime") / addUp(months, "creditGiven"));

  // 3. Sales growth (20 points): last 3 months compared with the first 3.
  //    No growth = 10 points. 25% growth or more = 20. A 25% fall = 0.
  const first3 = addUp(months.slice(0, 3), "sales");
  const last3 = addUp(months.slice(-3), "sales");
  const growth = last3 / first3 - 1;
  const growthScore = clamp01(0.5 + growth / 0.5);

  // 4. Time in business (10 points): 36 months or more = full marks
  const tenure = clamp01(BUSINESS.monthsTrading / 36);

  const parts = [
    { name: "Keeps records regularly", points: Math.round(consistency * 30), max: 30,
      note: "Wrote records on about " + Math.round(avgDays) + " of " + MARKET_DAYS_PER_MONTH + " market days each month" },
    { name: "Customers pay back on time", points: Math.round(collection * 40), max: 40,
      note: Math.round(collection * 100) + "% of credit was paid back on time" },
    { name: "Sales are growing", points: Math.round(growthScore * 20), max: 20,
      note: "Sales are " + (growth >= 0 ? "up " : "down ") + Math.abs(Math.round(growth * 100)) + "% (last 3 months vs first 3)" },
    { name: "Time in business", points: Math.round(tenure * 10), max: 10,
      note: Math.floor(BUSINESS.monthsTrading / 12) + " years " + (BUSINESS.monthsTrading % 12) + " months trading" }
  ];

  const total = parts.reduce(function (sum, p) { return sum + p.points; }, 0);
  return { parts: parts, total: total, growth: growth, avgDays: avgDays, collection: collection };
}

function scoreLabel(score) {
  if (score >= 80) return "Very reliable";
  if (score >= 60) return "Good";
  if (score >= 40) return "Fair";
  return "Needs work";
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function startProfilePage() {
  const circle = document.getElementById("score-circle");
  if (!circle) return;   // not the Trust Profile page

  const result = calculateTrustScore();

  // Business name and details
  document.getElementById("biz-name").textContent = BUSINESS.name;
  document.getElementById("biz-details").textContent =
    BUSINESS.owner + " | " + BUSINESS.market + " | Sells: " + BUSINESS.sells;

  // The big score circle (a green ring that fills to the score)
  document.getElementById("score-number").textContent = result.total;
  document.getElementById("score-label").textContent = scoreLabel(result.total);
  circle.style.background =
    "conic-gradient(var(--green) " + (result.total * 3.6) + "deg, var(--green-light) 0deg)";

  // Breakdown: one bar per part of the score
  const breakdown = document.getElementById("breakdown");
  result.parts.forEach(function (p) {
    const row = document.createElement("div");
    row.className = "part";

    const top = document.createElement("div");
    top.className = "part-top";
    const label = document.createElement("span");
    label.textContent = p.name;
    const pts = document.createElement("strong");
    pts.textContent = p.points + " / " + p.max;
    top.appendChild(label);
    top.appendChild(pts);

    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.width = Math.round((p.points / p.max) * 100) + "%";
    track.appendChild(fill);

    const note = document.createElement("small");
    note.textContent = p.note;

    row.appendChild(top);
    row.appendChild(track);
    row.appendChild(note);
    breakdown.appendChild(row);
  });

  // Business facts
  const totalSales = addUp(SALES_BY_MONTH, "sales");
  const openNow = Store.openDebts();
  const owedNow = openNow.reduce(function (sum, d) { return sum + Store.balance(d); }, 0);
  const facts = [
    "Sales in the last 12 months: " + formatNaira(totalSales),
    "Average sales per month: " + formatNaira(totalSales / SALES_BY_MONTH.length),
    "Best month: " + formatNaira(Math.max.apply(null, SALES_BY_MONTH.map(function (m) { return m.sales; }))),
    "Customers who owe now: " + openNow.length + " (" + formatNaira(owedNow) + ")",
    "Time trading: " + Math.floor(BUSINESS.monthsTrading / 12) + " years " + (BUSINESS.monthsTrading % 12) + " months"
  ];
  const factList = document.getElementById("facts");
  facts.forEach(function (text) {
    const li = document.createElement("li");
    li.textContent = text;
    factList.appendChild(li);
  });

  // Monthly sales chart: month names counted back from this month
  const chart = document.getElementById("chart");
  const biggest = Math.max.apply(null, SALES_BY_MONTH.map(function (m) { return m.sales; }));
  const now = new Date();
  SALES_BY_MONTH.forEach(function (m, i) {
    const monthsAgo = SALES_BY_MONTH.length - 1 - i;
    const name = MONTH_NAMES[(now.getMonth() - monthsAgo + 120) % 12];

    const col = document.createElement("div");
    col.className = "chart-col";
    const bar = document.createElement("div");
    bar.className = "chart-bar";
    bar.style.height = Math.round((m.sales / biggest) * 100) + "%";
    bar.title = name + ": " + formatNaira(m.sales);
    const lab = document.createElement("span");
    lab.textContent = name;
    col.appendChild(bar);
    col.appendChild(lab);
    chart.appendChild(col);
  });

  document.getElementById("print-btn").addEventListener("click", function () { window.print(); });
}

startProfilePage();
