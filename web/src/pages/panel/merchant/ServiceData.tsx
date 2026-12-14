import { useMemo, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Download, Info, RefreshCw } from 'lucide-react';
import { SYNC_TIME } from '../../../lib/billing';
import { BrandMark } from '../../../components/ui';
import { ChartTip } from '../../../components/ChartTip';
import { SERVICES } from '../../../data/mock';
import { TODAY, parseDate, fmtDate, type Client } from '../../../lib/merchant';
import { Num, axisNum, num } from '../../../lib/format';
import { downloadXlsx } from '../../../lib/excel';
import { ANIM } from '../../../lib/chart';
import { useApp } from '../../../lib/store';
import { PeriodFilter, bucketsOf, inRange, rangeLabel, rangeOf, toMonthly, type Period, type Range } from './period';
import './merchant.css';

/** Deterministic pseudo-random numbers, so the mock stays the same on every open. */
function rng(seed: string) {
  let h = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 2166136261);
  return () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return (h % 10_000) / 10_000; };
}
const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');
const MON = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const tot = <T,>(xs: T[], f: (x: T) => number) => sum(xs.map(f));
const share = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const plural = (n: number, one: string, few: string, many: string) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);

const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addD = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const lenOf = (r: Range) => Math.round((r.to.getTime() - r.from.getTime()) / DAY) + 1;
function eachDay(r: Range) {
  const out: Date[] = [];
  for (let d = r.from; d <= r.to; d = addD(d, 1)) out.push(d);
  return out;
}
/** The service only has data from the day it was connected. */
const clip = (r: Range, since: Date): Range | null => { const from = r.from < since ? since : r.from; return from > r.to ? null : { from, to: r.to }; };
/** Same-length period right before. */
const prevOf = (r: Range): Range => ({ from: addD(r.from, -lenOf(r)), to: addD(r.from, -1) });
/** Months the range touches (first day of each). */
function monthsIn(r: Range) {
  const out: Date[] = [];
  for (let m = new Date(r.from.getFullYear(), r.from.getMonth(), 1); m <= r.to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) out.push(m);
  return out;
}
const monthRange = (m: Date, since: Date): Range | null => clip({ from: m, to: new Date(Math.min(new Date(m.getFullYear(), m.getMonth() + 1, 0).getTime(), TODAY.getTime())) }, since);
const mLabel = (d: Date) => `${MON[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
const monthsText = (ms: Date[]) => (ms.length === 1 ? mLabel(ms[0]) : `${mLabel(ms[0])} — ${mLabel(ms[ms.length - 1])}`);
const delta = (a: number, b?: number) => (b ? Math.round((a / b - 1) * 100) : undefined);

/** Chart points: day records summed into the period's buckets (days → weeks → months as the period grows). */
function buckets<T extends { date: Date }>(r: Range, recs: T[], f: (xs: T[]) => Record<string, number>) {
  return bucketsOf(r).map((b) => ({ d: b.label, ...f(recs.filter((x) => inRange(x.date, b))) }));
}

/* ---------- dashboard model ---------- */

export type Kpi = { label: string; value: number; unit?: string; delta?: number; deltaUnit?: string; good?: 'up' | 'down'; sub?: string };
type Series = { key: string; name: string; color: string; kind: 'bar' | 'area' | 'line'; stack?: boolean; right?: boolean };
type Figure = { label: string; value: string; tone?: 'ok' | 'bad' };
type Cell = string | number;
export type Block =
  | { type: 'chart'; title: string; sub?: string; wide?: boolean; height?: number; data: Record<string, Cell>[]; series: Series[]; unit?: string; figures?: Figure[] }
  | { type: 'table'; title: string; sub?: string; wide?: boolean; head: string[]; rows: Cell[][]; foot?: Cell[] }
  | { type: 'bars'; title: string; sub?: string; wide?: boolean; unit?: string; items: { name: string; value: number; color: string; note?: string }[] };
export interface Dash { kpis: Kpi[]; blocks: Block[]; alerts?: string[]; note?: string }
/** R — the picked period cut to the service's data; prev — the period before it (for deltas), when the service already had data then. */
interface Ctx { c: Client; since: Date; R: Range; prev: Range | null }

const C = { primary: 'var(--primary)', ok: 'var(--success)', warn: '#F79009', bad: 'var(--error)', blue: '#2E90FA', violet: '#7A5AF8', teal: '#0F9D76', gray: '#98A2B3' };
const START_ALL = new Date(2025, 0, 1);
const yearsSince = (d: Date) => (d.getTime() - START_ALL.getTime()) / (365 * DAY);
const weekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

/* ---------- Salom Savdo: a shop's cash register ---------- */

const SS_ITEMS = [
  ['Сахар 1 кг', 'Бакалея'], ['Масло подсолнечное 1 л', 'Бакалея'], ['Мука 2 кг', 'Бакалея'], ['Рис девзира 1 кг', 'Бакалея'], ['Чай чёрный 100 г', 'Бакалея'],
  ['Яйца 10 шт', 'Молочные'], ['Молоко 1 л', 'Молочные'], ['Кока-кола 1,5 л', 'Напитки'], ['Вода Hydrolife 1,5 л', 'Напитки'], ['Сигареты', 'Табак'], ['Хлеб', 'Хлеб'], ['Шоколад Snickers', 'Сладости'],
] as const;
const SS_STALE = ['Кофе в зёрнах 1 кг', 'Оливковое масло 0,5 л', 'Детское пюре', 'Корм для кошек 2 кг', 'Губки для посуды', 'Батарейки AA'];
const SS_SUPPLIERS = ['ООО “Coca-Cola Ichimligi”', 'ООО “Makfa Distribution”', 'ЯТТ “Dehqon Bozor”', 'ООО “Nestle Uzbekistan”'];

function ssParams(c: Client) {
  const r = rng(`${c.id}:salomsavdo`);
  const scale = 0.5 + r() * 1.5, avgCheck = Math.round(38_000 + r() * 25_000), margin = 0.16 + r() * 0.12, growth = -0.05 + r() * 0.35;
  const pay = [0.35 + r() * 0.2, 0.25 + r() * 0.15, 0.1 + r() * 0.1, 0.03 + r() * 0.07, 0.01 + r() * 0.03];
  const items = SS_ITEMS.map(([name, cat]) => ({ name, cat, w: 0.3 + r(), price: Math.round(avgCheck * (0.06 + r() * 0.3)), m: Math.round((margin - 0.08 + r() * 0.16) * 100) }));
  const hourly = Array.from({ length: 15 }, (_, k) => { const h = 8 + k; return (0.25 + Math.exp(-((h - 19) ** 2) / 6) + 0.55 * Math.exp(-((h - 12.5) ** 2) / 3)) * (0.9 + r() * 0.2); });
  return { r, scale, avgCheck, margin, growth, pay, items, hourly };
}
type SsP = ReturnType<typeof ssParams>;

/** One day in the cash register: what the "Savdo" report gives per day. */
function ssDay(c: Client, P: SsP, d: Date) {
  const r = rng(`${c.id}:ss:${ymd(d)}`);
  const season = (1 + 0.12 * Math.sin((d.getMonth() / 12) * 2 * Math.PI)) * (d.getMonth() === 2 ? 1.2 : 1);
  const checks = Math.max(8, Math.round(150 * P.scale * (1 + P.growth * yearsSince(d)) * (weekend(d) ? 1.3 : 1) * season * (0.78 + r() * 0.44)));
  const revenue = checks * Math.round(P.avgCheck * (0.88 + r() * 0.24));
  const ws = P.pay.map((w) => w * (0.85 + r() * 0.3)), wS = sum(ws);
  const [cash, card, click, credit, other] = ws.map((w) => Math.round((revenue * w) / wS));
  return { date: d, checks, revenue, gross: Math.round(revenue * (P.margin - 0.02 + r() * 0.04)), returns: Math.round(revenue * (0.004 + r() * 0.02)), cash, card, click, credit, other };
}
/** Expenses entered in the cabinet — the "Foyda" report has them by month. */
const ssExpenses = (c: Client, m: Date, revenue: number) => { const r = rng(`${c.id}:ss:m:${ymd(m)}`); return Math.round(revenue * (0.05 + r() * 0.09) * (r() > 0.9 ? 2.2 : 1)); };

function salomSavdo({ c, since, R, prev }: Ctx): Dash {
  const P = ssParams(c);
  const r = P.r;
  const days = eachDay(R).map((d) => ssDay(c, P, d));
  const revenue = tot(days, (x) => x.revenue), checks = tot(days, (x) => x.checks) || 1, gross = tot(days, (x) => x.gross);
  const credit = tot(days, (x) => x.credit), returns = tot(days, (x) => x.returns);
  const pr = prev ? eachDay(prev).map((d) => ssDay(c, P, d)) : null;
  const prRev = pr ? tot(pr, (x) => x.revenue) : undefined, prChecks = pr ? tot(pr, (x) => x.checks) : undefined;

  // current balances (stock, debts) are measured against the last 30 days of sales
  const last30 = tot(eachDay({ from: addD(TODAY, -29) < since ? since : addD(TODAY, -29), to: TODAY }).map((d) => ssDay(c, P, d)), (x) => x.revenue);
  const stock = Math.round(last30 * (0.9 + r() * 0.8) * (1 - P.margin));
  const stale = SS_STALE.slice(0, 3 + Math.floor(r() * 3)).map((name) => {
    const qty = Math.round(4 + r() * 40);
    return { name, qty, frozen: qty * Math.round(15_000 + r() * 90_000), last: fmtDate(addD(TODAY, -(32 + Math.floor(r() * 70)))) };
  });
  const frozen = sum(stale.map((x) => x.frozen));
  const suppliers = SS_SUPPLIERS.slice(0, 2 + Math.floor(r() * 3)).map((name) => ({ name, debt: Math.round(last30 * (0.02 + r() * 0.12)), from: fmtDate(addD(TODAY, -(3 + Math.floor(r() * 50)))) }));
  const supplierDebt = sum(suppliers.map((x) => x.debt));

  // whole months the period touches: expenses and net profit exist only per month
  const months = monthsIn(R).map((m) => {
    const mr = monthRange(m, since);
    const md = mr ? eachDay(mr).map((d) => ssDay(c, P, d)) : [];
    const rv = tot(md, (x) => x.revenue), expenses = ssExpenses(c, m, rv);
    return { d: mLabel(m), revenue: rv, expenses, net: tot(md, (x) => x.gross) - expenses, perDay: md.length ? rv / md.length : 0 };
  });
  const lossMonths = months.filter((x) => x.net < 0).length;
  const mRev = months.filter((x) => x.perDay).map((x) => x.perDay); // per day, so a month that's still going compares fairly
  const mAvg = sum(mRev) / (mRev.length || 1);
  const swing = Math.round((Math.sqrt(sum(mRev.map((v) => (v - mAvg) ** 2)) / (mRev.length || 1)) / (mAvg || 1)) * 100);
  const growth = mRev.length > 1 ? Math.round((mRev[mRev.length - 1] / (mRev[0] || 1) - 1) * 100) : 0;

  const perDay = checks / days.length;
  const hSum = sum(P.hourly);
  const hours = P.hourly.map((w, k) => ({ d: `${8 + k}:00`, checks: Math.max(0, Math.round((perDay * w) / hSum)) }));

  const pays = [
    { name: 'Наличные', color: C.ok, value: tot(days, (x) => x.cash) }, { name: 'Карта', color: C.blue, value: tot(days, (x) => x.card) },
    { name: 'Click', color: C.violet, value: tot(days, (x) => x.click) }, { name: 'В долг', color: C.warn, value: credit }, { name: 'Другое', color: C.gray, value: tot(days, (x) => x.other) },
  ];
  const wAll = sum(P.items.map((x) => x.w));
  const items = P.items.map((p) => { const s = Math.round((revenue * p.w) / wAll); return { ...p, sum: s, qty: Math.round(s / p.price) }; }).sort((a, b) => b.sum - a.sum);
  const cats = [...new Set(items.map((x) => x.cat))].map((cat) => ({ cat, v: sum(items.filter((x) => x.cat === cat).map((x) => x.sum)) })).sort((a, b) => b.v - a.v);
  const catColors = [C.primary, C.blue, C.teal, C.violet, C.warn, C.gray, '#EE46BC'];

  const alerts: string[] = [];
  if (lossMonths && months.length > 1) alerts.push(`Убыток: ${lossMonths} ${plural(lossMonths, 'месяц', 'месяца', 'месяцев')} из ${months.length} расходы были больше валовой прибыли`);
  if (supplierDebt > last30 * 0.25) alerts.push(`Долг поставщикам — ${share(supplierDebt, last30)}% месячной выручки`);
  if (frozen > last30 * 0.05) alerts.push(`В товарах, которые не продаются 30+ дней, заморожено ${num(frozen)} сум`);

  const long = lenOf(R) > 92; // monthly buckets — growth and swing make sense
  return {
    alerts,
    kpis: [
      { label: 'Выручка', value: revenue, unit: 'сум', delta: delta(revenue, prRev), deltaUnit: '%', good: 'up' },
      { label: 'Валовая прибыль', value: gross, unit: 'сум', sub: `маржа ${share(gross, revenue)}%` },
      { label: 'Чеков', value: checks, delta: delta(checks, prChecks), deltaUnit: '%', good: 'up', sub: days.length > 1 ? `≈ ${num(perDay)} в день` : undefined },
      { label: 'Средний чек', value: Math.round(revenue / checks), unit: 'сум' },
      { label: 'Товарный запас', value: stock, unit: 'сум', sub: 'по себестоимости' },
      { label: 'Продано в долг', value: credit, unit: 'сум', sub: `${share(credit, revenue)}% выручки` },
      { label: 'Долг поставщикам', value: supplierDebt, unit: 'сум', sub: `${suppliers.length} ${plural(suppliers.length, 'поставщик', 'поставщика', 'поставщиков')}` },
      { label: 'Возвраты', value: share(returns * 10, revenue) / 10, unit: '%', sub: `${num(returns)} сум` },
    ],
    blocks: [
      { type: 'chart', title: 'Выручка', wide: true, unit: 'сум', data: buckets(R, days, (xs) => ({ revenue: tot(xs, (x) => x.revenue), gross: tot(xs, (x) => x.gross) })),
        series: [{ key: 'revenue', name: 'Выручка', color: C.primary, kind: 'area' }, { key: 'gross', name: 'Валовая прибыль', color: C.teal, kind: 'area' }],
        figures: long ? [{ label: 'рост за период', value: `${growth > 0 ? '+' : ''}${growth}%`, tone: growth >= 0 ? 'ok' : 'bad' }, { label: 'колебание по месяцам', value: `±${swing}%`, tone: swing > 20 ? 'bad' : 'ok' }] : undefined },
      ...(months.length > 1 ? [{ type: 'chart' as const, title: 'Расходы и чистая прибыль', sub: `По месяцам · ${monthsText(monthsIn(R))}`, unit: 'сум', data: months,
        series: [{ key: 'expenses', name: 'Расходы', color: C.warn, kind: 'bar' as const }, { key: 'net', name: 'Чистая прибыль', color: C.teal, kind: 'bar' as const }] }] : []),
      { type: 'chart', title: 'Когда покупают', sub: 'В среднем чеков в час', data: hours, series: [{ key: 'checks', name: 'Чеков', color: C.blue, kind: 'bar' }],
        figures: [{ label: 'пиковый час', value: hours.reduce((a, b) => (b.checks > a.checks ? b : a)).d }] },
      { type: 'bars', title: 'Способы оплаты', unit: 'сум', items: pays },
      { type: 'bars', title: 'Выручка по категориям', unit: 'сум', items: cats.map((x, i) => ({ name: x.cat, value: x.v, color: catColors[i % catColors.length] })) },
      { type: 'table', title: 'Топ товаров', head: ['Товар', 'Продано, шт', 'Выручка, сум', 'Маржа'], rows: items.slice(0, 6).map((p) => [p.name, p.qty, p.sum, `${p.m}%`]) },
      { type: 'table', title: 'Не продаются 30+ дней', sub: 'Деньги, замороженные в товаре', head: ['Товар', 'Остаток', 'Заморожено, сум', 'Продан'], rows: stale.map((x) => [x.name, x.qty, x.frozen, x.last.slice(0, 5)]), foot: ['Итого', sum(stale.map((x) => x.qty)), frozen, ''] },
      { type: 'table', title: 'Долги поставщикам', wide: months.length > 1, head: ['Поставщик', 'Долг, сум', 'С какого числа'], rows: suppliers.map((x) => [x.name, x.debt, x.from]), foot: ['Итого', supplierDebt, ''] },
    ],
  };
}

/* ---------- Clockster: staff time & HR ---------- */

const CL_DEPTS = ['Продажи', 'Склад', 'Офис', 'Доставка', 'Производство'];

/** Headcount day by day from the connection date: hires and dismissals. */
const clHist = new Map<string, Map<string, { staff: number; hired: number; left: number }>>();
function clHistory(c: Client, since: Date) {
  const key = `${c.id}:${ymd(since)}`;
  const hit = clHist.get(key);
  if (hit) return hit;
  const r0 = rng(`${c.id}:clockster`);
  const base = Math.round(8 + r0() * 50);
  const out = new Map<string, { staff: number; hired: number; left: number }>();
  let staff = base;
  for (let d = since; d <= TODAY; d = addD(d, 1)) {
    const r = rng(`${c.id}:cl:h:${ymd(d)}`);
    const hired = Math.floor((base * 0.1) / 30 + r()), left = Math.floor((base * 0.065) / 30 + r());
    staff = Math.max(3, staff + hired - left);
    out.set(ymd(d), { staff, hired, left });
  }
  clHist.set(key, out);
  return out;
}

/** One day in Clockster: shift statuses, hours and requests. */
function clDay(c: Client, d: Date, staff: number) {
  const r = rng(`${c.id}:cl:${ymd(d)}`);
  const leave = Math.round(staff * (0.01 + r() * 0.04));
  const planned = Math.round((staff - leave) * (d.getDay() === 0 ? 0.3 : d.getDay() === 6 ? 0.6 : 1));
  const absent = Math.round(planned * (0.01 + r() * 0.05));
  const late = Math.round((planned - absent) * (0.06 + r() * 0.16));
  const n = (rate: number) => Math.floor(rate + r());
  const reqAdv = n((staff * 0.2) / 30);
  return {
    date: d, staff, planned, absent, late, leave, dayoff: staff - planned - leave, ontime: planned - absent - late,
    early: Math.round((planned - absent) * r() * 0.08), out: Math.round((planned - absent) * r() * 0.04),
    planH: planned * 8, workH: Math.round((planned - absent) * 8 * (0.9 + r() * 0.08)), overH: Math.round((planned - absent) * r() * 0.5),
    reqLeave: n((staff * 0.08) / 30), reqSick: n((staff * 0.05) / 30), reqOff: n((staff * 0.1) / 30), reqTrip: n(0.12),
    reqAdv, advSum: reqAdv * Math.round(400_000 + r() * 1_200_000),
  };
}

function clockster({ c, since, R }: Ctx): Dash {
  const r = rng(`${c.id}:clockster:p`);
  const salary = Math.round(3_400_000 + r() * 2_800_000);
  const hist = clHistory(c, since);
  const at = (d: Date) => hist.get(ymd(d)) ?? { staff: 0, hired: 0, left: 0 };
  const days = eachDay(R).map((d) => ({ ...clDay(c, d, at(d).staff), hired: at(d).hired, left: at(d).left }));

  const staff = at(R.to).staff;
  const startStaff = at(R.from).staff - at(R.from).hired + at(R.from).left;
  const hired = tot(days, (x) => x.hired), left = tot(days, (x) => x.left);
  const avgStaff = tot(days, (x) => x.staff) / days.length;
  const turnover = Math.round((left / avgStaff) * 100);
  const planned = tot(days, (x) => x.planned), present = planned - tot(days, (x) => x.absent), late = tot(days, (x) => x.late);
  const planH = tot(days, (x) => x.planH), workH = tot(days, (x) => x.workH), overH = tot(days, (x) => x.overH);
  const advances = tot(days, (x) => x.reqAdv), advSum = tot(days, (x) => x.advSum);

  // payslips are monthly: payroll for each month the period touches
  const ms = monthsIn(R);
  const pay = ms.map((m) => {
    const mr = monthRange(m, since);
    const avg = mr ? sum(eachDay(mr).map((d) => at(d).staff)) / lenOf(mr) : 0;
    const rm = rng(`${c.id}:cl:pay:${ymd(m)}`);
    return { d: mLabel(m), payroll: Math.round(avg * salary * (0.93 + rm() * 0.12)), staff: avg };
  });
  const payroll = sum(pay.map((x) => x.payroll));
  const avgSalary = Math.round(payroll / (sum(pay.map((x) => x.staff)) || 1));

  const ten = [0.08 + r() * 0.1, 0.2 + r() * 0.1, 0.25 + r() * 0.1, 0.2 + r() * 0.15];
  const tenure = ['До 3 месяцев', '3–12 месяцев', '1–2 года', 'Больше 2 лет'].map((name, i) => ({ name, value: Math.round((staff * ten[i]) / sum(ten)), color: [C.warn, C.blue, C.primary, C.teal][i] }));
  const dw = [0.35, 0.2, 0.18, 0.15, 0.12];
  const depts = CL_DEPTS.slice(0, staff > 25 ? 5 : 4).map((name, i) => ({ name, value: Math.max(1, Math.round(staff * dw[i])), color: [C.primary, C.blue, C.teal, C.violet, C.warn][i] }));

  const statuses = [
    { name: 'Вовремя', value: tot(days, (x) => x.ontime), color: C.ok },
    { name: 'Опоздали', value: late, color: C.warn },
    { name: 'Ушли раньше', value: tot(days, (x) => x.early), color: C.violet, note: 'из пришедших' },
    { name: 'В отпуске', value: tot(days, (x) => x.leave), color: C.blue },
    { name: 'Выходной', value: tot(days, (x) => x.dayoff), color: C.gray },
    { name: 'Не пришли', value: tot(days, (x) => x.absent), color: C.bad },
    { name: 'Вне локации', value: tot(days, (x) => x.out), color: C.teal, note: 'отметились не на точке' },
  ];
  const reqRow = (name: string, n: number, v: string): Cell[] => [name, n, v];
  const rr = rng(`${c.id}:cl:req:${ymd(R.from)}:${ymd(R.to)}`);
  const reqLeave = tot(days, (x) => x.reqLeave), reqSick = tot(days, (x) => x.reqSick), reqOff = tot(days, (x) => x.reqOff), reqTrip = tot(days, (x) => x.reqTrip);
  const reqs = [
    reqRow('Отпуск', reqLeave, `${Math.round(reqLeave * (5 + rr() * 9))} дн.`),
    reqRow('Больничный', reqSick, `${Math.round(reqSick * (2 + rr() * 4))} дн.`),
    reqRow('Отгул', reqOff, `${reqOff} дн.`),
    reqRow('Аванс / займ', advances, `${num(advSum)} сум`),
    reqRow('Командировка', reqTrip, `${Math.round(reqTrip * (2 + rr() * 3))} дн.`),
  ];

  const alerts: string[] = [];
  if (lenOf(R) >= 180 && turnover > 25) alerts.push(`Высокая текучесть: за период ушли ${left} ${plural(left, 'сотрудник', 'сотрудника', 'сотрудников')} (${turnover}% среднего штата)`);
  if (planned && share(present, planned) < 92) alerts.push(`Посещаемость ниже 92%: отработано ${share(present, planned)}% смен`);

  const growth = staff - startStaff;
  return {
    alerts,
    kpis: [
      { label: 'Сотрудников', value: staff, delta: growth, good: 'up', deltaUnit: ' за период' },
      { label: 'Посещаемость', value: share(present, planned), unit: '%', sub: `${num(present)} из ${num(planned)} смен` },
      { label: 'Опозданий', value: late, sub: `${share(late, present)}% смен` },
      { label: 'Отработано от плана', value: share(workH, planH), unit: '%', sub: `переработка ${num(overH)} ч` },
      { label: 'Фонд оплаты труда', value: payroll, unit: 'сум', sub: monthsText(ms) },
      { label: 'Средняя зарплата', value: avgSalary, unit: 'сум', sub: 'в месяц' },
      { label: 'Текучесть', value: turnover, unit: '%', sub: `принято ${hired} · ушло ${left}` },
      { label: 'Авансы и займы', value: advSum, unit: 'сум', sub: `${advances} ${plural(advances, 'заявка', 'заявки', 'заявок')}` },
    ],
    blocks: [
      { type: 'chart', title: 'Посещаемость', sub: 'Запланированные смены', wide: true, data: buckets(R, days, (xs) => ({ ontime: tot(xs, (x) => x.ontime), late: tot(xs, (x) => x.late), absent: tot(xs, (x) => x.absent) })),
        series: [{ key: 'ontime', name: 'Вовремя', color: C.ok, kind: 'bar', stack: true }, { key: 'late', name: 'Опоздали', color: C.warn, kind: 'bar', stack: true }, { key: 'absent', name: 'Не пришли', color: C.bad, kind: 'bar', stack: true }] },
      { type: 'chart', title: 'Численность', data: buckets(R, days, (xs) => ({ hired: tot(xs, (x) => x.hired), left: tot(xs, (x) => x.left), staff: xs.length ? xs[xs.length - 1].staff : 0 })),
        series: [{ key: 'hired', name: 'Принято', color: C.ok, kind: 'bar', right: true }, { key: 'left', name: 'Ушло', color: C.bad, kind: 'bar', right: true }, { key: 'staff', name: 'Сотрудников', color: C.primary, kind: 'line' }],
        figures: [{ label: 'за период', value: `${growth > 0 ? '+' : ''}${growth} чел.`, tone: growth >= 0 ? 'ok' : 'bad' }, { label: 'текучесть', value: `${turnover}%`, tone: lenOf(R) >= 180 && turnover > 25 ? 'bad' : undefined }] },
      ...(ms.length > 1 ? [{ type: 'chart' as const, title: 'Фонд оплаты труда', sub: `По месяцам · ${monthsText(ms)}`, unit: 'сум', data: pay, series: [{ key: 'payroll', name: 'ФОТ', color: C.violet, kind: 'bar' as const }] }] : []),
      { type: 'bars', title: 'Статусы смен', items: statuses },
      { type: 'bars', title: 'Стаж сотрудников', items: tenure },
      { type: 'bars', title: 'Сотрудники по отделам', items: depts },
      { type: 'table', title: 'Заявки', wide: ms.length < 2, head: ['Тип', 'Заявок', 'Дней / сумма'], rows: reqs },
    ],
  };
}

/* ---------- other services: one chart + one table ---------- */

const BILLZ_ITEMS = ['Футболка Basic', 'Джинсы Slim', 'Кроссовки Street', 'Худи Oversize', 'Кепка Logo', 'Рюкзак City'];

function simple(sid: string, { c, R, prev }: Ctx): Dash {
  const r = rng(`${c.id}:${sid}`);
  const scale = 0.5 + r() * 1.5;
  const wave = (d: Date, base: number) => { const x = rng(`${c.id}:${sid}:${ymd(d)}:${base}`); return Math.round(base * scale * (0.7 + x() * 0.6) * (weekend(d) ? 1.25 : 1)); };

  if (sid === 'billz') {
    const avg = 210_000;
    const day = (d: Date) => { const x = rng(`${c.id}:billz:${ymd(d)}`); const checks = Math.max(3, wave(d, 38)); const revenue = checks * Math.round(avg * (0.85 + x() * 0.3)); return { date: d, revenue, spend: Math.round(revenue * (0.55 + x() * 0.6)), checks }; };
    const days = eachDay(R).map(day);
    const revenue = tot(days, (x) => x.revenue), checks = tot(days, (x) => x.checks) || 1;
    const prRev = prev ? tot(eachDay(prev).map(day), (x) => x.revenue) : undefined;
    const gaps = days.filter((x) => x.spend > x.revenue).length;
    const ws = BILLZ_ITEMS.map((name) => ({ name, w: 0.3 + r(), price: Math.round(avg * (0.2 + r() * 0.5)) })), wS = sum(ws.map((x) => x.w));
    const products = ws.map((p) => { const s = Math.round((revenue * p.w) / wS); return { name: p.name, sum: s, qty: Math.round(s / p.price) }; }).sort((a, b) => b.sum - a.sum);
    return {
      alerts: gaps ? [`Кассовые разрывы: ${gaps} ${plural(gaps, 'день', 'дня', 'дней')} из ${days.length} расходы были больше выручки`] : [],
      kpis: [{ label: 'Выручка', value: revenue, unit: 'сум', delta: delta(revenue, prRev), deltaUnit: '%', good: 'up' }, { label: 'Чеков', value: checks }, { label: 'Средний чек', value: Math.round(revenue / checks), unit: 'сум' }, { label: 'Маржа', value: Math.round(18 + r() * 17), unit: '%' }],
      blocks: [
        { type: 'chart', title: 'Выручка и расходы', wide: true, unit: 'сум', data: buckets(R, days, (xs) => ({ revenue: tot(xs, (x) => x.revenue), spend: tot(xs, (x) => x.spend) })), series: [{ key: 'revenue', name: 'Выручка', color: C.primary, kind: 'area' }, { key: 'spend', name: 'Расходы', color: C.warn, kind: 'area' }] },
        { type: 'table', title: 'Топ товаров', wide: true, head: ['Товар', 'Продано, шт', 'Выручка, сум'], rows: products.map((p) => [p.name, p.qty, p.sum]) },
      ],
    };
  }
  if (sid === 'robohub') {
    const ch: Series[] = [{ key: 'tg', name: 'Telegram-бот', color: '#229ED9', kind: 'bar', stack: true }, { key: 'site', name: 'Сайт', color: C.primary, kind: 'bar', stack: true }, { key: 'agg', name: 'Агрегаторы', color: C.warn, kind: 'bar', stack: true }];
    const days = eachDay(R).map((d) => ({ date: d, tg: wave(d, 22), site: wave(d, 9), agg: wave(d, 15) }));
    const orders = tot(days, (x) => x.tg + x.site + x.agg) || 1;
    const avg = Math.round(85_000 + r() * 60_000);
    return {
      kpis: [{ label: 'Заказов', value: orders }, { label: 'Выручка', value: orders * avg, unit: 'сум' }, { label: 'Средний заказ', value: avg, unit: 'сум' }, { label: 'Отменено', value: Math.round(2 + r() * 6), unit: '%' }],
      blocks: [
        { type: 'chart', title: 'Заказы по каналам', wide: true, data: buckets(R, days, (xs) => ({ tg: tot(xs, (x) => x.tg), site: tot(xs, (x) => x.site), agg: tot(xs, (x) => x.agg) })), series: ch },
        { type: 'table', title: 'Каналы продаж', wide: true, head: ['Канал', 'Заказов', 'Доля, %'], rows: ch.map((x) => { const n = tot(days, (d) => d[x.key as 'tg']); return [x.name, n, share(n, orders)]; }) },
      ],
    };
  }
  // delever and services added by admin: deliveries
  const days = eachDay(R).map((d) => { const done = wave(d, 30); return { date: d, done, late: Math.round(done * 0.08) }; });
  const done = tot(days, (x) => x.done);
  return {
    kpis: [{ label: 'Доставок', value: done }, { label: 'Среднее время', value: Math.round(28 + r() * 25), unit: 'мин' }, { label: 'Курьеров', value: Math.round(3 + r() * 20 * scale) }, { label: 'Выручка с доставок', value: done * Math.round(15_000 + r() * 10_000), unit: 'сум' }],
    blocks: [
      { type: 'chart', title: 'Доставки', wide: true, data: buckets(R, days, (xs) => ({ done: tot(xs, (x) => x.done), late: tot(xs, (x) => x.late) })), series: [{ key: 'done', name: 'Доставлено', color: C.primary, kind: 'bar', stack: true }, { key: 'late', name: 'С опозданием', color: C.warn, kind: 'bar', stack: true }] },
      { type: 'table', title: 'Зоны доставки', wide: true, head: ['Зона', 'Доставок', 'Среднее время, мин'], rows: ['Центр', 'Юнусабад', 'Чиланзар', 'Сергели'].map((n, i) => [n, Math.round(done * [0.35, 0.25, 0.25, 0.15][i]), Math.round(25 + r() * 30)]) },
    ],
  };
}

/** Mock data of one service for one company over the picked period — what the service would send to Gluon. */
export function dashOf(c: Client, sid: string, period: Period): Dash | { empty: string } {
  const since = parseDate(c.services[sid].since);
  const R = clip(rangeOf(period), since);
  if (!R) return { empty: `Сервис подключён ${fmtDate(since)} — за этот период данных нет` };
  const p = period.key === 'all' ? null : prevOf(R);
  const ctx: Ctx = { c, since, R, prev: p && p.from >= since ? p : null };
  const dash = sid === 'salomsavdo' ? salomSavdo(ctx) : sid === 'clockster' ? clockster(ctx) : simple(sid, ctx);
  if (R.from > rangeOf(period).from && period.key !== 'all') dash.note = `Сервис подключён ${fmtDate(since)} — данные есть только с этой даты`;
  return dash;
}

/* ---------- view ---------- */

const INLINE = new Set(['%', 'мин', 'ч']);
const fmtKpi = (k: Kpi) => (k.unit && INLINE.has(k.unit) ? `${Number.isInteger(k.value) ? num(k.value) : String(k.value).replace('.', ',')}${k.unit === '%' ? '%' : ` ${k.unit}`}` : null);

/**
 * Data from the services a company uses (sales, revenue, products, cash gaps, staff …), shown directly to the company's bank
 * and to Gluon admin. One tab per connected service; Excel export for scoring.
 */
export function ServiceData({ c }: { c: Client }) {
  const { toast } = useApp();
  const ids = Object.keys(c.services);
  // ?svc=clockster opens that service's tab straight away (handy for links)
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get('svc') ?? ids[0]);
  const [picked, setPeriod] = useState<Period>({ key: 'month' });
  const sid = ids.includes(tab) ? tab : ids[0];
  // Clockster sends only today and whole months, so its tab uses that filter
  const monthly = sid === 'clockster';
  const period = monthly ? toMonthly(picked) : picked;
  const res = useMemo(() => (sid ? dashOf(c, sid, period) : null), [c, sid, period]);
  if (!sid || !res) return null;
  const svc = SERVICES.find((s) => s.id === sid);
  const dash = 'empty' in res ? null : res;

  const exportXlsx = () => {
    if (!dash) return;
    const rows: Cell[][] = dash.kpis.map((k) => [c.company, c.inn, k.label, k.unit && INLINE.has(k.unit) ? `${k.value}${k.unit === '%' ? '%' : ` ${k.unit}`}` : k.value]);
    dash.blocks.forEach((b) => {
      if (b.type === 'chart') b.data.forEach((d) => rows.push([c.company, c.inn, `${b.title} · ${d.d}`, b.series.map((s) => `${s.name}: ${num(Number(d[s.key]))}`).join('; ')]));
      if (b.type === 'bars') b.items.forEach((x) => rows.push([c.company, c.inn, `${b.title} · ${x.name}`, x.value]));
      if (b.type === 'table') b.rows.forEach((row) => rows.push([c.company, c.inn, `${b.title} · ${row[0]}`, row.slice(1).map((v, i) => `${b.head[i + 1]}: ${typeof v === 'number' ? num(v) : v}`).join('; ')]));
    });
    downloadXlsx(`${c.inn}-${sid}-${rangeLabel(rangeOf(period)).replace(/[ —]+/g, '_')}.xlsx`, svc?.name ?? sid, ['Компания', 'ИНН', 'Показатель', 'Значение'], rows);
    toast('success', `Выгружено: ${svc?.name}`);
  };

  return (
    <section className="card db-card col gap-16">
      <div className="row between wrap gap-12">
        <div className="col gap-4"><h3 className="medium">Данные сервисов</h3><span className="t-sm muted">{rangeLabel(rangeOf(period))}</span></div>
        <div className="row gap-10 wrap sd-head-tools">
          <PeriodFilter value={period} onChange={setPeriod} monthly={monthly} />
          <button className="btn btn-secondary" onClick={exportXlsx} disabled={!dash}><Download size={14} /> Excel для скоринга</button>
        </div>
      </div>
      <div className="sd-tabs">
        {ids.map((id) => { const s = SERVICES.find((x) => x.id === id); return (
          <button key={id} className={clsx('sd-tab', id === sid && 'on')} onClick={() => setTab(id)}>
            {s && <BrandMark name={s.name} color={s.color} text={s.mark} size={22} />}<span>{s?.name ?? id}</span>
          </button>
        ); })}
      </div>
      <span className="row gap-6 t-xs muted"><RefreshCw size={12} /> Данные обновлены {fmtDate(TODAY)} в {SYNC_TIME}. Синхронизация раз в сутки.</span>
      {'empty' in res && <div className="sd-alert sd-note"><Info size={16} /> {res.empty}</div>}
      {dash && <>
      {dash.note && <div className="sd-alert sd-note"><Info size={16} /> {dash.note}</div>}
      {dash.alerts?.map((a) => <div key={a} className="sd-alert"><AlertTriangle size={16} /> {a}</div>)}
      <KpiGrid kpis={dash.kpis} />
      <div className="sd-grid">
        {dash.blocks.map((b) => <BlockView key={b.title} b={b} />)}
      </div>
      </>}
    </section>
  );
}

/** KPI cards; `mark` — a small service logo before the label (used when KPIs of several services sit in one row). */
export function KpiGrid({ kpis }: { kpis: (Kpi & { mark?: ReactNode })[] }) {
  return (
    <div className="sd-kpis">
      {kpis.map((k) => (
        <div key={k.label}>
          <span className="t-sm muted row gap-6">{k.mark}{k.label}</span>
          <b className="h5">{fmtKpi(k) ?? <Num value={k.value} unit={k.unit} />}</b>
          {k.delta !== undefined && isFinite(k.delta) ? (
            <span className={clsx('t-xs sd-delta', (k.delta >= 0) === (k.good !== 'down') ? 'ok' : 'bad')}>
              {k.delta > 0 ? '+' : k.delta < 0 ? '−' : ''}{Math.abs(k.delta)}{k.deltaUnit === '%' ? '% к прошлому периоду' : k.deltaUnit ?? ''}
            </span>
          ) : k.sub ? <span className="t-xs muted">{k.sub}</span> : null}
        </div>
      ))}
    </div>
  );
}

export function BlockView({ b }: { b: Block }) {
  return (
    <div className={clsx('sd-block', b.wide && 'wide')}>
      <div className="col gap-2">
        <b className="t-sm">{b.title}</b>
        {b.sub && <span className="t-xs muted">{b.sub}</span>}
      </div>
      {b.type === 'chart' && <ChartView b={b} />}
      {b.type === 'bars' && <BarsView b={b} />}
      {b.type === 'table' && (
        <div className="table-wrap sd-table">
          <table className="table">
            <thead><tr>{b.head.map((h, i) => <th key={h} style={i ? { textAlign: 'right' } : undefined}>{h}</th>)}</tr></thead>
            <tbody>{b.rows.map((row) => <tr key={String(row[0])}>{row.map((v, i) => <td key={i} style={i ? { textAlign: 'right', whiteSpace: 'nowrap' } : undefined} className={i ? undefined : 'strong'}>{typeof v === 'number' ? <Num value={v} /> : v}</td>)}</tr>)}</tbody>
            {b.foot && <tfoot><tr>{b.foot.map((v, i) => <td key={i} style={i ? { textAlign: 'right', whiteSpace: 'nowrap' } : undefined}><b>{typeof v === 'number' ? <Num value={v} /> : v}</b></td>)}</tr></tfoot>}
          </table>
        </div>
      )}
    </div>
  );
}

function ChartView({ b }: { b: Extract<Block, { type: 'chart' }> }) {
  const right = b.series.some((s) => s.right);
  const stacked = b.series.some((s) => s.stack);
  return (
    <>
      {b.figures && (
        <div className="db-figures sd-figures">
          {b.figures.map((f) => <div key={f.label}><b className={f.tone === 'bad' ? 'sd-bad' : f.tone === 'ok' ? 'sd-ok' : undefined}>{f.value}</b><span>{f.label}</span></div>)}
        </div>
      )}
      <div style={{ height: b.height ?? (b.wide ? 240 : 210) }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={b.data} margin={{ top: 8, right: right ? 0 : 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="d" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" minTickGap={14} />
            <YAxis yAxisId="l" allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} width={68} tickFormatter={axisNum} />
            {right && <YAxis yAxisId="r" orientation="right" allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} width={32} />}
            <Tooltip cursor={{ fill: 'var(--surface-3)' }} content={<ChartTip unit={b.unit} total={stacked ? 'Всего' : undefined} />} />
            {b.series.map((s) => {
              const axis = s.right ? 'r' : 'l';
              if (s.kind === 'area') return <Area key={s.key} yAxisId={axis} isAnimationActive={ANIM} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} fill={s.color} fillOpacity={0.12} strokeWidth={2} />;
              if (s.kind === 'line') return <Line key={s.key} yAxisId={axis} isAnimationActive={ANIM} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2.5} dot={{ r: 3, fill: s.color }} />;
              const top = !s.stack || b.series.filter((x) => x.stack).at(-1)?.key === s.key;
              return <Bar key={s.key} yAxisId={axis} isAnimationActive={ANIM} dataKey={s.key} name={s.name} stackId={s.stack ? 'a' : undefined} fill={s.color} maxBarSize={s.stack || b.series.length === 1 ? 28 : 14} radius={top ? [4, 4, 0, 0] : 0} opacity={s.right ? 0.85 : 1} />;
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {b.series.length > 1 && <div className="row gap-16 wrap t-xs">{b.series.map((s) => <span key={s.key} className="row gap-6"><span className="dot" style={{ background: s.color }} />{s.name}</span>)}</div>}
    </>
  );
}

function BarsView({ b }: { b: Extract<Block, { type: 'bars' }> }) {
  const total = sum(b.items.filter((x) => !x.note).map((x) => x.value));
  return (
    <div className="col gap-12" style={{ marginTop: 4 }}>
      {b.items.map((x) => (
        <div key={x.name} className="col gap-4">
          <div className="row between t-sm gap-8">
            <span className="row gap-8"><span className="dot" style={{ background: x.color }} />{x.name}{x.note && <span className="t-xs muted">{x.note}</span>}</span>
            <span className="row gap-8"><b><Num value={x.value} unit={b.unit} /></b><span className="muted db-pct">{share(x.value, total)}%</span></span>
          </div>
          <div className="db-bar"><span style={{ width: `${share(x.value, total)}%`, background: x.color }} /></div>
        </div>
      ))}
    </div>
  );
}
