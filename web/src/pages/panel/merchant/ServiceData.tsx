import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Download } from 'lucide-react';
import { BrandMark } from '../../../components/ui';
import { ChartTip } from '../../../components/ChartTip';
import { SERVICES } from '../../../data/mock';
import { TODAY, type Client } from '../../../lib/merchant';
import { Num, axisNum, num } from '../../../lib/format';
import { downloadXlsx } from '../../../lib/excel';
import { useApp } from '../../../lib/store';
import './merchant.css';

/** Deterministic pseudo-random numbers for one company + service, so the mock stays the same on every open. */
function rng(seed: string) {
  let h = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 2166136261);
  return () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return (h % 10_000) / 10_000; };
}
const DAYS = 30;
const dayLabel = (i: number) => { const d = new Date(TODAY); d.setDate(d.getDate() - (DAYS - 1 - i)); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`; };

type Kpi = { label: string; value: number; unit?: string; sub?: string };
type Row = (string | number)[];
interface Dash {
  kpis: Kpi[];
  chart: { title: string; data: Record<string, number | string>[]; series: { key: string; name: string; color: string }[]; kind: 'area' | 'bar'; unit?: string };
  table: { title: string; head: string[]; rows: Row[] };
  alert?: string;
}

const PRODUCTS: Record<string, string[]> = {
  billz: ['Футболка Basic', 'Джинсы Slim', 'Кроссовки Street', 'Худи Oversize', 'Кепка Logo', 'Рюкзак City'],
  salomsavdo: ['Сахар 1 кг', 'Масло подсолнечное 1 л', 'Мука 2 кг', 'Чай чёрный 100 г', 'Рис девзира 1 кг', 'Яйца 10 шт'],
};

/** Mock data of one service for one company — what the service would send to Gluon. */
function dashOf(c: Client, sid: string): Dash {
  const r = rng(`${c.id}:${sid}`);
  const scale = 0.5 + r() * 1.5;
  const wave = (i: number, base: number) => Math.round(base * scale * (0.75 + 0.35 * Math.sin(i / 3 + r() * 2) + r() * 0.3) * (i % 7 >= 5 ? 1.25 : 1));

  if (sid === 'billz' || sid === 'salomsavdo') {
    const avg = sid === 'billz' ? 210_000 : 48_000;
    const data = Array.from({ length: DAYS }, (_, i) => {
      const checks = Math.max(3, wave(i, sid === 'billz' ? 38 : 160));
      const revenue = checks * Math.round(avg * (0.85 + r() * 0.3));
      const spend = Math.round(revenue * (0.55 + r() * 0.6));
      return { d: dayLabel(i), revenue, spend, checks };
    });
    const revenue = data.reduce((a, x) => a + x.revenue, 0);
    const checks = data.reduce((a, x) => a + x.checks, 0);
    const gaps = data.filter((x) => x.spend > x.revenue).length;
    const products = PRODUCTS[sid].map((name) => ({ name, qty: Math.round(40 + r() * 400 * scale) })).map((p) => ({ ...p, sum: p.qty * Math.round(avg * (0.2 + r() * 0.5)) })).sort((a, b) => b.sum - a.sum);
    return {
      kpis: [
        { label: 'Выручка за 30 дней', value: revenue, unit: 'сум' },
        { label: 'Чеков', value: checks },
        { label: 'Средний чек', value: Math.round(revenue / checks), unit: 'сум' },
        { label: 'Маржа', value: Math.round(18 + r() * 17), unit: '%' },
      ],
      chart: { title: 'Выручка и расходы по дням', kind: 'area', unit: 'сум', data: data.map(({ d, revenue: rv, spend }) => ({ d, revenue: rv, spend })), series: [{ key: 'revenue', name: 'Выручка', color: 'var(--primary)' }, { key: 'spend', name: 'Расходы', color: '#f79009' }] },
      table: { title: 'Топ товаров', head: ['Товар', 'Продано, шт', 'Выручка, сум'], rows: products.map((p) => [p.name, p.qty, p.sum]) },
      alert: gaps ? `Кассовые разрывы: ${gaps} ${gaps === 1 ? 'день' : gaps < 5 ? 'дня' : 'дней'} из 30 расходы были больше выручки` : undefined,
    };
  }
  if (sid === 'robohub') {
    const ch = [{ key: 'tg', name: 'Telegram-бот', color: '#229ED9' }, { key: 'site', name: 'Сайт', color: 'var(--primary)' }, { key: 'agg', name: 'Агрегаторы', color: '#f79009' }];
    const data = Array.from({ length: DAYS }, (_, i) => ({ d: dayLabel(i), tg: wave(i, 22), site: wave(i, 9), agg: wave(i, 15) }));
    const orders = data.reduce((a, x) => a + x.tg + x.site + x.agg, 0);
    const avg = Math.round(85_000 + r() * 60_000);
    return {
      kpis: [
        { label: 'Заказов за 30 дней', value: orders },
        { label: 'Выручка', value: orders * avg, unit: 'сум' },
        { label: 'Средний заказ', value: avg, unit: 'сум' },
        { label: 'Отменено', value: Math.round(2 + r() * 6), unit: '%' },
      ],
      chart: { title: 'Заказы по каналам', kind: 'bar', data, series: ch },
      table: { title: 'Каналы продаж', head: ['Канал', 'Заказов', 'Доля, %'], rows: ch.map((x) => { const n = data.reduce((a, d) => a + (d[x.key as 'tg'] as number), 0); return [x.name, n, Math.round((n / orders) * 100)]; }) },
    };
  }
  if (sid === 'clockster') {
    const staff = Math.round(6 + r() * 40 * scale);
    const data = Array.from({ length: DAYS }, (_, i) => { const present = Math.round(staff * (0.82 + r() * 0.16)); return { d: dayLabel(i), present, late: Math.round(present * r() * 0.15) }; });
    const late = data.reduce((a, x) => a + x.late, 0);
    return {
      kpis: [
        { label: 'Сотрудников', value: staff },
        { label: 'Посещаемость', value: Math.round((data.reduce((a, x) => a + x.present, 0) / (staff * DAYS)) * 100), unit: '%' },
        { label: 'Опозданий за 30 дней', value: late },
        { label: 'Фонд оплаты труда', value: staff * Math.round(3_200_000 + r() * 2_500_000), unit: 'сум' },
      ],
      chart: { title: 'Пришли и опоздали по дням', kind: 'bar', data, series: [{ key: 'present', name: 'Пришли', color: 'var(--primary)' }, { key: 'late', name: 'Опоздали', color: '#f79009' }] },
      table: { title: 'Отделы', head: ['Отдел', 'Сотрудников', 'Опозданий'], rows: ['Продажи', 'Склад', 'Офис', 'Доставка'].map((n, i) => [n, Math.max(1, Math.round(staff * [0.4, 0.25, 0.2, 0.15][i])), Math.round(late * [0.45, 0.25, 0.1, 0.2][i])]) },
    };
  }
  // delever and services added by admin: deliveries
  const data = Array.from({ length: DAYS }, (_, i) => ({ d: dayLabel(i), done: wave(i, 30), late: Math.round(wave(i, 30) * 0.08) }));
  const done = data.reduce((a, x) => a + x.done, 0);
  return {
    kpis: [
      { label: 'Доставок за 30 дней', value: done },
      { label: 'Среднее время', value: Math.round(28 + r() * 25), unit: 'мин' },
      { label: 'Курьеров', value: Math.round(3 + r() * 20 * scale) },
      { label: 'Выручка с доставок', value: done * Math.round(15_000 + r() * 10_000), unit: 'сум' },
    ],
    chart: { title: 'Доставки по дням', kind: 'bar', data, series: [{ key: 'done', name: 'Доставлено', color: 'var(--primary)' }, { key: 'late', name: 'С опозданием', color: '#f79009' }] },
    table: { title: 'Зоны доставки', head: ['Зона', 'Доставок', 'Среднее время, мин'], rows: ['Центр', 'Юнусабад', 'Чиланзар', 'Сергели'].map((n, i) => [n, Math.round(done * [0.35, 0.25, 0.25, 0.15][i]), Math.round(25 + r() * 30)]) },
  };
}

/**
 * Data from the services a company uses (sales, revenue, products, cash gaps …), shown directly to the company's bank
 * and to Gluon admin. One tab per connected service; Excel export for scoring.
 */
export function ServiceData({ c }: { c: Client }) {
  const { toast } = useApp();
  const ids = Object.keys(c.services);
  const [tab, setTab] = useState(ids[0]);
  const sid = ids.includes(tab) ? tab : ids[0];
  const dash = useMemo(() => (sid ? dashOf(c, sid) : null), [c, sid]);
  if (!sid || !dash) return null;
  const svc = SERVICES.find((s) => s.id === sid);

  const exportXlsx = () => {
    downloadXlsx(`${c.inn}-${sid}.xlsx`, svc?.name ?? sid,
      ['Компания', 'ИНН', 'Показатель', 'Значение'],
      [...dash.kpis.map((k) => [c.company, c.inn, k.label, k.unit === '%' ? `${k.value}%` : k.value]),
        ...dash.chart.data.map((d) => [c.company, c.inn, `${dash.chart.title} · ${d.d}`, dash.chart.series.map((s) => `${s.name}: ${num(Number(d[s.key]))}`).join('; ')]),
        ...dash.table.rows.map((row) => [c.company, c.inn, `${dash.table.title} · ${row[0]}`, row.slice(1).map((v, i) => `${dash.table.head[i + 1]}: ${typeof v === 'number' ? num(v) : v}`).join('; ')])]);
    toast('success', `Выгружено: ${svc?.name}`);
  };

  return (
    <section className="card db-card col gap-16">
      <div className="row between wrap gap-12">
        <div className="col gap-4"><h3 className="medium">Данные сервисов</h3><span className="t-sm muted">Что компания ведёт в подключённых сервисах · последние 30 дней</span></div>
        <button className="btn btn-secondary btn-sm" onClick={exportXlsx}><Download size={14} /> Excel для скоринга</button>
      </div>
      <div className="sd-tabs">
        {ids.map((id) => { const s = SERVICES.find((x) => x.id === id); return (
          <button key={id} className={clsx('sd-tab', id === sid && 'on')} onClick={() => setTab(id)}>
            {s && <BrandMark name={s.name} color={s.color} text={s.mark} size={22} />}<span>{s?.name ?? id}</span>
          </button>
        ); })}
      </div>
      {dash.alert && <div className="sd-alert"><AlertTriangle size={16} /> {dash.alert}</div>}
      <div className="sd-kpis">
        {dash.kpis.map((k) => (
          <div key={k.label}><span className="t-sm muted">{k.label}</span><b className="h5">{k.unit === '%' || k.unit === 'мин' ? `${num(k.value)}${k.unit === '%' ? '%' : ' мин'}` : <Num value={k.value} unit={k.unit} />}</b></div>
        ))}
      </div>
      <div className="col gap-8">
        <b className="t-sm">{dash.chart.title}</b>
        <div style={{ height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            {dash.chart.kind === 'area' ? (
              <AreaChart data={dash.chart.data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="d" tickLine={false} axisLine={false} fontSize={11} interval={4} />
                <YAxis tickLine={false} axisLine={false} fontSize={11} width={60} tickFormatter={axisNum} />
                <Tooltip content={<ChartTip unit={dash.chart.unit} />} />
                {dash.chart.series.map((s) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} fill={s.color} fillOpacity={0.12} strokeWidth={2} />)}
              </AreaChart>
            ) : (
              <BarChart data={dash.chart.data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="d" tickLine={false} axisLine={false} fontSize={11} interval={4} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} width={44} tickFormatter={axisNum} />
                <Tooltip cursor={{ fill: 'var(--surface-3)' }} content={<ChartTip total="Всего" />} />
                {dash.chart.series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.name} stackId="a" fill={s.color} radius={i === dash.chart.series.length - 1 ? [4, 4, 0, 0] : 0} />)}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
        <div className="row gap-16 wrap t-xs">{dash.chart.series.map((s) => <span key={s.key} className="row gap-6"><span className="dot" style={{ background: s.color }} />{s.name}</span>)}</div>
      </div>
      <div className="col gap-8">
        <b className="t-sm">{dash.table.title}</b>
        <div className="table-wrap sd-table">
          <table className="table">
            <thead><tr>{dash.table.head.map((h, i) => <th key={h} style={i ? { textAlign: 'right' } : undefined}>{h}</th>)}</tr></thead>
            <tbody>{dash.table.rows.map((row) => <tr key={String(row[0])}>{row.map((v, i) => <td key={i} style={i ? { textAlign: 'right', whiteSpace: 'nowrap' } : undefined} className={i ? undefined : 'strong'}>{typeof v === 'number' ? <Num value={v} /> : v}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
