/** What the API and both apps agree on: roles, the site journey, and request shapes. */
import { z } from 'zod';

export const ROLES = ['CUSTOMER', 'ENGINEER', 'OPERATIONS', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const STATUSES = [
  'ESTIMATED', 'PHOTOS_SENT', 'VISIT_BOOKED', 'VISIT_DONE', 'PLAN_SENT', 'ACCEPTED', 'PAID', 'INSTALLING', 'LIVE', 'ENDED', 'CANCELLED',
] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  ESTIMATED: 'Waiting for photos',
  PHOTOS_SENT: 'Ready to book a visit',
  VISIT_BOOKED: 'Visit booked',
  VISIT_DONE: 'Plan being priced',
  PLAN_SENT: 'Plan with customer',
  ACCEPTED: 'Waiting for first payment',
  PAID: 'Ready to install',
  INSTALLING: 'Installing',
  LIVE: 'Live',
  ENDED: 'Ended',
  CANCELLED: 'Cancelled',
};

/** `SYSTEM` is the server itself, such as a verified payment. */
type Mover = Role | 'SYSTEM';
const OPS: Mover[] = ['OPERATIONS', 'ADMIN'];
const CANCEL: Mover[] = ['CUSTOMER', ...OPS];

const MOVES: Record<Status, Partial<Record<Status, Mover[]>>> = {
  ESTIMATED: { PHOTOS_SENT: ['CUSTOMER', ...OPS], VISIT_BOOKED: OPS, CANCELLED: CANCEL },
  PHOTOS_SENT: { VISIT_BOOKED: OPS, CANCELLED: CANCEL },
  VISIT_BOOKED: { VISIT_DONE: ['ENGINEER'], CANCELLED: CANCEL },
  VISIT_DONE: { PLAN_SENT: OPS, CANCELLED: CANCEL },
  PLAN_SENT: { ACCEPTED: ['CUSTOMER'], VISIT_DONE: ['CUSTOMER', ...OPS], CANCELLED: CANCEL },
  ACCEPTED: { PAID: ['SYSTEM'], CANCELLED: CANCEL },
  PAID: { INSTALLING: ['ENGINEER'], CANCELLED: CANCEL },
  INSTALLING: { LIVE: ['ENGINEER'], CANCELLED: OPS },
  LIVE: { ENDED: OPS },
  ENDED: {},
  CANCELLED: { ESTIMATED: OPS, PHOTOS_SENT: OPS },
};

export function canMove(from: Status, to: Status, by: Mover): boolean {
  return MOVES[from][to]?.includes(by) ?? false;
}

export const LOCK_INS = [36, 48, 60, 72] as const;
export const SERVICES = ['Solar', 'Battery', 'Cooling', 'EV charging'] as const;
export type Service = (typeof SERVICES)[number];
export const PHOTO_KINDS = ['roof', 'meter', 'switchboard', 'parking', 'survey', 'install', 'problem'] as const;
export const SLOTS = ['Morning, 9 am to noon', 'Afternoon, 1 to 5 pm'] as const;
export const INSTALL_STEPS = ['Structure fixed', 'Panels mounted', 'Wiring and inverter', 'Smart meter online', 'Safety test passed'] as const;

/** Every choice in sign-up. The web and phone apps draw their buttons from this. */
export const CHOICES = {
  homeType: ['Independent house', 'Row house', 'Flat', 'Housing society'],
  owner: ['Yes', 'Jointly', 'No, I rent'],
  roofAccess: ['Only us', 'Shared', 'Not sure'],
  existingSolar: ['No', 'Yes'],
  phase: ['Single phase', 'Three phase', 'Not sure'],
  unpaidBills: ['No', 'Yes'],
  homeInDay: ['Most days', 'Some days', 'Rarely'],
  acs: ['0', '1', '2', '3 or more'],
  powerCuts: ['Rarely', 'A few times a month', 'Most days'],
  planned: ['Electric car', 'Another AC', 'Electric cooking', 'Bigger family', 'Nothing planned'],
  goal: ['Lower bills', 'Backup power', 'Cleaner energy', 'No repairs to worry about'],
  backup: ['Nothing, no battery', 'Lights, fans and fridge', 'Those and more, for longer'],
  language: ['English', 'Marathi', 'Hindi'],
} as const;

