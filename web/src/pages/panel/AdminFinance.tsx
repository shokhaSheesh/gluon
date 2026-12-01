import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { AlertCircle, ArrowDownLeft, Check, Copy, FileJson, ArrowUpRight, Blocks, CreditCard, Download, Layers, Receipt, Repeat, Search, Wallet } from 'lucide-react';
import { Badge, Modal, Pagination, usePaging, Select } from '../../components/ui';
import { parseDate } from '../../lib/merchant';
import { splitPayment, sum, useBilling, type ServicePrice } from '../../lib/billing';
import { useApp } from '../../lib/store';
import { downloadXlsx } from '../../lib/excel';
import { OP_LABEL, PAY_LABEL, fmtSum, providerResponse, useLedgers, type OpKind, type PayStatus, type ProviderPayment } from '../../lib/ledger';
import { PeriodFilter, inRange, rangeOf, type Period } from './merchant/period';
import { Stat } from './AdminCompanies';
import './merchant/merchant.css';

export const PlanMark = ({ name }: { name: string }) => <span className="row gap-8"><span className="af-plan"><Layers size={13} /></span><span>{name}</span></span>;
const Company = ({ name, sub }: { name: string; sub?: string }) => (
  <span className="col"><span className="strong" style={{ color: 'var(--text)' }}>{name}</span>{sub && <span className="t-xs muted">{sub}</span>}</span>
);
const Search_ = ({ q, setQ, placeholder }: { q: string; setQ: (v: string) => void; placeholder: string }) => (
  <label className="u-search" style={{ display: 'flex', width: 260 }}><Search size={16} /><input placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} /></label>
);

