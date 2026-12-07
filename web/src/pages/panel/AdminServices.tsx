import clsx from 'clsx';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, GripVertical, Pencil, Plus } from 'lucide-react';
import { Badge, BrandMark, Pagination, usePaging } from '../../components/ui';
import { SERVICES } from '../../data/mock';
import { orderedServices, syncLog, useMerchant } from '../../lib/merchant';
import { SyncBadge } from './merchant/SyncStatus';
import { moveItem, useDragList } from '../../components/useDragList';
import { splitPayment, sum, tariffsOf, useBilling } from '../../lib/billing';
import { useApp } from '../../lib/store';
import './merchant/merchant.css';

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} title={label} className={clsx('bs-switch', on && 'on')} onClick={() => onChange(!on)}><span /></button>;
}

/** Gluon admin: the service catalog — price, store visibility, recommended. */
export default function AdminServices() {
  const { toast } = useApp();
  const m = useMerchant();
  const b = useBilling();
  const nav = useNavigate();
  const rec = m.recommended.gluon ?? [];
  const ids = orderedServices(m.serviceOrder);
  const pg = usePaging();
  const { rowProps } = useDragList((from, to) => {
    m.setServiceOrder(moveItem(ids, from, to));
    log('Изменил порядок сервисов', SERVICES.find((x) => x.id === ids[from])?.name ?? ids[from], `→ ${to + 1} место`);
  });
  const log = (action: string, target: string, details?: string) => m.log('gluon', 'admin', { section: 'services', action, target, details });
  return (
    <div className="col gap-16">
      <div className="row between wrap gap-12">
        <div><h1 className="h4">Сервисы</h1><p className="t-sm muted">Перетащите строку, чтобы изменить порядок в магазине</p></div>
        <button className="btn btn-primary" onClick={() => nav('/admin/services/new')}><Plus size={16} /> Добавить сервис</button>
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="table dnd-table">
            <thead><tr><th style={{ width: 64 }} /><th>Сервис</th><th>Цена и варианты</th><th>Сервису</th><th>Кабинет</th><th>Синхронизация</th><th>Клиентов</th><th>В магазине</th><th>Рекомендуемый</th><th /></tr></thead>
            <tbody>
              {pg.sliceIdx(ids).map(([id, i]) => {
                const s = SERVICES.find((x) => x.id === id)!;
                const p = b.prices[id] ?? { price: 0, active: false };
                const users = m.clients.filter((c) => c.services[id]).length;
                return (
                  <tr key={id} {...rowProps(i)} className={clsx(!p.active && 'row-off')}>
                    <td><span className="row gap-6"><GripVertical size={16} className="bn-grip" /><span className="bn-num">{i + 1}</span></span></td>
                    <td><span className="row gap-10"><BrandMark name={s.name} color={s.color} text={s.mark} size={32} /><span className="col"><Link to={`/admin/services/${id}`} className="medium row-link" style={{ color: 'var(--text)' }}>{s.name}</Link><span className="t-xs muted">{s.type}</span></span></span></td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className="col"><b className="medium">от {sum(p.price)} / мес</b>
                        <span className="t-xs muted">{tariffsOf(p).map((t) => t.name).join(' · ')}</span>
                        {p.pending && <span className="t-xs" style={{ color: 'var(--warning, #b54708)' }}>новая цена с {p.pending.start}</span>}
                      </span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{(() => { const sp = splitPayment(p.price, p); return <span className="col"><b className="medium">{sum(sp.service)}</b><span className="t-xs muted">в месяц</span></span>; })()}</td>
                    <td>{m.partners.some((x) => x.id === id) ? <Badge kind="success">Выдан</Badge> : <Badge kind="neutral">Нет</Badge>}</td>
                    <td>{(() => { const run = syncLog(id, m.clients.filter((c) => c.services[id]?.status === 'active').length, 1)[0]; return <span className="col gap-4" style={{ alignItems: 'flex-start', whiteSpace: 'nowrap' }}><SyncBadge run={run} /><span className="t-xs muted">{run.date.slice(0, 5)}, {run.time}</span></span>; })()}</td>
                    <td>{users}</td>
                    <td><Switch label="В магазине" on={p.active} onChange={(v) => { b.setPrice(id, { active: v }); log(v ? 'Показал сервис в магазине' : 'Скрыл сервис из магазина', s.name); toast('success', v ? `${s.name} в магазине` : `${s.name} скрыт из магазина`); }} /></td>
                    <td><Switch label="Рекомендуемый" on={rec.includes(id)} onChange={(v) => { m.setRecommended('gluon', v ? [...rec, id] : rec.filter((x) => x !== id)); log(v ? 'Отметил сервис рекомендуемым' : 'Убрал из рекомендуемых', s.name); }} /></td>
                    <td style={{ textAlign: 'right' }}><span className="row gap-8" style={{ justifyContent: 'flex-end' }}><button className="icon-btn sm" onClick={() => nav(`/admin/services/${id}`)} aria-label="Открыть" title="Открыть"><Eye size={14} /></button><button className="icon-btn sm" onClick={() => nav(`/admin/services/${id}/edit`)} aria-label="Изменить" title="Изменить"><Pencil size={14} /></button></span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination {...pg.bar(ids.length)} />
      </div>

    </div>
  );
}
