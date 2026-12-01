import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { AlertTriangle, ArrowLeft, Check } from 'lucide-react';
import { BrandMark, ConfirmModal } from '../../components/ui';
import { RichTextView, YouTubeEmbed } from '../../components/RichText';
import { SERVICES } from '../../data/mock';
import { useApp } from '../../lib/store';
import { useServiceInfo } from '../../lib/serviceInfo';
import { monthsLabel, sum, tariffsOf, useBilling } from '../../lib/billing';
import { useShell } from '../../layouts/UserLayout';
import { LinkServiceModal } from './LinkService';
import './store.css';

const STATUS = {
  connected: { label: 'Подключен', cls: 'badge-info' },
  review: { label: 'В рассмотрении', cls: 'badge-success' },
  link: { label: 'Требует подключения', cls: 'badge-warning' },
  available: { label: 'Не подключен', cls: 'badge-neutral' },
} as const;

/** Gluon store: one service — description and video in the user's language, payment options, connect. */
export default function StoreService() {
  const { id } = useParams();
  const nav = useNavigate();
  const { toast, lang } = useApp();
  const s = useServiceInfo(id);
  const svc = SERVICES.find((x) => x.id === id);
  const b = useBilling();
  const { openTopUp } = useShell();
  const [pick, setPick] = useState(0);
  const [linking, setLinking] = useState(false);
  const [off, setOff] = useState(false);

  if (!s || !svc) return <div className="section empty-state">Сервис не найден. <Link to="/app/store" className="btn-link">В магазин</Link></div>;

  const l = lang === 'uz' ? 'uz' : 'ru';
  const p = b.prices[s.id];
  const opts = tariffsOf(p);
  const base = opts[0] ? opts[0].price / opts[0].months : 0;
  const st = (b.linked[s.id] ?? 'available') as keyof typeof STATUS;
  const t = opts[pick] ?? opts[0];
  const enough = b.balance >= t.price;

  const connect = () => {
    if (b.payService(s.id, t.months, t.price, t.name) === 'insufficient') { toast('error', 'Недостаточно средств на балансе'); openTopUp(); return; }
    b.setLink(s.id, 'link');
    toast('success', `${s.name}: оплачено — ${t.name}, ${monthsLabel(t.months)}`);
    setLinking(true);
  };

  return (
    <div className="col gap-16">
      <Link to="/app/store" className="btn-link t-sm row gap-4" style={{ alignSelf: 'flex-start' }}><ArrowLeft size={14} /> Магазин Gluon</Link>

      <section className="section ss-head">
        {s.logo ? <span className="ss-logo"><img src={s.logo} alt="" /></span> : <BrandMark name={s.name} color={s.color} text={svc.mark} size={64} />}
        <div className="col gap-4 grow">
          <span className="row gap-8 wrap"><h1 className="h4">{s.name}</h1><span className={`badge ${STATUS[st].cls}`}>{STATUS[st].label}</span></span>
          <span className="t-sm muted">{s.type} · {s.description}</span>
        </div>
      </section>

      <div className="ss-grid">
        <div className="col gap-16">
          <section className="section col gap-12">
            <h2 className="h5">{l === 'uz' ? 'Video' : 'Видео'}</h2>
            <YouTubeEmbed url={s.video?.[l] || s.video?.ru} title={`${s.name} — видео`} />
          </section>
          <section className="section col gap-12">
            <h2 className="h5">{l === 'uz' ? 'Servis haqida' : 'О сервисе'}</h2>
            <RichTextView html={s.about?.[l] || s.about?.ru} />
          </section>
        </div>

        <aside className="section col gap-12 ss-buy">
          <h2 className="h5">Стоимость</h2>
          <div className="col gap-8" role="radiogroup" aria-label="Вариант оплаты">
            {opts.map((o, i) => {
              const save = base ? Math.round((1 - o.price / (base * o.months)) * 100) : 0;
              return (
                <button key={o.id} type="button" role="radio" aria-checked={pick === i} className={clsx('ss-opt', pick === i && 'on')} onClick={() => setPick(i)}>
                  <span className="ss-radio">{pick === i && <Check size={12} />}</span>
                  <span className="col grow" style={{ textAlign: 'left' }}>
                    <b className="t-sm">{o.name}</b>
                    <span className="t-xs muted">{monthsLabel(o.months)}{o.months > 1 ? ` · ${sum(Math.round(o.price / o.months))} / мес` : ''}</span>
                  </span>
                  <span className="col" style={{ alignItems: 'flex-end' }}>
                    <b>{sum(o.price)}</b>
                    {save > 0 && <span className="badge badge-success">−{save}%</span>}
                  </span>
                </button>
              );
            })}
          </div>
          {p?.pending && <p className="t-xs muted">С {p.pending.start} цена изменится. Оплаченный сейчас период — по текущей цене.</p>}

          {st === 'available' ? (
            <>
              {!enough && <div className="bl-alert" style={{ margin: 0 }}><AlertTriangle size={18} /><span className="grow t-sm">Не хватает {sum(t.price - b.balance)}</span><button className="btn btn-secondary btn-sm" onClick={openTopUp}>Пополнить</button></div>}
              <button className="btn btn-primary btn-block" disabled={!enough || p?.active === false} onClick={connect}>Оплатить {sum(t.price)} и подключить</button>
            </>
          ) : st === 'link' ? (
            <button className="btn btn-primary btn-block" onClick={() => setLinking(true)}>Завершить подключение</button>
          ) : st === 'review' ? (
            <button className="btn btn-secondary btn-block" disabled>Ожидает подтверждения</button>
          ) : (
            <div className="col gap-8">
              <button className="btn btn-primary btn-block" onClick={() => nav(`/app/service/${s.id}`)}>Открыть данные сервиса</button>
              <button className="btn btn-secondary btn-block" style={{ color: 'var(--error)' }} onClick={() => setOff(true)}>Отключить</button>
            </div>
          )}
        </aside>
      </div>

      <LinkServiceModal service={linking ? svc : null} onClose={() => setLinking(false)} onDone={() => nav(`/app/service/${s.id}`)} />
      <ConfirmModal open={off} onClose={() => setOff(false)} confirmText="Отключить" text={`Отключить ${s.name}? Данные останутся в Gluon Архиве.`}
        onConfirm={() => { b.setLink(s.id, null); toast('info', `${s.name} отключён`); setOff(false); }} />
    </div>
  );
}
