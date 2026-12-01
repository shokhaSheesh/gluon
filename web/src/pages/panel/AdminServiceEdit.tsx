import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft } from 'lucide-react';
import { BankLogo, Field, Input, Select } from '../../components/ui';
import { SERVICES } from '../../data/mock';
import { LOGO_BY_NAME } from '../../assets';
import { SERVICE_IDS, slug, useMerchant, type CatalogService } from '../../lib/merchant';
import { PROVIDER_FEE_PCT, splitPayment, sum, useBilling, type BankShare, type Payout } from '../../lib/billing';
import { useApp } from '../../lib/store';
import { LogoUpload } from './AdminForms';
import { Switch } from './AdminServices';
import './merchant/merchant.css';

const COLORS = ['#1677FF', '#22A35B', '#6D5DF6', '#F26B1D', '#7A3FF2', '#0891B2', '#DC2626', '#CA8A04'];
const digits = (v: string) => Number(v.replace(/\D/g, '') || 0);
const money = (n: number) => (n ? n.toLocaleString('ru-RU') : '');
const today = () => new Date().toLocaleDateString('ru-RU');

/**
 * Gluon admin: create or edit a service of the platform — store card, price for users and
 * how each payment is split between the service, the payment provider, the client's bank and Gluon.
 * The partner cabinet (login + password) is given separately in «Партнёры».
 */
