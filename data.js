/* ==========================================
   KOSILE - data.js
   SAMPLE DATA ONLY. None of this is real.
   store.js turns this into dated records around today's date and saves
   them in the browser. After you change anything here, tap
   "Reset to sample data" at the bottom of any page to see the change.
   ========================================== */

// The sample trader
const BUSINESS = {
  name: "Mama Ngozi Provisions",
  owner: "Ngozi Okafor",
  tradeName: "Mama Ngozi",   // how customers know her. Used in reminder messages
  market: "Mile 12 Market, Lagos",
  sells: "Rice, beans, palm oil and provisions",
  monthsTrading: 42          // 3 years and 6 months
};

// Who owes Mama Ngozi money.
// amount:      the full price of the goods.
// alreadyPaid: part of it already paid back (optional).
// daysOverdue: 21 means it was due 21 days ago.
//              -4 means it is due in 4 days (not late yet).
const SAMPLE_DEBTS = [
  { customer: "Mama Tunde",  amount: 20000, item: "2 bags of rice",            daysOverdue: 21 },
  { customer: "Baba Seun",   amount: 12000, item: "4 gallons of palm oil",     daysOverdue: 9 },
  { customer: "Mama Kemi",   amount: 35500, item: "1 carton of Indomie and provisions", daysOverdue: 34 },
  { customer: "Alhaji Musa", amount: 60000, alreadyPaid: 12000, item: "3 bags of beans", daysOverdue: 3 },
  { customer: "Chika Obi",   amount: 7500,  item: "5 tubers of yam",           daysOverdue: -4 },
  { customer: "Auntie Bisi", amount: 15000, item: "tomatoes and pepper",       daysOverdue: 15 },
  { customer: "Mr Emeka",    amount: 9000,  item: "2 congo of garri",          daysOverdue: -10}
];

// The last 12 months, oldest first. The last item is this month.
//   sales            = money from sales that month (naira)
//   daysRecorded     = days she wrote her records (out of about 26 market days)
//   creditGiven      = goods given on credit that month (naira)
//   collectedOnTime  = how much of that credit was paid back on time (naira)
const SALES_BY_MONTH = [
  { sales: 210000, daysRecorded: 20, creditGiven: 40000, collectedOnTime: 33000 },
  { sales: 225000, daysRecorded: 21, creditGiven: 45000, collectedOnTime: 36000 },
  { sales: 198000, daysRecorded: 19, creditGiven: 38000, collectedOnTime: 28000 },
  { sales: 240000, daysRecorded: 22, creditGiven: 50000, collectedOnTime: 40000 },
  { sales: 255000, daysRecorded: 23, creditGiven: 52000, collectedOnTime: 43000 },
  { sales: 262000, daysRecorded: 22, creditGiven: 55000, collectedOnTime: 45000 },
  { sales: 270000, daysRecorded: 24, creditGiven: 60000, collectedOnTime: 50000 },
  { sales: 248000, daysRecorded: 23, creditGiven: 48000, collectedOnTime: 38000 },
  { sales: 285000, daysRecorded: 24, creditGiven: 62000, collectedOnTime: 52000 },
  { sales: 298000, daysRecorded: 25, creditGiven: 64000, collectedOnTime: 53000 },
  { sales: 310000, daysRecorded: 24, creditGiven: 66000, collectedOnTime: 55000 },
  { sales: 325000, daysRecorded: 25, creditGiven: 70000, collectedOnTime: 58000 }
];

// Market days in a month, used to judge how regularly records are kept
const MARKET_DAYS_PER_MONTH = 26;


/* ------------------------------------------
   SAMPLE HISTORY
   store.js uses these to make about 12 weeks of dated sales, credit
   sales and costs. They feed the Weekly and Trust Profile pages
   in the next steps.
   ------------------------------------------ */

const SAMPLE_WEEKS = 12;   // how many weeks of history to make

const SAMPLE_CUSTOMERS = [
  "Mama Tunde", "Baba Seun", "Mama Kemi", "Alhaji Musa", "Chika Obi",
  "Auntie Bisi", "Mr Emeka", "Mama Ife", "Pa Joseph", "Sister Amaka"
];

// price = what she sells for, cost = what it cost her (both per unit, in naira)
// weight = how often it sells compared with the others
const SAMPLE_PRODUCTS = [
  { item: "congo of rice",       price: 1800, cost: 1450, minQty: 1, maxQty: 6, weight: 5 },
  { item: "congo of beans",      price: 2200, cost: 1800, minQty: 1, maxQty: 5, weight: 4 },
  { item: "litres of palm oil",  price: 2800, cost: 2300, minQty: 1, maxQty: 4, weight: 3 },
  { item: "congo of garri",      price: 1200, cost: 950,  minQty: 2, maxQty: 8, weight: 4 },
  { item: "tubers of yam",       price: 1500, cost: 1200, minQty: 2, maxQty: 6, weight: 3 },
  { item: "cartons of Indomie",  price: 8500, cost: 7400, minQty: 1, maxQty: 2, weight: 2 },
  { item: "baskets of tomatoes", price: 6000, cost: 4800, minQty: 1, maxQty: 2, weight: 2 }
];

// Costs of running the stall, once a week. weekday: 0 = Sunday ... 6 = Saturday
const SAMPLE_EXPENSES = [
  { label: "Transport",      amount: 2000, weekday: 1 },
  { label: "Market levy",    amount: 1000, weekday: 1 },
  { label: "Generator fuel", amount: 1500, weekday: 4 }
];
