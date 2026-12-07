import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft, CalendarClock, Pencil } from 'lucide-react';
import { Badge, BrandMark, Select } from '../../components/ui';
import { RichTextView, YouTubeEmbed } from '../../components/RichText';
import { ACCOUNTS_LABEL, OPEN_IN_LABEL, SIGN_IN_LABEL, accountsOf, openInOf, signInOf, useMerchant, type Lang } from '../../lib/merchant';
import { SyncHistory, SyncSummary } from './merchant/SyncStatus';
import { monthsLabel, splitPayment, sum, tariffsOf, useBilling } from '../../lib/billing';
import { useApp } from '../../lib/store';
import { LANGS, useServiceInfo } from './AdminServiceEdit';
import './merchant/merchant.css';

/** Gluon admin: one service on a full page — description and video (RU / UZ), price and how a payment is split. */
export default function AdminServiceView() {
  const { id } = useParams();
  const nav = useNavigate();
  const m = useMerchant();
  const b = useBilling();
  const s = useServiceInfo(id);
  const [lang, setLang] = useState<Lang>('ru');
  const banks = m.partners.filter((p) => p.aggregator);
  const [example, setExample] = useState('gluon');
  const [exT, setExT] = useState(0);
  const { toast } = useApp();

  if (!s) return <div className="card empty-state">Сервис не найден. <Link to="/admin/services" className="btn-link">К списку сервисов</Link></div>;

  const p = b.prices[s.id] ?? { price: 0, active: false };
  const opts = tariffsOf(p);
  const ex = opts[exT] ?? opts[0];
  const split = splitPayment(ex.price, p, example === 'gluon' ? undefined : example, ex.months);
  const clients = m.clients.filter((c) => c.services[s.id]).length;
  const cabinet = m.partners.find((x) => x.id === s.id);
  const payoutText = p.payout ? (p.payout.kind === 'fixed' ? `${sum(p.payout.value)} в месяц` : `${p.payout.value}% от цены`) : '70% от цены';
  const parts = [
    { key: 'service', label: `Сервису (${s.name})`, value: split.service, color: 'var(--primary)' },
    { key: 'bank', label: `Банку, ${split.bankPct}% от комиссии Gluon`, value: split.toBank, color: '#f79009' },
    { key: 'gluon', label: 'Gluon', value: split.gluon, color: '#079455' },
  ].filter((x) => x.key !== 'bank' || example !== 'gluon');

  return (
    <div className="col gap-16">
      <div className="row between wrap gap-12">
        <div className="col gap-8">
          <Link to="/admin/services" className="btn-link t-sm row gap-4"><ArrowLeft size={14} /> Сервисы</Link>
          <div className="sv-head">
            {s.logo ? <span className="sv-logo"><img src={s.logo} alt="" /></span> : <BrandMark name={s.name} color={s.color} text={s.name.slice(0, 1)} size={64} />}
            <div className="col gap-4">
              <h1 className="h4">{s.name}</h1>
              <span className="row gap-8 wrap">
                <span className="t-sm muted">{s.type}</span>
                {p.active ? <Badge kind="success">В магазине</Badge> : <Badge kind="neutral">Скрыт из магазина</Badge>}
                {(m.recommended.gluon ?? []).includes(s.id) && <Badge kind="primary">Рекомендуемый</Badge>}
              </span>
            </div>
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => nav(`/admin/services/${s.id}/edit`)}><Pencil size={16} /> Изменить</button>
      </div>

      <div className="se-grid">
        <div className="col gap-16">
          <section className="card db-card col gap-16">
            <div className="row between wrap gap-12">
              <h3 className="medium">Описание</h3>
              <div className="tabs-seg">
                {LANGS.map((l) => <button key={l.id} className={clsx(lang === l.id && 'active')} onClick={() => setLang(l.id)}>{l.label}</button>)}
              </div>
            </div>
            <p className="t-sm muted">{s.description}</p>
            <RichTextView html={s.about?.[lang]} empty={lang === 'ru' ? 'Описание на русском не добавлено' : 'Описание на узбекском не добавлено'} />
          </section>
          <section className="card db-card col gap-12">
            <h3 className="medium">Видео · {lang === 'ru' ? 'RU' : 'UZ'}</h3>
            <YouTubeEmbed url={s.video?.[lang]} title={`${s.name} — видео`} />
          </section>
          <section className="card" style={{ overflow: 'hidden' }}>
            <div className="col gap-12" style={{ padding: '18px 20px' }}>
              <h3 className="medium">Синхронизация данных</h3>
              <SyncSummary svc={s.id} />
            </div>
            <SyncHistory svc={s.id} />
          </section>
        </div>

        <aside className="col gap-16 se-split">
          <section className="card db-card col gap-12">
            <h3 className="medium">Стоимость</h3>
            <div className="sv-tariffs">
              {opts.map((t) => (
                <div key={t.id}><span className="col"><b className="t-sm">{t.name}</b><span className="t-xs muted">{monthsLabel(t.months)}{t.months > 1 ? ` · ${sum(Math.round(t.price / t.months))} / мес` : ''}</span></span><b>{sum(t.price)}</b></div>
              ))}
            </div>
            {p.legacy && <span className="t-xs muted">Текущим клиентам — прежняя цена: {p.legacy.map((t) => `${t.name} ${sum(t.price)}`).join(', ')}</span>}
            {p.changed && <span className="t-xs muted">Цена изменена {p.changed.at}{p.changed.start ? `, действует с ${p.changed.start}` : ''}: было {sum(p.changed.from)} / мес</span>}
            {p.pending && (
              <div className="sv-pending">
                <span className="row gap-8"><CalendarClock size={16} /><b className="t-sm">Новая цена с {p.pending.start}</b></span>
                <span className="t-xs muted">{p.pending.tariffs.map((t) => `${t.name} ${sum(t.price)}`).join(' · ')} — {p.pending.mode === 'all' ? 'для всех клиентов' : 'только для новых клиентов'}</span>
                <button className="btn-link t-xs" style={{ alignSelf: 'flex-start' }} onClick={() => {
                  b.setPrice(s.id, { pending: undefined });
                  m.log('gluon', 'admin', { section: 'services', action: 'Отменил запланированную цену', target: s.name, details: `с ${p.pending!.start}` });
                  toast('success', 'Запланированное изменение отменено');
                }}>Отменить изменение</button>
              </div>
            )}
            <div className="sv-facts">
              <div><span className="muted">Выплата сервису</span><b>{payoutText}</b></div>
              <div><span className="muted">Доля банков</span><b>{p.bankShare?.def ?? 0}% комиссии Gluon{Object.keys(p.bankShare?.perBank ?? {}).length ? ` · своя у ${Object.keys(p.bankShare!.perBank).length}` : ''}</b></div>
              <div><span className="muted">Клиентов</span><b>{clients}</b></div>
              <div><span className="muted">Вход через Gluon</span><b>{SIGN_IN_LABEL[signInOf(s)]}</b></div>
              <div><span className="muted">Где открывается</span><b>{OPEN_IN_LABEL[openInOf(s)]}</b></div>
              <div><span className="muted">Если аккаунт уже есть</span><b>{ACCOUNTS_LABEL[accountsOf(s)]}</b></div>
              <div><span className="muted">Кабинет сервиса</span>{cabinet ? <Badge kind="success">Выдан · {cabinet.login}</Badge> : <Link to="/admin/partners" className="btn-link t-sm">Выдать в «Партнёры»</Link>}</div>
            </div>
          </section>
          <section className="card db-card col gap-12">
            <h3 className="medium">Распределение одного платежа</h3>
            {opts.length > 1 && <Select value={String(exT)} onChange={(v) => setExT(Number(v))} options={opts.map((t, i) => ({ value: String(i), label: `${t.name} · ${sum(t.price)}` }))} />}
            <Select value={example} onChange={setExample} options={[{ value: 'gluon', label: 'Прямой клиент Gluon' }, ...banks.map((bk) => ({ value: bk.id, label: `Клиент банка ${bk.name}` }))]} />
            <div className="ac-stack">{ex.price > 0 && parts.map((pt) => <span key={pt.key} style={{ width: `${(pt.value / ex.price) * 100}%`, background: pt.color }} title={`${pt.label}: ${sum(pt.value)}`} />)}</div>
            <div className="col gap-10">
              {parts.map((pt) => <div key={pt.key} className="row between t-sm"><span className="row gap-8"><span className="dot" style={{ background: pt.color }} />{pt.label}</span><b>{sum(pt.value)}</b></div>)}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
