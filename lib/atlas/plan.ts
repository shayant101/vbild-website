/**
 * Vbild opening planner — deterministic rules that turn a few answers about a new
 * restaurant into a sequenced pre-opening plan, a tax/registration checklist and a
 * needs-based POS profile. Lead times are typical ranges and vary by city and state;
 * the UI says so. No vendor is recommended by name: the point is to buy what you need.
 */

export type Concept = 'counter' | 'full' | 'cafe' | 'truck' | 'bar' | 'ghost'
export type Alcohol = 'none' | 'beer_wine' | 'full'
export type Timeline = 'lt3' | '3to6' | '6to12' | 'gt12'
export type Stage = 'idea' | 'searching' | 'lease' | 'buildout'
export type Channel = 'dinein' | 'takeout' | 'delivery' | 'catering'
export type Budget = 'lt150' | '150to400' | 'gt400' | 'unsure'

export type Answers = {
  concept: Concept
  state: string
  alcohol: Alcohol
  timeline: Timeline
  stage: Stage
  channels: Channel[]
  budget: Budget
  employees: boolean
}

export type Step = { title: string; detail: string; lead?: string; critical?: boolean }
export type Phase = { key: string; title: string; when: string; steps: Step[] }
export type Plan = {
  headline: string
  warnings: { level: 'red' | 'amber'; text: string }[]
  phases: Phase[]
  tax: Step[]
  pos: { mustHave: string[]; niceToHave: string[]; skip: string[]; watchOut: string[] }
  counts: { steps: number; critical: number }
}

export const CONCEPTS: { id: Concept; label: string; sub: string }[] = [
  { id: 'counter', label: 'Quick service / fast casual', sub: 'Order at the counter' },
  { id: 'full', label: 'Full service', sub: 'Servers, tables, tabs' },
  { id: 'cafe', label: 'Café / bakery', sub: 'Coffee, pastries, light food' },
  { id: 'truck', label: 'Food truck', sub: 'Mobile, events, commissary' },
  { id: 'bar', label: 'Bar / lounge', sub: 'Drinks first, food second' },
  { id: 'ghost', label: 'Delivery-only kitchen', sub: 'No dining room' },
]

export const STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY']

// States with no statewide sales tax (local taxes may still apply, e.g. Alaska).
const NO_STATE_SALES_TAX = new Set(['AK', 'DE', 'MT', 'NH', 'OR'])

const STATE_NOTES: Record<string, { salesTax: string; payroll: string }> = {
  CA: { salesTax: 'Seller’s permit from the CDTFA (free) — required before your first sale.', payroll: 'Register with the EDD for payroll taxes once you hire.' },
  TX: { salesTax: 'Texas sales and use tax permit from the Comptroller.', payroll: 'Register with the Texas Workforce Commission for unemployment tax.' },
  NY: { salesTax: 'Certificate of Authority from NY Tax & Finance — at least 20 days before you open.', payroll: 'Register with NY Department of Labor for unemployment insurance.' },
  FL: { salesTax: 'Sales and use tax registration with the Florida Department of Revenue.', payroll: 'Reemployment tax registration with the Florida Department of Revenue.' },
}

const timelineMonths: Record<Timeline, number> = { lt3: 3, '3to6': 6, '6to12': 12, gt12: 18 }

