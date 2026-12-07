import { num } from './format';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

/**
 * Billing demo state shared by the Gluon user (buys plans, pays for services)
 * and Gluon admin (manages plans and service prices). Persisted in localStorage
 * so admin changes show up on the user side in the same browser.
 */

export interface Plan {
  id: string;
  name: string;
  gb: number;
  price: number;            // per month, sum
  features: string[];
  popular?: boolean;
  active: boolean;          // visible to users
}

/** legacy: price kept for already-subscribed users when a change applies only to new users. */
/** What the service itself gets from each monthly payment: a fixed sum or a share of the price. */
export interface Payout { kind: 'fixed' | 'percent'; value: number }
/**
 * How much of Gluon's commission goes to the client's bank (only for clients who came through a bank).
 * def — default % for every bank; perBank — % for a specific bank (0 = not shared).
 */
export interface BankShare { def: number; perBank: Record<string, number> }
/** One way to pay for a service: a name, how many months it covers and its price (e.g. «Квартал», 3, 420 000). */
export interface ServiceTariff { id: string; name: string; months: number; price: number }
/** A price change admin scheduled for later: it replaces `tariffs` on `start` (дд.мм.гггг). */
export interface PendingPrice { tariffs: ServiceTariff[]; start: string; mode: 'all' | 'new'; at: string }
/**
 * price — monthly price of the shortest option (kept for totals and reports); tariffs — every option users can pick.
 * legacy — options kept for current clients when a change applies only to new clients.
 */
export interface ServicePrice {
  price: number; active: boolean; tariffs?: ServiceTariff[]; legacy?: ServiceTariff[];
  changed?: { at: string; start: string; mode: 'all' | 'new'; from: number }; pending?: PendingPrice; payout?: Payout; bankShare?: BankShare;
}
/** Options of a service, shortest first; a service without options is sold by the month at `price`. */
export const tariffsOf = (p?: Pick<ServicePrice, 'price' | 'tariffs'>): ServiceTariff[] =>
  p?.tariffs?.length ? [...p.tariffs].sort((a, b) => a.months - b.months) : [{ id: 'm1', name: 'Месяц', months: 1, price: p?.price ?? 0 }];
/** Monthly price of the shortest option. */
export const monthlyOf = (t: ServiceTariff[]) => (t[0] ? Math.round(t[0].price / t[0].months) : 0);
/** «1 мес.», «3 мес.», «1 год», «2 года». */
export const monthsLabel = (n: number) => (n % 12 === 0 ? `${n / 12} ${n / 12 === 1 ? 'год' : n / 12 < 5 ? 'года' : 'лет'}` : `${n} мес.`);
const ddmm = (s: string) => { const [d, m, y] = s.split('.').map(Number); return new Date(y, m - 1, d).getTime(); };
/** Apply scheduled price changes whose day has come. */
function applyDue(prices: Record<string, ServicePrice>): Record<string, ServicePrice> {
  const now = new Date(); now.setHours(0, 0, 0, 0);
  let changed = false;
  const out = Object.fromEntries(Object.entries(prices).map(([id, p]) => {
    if (!p.pending || ddmm(p.pending.start) > now.getTime()) return [id, p];
    changed = true;
    const old = tariffsOf(p);
    const { tariffs, start, mode, at } = p.pending;
    return [id, { ...p, tariffs, price: monthlyOf(tariffsOf({ price: 0, tariffs })), legacy: mode === 'new' ? (p.legacy ?? old) : undefined, changed: { at, start, mode, from: p.price }, pending: undefined }];
  }));
  return changed ? out : prices;
}

/** Split of one payment of `price` sum covering `months` for a client of `bank` (undefined = direct Gluon client). A fixed payout is per month. */
export function splitPayment(price: number, p: Pick<ServicePrice, 'payout' | 'bankShare'>, bank?: string, months = 1) {
  const payout = p.payout ?? { kind: 'percent', value: 70 };
  const service = Math.min(price, Math.round(payout.kind === 'fixed' ? payout.value * months : (price * payout.value) / 100));
  const gross = Math.max(0, price - service);
  const pct = bank ? (p.bankShare?.perBank[bank] ?? p.bankShare?.def ?? 0) : 0;
  const toBank = Math.round((gross * pct) / 100);
  return { price, service, toBank, gluon: gross - toBank, bankPct: pct };
}

export type SubStatus = 'active' | 'unpaid' | 'trial';
export interface ServiceSub { status: SubStatus; paidUntil: string; autoRenew: boolean }

/**
 * A service the user has connected — paid through Gluon: the user opens it with «Войти через Gluon» and Gluon gets
 * its data. A service paid directly in the service itself does not count: in Gluon it is simply not connected.
 */
