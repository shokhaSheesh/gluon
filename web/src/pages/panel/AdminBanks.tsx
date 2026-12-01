import { useState } from 'react';
import clsx from 'clsx';
import { useNavigate } from 'react-router-dom';
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { BankLogo, Badge, ConfirmModal, Select, formatPhone, Pagination, usePaging } from '../../components/ui';
import { BankCardLogo } from '../../components/BankCardView';
import { moveItem, useDragList } from '../../components/useDragList';
import { BANKS } from '../../data/mock';
import { ACC_LABEL, useMerchant, type AccStatus, type BankCard } from '../../lib/merchant';
import { useApp } from '../../lib/store';
import { Switch } from './AdminServices';
import '../user/banking.css';
import './merchant/merchant.css';

const bankOf = (id: string) => BANKS.find((b) => b.id === id);

/** Gluon admin: banks in «Предложения банков» — order (drag), terms, products and their parameters. */
export default function AdminBanks() {
  const m = useMerchant();
  const nav = useNavigate();
  const [del, setDel] = useState<BankCard | null>(null);
  const pg = usePaging();
  const log = (action: string, target: string, details?: string) => m.log('gluon', 'admin', { section: 'partners', action, target, details });
  const { rowProps } = useDragList((from, to) => {
    m.setBanks(moveItem(m.banks, from, to));
    log('Изменил порядок банков', m.banks[from].name, `→ ${to + 1} место`);
  });

  return (
    <div className="col gap-16">
      <div className="row between wrap gap-12">
        <div><h1 className="h4">Банки</h1><p className="t-sm muted">Перетащите строку, чтобы изменить порядок для пользователей</p></div>
        <button className="btn btn-primary" onClick={() => nav('/admin/banks/new')}><Plus size={16} /> Добавить банк</button>
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="table dnd-table">
            <thead><tr><th style={{ width: 64 }} /><th>Банк</th><th>Условия</th><th>Продукты</th><th>Рейтинг</th><th>Онлайн</th><th>Показывать</th><th /></tr></thead>
            <tbody>
              {pg.sliceIdx(m.banks).map(([b, i]) => (
                <tr key={b.id} {...rowProps(i)} className={clsx(!b.active && 'row-off')}>
                  <td><span className="row gap-6"><GripVertical size={16} className="bn-grip" /><span className="bn-num">{i + 1}</span></span></td>
                  <td><BankCardLogo b={b} height={18} /></td>
                  <td className="t-sm">{b.terms.slice(0, 2).map((t, j) => <div key={j}><span className="muted">{t.label}:</span> <b className="medium">{t.value}</b></div>)}{b.terms.length > 2 && <span className="t-xs muted">ещё {b.terms.length - 2}</span>}</td>
                  <td><div className="tm-chips">{b.products.map((p) => <span key={p.productId} className="badge badge-neutral">{m.bankProducts.find((d) => d.id === p.productId)?.name ?? '—'}</span>)}</div></td>
                  <td>★ {b.rating}</td>
                  <td>{b.online ? 'Да' : 'Нет'}</td>
                  <td><Switch label="Показывать" on={b.active} onChange={(v) => { m.saveBank({ ...b, active: v }); log(v ? 'Показал банк' : 'Скрыл банк', b.name); }} /></td>
                  <td style={{ textAlign: 'right' }}>
                    <span className="row gap-8" style={{ justifyContent: 'flex-end' }}>
                      <button className="icon-btn sm" onClick={() => nav(`/admin/banks/${b.id}`)} aria-label="Изменить" title="Изменить"><Pencil size={14} /></button>
                      <button className="icon-btn sm" onClick={() => setDel(b)} aria-label="Удалить" title="Удалить"><Trash2 size={14} color="var(--error)" /></button>
                    </span>
                  </td>
                </tr>
              ))}
              {!m.banks.length && <tr><td colSpan={8}><div className="empty-state">Банков нет</div></td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination {...pg.bar(m.banks.length)} />
      </div>

      <ConfirmModal open={!!del} onClose={() => setDel(null)} confirmText="Удалить" text={`Удалить ${del?.name} из «Предложения банков»?`}
        onConfirm={() => { if (del) { m.setBanks(m.banks.filter((x) => x.id !== del.id)); log('Удалил банк', del.name); } setDel(null); }} />
    </div>
  );
}

/** Gluon admin: users' requests to open an account («Предложения банков» → «Открыть счёт»). */
export function AdminAccountRequests() {
  const { toast } = useApp();
  const m = useMerchant();
  const [status, setStatus] = useState<'all' | AccStatus>('all');
  const reqs = m.accountRequests.filter((r) => status === 'all' || r.status === status);
  const pr = usePaging();
  return (
    <div className="col gap-16">
      <h1 className="h4">Заявки на счёт</h1>
      <div className="tabs-seg" style={{ alignSelf: 'flex-start' }}>
        {(['all', ...Object.keys(ACC_LABEL)] as ('all' | AccStatus)[]).map((k) => (
          <button key={k} className={clsx(status === k && 'active')} onClick={() => setStatus(k)}>
            {k === 'all' ? 'Все' : ACC_LABEL[k].label} <span className="op-tabcount">{k === 'all' ? m.accountRequests.length : m.accountRequests.filter((r) => r.status === k).length}</span>
          </button>
        ))}
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Компания</th><th>Контакт</th><th>Банк</th><th>Продукт</th><th>Дата</th><th>Статус</th></tr></thead>
            <tbody>
              {pr.slice(reqs).map((r) => {
                const c = m.clients.find((x) => x.id === r.clientId);
                return (
                  <tr key={r.id}>
                    <td><span className="col"><span className="strong" style={{ color: 'var(--text)' }}>{c?.company ?? '—'}</span><span className="t-xs muted">ИНН {c?.inn}</span></span></td>
                    <td><span className="col"><span>{r.contact}</span><span className="t-xs muted">{formatPhone(r.phone)}</span></span></td>
                    <td><BankLogo id={r.bank} name={bankOf(r.bank)?.name ?? r.bank} height={16} /></td>
                    <td>{r.product}</td>
                    <td>{r.date}</td>
                    <td style={{ width: 190 }}>
                      <Select value={r.status} onChange={(v) => { m.setAccountStatus(r.id, v as AccStatus); toast('success', `Статус: ${ACC_LABEL[v as AccStatus].label}`); }}
                        options={(Object.keys(ACC_LABEL) as AccStatus[]).map((x) => ({ value: x, label: <Badge kind={ACC_LABEL[x].kind}>{ACC_LABEL[x].label}</Badge> }))} />
                    </td>
                  </tr>
                );
              })}
              {!reqs.length && <tr><td colSpan={6}><div className="empty-state">Заявок нет</div></td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination {...pr.bar(reqs.length)} />
      </div>
    </div>
  );
}