export function buildPlan(a: Answers): Plan {
  const months = timelineMonths[a.timeline]
  const warnings: Plan['warnings'] = []
  const isTruck = a.concept === 'truck'
  const isGhost = a.concept === 'ghost'
  const hasDining = !isTruck && !isGhost && a.channels.includes('dinein')
  const delivery = a.channels.includes('delivery') || isGhost
  const catering = a.channels.includes('catering')
  const stateNote = STATE_NOTES[a.state]

  // ── Warnings ────────────────────────────────────────────────────────────────
  if (a.alcohol !== 'none' && months <= 6) warnings.push({ level: 'red', text: 'Alcohol licenses commonly take several months and some states cap how many exist. With your timeline, plan to open without alcohol and add it later, or move the date.' })
  if (a.alcohol === 'full' && a.concept !== 'bar') warnings.push({ level: 'amber', text: 'A full liquor license can cost far more than beer & wine in many states. Price both before you decide.' })
  if (a.stage === 'lease') warnings.push({ level: 'amber', text: 'You’ve signed a lease: the rent clock is now your biggest risk. Get the health-department plan review and permits moving this week.' })
  if (a.stage === 'idea' || a.stage === 'searching') warnings.push({ level: 'amber', text: 'Before you sign any lease: confirm zoning allows a restaurant, and check for an existing hood, grease interceptor and enough power and gas. Adding them is often the most expensive surprise.' })
  if (a.budget === 'lt150' && (a.concept === 'full' || a.concept === 'bar')) warnings.push({ level: 'amber', text: 'Under $150K is tight for a full-service or bar build-out. Look at second-generation restaurant spaces where the kitchen is already in.' })
  if (a.budget === 'unsure') warnings.push({ level: 'amber', text: 'No budget yet. Build one before the lease: owners in a 2025 survey ran about $63,600 over budget on average.' })
  if (months <= 3 && (a.stage === 'idea' || a.stage === 'searching')) warnings.push({ level: 'red', text: 'Under three months from no location to open is very rare outside food trucks and turnkey spaces. Treat this as a stretch target.' })

  // ── Phases ──────────────────────────────────────────────────────────────────
  const phases: Phase[] = []

  phases.push({
    key: 'numbers', title: 'Numbers & concept', when: 'Now',
    steps: [
      { title: 'Build a break-even model', detail: 'Rent, labor, food cost and fixed costs against realistic covers per day. If it only works at a full room every night, it doesn’t work.', critical: true },
      { title: 'Set a budget with a real contingency', detail: 'Add at least 15% on top of every quote. Owners typically go over, and running out of cash before opening is the failure that can’t be fixed.' },
      { title: 'Lock the concept and price point', detail: 'One sentence: who it’s for, what they order, and what they spend. Everything else — menu, space, POS — follows from it.' },
      ...(a.budget !== 'gt400' ? [{ title: 'Line up funding before commitments', detail: 'SBA loans, equipment financing and personal capital have different timelines. Don’t sign a lease until the money is confirmed.' }] : []),
    ],
  })

  phases.push({
    key: 'entity', title: 'Entity, banking & tax', when: 'Now — takes days, not months',
    steps: [
      { title: 'Form your business entity', detail: `Most independents use an LLC filed with the ${a.state} Secretary of State. Have an accountant confirm the right structure before you file.`, lead: '1–2 weeks' },
      { title: 'Get an EIN from the IRS', detail: 'Free and online, usually issued the same day. Never pay a third-party site for it.', lead: 'Same day' },
      { title: 'Open a business bank account', detail: 'Keep every dollar of the build separate from day one. It makes taxes, loans and investor conversations much easier.', lead: '1 week' },
      { title: 'Get insurance quotes', detail: `General liability and property to start${a.employees ? ', and workers’ comp before your first hire' : ''}${a.alcohol !== 'none' ? ', plus liquor liability' : ''}. Landlords usually ask for proof before handing over keys.`, lead: '1–2 weeks' },
    ],
  })

  if (!isTruck) {
    phases.push({
      key: 'location', title: 'Location & lease', when: a.stage === 'lease' || a.stage === 'buildout' ? 'Done — protect it' : `Months 1–${Math.max(2, Math.round(months / 3))}`,
      steps: [
        { title: 'Check zoning and use before you fall in love', detail: 'Confirm with the city that a restaurant is an allowed use at that address, and what parking or occupancy rules apply.', critical: a.stage === 'idea' || a.stage === 'searching' },
        { title: 'Inspect the infrastructure', detail: 'Hood and fire suppression, grease interceptor, gas line, electrical capacity, restrooms. A second-generation restaurant space can save a large share of your build cost.' },
        { title: 'Negotiate the lease like it’s your biggest purchase', detail: 'Ask for free rent during build-out, a tenant-improvement allowance, a contingency on permits, and limits on the personal guarantee. Have a lawyer read it.', critical: a.stage !== 'lease' && a.stage !== 'buildout' },
      ],
    })
  }

  const permits: Step[] = isTruck
    ? [
        { title: 'Commissary agreement', detail: 'Most areas require a licensed commissary for prep, storage and cleaning. The health department will ask for it.', lead: '1–4 weeks', critical: true },
        { title: 'Mobile food facility permit', detail: 'From the county health department, with a vehicle inspection. Each county you sell in may need its own.', lead: '2–8 weeks', critical: true },
        { title: 'Fire inspection for cooking equipment and propane', detail: 'Usually through the local fire marshal.', lead: '1–4 weeks' },
        { title: 'Event and parking rules', detail: 'Check where you can legally park and sell. Some cities restrict distance from restaurants or time limits.' },
      ]
    : [
        { title: 'Health department plan review', detail: 'Submit your kitchen layout and equipment list before building. Starting construction first is a common, expensive mistake.', lead: '4–12 weeks', critical: true },
        { title: 'Building permits', detail: 'For any construction, plumbing, electrical or hood work, filed by your contractor or architect.', lead: '4–16 weeks', critical: true },
        { title: 'Fire inspection and certificate of occupancy', detail: 'Final sign-offs before you can open your doors.', lead: '1–4 weeks at the end' },
        { title: 'Sign permit', detail: 'Most cities regulate exterior signage separately.', lead: '2–6 weeks' },
      ]
  permits.push({ title: 'Food safety certification', detail: 'At least one certified food protection manager, and food-handler cards for staff where your state requires them.', lead: '1–2 weeks' })
  if (a.alcohol !== 'none') permits.push({ title: a.alcohol === 'full' ? 'Full liquor license' : 'Beer & wine license', detail: `Through the ${a.state} alcohol control agency, often with a public notice period. Start this first — it is usually the longest item on the list.`, lead: 'Often 3–6+ months', critical: true })
  phases.push({ key: 'permits', title: 'Permits & licenses', when: a.alcohol !== 'none' ? 'Start the alcohol license immediately' : 'As soon as you have a location', steps: permits })

  phases.push({
    key: 'menu', title: 'Menu & costing', when: `About ${Math.max(1, Math.round(months / 3))} months out`,
    steps: [
      { title: 'Cost every recipe', detail: 'Ingredient cost per plate against menu price. Many operators target a food cost of roughly 28–35% of the price; know yours before printing a menu.' },
      { title: 'Keep the opening menu short', detail: 'Fewer items means less inventory, less waste, faster training and a POS that’s quicker to set up. Add items once you know what sells.' },
      { title: 'Get three quotes from suppliers', detail: 'A broadline distributor plus local specialty vendors. Prices and delivery minimums vary a lot.' },
      ...(catering ? [{ title: 'Separate catering menu and pricing', detail: 'Per-person pricing, deposits and minimums, built for travel and holding times.' }] : []),
    ],
  })

  phases.push({
    key: 'systems', title: 'Systems: POS, payments & software', when: 'Decide 6–8 weeks before opening',
    steps: [
      { title: 'Choose a POS from your needs, not a sales pitch', detail: 'Use the profile below. Ask every vendor for the total monthly cost: software, hardware, processing and add-ons.', critical: true },
      { title: 'Compare payment processing honestly', detail: 'Flat-rate versus interchange-plus, who owns the hardware, contract length and early-termination fees. Small rate differences add up on every sale.' },
      ...(delivery ? [{ title: 'Plan delivery without losing your margin', detail: 'Third-party apps take a meaningful commission. Offer first-party online ordering too, and price delivery menus accordingly.' }] : []),
      { title: 'Set up accounting from day one', detail: 'Connect the bank, POS and payroll to bookkeeping software so you see prime cost (food + labor) every week.' },
      ...(a.employees ? [{ title: 'Payroll, scheduling and tip handling', detail: 'Pick payroll that handles tips correctly for your state, and a schedule tool your staff will actually use.' }] : []),
    ],
  })

  phases.push({
    key: 'equipment', title: 'Equipment & vendors', when: `About ${Math.max(1, Math.round(months / 4))} months out`,
    steps: [
      { title: 'Buy only what the menu needs', detail: 'Your opening menu decides the equipment list, not the other way around. Consider quality used equipment for big items.' },
      { title: 'Lease or finance the expensive pieces', detail: 'Preserve cash for opening. Compare the total cost of the lease, not just the monthly payment.' },
      { title: 'Schedule deliveries around inspections', detail: 'Equipment must be installed before final health and fire inspections.' },
    ],
  })

  if (a.employees) {
    phases.push({
      key: 'team', title: 'Hiring & training', when: '4–6 weeks before opening',
      steps: [
        { title: 'Hire your key people first', detail: 'Kitchen lead and front-of-house lead early enough to help set up recipes and service.' },
        { title: 'Paperwork for every hire', detail: 'I-9, W-4, your state’s new-hire reporting, required labor posters and minimum-wage rules for your city.' },
        { title: 'Train on the real system', detail: 'Run practice services on your actual POS and menu before guests arrive.' },
      ],
    })
  }

  phases.push({
    key: 'launch', title: 'Day one — and after', when: 'Final 2 weeks',
    steps: [
      { title: 'Soft open with friends and family', detail: 'Two or three practice services with a limited menu. Fix timing and tickets before the public arrives.' },
      { title: 'Claim your Google Business Profile', detail: 'Hours, photos, menu and ordering links live before day one. It’s how most people will find you.' },
      { title: 'Watch prime cost weekly', detail: 'Food plus labor as a share of sales. Catch problems in week two, not month six.' },
      { title: 'Ask happy guests for reviews', detail: 'Early reviews shape the first year. Make it easy at the table.' },
    ],
  })

  // ── Tax & registration checklist ────────────────────────────────────────────
  const tax: Step[] = [
    { title: 'EIN (federal tax ID)', detail: 'IRS, free, online.' },
    { title: NO_STATE_SALES_TAX.has(a.state) ? 'Sales tax: no statewide tax in ' + a.state : 'State sales tax registration', detail: NO_STATE_SALES_TAX.has(a.state) ? 'Check whether your city or borough charges a local sales tax.' : stateNote?.salesTax ?? `Register with the ${a.state} Department of Revenue before your first sale, and set your POS to collect the combined state and local rate.` },
    { title: 'City / county business license', detail: 'Often called a business tax certificate. Required in most cities, renewed yearly.' },
    ...(a.employees ? [
      { title: 'State payroll and unemployment registration', detail: stateNote?.payroll ?? `Register with ${a.state}’s labor or workforce agency before the first payroll.` },
      { title: 'Tip reporting setup', detail: 'Restaurants have specific federal tip-reporting rules. Make sure your POS and payroll capture tips correctly from day one.' },
    ] : []),
    { title: 'Bookkeeping and quarterly estimates', detail: 'Ask your accountant about estimated tax payments and what sales-tax filing frequency applies to you.' },
  ]

  // ── POS profile ─────────────────────────────────────────────────────────────
  const mustHave = new Set<string>(['Fast menu changes and modifiers', 'Reports you can read on your phone', 'Exports to your accounting software'])
  const nice = new Set<string>()
  const skip = new Set<string>()
  const map: Record<Concept, () => void> = {
    counter: () => { mustHave.add('Kitchen display or reliable ticket printing'); mustHave.add('First-party online ordering'); nice.add('Self-order kiosk or QR ordering'); nice.add('Simple loyalty'); skip.add('Table management and reservations'); skip.add('Server handhelds') },
    full: () => { mustHave.add('Floor plan and table management'); mustHave.add('Split checks, coursing and open tabs'); mustHave.add('Tip pooling and tip reporting'); nice.add('Server handhelds for pay-at-table'); nice.add('Reservations integration'); skip.add('Self-order kiosks') },
    cafe: () => { mustHave.add('Very fast counter checkout'); mustHave.add('Rich drink modifiers'); nice.add('Loyalty and pre-orders'); nice.add('Simple inventory for baked goods'); skip.add('Table management'); skip.add('Server handhelds') },
    truck: () => { mustHave.add('Works offline and syncs later'); mustHave.add('Compact hardware with LTE or hotspot'); mustHave.add('Low fixed monthly cost'); nice.add('Pre-orders for events'); skip.add('Multi-terminal setups'); skip.add('Table management') },
    bar: () => { mustHave.add('Open tabs with card pre-authorization'); mustHave.add('Happy-hour and time-based pricing'); nice.add('Pour-level inventory'); nice.add('ID scanning'); skip.add('Kiosks'); skip.add('Reservations unless you take them') },
    ghost: () => { mustHave.add('One place to manage all delivery-app orders'); mustHave.add('First-party online ordering'); mustHave.add('Kitchen display'); skip.add('Front-of-house terminals'); skip.add('Table management'); skip.add('Server handhelds') },
  }
  map[a.concept]()
  if (delivery && a.concept !== 'ghost') mustHave.add('Delivery-app integration so tablets don’t pile up')
  if (catering) nice.add('Deposits, invoices and scheduled orders for catering')
  if (a.employees) nice.add('Built-in staff logins, time clock and permissions')
  if (a.alcohol !== 'none' && a.concept !== 'bar') nice.add('Age prompts on alcohol items')
  if (!hasDining && a.concept !== 'counter' && a.concept !== 'cafe') skip.add('Dine-in features you won’t use')
  const watchOut = [
    'Multi-year contracts and early-termination fees',
    'Proprietary hardware you can’t take with you',
    'Processing rates bundled so you can’t compare them',
    'Paying for add-ons you were told you “need” on day one',
  ]

  const all = [...phases.flatMap((p) => p.steps), ...tax]
  const conceptLabel = CONCEPTS.find((c) => c.id === a.concept)?.label.toLowerCase() ?? 'restaurant'
  return {
    headline: `Your opening plan: ${conceptLabel} in ${a.state}`,
    warnings, phases, tax,
    pos: { mustHave: [...mustHave], niceToHave: [...nice], skip: [...skip], watchOut },
    counts: { steps: all.length, critical: all.filter((s) => s.critical).length },
  }
}