export type LinkStatus = 'connected';
/** Data of services is synced once a day (beta). */
export const SYNC_TIME = '06:00';

/** One movement of the Gluon balance. card — masked card of a top-up; reason — why Gluon changed the balance by hand. */
export interface Payment { id: number; date: string; time?: string; title: string; amount: number; kind: 'topup' | 'plan' | 'service' | 'storage' | 'adjust'; card?: string; reason?: string; by?: string }
/** Card saved by the company (profile / top-up). */
export interface SavedCard { id: string; number: string; exp: string; brand: string; name: string; added: string }
/** Manual change of a company's balance by Gluon admin (kept for every company; stored in the audit log too). */
export interface BalanceAdj { id: string; date: string; time: string; amount: number; reason: string; note?: string; by: string }

interface BillingData {
  plans: Plan[];
  prices: Record<string, ServicePrice>;
  currentPlan: string;
  planUntil: string;
  subs: Record<string, ServiceSub>;
  balance: number;
  payments: Payment[];
  usedGb: number;
  linked: Record<string, LinkStatus>;
  cards: SavedCard[];
  mainCard: string;
  /** company id → manual balance changes (companies other than the signed-in demo company) */
  adjustments: Record<string, BalanceAdj[]>;
  /** GB every new user gets for free (= the free plan); more space comes with a paid plan */
  freeGb: number;
}

const DEFAULT: BillingData = {
  plans: [
    { id: 'base', name: 'Базовый', gb: 512, price: 0, active: true, features: ['512 GB в Gluon Архиве', 'До 3 сервисов', '2 сотрудника', 'Поддержка в чате'] },
    { id: 'business', name: 'Бизнес', gb: 1024, price: 49_000, active: true, popular: true, features: ['1 TB в Gluon Архиве', 'До 10 сервисов', '10 сотрудников', 'Импорт банковских выписок', 'Приоритетная поддержка'] },
    { id: 'pro', name: 'Про', gb: 2048, price: 89_000, active: true, features: ['2 TB в Gluon Архиве', 'Безлимит сервисов', '30 сотрудников', 'Расширенная аналитика', 'Персональный менеджер'] },
    { id: 'corp', name: 'Корпоративный', gb: 5120, price: 199_000, active: true, features: ['5 TB в Gluon Архиве', 'Безлимит сервисов и сотрудников', 'API доступ', 'SLA 99.9%'] },
  ],
  prices: {
    salomsavdo: { price: 150_000, active: true, tariffs: [{ id: 'm1', name: 'Месяц', months: 1, price: 150_000 }, { id: 'm3', name: 'Квартал', months: 3, price: 420_000 }, { id: 'm12', name: 'Год', months: 12, price: 1_500_000 }], payout: { kind: 'percent', value: 70 }, bankShare: { def: 50, perBank: { hayot: 30 } } },
    robohub: { price: 120_000, active: true, tariffs: [{ id: 'm1', name: 'Месяц', months: 1, price: 120_000 }, { id: 'm6', name: 'Полгода', months: 6, price: 650_000 }], payout: { kind: 'fixed', value: 90_000 }, bankShare: { def: 50, perBank: {} } },
    billz: { price: 150_000, active: true, tariffs: [{ id: 'm1', name: 'Месяц', months: 1, price: 150_000 }, { id: 'm3', name: 'Квартал', months: 3, price: 420_000 }, { id: 'm6', name: 'Полгода', months: 6, price: 800_000 }, { id: 'm12', name: 'Год', months: 12, price: 1_500_000 }], payout: { kind: 'fixed', value: 100_000 }, bankShare: { def: 50, perBank: { kapital: 40 } } },
    clockster: { price: 99_000, active: true, tariffs: [{ id: 'm1', name: 'Месяц', months: 1, price: 99_000 }, { id: 'm12', name: 'Год', months: 12, price: 990_000 }], payout: { kind: 'percent', value: 75 }, bankShare: { def: 50, perBank: {} } },
    delever: { price: 110_000, active: true, tariffs: [{ id: 'm1', name: 'Месяц', months: 1, price: 110_000 }], payout: { kind: 'percent', value: 70 }, bankShare: { def: 0, perBank: {} } },
  },
  currentPlan: 'base',
  planUntil: '—',
  subs: {
    salomsavdo: { status: 'active', paidUntil: '10.12.2026', autoRenew: true },
    billz: { status: 'active', paidUntil: '10.12.2026', autoRenew: true },
    robohub: { status: 'unpaid', paidUntil: '20.11.2026', autoRenew: false },
    clockster: { status: 'active', paidUntil: '24.12.2026', autoRenew: true },
  },
  // = sum of the history below (the admin ledger of this company is built from the same list)
  balance: 182_000,
  usedGb: 468, // demo company is close to the 512 GB of «Базовый»
  linked: { salomsavdo: 'connected', billz: 'connected', clockster: 'connected' },
  payments: [
    { id: 7, date: '24.11.2026', time: '11:05', title: 'Подписка Clockster · 1 мес.', amount: -99_000, kind: 'service' },
    { id: 6, date: '18.11.2026', time: '16:40', title: 'Доп. место в архиве · +100 GB', amount: -19_000, kind: 'storage' },
    { id: 5, date: '12.11.2026', time: '10:12', title: 'Пополнение баланса · карта •••• 2345', amount: 100_000, kind: 'topup', card: '2412 •••• 2345' },
    { id: 4, date: '10.11.2026', time: '09:31', title: 'Подписка Billz · 1 мес.', amount: -150_000, kind: 'service' },
    { id: 3, date: '10.11.2026', time: '09:30', title: 'Подписка Salom Savdo · 1 мес.', amount: -150_000, kind: 'service' },
    { id: 2, date: '01.11.2026', time: '14:22', title: 'Пополнение баланса · карта •••• 4500', amount: 500_000, kind: 'topup', card: '5614 •••• 4500' },
  ],
  cards: [
    { id: 'c1', number: '2412 0344 0989 2345', exp: '01/31', brand: 'mastercard', name: 'Основная карта', added: '14.06.2026' },
    { id: 'c2', number: '4200 0344 0989 2345', exp: '01/31', brand: 'visa', name: 'Visa Business', added: '02.07.2026' },
    { id: 'c3', number: '5614 0987 2311 4500', exp: '01/31', brand: 'uzcard', name: 'Uzcard', added: '20.08.2026' },
    { id: 'c4', number: '9860 0987 2311 4500', exp: '01/31', brand: 'humo', name: 'Humo', added: '01.11.2026' },
  ],
  mainCard: 'c1',
  adjustments: {},
  freeGb: 512,
};
export const maskCard = (n: string) => `${n.slice(0, 4)} •••• ${n.slice(-4)}`;
export const cardBrand = (n: string) => (n.startsWith('4') ? 'visa' : n.startsWith('5614') || n.startsWith('8600') ? 'uzcard' : n.startsWith('5') || n.startsWith('2') ? 'mastercard' : n.startsWith('9860') ? 'humo' : 'uzcard');

