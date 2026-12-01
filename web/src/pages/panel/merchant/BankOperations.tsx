import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowDownLeft, ArrowUpRight, Download, Receipt, Search, Wallet } from 'lucide-react';
import { Pagination, Select, usePaging } from '../../../components/ui';
import { parseDate } from '../../../lib/merchant';
import { sum } from '../../../lib/billing';
import { useApp } from '../../../lib/store';
import { downloadXlsx } from '../../../lib/excel';
import { fmtSum, useLedgers } from '../../../lib/ledger';
import { maskAccount } from '../../../data/operations';
import { Stat } from '../AdminCompanies';
import { PeriodFilter, inRange, rangeOf, type Period } from './period';
import './merchant.css';

type Dir = 'all' | 'in' | 'out';

/** Bank cabinet: operations of the bank's clients — only on accounts opened at this bank. */
export default function BankOperations() {
  const { session, toast } = useApp();
  const nav = useNavigate();
  const bank = session?.orgId ?? '';
  const ledgers = useLedgers();
  const [period, setPeriod] = useState<Period>({ key: 'month' });
  const [company, setCompany] = useState('all');
  const [account, setAccount] = useState('all');
  const [dir, setDir] = useState<Dir>('all');
  const [q, setQ] = useState('');
  const pg = usePaging(); const { setPage } = pg;
  const reset = () => setPage(1);

  // accounts at this bank (other banks' accounts of the same company are not shown)
  const all = useMemo(() => ledgers.flatMap(({ c, l }) => {
    const mine = new Map((c.accounts ?? []).filter((a) => (a.bank ?? c.channel) === bank).map((a) => [a.number, a]));
    return l.bankOps.filter((o) => mine.has(o.account)).map((o) => ({ c, o, acc: mine.get(o.account)! }));
  }).sort((a, b) => parseDate(b.o.date).getTime() - parseDate(a.o.date).getTime()), [ledgers, bank]);

  const companies = [...new Map(all.map(({ c }) => [c.id, c.company])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const accounts = [...new Map(all.filter(({ c }) => company === 'all' || c.id === company).map(({ c, acc }) => [acc.number, `${maskAccount(acc.number)} · ${acc.currency}${company === 'all' ? ` · ${c.company}` : ''}`])).entries()];
  const r = rangeOf(period);
  const inP = all.filter(({ c, o, acc }) => inRange(parseDate(o.date), r) && (company === 'all' || c.id === company) && (account === 'all' || acc.number === account)
    && (c.company + o.counterparty + o.purpose).toLowerCase().includes(q.toLowerCase()));
  const rows = inP.filter(({ o }) => dir === 'all' || (dir === 'in' ? o.amount > 0 : o.amount < 0));
  const view = pg.slice(rows);
  const income = inP.filter(({ o }) => o.amount > 0).reduce((a, { o }) => a + o.amount, 0);
  const outcome = inP.filter(({ o }) => o.amount < 0).reduce((a, { o }) => a - o.amount, 0);

  return (
    <div className="col gap-16">
      <div className="row between wrap gap-12">
        <div><h1 className="h4">Операции</h1><p className="t-sm muted">Движение по счетам клиентов, открытым в вашем банке</p></div>
        <div className="row gap-12 wrap">
          <PeriodFilter value={period} onChange={(p) => { setPeriod(p); reset(); }} />
          <button className="btn btn-secondary" onClick={() => {
            downloadXlsx(`${bank}-operations.xlsx`, 'Операции', ['Дата', 'Компания', 'ИНН', 'Счёт', 'Валюта', 'Контрагент', 'Назначение', 'Приход', 'Расход'],
              rows.map(({ c, o, acc }) => [o.date, c.company, c.inn, acc.number, acc.currency, o.counterparty, o.purpose, o.amount > 0 ? o.amount : '', o.amount < 0 ? -o.amount : '']));
            toast('success', `Выгружено операций: ${rows.length}`);
          }}><Download size={16} /> Экспорт в Excel</button>
        </div>
      </div>

      <div className="p-stats">
        <Stat icon={<ArrowDownLeft size={22} />} color="linear-gradient(135deg,#079455,#47cd89)" value={sum(income)} label="Приход" />
        <Stat icon={<ArrowUpRight size={22} />} color="linear-gradient(135deg,#d92d20,#f97066)" value={sum(outcome)} label="Расход" />
        <Stat icon={<Wallet size={22} />} color="linear-gradient(135deg,#2f4d4d,#5b8a8a)" value={fmtSum(income - outcome)} label="Сальдо" />
        <Stat icon={<Receipt size={22} />} color="linear-gradient(135deg,#1570ef,#53b1fd)" value={inP.length} label="Операций" />
      </div>

      <div className="mc-filters">
        <label className="u-search" style={{ display: 'flex', width: 260 }}><Search size={16} /><input placeholder="Компания, контрагент, назначение" value={q} onChange={(e) => { setQ(e.target.value); reset(); }} /></label>
        <div className="tabs-seg">
          {(['all', 'in', 'out'] as Dir[]).map((k) => (
            <button key={k} className={clsx(dir === k && 'active')} onClick={() => { setDir(k); reset(); }}>
              {{ all: 'Все', in: 'Приход', out: 'Расход' }[k]} <span className="op-tabcount">{k === 'all' ? inP.length : inP.filter(({ o }) => (k === 'in' ? o.amount > 0 : o.amount < 0)).length}</span>
            </button>
          ))}
        </div>
        <div style={{ width: 230 }}><Select value={company} onChange={(v) => { setCompany(v); setAccount('all'); reset(); }} options={[{ value: 'all', label: 'Все компании' }, ...companies.map(([id, name]) => ({ value: id, label: name }))]} /></div>
        <div style={{ width: 260 }}><Select value={account} onChange={(v) => { setAccount(v); reset(); }} options={[{ value: 'all', label: 'Все счета' }, ...accounts.map(([n, label]) => ({ value: n, label }))]} /></div>
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Дата</th><th>Компания</th><th>Счёт</th><th>Контрагент</th><th>Назначение</th><th style={{ textAlign: 'right' }}>Сумма</th></tr></thead>
            <tbody>
              {view.map(({ c, o, acc }) => (
                <tr key={o.id} className="clickable" onClick={() => nav(`../clients/${c.id}`)}>
                  <td style={{ whiteSpace: 'nowrap' }}>{o.date}</td>
                  <td><span className="col"><span className="strong" style={{ color: 'var(--text)' }}>{c.company}</span><span className="t-xs muted">ИНН {c.inn}</span></span></td>
                  <td style={{ whiteSpace: 'nowrap' }}><span className="col"><span className="mono-ish">{maskAccount(acc.number)}</span><span className="t-xs muted">{acc.name} · {acc.currency}</span></span></td>
                  <td>{o.counterparty}</td>
                  <td className="t-sm muted">{o.purpose}</td>
                  <td className="strong" style={{ textAlign: 'right', whiteSpace: 'nowrap', color: o.amount > 0 ? 'var(--success)' : 'var(--text)' }}>
                    <span className="row gap-6" style={{ justifyContent: 'flex-end' }}>{o.amount > 0 ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} color="var(--text-3)" />}{fmtSum(o.amount)}</span>
                  </td>
                </tr>
              ))}
              {!view.length && <tr><td colSpan={6}><div className="empty-state">Операций за этот период нет</div></td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination {...pg.bar(rows.length)} />
      </div>
    </div>
  );
}