export default function AdminServiceEdit() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const nav = useNavigate();
  const { toast } = useApp();
  const m = useMerchant();
  const b = useBilling();
  const base = isNew ? undefined : SERVICES.find((s) => s.id === id);
  const own = (m.catalog ?? []).find((x) => x.id === id);
  const initial: CatalogService | undefined = own ?? (base && { id: base.id, name: base.name, type: base.type, description: base.description, color: base.color, logo: LOGO_BY_NAME[base.name] });
  const p0 = isNew ? undefined : b.prices[id!];
  const banks = m.partners.filter((p) => p.aggregator);

  const [f, setF] = useState<CatalogService>(initial ?? { id: '', name: '', type: '', description: '', color: COLORS[SERVICE_IDS.length % COLORS.length] });
  const [price, setPrice] = useState(p0?.price ?? 0);
  const [mode, setMode] = useState<'all' | 'new'>('all');
  const [payout, setPayout] = useState<Payout>(p0?.payout ?? { kind: 'percent', value: 70 });
  const [share, setShare] = useState<BankShare>(p0?.bankShare ?? { def: 50, perBank: {} });
  const [active, setActive] = useState(p0?.active ?? true);
  const [example, setExample] = useState('gluon');
  const [err, setErr] = useState<Record<string, string>>({});

  if (!isNew && !initial) return <div className="card empty-state">Сервис не найден. <Link to="/admin/services" className="btn-link">К списку сервисов</Link></div>;

  const priceChanged = !isNew && price !== p0?.price;
  const split = splitPayment(price, { payout, bankShare: share }, example === 'gluon' ? undefined : example);
  const parts = [
    { key: 'service', label: `Сервису (${f.name || 'сервис'})`, value: split.service, color: 'var(--primary)' },
    { key: 'fee', label: `Plum, ${PROVIDER_FEE_PCT}%`, value: split.fee, color: '#98a2b3' },
    { key: 'bank', label: `Банку${example !== 'gluon' ? `, ${split.bankPct}% от комиссии Gluon` : ''}`, value: split.toBank, color: '#f79009' },
    { key: 'gluon', label: 'Gluon', value: split.gluon, color: '#079455' },
  ];

  const save = () => {
    const e: Record<string, string> = {};
    const sid = isNew ? slug(f.name) : f.id;
    if (f.name.trim().length < 2) e.name = 'Введите название';
    else if (isNew && SERVICE_IDS.includes(sid)) e.name = 'Такой сервис уже есть';
    if (!f.type.trim()) e.type = 'Укажите категорию';
    if (f.description.trim().length < 10) e.description = 'Опишите сервис в одном-двух предложениях';
    if (price <= 0) e.price = 'Укажите цену';
    if (payout.kind === 'percent' && (payout.value <= 0 || payout.value > 100)) e.payout = 'От 1 до 100%';
    if (payout.kind === 'fixed' && (payout.value <= 0 || payout.value > price)) e.payout = 'Больше нуля и не больше цены';
    if (share.def < 0 || share.def > 100 || Object.values(share.perBank).some((v) => v < 0 || v > 100)) e.share = 'Доля банка — от 0 до 100%';
    setErr(e);
    if (Object.keys(e).length) { toast('error', 'Проверьте поля'); return; }

    const svc = { ...f, id: sid, name: f.name.trim(), type: f.type.trim(), description: f.description.trim() };
    m.addService(svc);
    const log = (action: string, details?: string) => m.log('gluon', 'admin', { section: 'services', action, target: svc.name, details });
    const splitText = `сервису ${payout.kind === 'fixed' ? sum(payout.value) : `${payout.value}%`}, банкам ${share.def}% комиссии Gluon`;
    if (isNew) {
      b.setPrice(sid, { price, active, payout, bankShare: share });
      log('Добавил сервис', `${sum(price)} / мес · ${splitText}`);
      toast('success', `${svc.name} добавлен. Кабинет выдаётся в «Партнёры»`);
    } else {
      const old = p0?.price ?? 0;
      b.setPrice(sid, {
        payout, bankShare: share, active,
        ...(priceChanged ? { price, legacy: mode === 'new' ? (p0?.legacy ?? old) : undefined, changed: { at: today(), mode, from: old } } : {}),
      });
      if (priceChanged) log('Изменил цену сервиса', `${sum(old)} → ${sum(price)} · ${mode === 'all' ? 'для всех со следующей оплаты' : 'только для новых клиентов'}`);
      const p = p0 ?? { payout: undefined, bankShare: undefined };
      if (JSON.stringify(p.payout) !== JSON.stringify(payout) || JSON.stringify(p.bankShare) !== JSON.stringify(share)) log('Изменил распределение платежа', splitText);
      else if (!priceChanged) log('Изменил сервис');
      toast('success', 'Сервис сохранён');
    }
    nav('/admin/services');
  };

  return (
    <div className="col gap-16">
      <div className="row between wrap gap-12">
        <div className="col gap-4">
          <Link to="/admin/services" className="btn-link t-sm row gap-4"><ArrowLeft size={14} /> Сервисы</Link>
          <h1 className="h4">{isNew ? 'Новый сервис' : f.name}</h1>
        </div>
        <div className="row gap-8">
          <button className="btn btn-secondary" onClick={() => nav('/admin/services')}>Отмена</button>
          <button className="btn btn-primary" onClick={save}>{isNew ? 'Создать сервис' : 'Сохранить'}</button>
        </div>
      </div>

      <div className="se-grid">
        <div className="col gap-16">
          <section className="card db-card col gap-16">
            <h3 className="medium">Карточка в магазине</h3>
            <div className="row gap-16 wrap" style={{ alignItems: 'flex-start' }}>
              <LogoUpload value={f.logo} onChange={(logo) => setF({ ...f, logo })} />
              <div className="col gap-12 grow" style={{ minWidth: 240 }}>
                <Field label="Название" error={err.name}><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Например: Moy Sklad" error={!!err.name} disabled={!isNew} /></Field>
                <Field label="Категория" error={err.type}><Input value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} placeholder="Например: Складской учёт" error={!!err.type} /></Field>
              </div>
            </div>
            <Field label="Описание для магазина" error={err.description}>
              <textarea className="cb-note" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={140} placeholder="Что даёт сервис бизнесу" />
            </Field>
            <div className="row between"><span className="t-sm">Показывать в магазине</span><Switch label="Показывать в магазине" on={active} onChange={setActive} /></div>
          </section>

          <section className="card db-card col gap-16">
            <h3 className="medium">Цена для пользователей</h3>
            <Field label="Подписка в месяц" error={err.price}>
              <Input value={money(price)} onChange={(e) => setPrice(digits(e.target.value))} suffixBox="сум" inputMode="numeric" placeholder="0" error={!!err.price} />
            </Field>
            {priceChanged && (
              <div className="pf-apply">
                <b className="t-sm">Как применить новую цену</b>
                <label className="checkbox t-sm"><input type="radio" checked={mode === 'all'} onChange={() => setMode('all')} /> Для всех клиентов — со следующей оплаты</label>
                <label className="checkbox t-sm"><input type="radio" checked={mode === 'new'} onChange={() => setMode('new')} /> Только для новых клиентов</label>
              </div>
            )}
          </section>

          <section className="card db-card col gap-16">
            <div className="col gap-4"><h3 className="medium">Выплата сервису</h3><span className="t-sm muted">Сколько из каждого платежа уходит самому сервису</span></div>
            <div className="tabs-seg" style={{ alignSelf: 'flex-start' }}>
              <button className={clsx(payout.kind === 'percent' && 'active')} onClick={() => setPayout({ kind: 'percent', value: payout.kind === 'percent' ? payout.value : 70 })}>Процент от цены</button>
              <button className={clsx(payout.kind === 'fixed' && 'active')} onClick={() => setPayout({ kind: 'fixed', value: payout.kind === 'fixed' ? payout.value : Math.round(price * 0.7) })}>Фиксированная сумма</button>
            </div>
            <Field label={payout.kind === 'percent' ? 'Процент сервису' : 'Сумма сервису в месяц'} error={err.payout}>
              <Input value={payout.kind === 'percent' ? String(payout.value || '') : money(payout.value)} inputMode="numeric"
                onChange={(e) => setPayout({ ...payout, value: digits(e.target.value) })} suffixBox={payout.kind === 'percent' ? '%' : 'сум'} error={!!err.payout} />
            </Field>
          </section>

          <section className="card db-card col gap-16">
            <div className="col gap-4">
              <h3 className="medium">Доля банков</h3>
              <span className="t-sm muted">Часть комиссии Gluon, которая уходит банку за клиентов, пришедших через него. 0% — не делимся.</span>
            </div>
            <Field label="По умолчанию для всех банков" error={err.share}>
              <Input value={String(share.def)} inputMode="numeric" onChange={(e) => setShare({ ...share, def: Math.min(100, digits(e.target.value)) })} suffixBox="%" error={!!err.share} />
            </Field>
            <div className="col gap-8">
              <span className="t-sm medium">Отдельно по банкам</span>
              {banks.map((bk) => {
                const own = bk.id in share.perBank;
                return (
                  <div key={bk.id} className="se-bank">
                    <BankLogo id={bk.id} name={bk.name} height={18} />
                    <div className="row gap-8" style={{ marginLeft: 'auto' }}>
                      {own
                        ? <>
                            <Input className="se-pct" value={String(share.perBank[bk.id])} inputMode="numeric" suffixBox="%" onChange={(e) => setShare({ ...share, perBank: { ...share.perBank, [bk.id]: Math.min(100, digits(e.target.value)) } })} />
                            <button className="btn btn-ghost btn-sm" onClick={() => { const pb = { ...share.perBank }; delete pb[bk.id]; setShare({ ...share, perBank: pb }); }}>По умолчанию</button>
                          </>
                        : <>
                            <span className="t-sm muted">{share.def}% по умолчанию</span>
                            <button className="btn btn-secondary btn-sm" onClick={() => setShare({ ...share, perBank: { ...share.perBank, [bk.id]: share.def } })}>Своя доля</button>
                          </>}
                    </div>
                  </div>
                );
              })}
              {!banks.length && <span className="t-sm muted">Банков-партнёров пока нет</span>}
            </div>
          </section>
        </div>

        <aside className="card db-card col gap-16 se-split">
          <div className="col gap-4"><h3 className="medium">Распределение одного платежа</h3><span className="t-sm muted">Пример на месячную подписку</span></div>
          <Select value={example} onChange={setExample} options={[{ value: 'gluon', label: 'Прямой клиент Gluon' }, ...banks.map((bk) => ({ value: bk.id, label: `Клиент банка ${bk.name}` }))]} />
          <div className="row between"><span className="t-sm muted">Клиент платит</span><b>{sum(price)}</b></div>
          <div className="ac-stack">{price > 0 && parts.map((pt) => <span key={pt.key} style={{ width: `${(pt.value / price) * 100}%`, background: pt.color }} title={`${pt.label}: ${sum(pt.value)}`} />)}</div>
          <div className="col gap-10">
            {parts.filter((pt) => pt.key !== 'bank' || example !== 'gluon').map((pt) => (
              <div key={pt.key} className="row between t-sm"><span className="row gap-8"><span className="dot" style={{ background: pt.color }} />{pt.label}</span><b>{sum(pt.value)}</b></div>
            ))}
          </div>
          <p className="t-xs muted">Комиссия Gluon = цена − выплата сервису − комиссия Plum. Доля банка берётся из комиссии Gluon.</p>
        </aside>
      </div>
    </div>
  );
}