export type PayResult = 'ok' | 'insufficient';

interface BillingState extends BillingData {
  topUp: (amount: number, card?: { id?: string; masked?: string }) => void;
  addCard: (c: Omit<SavedCard, 'id' | 'added'>) => string;
  removeCard: (id: string) => void;
  updateCard: (id: string, patch: Partial<SavedCard>) => void;
  setMainCard: (id: string) => void;
  /** own — the change is for the signed-in demo company: its balance and history change right away */
  adjustBalance: (companyId: string, amount: number, reason: string, note: string | undefined, by: string, own: boolean) => void;
  buyPlan: (id: string, months: number) => PayResult;
  /** pay for `months` of a service at `amount` (an option of the service; default — monthly price × months) */
  payService: (id: string, months: number, amount?: number, option?: string) => PayResult;
  setAutoRenew: (id: string, v: boolean) => void;
  savePlan: (p: Plan) => void;
  /** change the free space of new users; the free plan follows it */
  setFreeGb: (gb: number) => void;
  deletePlan: (id: string) => void;
  setPrice: (id: string, patch: Partial<ServicePrice>) => void;
  reset: () => void;
  setLink: (id: string, s: LinkStatus | null) => void;
}

const Ctx = createContext<BillingState | null>(null);
const KEY = 'gluon.billing.v7';

const today = () => new Date().toLocaleDateString('ru-RU');
const now = () => new Date().toTimeString().slice(0, 5);
const addMonths = (m: number) => { const d = new Date(); d.setMonth(d.getMonth() + m); return d.toLocaleDateString('ru-RU'); };