export const BACKUP_KWH = [0, 5, 10] as const;

const text = (max = 120) => z.string().trim().min(1, 'Fill this in').max(max);
const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address'));
const phone = z.string().transform((v) => v.replace(/[\s-]/g, '').replace(/^(\+91|0)(?=\d{10}$)/, '')).pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number'));
const password = z.string().min(8, 'Use at least 8 characters').max(200);
/** A date that exists. The server also checks that it has not passed. */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a day').refine((d) => { const t = new Date(`${d}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(d); }, 'Pick a day');

export const EstimateRequest = z
  .object({
    monthlyUnits: z.number().int().min(1).max(5000).optional(),
    monthlyBill: z.number().min(1).max(200_000).optional(),
    sanctionedLoadKw: z.number().min(0.5).max(100).optional(),
    batteryKwh: z.union([z.literal(0), z.literal(5), z.literal(10)]).default(0),
    lockInMonths: z.number().int().min(24).max(120).default(60),
  })
  .refine((v) => v.monthlyUnits || v.monthlyBill, { message: 'Add your units or your usual bill', path: ['monthlyBill'] });

export const HomeProfile = z.object({
  homeType: z.enum(CHOICES.homeType),
  owner: z.enum(CHOICES.owner),
  roofAccess: z.enum(CHOICES.roofAccess),
  existingSolar: z.enum(CHOICES.existingSolar),
  discom: text(60),
  consumerNumber: z.string().trim().regex(/^\d{9,13}$/, 'This is the 9 to 13 digit consumer number on your bill'),
  nameOnBill: text(),
  sanctionedLoadKw: z.number().min(0.5, 'Check the load on your bill').max(100),
  phase: z.enum(CHOICES.phase),
  unpaidBills: z.enum(CHOICES.unpaidBills),
  homeInDay: z.enum(CHOICES.homeInDay),
  acs: z.enum(CHOICES.acs),
  powerCuts: z.enum(CHOICES.powerCuts),
  planned: z.array(z.enum(CHOICES.planned)),
  goal: z.enum(CHOICES.goal),
});
export type HomeProfile = z.infer<typeof HomeProfile>;

export const SignupRequest = z.object({
  name: text(),
  email,
  phone,
  password,
  language: z.enum(CHOICES.language),
  contactConsent: z.literal(true, { error: 'We need this to arrange the visit' }),
  address: text(200),
  pin: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a 6-digit PIN code'),
  monthlyUnits: z.number().int().min(1, 'Add your monthly units').max(5000),
  services: z.array(z.enum(SERVICES)).min(1, 'Pick at least one service'),
  batteryKwh: z.union([z.literal(0), z.literal(5), z.literal(10)]),
  lockInMonths: z.union([z.literal(36), z.literal(48), z.literal(60), z.literal(72)]),
  visitDay: day,
  visitSlot: z.enum(SLOTS),
  profile: HomeProfile,
});
export type SignupRequest = z.infer<typeof SignupRequest>;

export const LoginRequest = z.object({ email, password: z.string().min(1, 'Enter your password').max(200) });

export const PhotoRequest = z.object({
  kind: z.enum(PHOTO_KINDS),
  mime: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  /** Base64, without the data: prefix. The apps shrink photos first. */
  data: z.string().min(1).max(2_800_000, 'This photo is too large'),
});

export const BillFileRequest = z.object({
  mime: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  data: z.string().min(1).max(2_800_000, 'This file is too large'),
});
/** What we try to read from a bill photo. Anything unclear is left out for the customer to type. */
export const BillDetails = z.object({
  discom: z.string().max(60).optional().catch(undefined),
  consumerNumber: z.string().regex(/^\d{9,13}$/).optional().catch(undefined),
  nameOnBill: z.string().max(120).optional().catch(undefined),
  sanctionedLoadKw: z.number().min(0.5).max(100).optional().catch(undefined),
  monthlyUnits: z.number().int().min(1).max(5000).optional().catch(undefined),
  phase: z.enum(['Single phase', 'Three phase']).optional().catch(undefined),
});
export type BillDetails = z.infer<typeof BillDetails>;

export const BookVisitRequest = z.object({ engineerId: z.uuid(), day, slot: z.enum(SLOTS) });
export const RescheduleRequest = z.object({ day, slot: z.enum(SLOTS) });

