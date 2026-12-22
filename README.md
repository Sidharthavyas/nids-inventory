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

Each order holds: order number, order date, name, item name, amount paid, price, phone, address, due date (our finish-by deadline), aim-to-finish date, delivered-on date, delivery charge, packaging, payment mode (Prepaid / COD) and a status (Pending → Completed → Delivered, or Cancelled).

**Price is what the customer pays.** Shipping and packaging are *your* costs: they are taken out of the price, never added to the customer's bill.

```text
price ₹900 · shipping ₹70 · packaging ₹50
customer pays ₹900 · balance = ₹900 − paid · you keep ₹780
```

Profit on the dashboard, Monthly stats and exports = money in − expenses − shipping − packaging. Older orders that were marked "paid in full" as price + shipping are read as paid up to the price.

Paste from sheet: select rows in Excel or Google Sheets (header row included is best), copy, and paste into the box. Columns are matched by heading. Dates like `17/08/2026`, `12 Aug` and `5 September 2026` are understood (day first); "no due date" is left blank. Rows already saved (same name, item and price) are skipped, so pasting the same sheet twice is safe. Add a `Status` column (Delivered, Completed, Cancelled) to bring in old orders that are already done; with `Advance Paid` equal to the price they count as fully paid on the dashboard. A delivered order without a `Delivery date` uses its order date, or stays blank.

## Reminders

In the Android app, every **Pending** order with a due date or an aim-to-finish date gets a notification on the phone, on the day and (by default) one day before, at 9:00 AM. They ring even when the app is closed and come back after a restart. Tapping one opens the order. Time, days ahead and on/off are on the **Reminders** page (saved on each phone separately). Reminders are rebuilt whenever the app opens or an order changes; Completed, Delivered and Cancelled orders get none.

In a browser nothing can ring while the page is closed, so the website shows the same list on the Reminders page, and the dashboard has a **Needs attention** box (overdue, due today/tomorrow, aim to finish today/tomorrow).

## Crocheters (Made by)

When another crocheter makes an order, fill in **Made by** in the order form: name, phone, address and what you pay them. All optional. Pick a name you've used before and the phone and address fill in by themselves. The pay counts as a cost like shipping and packaging, so "You keep", profit, Monthly stats and the monthly export subtract it. Search on the Customers page finds orders by crocheter, and the orders export lists who made each one.

## Sorting

Lists show the newest first: orders by order date (Customers has a **Due soonest** switch for deadlines), completed orders by delivery date, Regulars by most recent order, and exports newest first.

## Order photos

In the order form, **Add photo** takes up to 6 photos (camera or gallery). They are shrunk on the phone to at most 1600 px (usually 100–300 KB) and stored in MongoDB in the `orderimages` collection, separate from the order list so it stays fast. A card with photos shows only a small camera button; tapping it opens the photos full screen (swipe or arrows for the next one). **Download** saves the photo on screen and **All** saves every photo of the order; in the Android app they open the share sheet (Files, Drive, WhatsApp…). Deleting an order deletes its photos. The JSON backup includes them as base64.

## Order dates and payment

- **Order date**: when the order was placed.
- **Due date (finish by)**: our internal deadline to finish making it. This is what goes on Google Calendar.
- **Aim to finish**: optional earlier target (stored as `completionDate`).
- **Delivered on** (`deliveryDate`): when it was actually delivered. Filled in with today when an order is marked Delivered; editable.

Status: Pending → Completed (made) → Delivered, or Cancelled at any point.

**Payment mode** is how the balance is collected: `PREPAID` (before dispatch) or `COD` (on delivery). It is separate from **payment status** (Unpaid / Advance paid / Fully paid), which is always worked out from the amounts. Each order also gets a number such as `NID-1042`.

After updating an existing database, run once (safe to repeat):

```bash
npm run migrate:orders -- --dry   # preview
npm run migrate:orders            # apply
```

It sets `paymentMode` to PREPAID where missing, adds an empty `deliveryDate`, and numbers older orders oldest-first. It does not touch due dates.

## Google Calendar

Every **Pending** order with a due date gets one all-day event on your Google Calendar:

```text
🧶 Nids Order Due — Custom Couple Doll — Priya
```

The description has the order number, item, customer name, due date, status, payment mode, amounts and a link back to the order. Phone numbers and addresses are never sent.