/* ---------------- Подписки (тарифы Gluon) ---------------- */
/** Every plan subscription a company bought (one paid period each) — current and past in one list. */
export function AdminSubscriptions() {
  const { toast } = useApp();
  const nav = useNavigate();
  const ledgers = useLedgers();
  const [plan, setPlan] = useState('all');
  const [status, setStatus] = useState<'all' | 'active' | 'ended'>('all');
  const [period, setPeriod] = useState<Period>({ key: 'all' });
  const [q, setQ] = useState('');
  const pg = usePaging(); const { setPage } = pg;
  const reset = () => setPage(1);
  const today = new Date(2026, 10, 25);
  const all = useMemo(() => ledgers.flatMap(({ c, l }) => l.planPayments.map((p) => ({ c, p, active: parseDate(p.to) > today })))
    .sort((a, b) => parseDate(b.p.date).getTime() - parseDate(a.p.date).getTime()), [ledgers]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = rangeOf(period);
  const inP = all.filter(({ c, p }) => (plan === 'all' || p.planId === plan) && inRange(parseDate(p.date), r) && c.company.toLowerCase().includes(q.toLowerCase()));
  const rows = inP.filter(({ active }) => status === 'all' || (status === 'active' ? active : !active));
  const view = pg.slice(rows);
  const plans = [...new Map(all.map(({ p }) => [p.planId, p.plan])).entries()];
  const current = all.filter((x) => x.active);
  const onFree = ledgers.filter(({ l }) => !l.subs.find((x) => x.status === 'active')?.price).length;

  return (
    <div className="col gap-16">
      <div className="row between wrap gap-12">
        <h1 className="h4">Подписки</h1>
        <div className="row gap-12 wrap">
          <PeriodFilter value={period} onChange={(p) => { setPeriod(p); reset(); }} />
          <button className="btn btn-secondary" onClick={() => {
            downloadXlsx('gluon-subscriptions.xlsx', 'Подписки', ['Дата оплаты', 'Компания', 'ИНН', 'Тариф', 'Период с', 'Период по', 'Сумма', 'Статус'],
              rows.map(({ c, p, active }) => [p.date, c.company, c.inn, p.plan, p.from, p.to, p.amount, active ? 'Активна' : 'Завершена']));
            toast('success', `Выгружено подписок: ${rows.length}`);
          }}><Download size={16} /> Экспорт в Excel</button>
        </div>
      </div>
      <div className="p-stats">
        <Stat icon={<Repeat size={22} />} color="linear-gradient(135deg,#2f4d4d,#5b8a8a)" value={current.length} label="Активные подписки" />
        <Stat icon={<Layers size={22} />} color="linear-gradient(135deg,#7a5af8,#a48afb)" value={onFree} label="На бесплатном тарифе" />
        <Stat icon={<Wallet size={22} />} color="linear-gradient(135deg,#079455,#47cd89)" value={sum(current.reduce((a, { p }) => a + p.amount, 0))} label="В месяц" />
        <Stat icon={<Receipt size={22} />} color="linear-gradient(135deg,#1570ef,#53b1fd)" value={sum(inP.reduce((a, { p }) => a + p.amount, 0))} label="Оплачено за период" />
      </div>
      <div className="mc-filters">
        <Search_ q={q} setQ={(v) => { setQ(v); reset(); }} placeholder="Компания" />
        <div className="tabs-seg">
          {(['all', 'active', 'ended'] as const).map((k) => (
            <button key={k} className={clsx(status === k && 'active')} onClick={() => { setStatus(k); reset(); }}>
              {{ all: 'Все', active: 'Активные', ended: 'Завершённые' }[k]} <span className="op-tabcount">{k === 'all' ? inP.length : inP.filter((x) => (k === 'active' ? x.active : !x.active)).length}</span>
            </button>
          ))}
        </div>
        <div style={{ width: 200 }}><Select value={plan} onChange={(v) => { setPlan(v); reset(); }} options={[{ value: 'all', label: 'Все тарифы' }, ...plans.map(([id, name]) => ({ value: id, label: name }))]} /></div>
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Дата оплаты</th><th>Компания</th><th>Тариф</th><th>Период</th><th style={{ textAlign: 'right' }}>Сумма</th><th>Статус</th></tr></thead>
            <tbody>
              {view.map(({ c, p, active }) => (
                <tr key={p.id} className="clickable" onClick={() => nav(`/admin/companies/${c.id}`)}>
                  <td>{p.date}</td>
                  <td><Company name={c.company} sub={c.owner} /></td>
                  <td><PlanMark name={p.plan} /></td>
                  <td>с {p.from} по {p.to}</td>
                  <td className="strong" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{sum(p.amount)}</td>
                  <td>{active ? <Badge kind="success">Активна</Badge> : <Badge kind="neutral">Завершена</Badge>}</td>
                </tr>
              ))}
              {!view.length && <tr><td colSpan={6}><div className="empty-state">Подписок нет</div></td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination {...pg.bar(rows.length)} />
      </div>
    </div>
  );
}

/* ---------------- Платежи (провайдер) ---------------- */
/** Raw JSON the payment provider returned for a transaction. */
export function ResponseModal({ data, onClose }: { data: { p: ProviderPayment; c: { company: string; inn: string } } | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const json = data ? JSON.stringify(providerResponse(data.p, data.c), null, 2) : '';
  return (
    <Modal open={!!data} onClose={onClose} title={data ? `Ответ провайдера · ${data.p.id}` : ''} width={620}>
      {data && (
        <div className="col gap-12" style={{ padding: 24 }}>
          <div className="row between t-sm">
            <span className="row gap-8"><Badge kind={PAY_LABEL[data.p.status].kind}>{PAY_LABEL[data.p.status].label}</Badge><span className="muted">Plum · {data.p.date} {data.p.time}</span></span>
            <button className="btn btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(json).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1400); }}>{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Скопировано' : 'Копировать'}</button>
          </div>
          <pre className="af-json">{json}</pre>
        </div>
      )}
    </Modal>
  );
}

export function AdminPayments() {
  const { toast } = useApp();
  const nav = useNavigate();
  const ledgers = useLedgers();
  const [period, setPeriod] = useState<Period>({ key: 'month' });
  const [status, setStatus] = useState<'all' | PayStatus>('all');
  const [method, setMethod] = useState('all');
  const [q, setQ] = useState('');
  const pg = usePaging(); const { setPage } = pg;
  const [resp, setResp] = useState<{ p: ProviderPayment; c: { company: string; inn: string } } | null>(null);
  const r = rangeOf(period);
  const all = useMemo(() => ledgers.flatMap(({ c, l }) => l.payments.map((p) => ({ c, p }))).sort((a, b) => parseDate(b.p.date).getTime() - parseDate(a.p.date).getTime() || b.p.time.localeCompare(a.p.time)), [ledgers]);
  const inP = all.filter(({ c, p }) => inRange(parseDate(p.date), r) && (method === 'all' || p.method === method) && (c.company + p.id).toLowerCase().includes(q.toLowerCase()));
  const rows = inP.filter(({ p }) => status === 'all' || p.status === status);
  const view = pg.slice(rows);
  const ok = inP.filter(({ p }) => p.status === 'success');
  const reset = () => setPage(1);

  return (
    <div className="col gap-16">
      <div className="row between wrap gap-12">
        <div><h1 className="h4">Платежи</h1><p className="t-sm muted">Транзакции через платёжного провайдера (Plum)</p></div>
        <div className="row gap-12 wrap">
          <PeriodFilter value={period} onChange={(p) => { setPeriod(p); reset(); }} />
          <button className="btn btn-secondary" onClick={() => {
            downloadXlsx('gluon-payments.xlsx', 'Платежи', ['ID транзакции', 'Дата', 'Время', 'Компания', 'ИНН', 'Способ', 'Карта', 'Сумма', 'Статус', 'Ошибка'],
              rows.map(({ c, p }) => [p.id, p.date, p.time, c.company, c.inn, p.method, p.card, p.amount, PAY_LABEL[p.status].label, p.error ?? '']));
            toast('success', `Выгружено платежей: ${rows.length}`);
          }}><Download size={16} /> Экспорт в Excel</button>
        </div>
      </div>
      <div className="p-stats">
        <Stat icon={<Wallet size={22} />} color="linear-gradient(135deg,#079455,#47cd89)" value={sum(ok.reduce((a, { p }) => a + p.amount, 0))} label="Получено" />
        <Stat icon={<Receipt size={22} />} color="linear-gradient(135deg,#2f4d4d,#5b8a8a)" value={inP.length} label="Транзакций" />
        <Stat icon={<AlertCircle size={22} />} color="linear-gradient(135deg,#d92d20,#f97066)" value={inP.filter(({ p }) => p.status === 'failed').length} label="С ошибкой" />
      </div>
      <div className="mc-filters">
        <Search_ q={q} setQ={(v) => { setQ(v); reset(); }} placeholder="Компания или ID транзакции" />
        <div className="tabs-seg">
          {(['all', 'success', 'failed', 'refunded'] as const).map((k) => (
            <button key={k} className={clsx(status === k && 'active')} onClick={() => { setStatus(k); reset(); }}>
              {k === 'all' ? 'Все' : PAY_LABEL[k].label} <span className="op-tabcount">{k === 'all' ? inP.length : inP.filter(({ p }) => p.status === k).length}</span>
            </button>
          ))}
        </div>
        <div style={{ width: 180 }}><Select value={method} onChange={(v) => { setMethod(v); reset(); }} options={[{ value: 'all', label: 'Все способы' }, ...['Uzcard', 'Humo', 'Visa', 'Mastercard'].map((m) => ({ value: m, label: m }))]} /></div>
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Транзакция</th><th>Компания</th><th>Способ</th><th>Сумма</th><th>Статус</th><th /></tr></thead>
            <tbody>
              {view.map(({ c, p }) => (
                <tr key={p.id + p.status} className="clickable" onClick={() => nav(`/admin/companies/${c.id}`)}>
                  <td><span className="col"><span className="mono-ish strong" style={{ color: 'var(--text)' }}>{p.id}</span><span className="t-xs muted">{p.date} {p.time}</span></span></td>
                  <td><Company name={c.company} sub={`ИНН ${c.inn}`} /></td>
                  <td><span className="row gap-6"><CreditCard size={14} color="var(--text-3)" />{p.method} <span className="muted">{p.card}</span></span></td>
                  <td className="strong" style={{ whiteSpace: 'nowrap' }}>{sum(p.amount)}</td>
                  <td>{p.status === 'failed' ? <span className="col gap-2"><Badge kind="error">Ошибка</Badge><span className="t-xs muted">{p.error}</span></span> : <Badge kind={PAY_LABEL[p.status].kind}>{PAY_LABEL[p.status].label}</Badge>}</td>
                  <td style={{ textAlign: 'right' }}><button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); setResp({ p, c }); }}><FileJson size={14} /> Ответ</button></td>
                </tr>
              ))}
              {!view.length && <tr><td colSpan={6}><div className="empty-state">Платежей за этот период нет</div></td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination {...pg.bar(rows.length)} />
      </div>
      <ResponseModal data={resp} onClose={() => setResp(null)} />
    </div>
  );
}

/* ---------------- Операции (баланс Gluon) ---------------- */
type Split = ReturnType<typeof splitPayment>;
/** How a service payment from a company's balance is shared: service, the company's bank (if it came through one), Gluon. */
export function opSplit(c: { channel?: string }, o: import('../../lib/ledger').LedgerOp, prices: Record<string, ServicePrice>): Split | null {
  if (o.kind !== 'service' || !o.ref || !prices[o.ref]) return null;
  return splitPayment(Math.abs(o.amount), prices[o.ref], c.channel && c.channel !== 'gluon' ? c.channel : undefined, o.months ?? 1);
}

export const OP_KIND_BADGE: Record<OpKind, 'success' | 'info' | 'primary' | 'warning' | 'neutral'> = { topup: 'success', service: 'info', plan: 'primary', storage: 'warning', refund: 'neutral', adjust: 'warning' };

export function AdminOperations() {
  const { toast } = useApp();
  const nav = useNavigate();
  const ledgers = useLedgers();
  const { prices } = useBilling();
  const [period, setPeriod] = useState<Period>({ key: 'month' });
  const [kind, setKind] = useState<'all' | OpKind>('all');
  const [q, setQ] = useState('');
  const pg = usePaging(); const { setPage } = pg;
  const r = rangeOf(period);
  const all = useMemo(() => ledgers.flatMap(({ c, l }) => l.ops.map((o) => ({ c, o }))).sort((a, b) => parseDate(b.o.date).getTime() - parseDate(a.o.date).getTime() || b.o.time.localeCompare(a.o.time)), [ledgers]);
  const inP = all.filter(({ c, o }) => inRange(parseDate(o.date), r) && (c.company + o.title).toLowerCase().includes(q.toLowerCase()));
  const rows = inP.filter(({ o }) => kind === 'all' || o.kind === kind);
  const view = pg.slice(rows);
  const total = (k: OpKind) => inP.filter(({ o }) => o.kind === k).reduce((a, { o }) => a + Math.abs(o.amount), 0);
  const reset = () => setPage(1);
  const splits = inP.map(({ c, o }) => opSplit(c, o, prices)).filter((x): x is Split => !!x);
  const share = { service: splits.reduce((a, x) => a + x.service, 0), bank: splits.reduce((a, x) => a + x.toBank, 0), gluon: splits.reduce((a, x) => a + x.gluon, 0) };
  const shareSum = share.service + share.bank + share.gluon;

  return (
    <div className="col gap-16">
      <div className="row between wrap gap-12">
        <div><h1 className="h4">Операции</h1><p className="t-sm muted">Движение по балансам компаний в Gluon</p></div>
        <div className="row gap-12 wrap">
          <PeriodFilter value={period} onChange={(p) => { setPeriod(p); reset(); }} />
          <button className="btn btn-secondary" onClick={() => {
            downloadXlsx('gluon-operations.xlsx', 'Операции', ['Дата', 'Время', 'Компания', 'ИНН', 'Операция', 'Тип', 'Сумма', 'Сервису', 'Банку', 'Gluon', 'Баланс после'],
              rows.map(({ c, o }) => { const sp = opSplit(c, o, prices); return [o.date, o.time, c.company, c.inn, o.title, OP_LABEL[o.kind], o.amount, sp?.service ?? '', sp?.toBank ?? '', sp?.gluon ?? '', o.balance]; }));
            toast('success', `Выгружено операций: ${rows.length}`);
          }}><Download size={16} /> Экспорт в Excel</button>
        </div>
      </div>
      <div className="p-stats">
        <Stat icon={<ArrowDownLeft size={22} />} color="linear-gradient(135deg,#079455,#47cd89)" value={sum(total('topup'))} label="Пополнения" />
        <Stat icon={<Blocks size={22} />} color="linear-gradient(135deg,#1570ef,#53b1fd)" value={sum(total('service'))} label="Оплата сервисов" />
        <Stat icon={<Layers size={22} />} color="linear-gradient(135deg,#7a5af8,#a48afb)" value={sum(total('plan') + total('storage'))} label="Тарифы и архив" />
        <Stat icon={<Wallet size={22} />} color="linear-gradient(135deg,#2f4d4d,#5b8a8a)" value={sum(ledgers.reduce((a, { l }) => a + l.balance, 0))} label="На балансах сейчас" />
      </div>
      <section className="card db-card col gap-12">
        <div className="row between wrap gap-8"><h3 className="medium">Распределение оплат сервисов</h3><span className="t-sm muted">{splits.length} оплат · {sum(shareSum)} за период</span></div>
        <div className="ac-stack">{shareSum > 0 && [['var(--primary)', share.service], ['#f79009', share.bank], ['#079455', share.gluon]].map(([color, v], i) => <span key={i} style={{ width: `${((v as number) / shareSum) * 100}%`, background: color as string }} />)}</div>
        <div className="row gap-24 wrap t-sm">
          <span className="row gap-8"><span className="dot" style={{ background: 'var(--primary)' }} />Сервисам <b>{sum(share.service)}</b></span>
          <span className="row gap-8"><span className="dot" style={{ background: '#f79009' }} />Банкам <b>{sum(share.bank)}</b></span>
          <span className="row gap-8"><span className="dot" style={{ background: '#079455' }} />Gluon <b>{sum(share.gluon)}</b></span>
        </div>
      </section>
      <div className="mc-filters">
        <Search_ q={q} setQ={(v) => { setQ(v); reset(); }} placeholder="Компания или операция" />
        <div className="tabs-seg">
          {(['all', 'topup', 'service', 'plan', 'storage'] as const).map((k) => (
            <button key={k} className={clsx(kind === k && 'active')} onClick={() => { setKind(k); reset(); }}>
              {k === 'all' ? 'Все' : OP_LABEL[k]} <span className="op-tabcount">{k === 'all' ? inP.length : inP.filter(({ o }) => o.kind === k).length}</span>
            </button>
          ))}
        </div>
      </div>
      <OpsTable rows={view} splitOf={(c, o) => opSplit(c, o, prices)} onOpen={(id) => nav(`/admin/companies/${id}`)} footer={<Pagination {...pg.bar(rows.length)} />} />
    </div>
  );
}

export function OpsTable({ rows, onOpen, hideCompany, footer, splitOf }: { rows: { c: { id: string; company: string; owner: string; channel?: string }; o: import('../../lib/ledger').LedgerOp }[]; onOpen?: (id: string) => void; hideCompany?: boolean; footer?: React.ReactNode; splitOf?: (c: { channel?: string }, o: import('../../lib/ledger').LedgerOp) => Split | null }) {
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Дата</th>{!hideCompany && <th>Компания</th>}<th>Операция</th><th>Тип</th><th style={{ textAlign: 'right' }}>Сумма</th>{splitOf && <th>Распределение</th>}<th style={{ textAlign: 'right' }}>Баланс после</th></tr></thead>
          <tbody>
            {rows.map(({ c, o }) => (
              <tr key={o.id} className={onOpen ? 'clickable' : undefined} onClick={() => onOpen?.(c.id)}>
                <td style={{ whiteSpace: 'nowrap' }}>{o.date} <span className="muted t-xs">{o.time}</span></td>
                {!hideCompany && <td><Company name={c.company} sub={c.owner} /></td>}
                <td><span className="row gap-8">{o.amount > 0 ? <ArrowDownLeft size={15} color="var(--success)" /> : <ArrowUpRight size={15} color="var(--text-3)" />}<span className="col">{o.title}{o.by && <span className="t-xs muted">Изменил: {o.by}</span>}</span></span></td>
                <td><Badge kind={OP_KIND_BADGE[o.kind]}>{OP_LABEL[o.kind]}</Badge></td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap', color: o.amount > 0 ? 'var(--success)' : 'var(--text)' }} className="strong">{fmtSum(o.amount)}</td>
                {splitOf && <td>{(() => { const sp = splitOf(c, o); return sp ? (
                  <span className="col t-xs op-split" style={{ whiteSpace: 'nowrap' }}>
                    <span>Сервису <b>{sum(sp.service)}</b></span>
                    {sp.toBank > 0 && <span>Банку <b>{sum(sp.toBank)}</b></span>}
                    <span>Gluon <b>{sum(sp.gluon)}</b></span>
                  </span>) : <span className="muted">—</span>; })()}</td>}
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} className="muted">{sum(o.balance)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7}><div className="empty-state">Операций нет</div></td></tr>}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}