export function BillingProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<BillingData>(() => {
    let d = DEFAULT;
    try { const v = localStorage.getItem(KEY); if (v) d = { ...DEFAULT, ...JSON.parse(v) }; } catch { /* storage unavailable */ }
    return { ...d, prices: applyDue(d.prices) };
  });
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage unavailable */ } }, [data]);

  const pay = useCallback((amount: number, title: string, kind: Payment['kind'], apply: (d: BillingData) => Partial<BillingData>): PayResult => {
    let result: PayResult = 'ok';
    setData((d) => {
      if (d.balance < amount) { result = 'insufficient'; return d; }
      return { ...d, ...apply(d), balance: d.balance - amount, payments: [{ id: Date.now(), date: today(), time: now(), title, amount: -amount, kind }, ...d.payments] };
    });
    return result;
  }, []);

  const value = useMemo<BillingState>(() => ({
    ...data,
    topUp: (amount, via) => setData((d) => {
      const c = d.cards.find((x) => x.id === (via?.id ?? d.mainCard)) ?? d.cards[0];
      const card = via?.masked ?? (c ? maskCard(c.number) : undefined);
      return { ...d, balance: d.balance + amount, payments: [{ id: Date.now(), date: today(), time: now(), title: `Пополнение баланса${card ? ` · карта •••• ${card.slice(-4)}` : ''}`, amount, kind: 'topup', card }, ...d.payments] };
    }),
    addCard: (c) => { const id = `c${Date.now().toString(36)}`; setData((d) => ({ ...d, cards: [...d.cards, { ...c, id, added: today() }] })); return id; },
    removeCard: (id) => setData((d) => { const cards = d.cards.filter((x) => x.id !== id); return { ...d, cards, mainCard: d.mainCard === id ? cards[0]?.id ?? '' : d.mainCard }; }),
    updateCard: (id, patch) => setData((d) => ({ ...d, cards: d.cards.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
    setMainCard: (id) => setData((d) => ({ ...d, mainCard: id })),
    adjustBalance: (cid, amount, reason, note, by, own) => setData((d) => {
      const adj: BalanceAdj = { id: `adj-${Date.now()}`, date: today(), time: now(), amount, reason, note, by };
      if (own) return { ...d, balance: d.balance + amount, payments: [{ id: Date.now(), date: adj.date, time: adj.time, title: `Корректировка Gluon · ${reason}`, amount, kind: 'adjust', reason: note ? `${reason}: ${note}` : reason, by }, ...d.payments] };
      return { ...d, adjustments: { ...d.adjustments, [cid]: [...(d.adjustments[cid] ?? []), adj] } };
    }),
    buyPlan: (id, months) => {
      const plan = data.plans.find((p) => p.id === id)!;
      if (data.balance < plan.price * months) return 'insufficient';
      return pay(plan.price * months, `Тариф «${plan.name}» · ${months} мес.`, 'plan', () => ({ currentPlan: id, planUntil: plan.price ? addMonths(months) : '—' }));
    },
    payService: (id, months, amount, option) => {
      const total = amount ?? (data.prices[id]?.price ?? 0) * months;
      if (data.balance < total) return 'insufficient';
      const name = id.charAt(0).toUpperCase() + id.slice(1);
      return pay(total, `Подписка ${name} · ${option ? `${option}, ` : ''}${monthsLabel(months)}`, 'service', (d) => ({
        subs: { ...d.subs, [id]: { status: 'active', paidUntil: addMonths(months), autoRenew: d.subs[id]?.autoRenew ?? true } },
        linked: { ...d.linked, [id]: 'connected' },
      }));
    },
    setAutoRenew: (id, v) => setData((d) => ({ ...d, subs: { ...d.subs, [id]: { ...d.subs[id], autoRenew: v } } })),
    savePlan: (p) => setData((d) => ({ ...d, plans: d.plans.some((x) => x.id === p.id) ? d.plans.map((x) => (x.id === p.id ? p : x)) : [...d.plans, p] })),
    setFreeGb: (gb) => setData((d) => ({ ...d, freeGb: gb, plans: d.plans.map((p) => (p.id !== 'base' ? p : { ...p, gb, features: p.features.map((x) => (/^\d+(\.\d+)?\s*(GB|TB) в Gluon Архиве$/.test(x) ? `${gbLabel(gb)} в Gluon Архиве` : x)) })) })),
    deletePlan: (id) => setData((d) => ({ ...d, plans: d.plans.filter((x) => x.id !== id) })),
    setPrice: (id, patch) => setData((d) => ({ ...d, prices: { ...d.prices, [id]: { ...d.prices[id], ...patch } } })),
    reset: () => setData(DEFAULT),
    setLink: (id, st) => setData((d) => { const linked = { ...d.linked }; if (st) linked[id] = st; else delete linked[id]; return { ...d, linked }; }),
  }), [data, pay]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBilling() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useBilling outside BillingProvider');
  return v;
}

export const sum = (n: number) => `${n < 0 ? '−' : ''}${num(Math.abs(n))} сум`;
export const gbLabel = (gb: number) => (gb >= 1024 ? `${+(gb / 1024).toFixed(1)} TB` : `${gb} GB`);