- Due date changed → the same event moves. Title/customer/payment changed → the same event updates.
- Completed, Delivered, Cancelled, deleted, or due date cleared → the event is removed. Reopening brings the same event back.
- The event id is derived from the order id and a fingerprint is stored on the order, so syncing again never makes duplicates and an unchanged order makes no API call.
- If Google fails, the order is still saved. The card shows *Google Calendar sync failed · Retry*, and **Sync now** on the Customers page (or the daily cron in `vercel.json`) retries everything and removes leftover events.
- Edit orders in Nids, not in Google Calendar — changes made there are overwritten on the next sync.

### Setting it up (service account, recommended)

1. In [Google Cloud Console](https://console.cloud.google.com/) create a project, then enable **Google Calendar API** (APIs & Services → Library).
2. IAM & Admin → Service Accounts → **Create service account** (no roles needed). Open it → Keys → Add key → **JSON**. A file downloads.
3. In [Google Calendar](https://calendar.google.com/) → Settings → your calendar → **Share with specific people** → add the service account's email (`…@….iam.gserviceaccount.com`) with **Make changes to events**.
4. Add to `.env.local` and to Vercel → Settings → Environment Variables:

```env
GOOGLE_CALENDAR_ID=you@gmail.com
GOOGLE_SERVICE_ACCOUNT_JSON={"type":"service_account",...whole file on one line...}
NIDS_APP_URL=https://your-app.vercel.app
CRON_SECRET=any-long-random-string
```

5. Redeploy, open **Customers**, press **Sync now**. Existing open orders appear on your calendar.

Instead of the JSON you can set `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_PRIVATE_KEY`. Or use your own account with `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` and `GOOGLE_OAUTH_REFRESH_TOKEN` (scope `https://www.googleapis.com/auth/calendar.events`; publish the OAuth app, because refresh tokens of apps left in "Testing" expire after 7 days). Credentials are only read on the server.

Optional: `GOOGLE_CALENDAR_SHOW_AMOUNTS=false` leaves money out of events; `GOOGLE_CALENDAR_SYNC=off` pauses syncing.

API: `GET /api/calendar/sync` (status; runs a full sync when called by Vercel Cron with `CRON_SECRET`), `POST /api/calendar/sync` (Sync now; `{ "force": true }` re-sends everything), `POST /api/customers/:id/calendar` (retry one order).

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

## Login

Every page and API route needs a password. Set `ADMIN_PASSWORD` in Vercel → Settings → Environment Variables (and in `.env.local` for local use), then redeploy. Until it is set, the app stays locked and the login page says so. You stay logged in for 30 days per device; "Log out" is on the dashboard. Changing the password logs out every device. Vercel Cron's calendar sync still works because it sends `CRON_SECRET`.

## Earnings, regulars and backups

- Dashboard → Earnings: money in (paid on all non-cancelled orders), money out (expenses + packaging) and profit, plus sales month by month by order date. Orders without an order date count in the totals but not in a month.
- Orders can link the made pieces from Products. The order card then shows the made cost and margin (price − made cost − packaging).
- Regulars (`/regulars`): everyone who ordered, with order count and spend. Similar spellings (Dhruv / Dhurv) are suggested for merging; merge or rename changes the name on all their orders.
- Export (`/export`): pick This month, Last month, Last 3 months, This year, Last year, All time, one month, or custom dates, then download any of: Monthly revenue, Orders, Customers (one row per person), Expenses, Expense items, Yarn stock, Materials stock, Products. Plus a full JSON backup. API: `/api/export?what=…&from=yyyy-mm-dd&to=yyyy-mm-dd`.

## Expenses, item by item

An expense can be one amount, or a list of items: name, kind (Safety eyes, Bouquet wrapping sheet… or type a new kind), quantity, unit and price each. The total is worked out from the items. Categories (Yarn, Material, Packaging, Shipping, Other) can be extended with "+ Create new category". Kinds and item names you have used before are suggested next time.

## Android app (APK)

`mobile/` is a Capacitor shell that opens the live site (`https://nids-inventory.vercel.app`, set in `mobile/capacitor.config.json`) as an app. Changes to the site show up in the app as soon as they are deployed — no new APK needed. Exports open the Android share sheet so you can save to Files/Drive or send them.

Rebuild the APK (needs JDK 21 and the Android SDK):

```bash
cd mobile
npm install
npm run android:init                     # first time only: creates android/ with icons (not kept in git)
node android-extras.mjs                  # notification icon + build output outside OneDrive
npx cap sync android
cd android && ./gradlew assembleDebug   # → ~/nids-android-build/app/outputs/apk/debug/app-debug.apk
```