export const SurveyRequest = z.object({
  roofLengthM: z.number().min(1).max(100),
  roofWidthM: z.number().min(1).max(100),
  roofType: z.enum(['Concrete', 'Metal', 'Tiled']),
  shade: z.enum(['None', 'Some', 'A lot']),
  wiring: z.enum(['Good', 'Needs work', 'Unsafe']),
  earthing: z.boolean(),
  meterReading: z.number().min(0).max(10_000_000),
  agreedServices: z.array(z.enum(SERVICES)).min(1, 'Pick at least one service'),
  batteryKwh: z.union([z.literal(0), z.literal(5), z.literal(10)]),
  notes: text(2000),
});
export type Survey = z.infer<typeof SurveyRequest>;

/** Usable panel positions after walkways, edges and shade. One 500 W panel needs about 2.6 m². */
export function panelSpace(s: Pick<Survey, 'roofLengthM' | 'roofWidthM' | 'shade'>): number {
  const usable = { None: 0.7, Some: 0.55, 'A lot': 0.3 }[s.shade];
  return Math.floor((s.roofLengthM * s.roofWidthM * usable) / 2.6);
}

export const PlanRequest = z.object({
  items: z.array(z.object({ sku: text(40), quantity: z.number().positive().max(200) })).min(1, 'Add at least one item').max(30),
  systemKw: z.number().min(0).max(10),
  batteryReserve: z.union([z.literal(0.3), z.literal(0.5)]).default(0.3),
  subsidy: z.number().min(0).max(500_000).default(0),
  /** The lock-in Operations suggests. */
  lockInMonths: z.number().int().min(24).max(120),
  /** Every lock-in the customer may choose. */
  offeredMonths: z.array(z.number().int().min(24).max(120)).min(1).max(6),
  message: z.string().trim().max(1000).default(''),
});
export type PlanRequest = z.infer<typeof PlanRequest>;

export const AcceptRequest = z.object({
  planId: z.uuid(),
  lockInMonths: z.number().int(),
  signedName: text(),
  pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'PAN looks like ABCDE1234F'),
  agreed: z.literal(true, { error: 'Tick the box to agree' }),
});
/** Ending a live plan. The fee is waived when a new owner has signed for this home. */
export const EndRequest = z.object({ note: text(1000), waiveFee: z.boolean().default(false) });
export const ChangeRequest = z.object({ note: text(1000) });
export const PayRequest = z.object({ method: z.enum(['UPI', 'Card', 'Net banking']) });
export const TicketRequest = z.object({
  siteId: z.uuid(),
  kind: z.enum(['Problem', 'Bill', 'Change', 'Add-on', 'Call back']),
  title: text(),
  body: text(2000),
});
export const MessageRequest = z.object({ body: text(2000) });
export const TicketUpdate = z.object({ status: z.enum(['Open', 'Working on it', 'Fixed']) });
export const ProfileUpdate = z.object({
  phone: phone.optional(),
  language: z.enum(CHOICES.language).optional(),
  autopay: z.boolean().optional(),
  billReminders: z.boolean().optional(),
  sharePartners: z.boolean().optional(),
});
export const MaterialUpdate = z.object({ unitCost: z.number().min(0).max(10_000_000) });
export const PolicyUpdate = z.object({
  annualFinanceRate: z.number().min(0).max(0.4),
  marginRate: z.number().min(0).max(1),
  annualUpkeepRate: z.number().min(0).max(0.2),
  monthlyServiceCost: z.number().min(0).max(5000),
  removalCost: z.number().min(0).max(200_000),
});
export const FaultRequest = z.object({ kind: z.enum(['inverter_off', 'panels_dirty']) });
export const StaffRequest = z.object({ name: text(), email, phone, password, role: z.enum(['ENGINEER', 'OPERATIONS']) });
export const AskRequest = z.object({ question: text(500) });

/** Every failed request has this body. */
export interface ApiError {
  code: 'BAD_INPUT' | 'SIGN_IN' | 'NOT_ALLOWED' | 'NOT_FOUND' | 'WRONG_STEP' | 'TOO_MANY' | 'UNAVAILABLE' | 'SERVER';
  message: string;
  fields?: Record<string, string>;
}
