# Nidsscrochet Inventory

A small inventory tracker for yarn, materials and finished crochet products. Built mobile-first for iPhone use, with Next.js (App Router), Mongoose and MongoDB.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then paste your own connection string
npm run dev
```

Open http://localhost:3000.

`.env.local` needs one line:

```env
MONGODB_URI=mongodb+srv://user:password@cluster0.xxxxx.mongodb.net/nidsscrochet?retryWrites=true&w=majority
```

On MongoDB Atlas, add `0.0.0.0/0` to Network Access so Vercel's servers can reach the database.

## Deploy to Vercel

Push the folder to GitHub, import it on Vercel, and add `MONGODB_URI` under Settings → Environment Variables (Production, Preview and Development). No other configuration is needed.

## Folder structure

```text
app/
  layout.js            shell + bottom navigation
  globals.css          the whole design, mobile-first
  page.js              dashboard
  yarn/page.js         yarn list + add/edit form
  materials/page.js    materials list + add/edit form
  products/page.js     products list + add/edit form
  customers/page.js    customer orders, due dates, paste-from-sheet import
  api/
    yarns/route.js          GET list, POST create, and the shared validator
    yarns/[id]/route.js     GET one, PUT update, DELETE
    materials/route.js      GET list, POST create, validator
    materials/[id]/route.js GET one, PUT update, DELETE
    products/route.js       GET list, POST create (deducts yarn), cost helper
    products/[id]/route.js  GET one, PUT update (re-deducts), DELETE (returns yarn)
    customers/route.js      GET list, POST one order or { rows } to import many
    customers/[id]/route.js GET one, PUT update, PATCH status, DELETE
    dashboard/route.js      totals for the dashboard
components/
  Nav.js               bottom bar on phones, side rail on desktop
  Sheet.js             form container: bottom sheet on phones, dialog on desktop
  Toast.js             short success message
  MaterialLines.js     material rows in product/ongoing forms (by amount or %)
  YarnTypeField.js     Acrylic / Cotton / T-shirt yarn / Other picker
  CategoryField.js     material category picker with "create new"
  UnitPicker.js        pieces / grams / metres / centimetres
lib/
  mongodb.js           cached connection, safe for serverless
  helpers.js           rounding, validation helpers, ₹ and gram formatting
  api.js               fetch wrapper used by the pages
  categories.js        yarn groups, material units and categories
  customers.js         due-date status, date reading, sheet paste parser
models/
  Yarn.js  Material.js  Product.js  Ongoing.js  Expense.js  Customer.js
```

## How the numbers work

**Units.** Yarn quantity is always grams. `weight` is how much one ball weighs, `price` is what one ball costs. Everything else is derived from those two.

**Deduction.** The percentage you type is a percentage of the grams currently left in that basket.

```text
yarn.quantity = 100 g
25% used      → 25 g
MongoDB now holds 75 g
```

The grams are taken with a single guarded update:

```js
Yarn.findOneAndUpdate(
  { _id: yarnId, quantity: { $gte: gramsUsed } },
  { $inc: { quantity: -gramsUsed } }
)
```

If the filter does not match there was not enough yarn, so the product is never created and nothing is deducted.

**Editing and deleting.** The real grams are stored on the product as `yarnQuantityUsed`, so history is never recalculated from the current stock. Editing puts the old grams back, then takes the new grams out, which means saving the same product twice changes nothing. Deleting a product returns exactly the grams it took.

Yarn that products were made from cannot be deleted until those products are deleted — otherwise the returned grams would have nowhere to go.

**Cost.** One ball costs `price` and weighs `weight`, so a gram costs `price / weight`.

```text
yarnCost = yarnQuantityUsed × (price / weight)
```

A 25 g piece from a ₹120 / 100 g ball costs ₹30. You never type the yarn price into the product form; it comes from the yarn document.

## Yarn sections

The Yarn tab is split into Acrylic, Cotton, T-shirt yarn and Other. The section comes from the yarn's type, so older entries like "milk cotton" still land under Cotton. Anything else (wool, velvet…) goes under Other.

## Materials: units and categories

Each material is measured in pieces, grams, metres or centimetres. You enter what you paid and for how much (₹250 for 500 g, ₹40 for 10 m, ₹8 for 1 piece), and the price per unit is worked out from that. Older materials with no unit are treated as pieces at their old price each.

Categories come from a starting list (safety eyes, wire, stuffing…) plus any you create with "+ Create new category"; once a material uses a new category it appears in the list. "Other" is always there.

In product and ongoing forms, a material measured in grams or length can be used by amount (e.g. 1.5 m) or by percentage of what is left (e.g. 10% of 500 g = 50 g), the same way yarn works. Pieces are always by count.

## Customers

Each order holds: order date, name, item name, advance paid, price, phone, address, due date (promised to the customer), complete by (your own target date), delivery charge, packaging and a status (Pending → Completed → Delivered).

Balance = price − advance paid. Delivery and packaging are shown separately and are not added to the balance.

Paste from sheet: select rows in Excel or Google Sheets (header row included is best), copy, and paste into the box. Columns are matched by heading. Dates like `17/08/2026`, `12 Aug` and `5 September 2026` are understood (day first); "no due date" is left blank. Rows already saved (same name, item and price) are skipped, so pasting the same sheet twice is safe.

## Validation

Checked on the server, in the route handlers:

- required fields cannot be blank
- price, quantity and hours cannot be negative
- ball weight must be above 0 g
- percentage must be above 0 and at most 100
- the product's yarn must exist
- you cannot use more yarn than is left

Errors come back as `{ error: "message" }` and are shown above the form. Database errors are logged on the server and the browser only sees a plain sentence.

## Adding to it later

Everything follows the same shape: a model in `models/`, a route in `app/api/`, a page in `app/`. To add a new field, add it to the model, to the validator in the collection route, and to the form. Nothing else needs to change.
