# EaaS Nexus rebuild plan

Branch: `rebuild/v2`. Finale: end of January 2027.
Design: https://claude.ai/artifact/M1mYhxUubdYd64pJHZLVAh

## Product in one paragraph

The company owns the solar panels, batteries, cooling units and EV chargers. The customer pays one monthly subscription for a lock-in agreed per customer. Leftover energy belongs to the company and is never credited to the customer. Solar and battery are built in full. Cooling and EV charging are simpler add-ons on the same journey.

## One journey, one status

Each customer site has one status, changed only by the server. Both apps read it.

| Status | Who moves it on | What must be true |
|---|---|---|
| `ESTIMATED` | Customer | Bill and address given, services picked |
| `PHOTOS_SENT` | Customer | Roof, meter and, if needed, parking photos uploaded |
| `VISIT_BOOKED` | Operations | Engineer and time assigned |
| `VISIT_DONE` | Engineer | Measurements, materials, wiring check and discussion recorded |
| `PLAN_SENT` | Operations | Priced by the engine and approved |
| `ACCEPTED` | Customer | Agreement signed |
| `PAID` | Payment service | First month verified by the server |
| `INSTALLING` | Engineer | Installation started |
| `LIVE` | Engineer | Safety test passed and first meter reading received |
| `ENDED` | Operations | Lock-in finished or exit fee settled |

A customer asking for changes moves `PLAN_SENT` back to `VISIT_DONE`. Any site can be `CANCELLED` before `INSTALLING`.

## Roles

- **Customer**: own sites only. The only role available at sign-up.
- **Engineer**: sites assigned to them.
- **Operations**: sites belonging to their provider organisation.
- **Admin**: creates staff accounts, manages materials, prices and pricing rules.

Every site belongs to an organisation from day one, so more local providers can join later. No marketplace is built now.

## Structure

    apps/web          Next.js: public site, customer, operations
    apps/mobile       Expo: customer and engineer
    apps/api          Express: the only way either app reaches data
    packages/pricing  Pricing engine (done, tested)
    packages/contract Request and response shapes, statuses, shared by all three
    packages/theme    Colours, type and spacing from the design

API rules: `/v1` prefix, one error shape (`code`, `message`, `fields`), role and ownership checked in one place, no fallback to made-up data in either app.

## Data

- **People**: organisations, users
- **Journey**: sites, site_photos, site_visits, visit_measurements, status_history
- **Money**: materials, material_prices (dated), pricing_policies, plans, plan_items, contracts, invoices, invoice_lines, payments
- **Service**: installations, installation_steps, devices, meter_readings, alerts, tickets, ticket_messages

A plan stores the prices and policy it was made with, so later price changes never alter a signed deal. Every invoice line can be traced to a contract term or meter readings. Row-level security is on for every table.

## Pricing

Fixed formulas in `packages/pricing`, never AI. The fee recovers equipment, upkeep, finance and margin over the lock-in, less what the equipment is still worth to the company. The engine warns when a customer would pay more than today, and calculates the early exit fee.

All costs and rates are starting assumptions until checked against sources. Gemini may summarise engineer notes, comment on photos and explain a plan. It never sets a price.

## Energy rules

- **Monthly cutoff.** Each month, solar covers the customer's use first. Units left at month end belong to the company. Nothing carries over and there is no seasonal discount. Example: 800 made and 600 used leaves 200 for the company.
- **Shortfall.** The customer buys any other units from the DISCOM at its normal rates.
- **Sizing.** Systems are sized to the lower-use season, within roof space and sanctioned load, so little is left over.
- **To confirm.** Ordinary net metering may carry unused credit forward on the customer's DISCOM bill. Taking it each month needs a suitable DISCOM arrangement, simulated in the demo.

## Battery

- Optional: none, 5 kWh or 10 kWh. The customer picks what should stay on in a power cut, and Operations confirms the size.
- Operations sets the share kept for power cuts. The rest covers evening use.
- It is priced like other equipment, but ages over 10 years instead of 15.
- It is sold as backup power. Under monthly netting it does not lower the bill.
- For the grid, it stores midday solar and lowers evening demand. For the sample home on a sunny day, 5 kWh with 30% kept back cuts 6 to 11 pm demand from 5.0 to 2.1 units.

## Output promise

Each contract states how many units a year the system will make. If it makes less than 99% of that, the shortfall comes off the customer's bill. The stated figure must allow for a poor weather year and panel ageing. For now each missing unit is worth ₹8, up to one month's fee. Exclusions, such as new shade, are still to be set.

## Phases

Phases 1 to 3 are built, along with most of 4. Each phase ends with something that can be shown.

1. **Foundation**: pricing engine (done), shared contract, new database, sign-in, roles, status flow, seeded demo data with reset.
2. **Sell**: website and estimate, photo upload, engineer visit form that works offline, deal desk, plan review, agreement, mock payment.
3. **Run**: installation tracking, meter simulator with faults on demand, live usage, invoices, tickets.
4. **Polish**: Gemini advisor, both themes on every screen, phone layouts, accessibility, empty and error states.
5. **Finale**: demo script, offline backup, deck that claims only what is built, two full rehearsals.

## Checks

- Unit tests for pricing, billing and status changes
- API tests proving each role cannot reach another person's site
- One automated run of the whole journey, sign-up to first invoice
- Type and lint errors fail the build

## Not building

Provider marketplace, leaderboards, national grid pages, lighting service, real payments, real DISCOM connection. The DISCOM and smart meter links are simulated and labelled as simulated.

## Still to research

- Current component costs, GST treatment and government support rules for company-owned rooftop systems
- State rules on exporting energy from company-owned systems and who receives the credit
