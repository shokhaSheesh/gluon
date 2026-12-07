import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft, Check, Plus, X } from 'lucide-react';
import { BankLogo, Field, Input, Select } from '../../components/ui';
import { ACCOUNTS_HINT, ACCOUNTS_LABEL, OPEN_IN_HINT, OPEN_IN_LABEL, accountsOf, SERVICE_IDS, SIGN_IN_HINT, SIGN_IN_LABEL, openInOf, signInOf, slug, useMerchant, type CatalogService, type Lang, type Accounts, type OpenIn, type SignIn } from '../../lib/merchant';
import { RichTextEditor, YouTubeEmbed, plainText, youtubeId } from '../../components/RichText';
import { DateField } from '../../components/calendar';
import { monthlyOf, monthsLabel, tariffsOf, splitPayment, type ServiceTariff, sum, useBilling, type BankShare, type Payout } from '../../lib/billing';
import { useApp } from '../../lib/store';
import { EMPTY, useServiceInfo } from '../../lib/serviceInfo';
export { useServiceInfo };
import { LogoUpload } from './AdminForms';
import { Switch } from './AdminServices';
import './merchant/merchant.css';

const COLORS = ['#1677FF', '#22A35B', '#6D5DF6', '#F26B1D', '#7A3FF2', '#0891B2', '#DC2626', '#CA8A04'];
const digits = (v: string) => Number(v.replace(/\D/g, '') || 0);
const money = (n: number) => (n ? n.toLocaleString('ru-RU') : '');
const today = () => new Date().toLocaleDateString('ru-RU');
export const LANGS: { id: Lang; label: string }[] = [{ id: 'ru', label: 'Русский' }, { id: 'uz', label: 'O‘zbekcha' }];
const STEPS = ['Карточка', 'Описание и видео', 'Цена и распределение'];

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
  const initial = useServiceInfo(isNew ? undefined : id);
  const p0 = isNew ? undefined : b.prices[id!];
  const banks = m.partners.filter((p) => p.aggregator);

  const [f, setF] = useState<CatalogService>(initial ?? { id: '', name: '', type: '', description: '', color: COLORS[SERVICE_IDS.length % COLORS.length], about: EMPTY, video: EMPTY });
  const [step, setStep] = useState(0);
  const [lang, setLang] = useState<Lang>('ru');
  // a scheduled change is edited in place of the current options
  const [tariffs, setTariffs] = useState<ServiceTariff[]>(p0?.pending?.tariffs ?? (p0 ? tariffsOf(p0) : [{ id: 'm1', name: 'Месяц', months: 1, price: 0 }]));
  const [mode, setMode] = useState<'all' | 'new'>(p0?.pending?.mode ?? 'all');
  const [start, setStart] = useState<string>(p0?.pending?.start ?? today());
  const [exT, setExT] = useState(0);
  const [payout, setPayout] = useState<Payout>(p0?.payout ?? { kind: 'percent', value: 70 });
  const [share, setShare] = useState<BankShare>(p0?.bankShare ?? { def: 50, perBank: {} });
  const [active, setActive] = useState(p0?.active ?? true);
  const [example, setExample] = useState('gluon');
  const [err, setErr] = useState<Record<string, string>>({});

  const about = f.about ?? EMPTY;
  const video = f.video ?? EMPTY;
  const back = isNew ? '/admin/services' : `/admin/services/${id}`;
  if (!isNew && !initial) return <div className="card empty-state">Сервис не найден. <Link to="/admin/services" className="btn-link">К списку сервисов</Link></div>;

  const sorted = [...tariffs].sort((a, c) => a.months - c.months);
  const price = monthlyOf(sorted);
  const norm = (t: ServiceTariff[]) => JSON.stringify([...t].sort((a, c) => a.months - c.months).map((x) => [x.name.trim(), x.months, x.price]));
  const priceChanged = !isNew && norm(tariffs) !== norm(p0?.pending?.tariffs ?? tariffsOf(p0));
  const ex = tariffs[exT] ?? tariffs[0];
  const split = splitPayment(ex?.price ?? 0, { payout, bankShare: share }, example === 'gluon' ? undefined : example, ex?.months ?? 1);
  const setT = (i: number, patch: Partial<ServiceTariff>) => setTariffs(tariffs.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const dueNow = (d: string) => { const [dd, mm, yy] = d.split('.').map(Number); return new Date(yy, mm - 1, dd) <= new Date(); };
  const tariffText = (t: ServiceTariff[]) => [...t].sort((a, c) => a.months - c.months).map((x) => `${x.name} ${sum(x.price)}`).join(', ');
  const parts = [
    { key: 'service', label: `Сервису (${f.name || 'сервис'})`, value: split.service, color: 'var(--primary)' },
    { key: 'bank', label: `Банку${example !== 'gluon' ? `, ${split.bankPct}% от комиссии Gluon` : ''}`, value: split.toBank, color: '#f79009' },
    { key: 'gluon', label: 'Gluon', value: split.gluon, color: '#079455' },
  ];

  /** Errors of one step (step 0..2). */
  const check = (st: number) => {
    const e: Record<string, string> = {};
    const sid = isNew ? slug(f.name) : f.id;
    if (st === 0) {
      if (f.name.trim().length < 2) e.name = 'Введите название';
      else if (isNew && SERVICE_IDS.includes(sid)) e.name = 'Такой сервис уже есть';
      if (!f.type.trim()) e.type = 'Укажите категорию';
      if (f.description.trim().length < 10) e.description = 'Опишите сервис в одном-двух предложениях';
    }
    if (st === 1) LANGS.forEach(({ id: l }) => {
      if (plainText(about[l]).length < 20) e[`about_${l}`] = 'Добавьте описание — минимум 20 символов';
      else if (plainText(about[l]).length > 3000) e[`about_${l}`] = 'Не больше 3000 символов';
      if (video[l].trim() && !youtubeId(video[l])) e[`video_${l}`] = 'Нужна ссылка на YouTube: youtube.com/watch?v=… или youtu.be/…';
    });
    if (st === 2) {
      if (!tariffs.length) e.price = 'Добавьте хотя бы один вариант оплаты';
      tariffs.forEach((t, i) => {
        if (t.name.trim().length < 2) e[`t${i}`] = 'Введите название';
        else if (t.months < 1 || t.months > 60) e[`t${i}`] = 'Срок — от 1 до 60 месяцев';
        else if (t.price <= 0) e[`t${i}`] = 'Укажите цену';
        else if (tariffs.findIndex((x) => x.months === t.months) !== i) e[`t${i}`] = 'Такой срок уже есть';
      });
      if (priceChanged && !start) e.start = 'Выберите дату';
      if (payout.kind === 'percent' && (payout.value <= 0 || payout.value > 100)) e.payout = 'От 1 до 100%';
      if (payout.kind === 'fixed' && (payout.value <= 0 || payout.value > price)) e.payout = 'Больше нуля и не больше месячной цены';
      if (share.def < 0 || share.def > 100 || Object.values(share.perBank).some((v) => v < 0 || v > 100)) e.share = 'Доля банка — от 0 до 100%';
    }
    return e;
  };
  /** Go to step `to`; moving forward checks the steps in between. */
  const go = (to: number) => {
    for (let st = step; st < to; st++) {
      const e = check(st);
      if (Object.keys(e).length) {
        setErr(e); setStep(st);
        if (st === 1) setLang(Object.keys(e).some((k) => k.endsWith('_ru')) ? 'ru' : 'uz');
        toast('error', 'Проверьте поля'); return;
      }
    }
    setErr({}); setStep(to); window.scrollTo({ top: 0 });
  };

  const save = () => {
    let e: Record<string, string> = {};
    let bad = -1;
    for (let st = 0; st < STEPS.length && bad < 0; st++) { e = check(st); if (Object.keys(e).length) bad = st; }
    const sid = isNew ? slug(f.name) : f.id;
    if (bad >= 0) { setStep(bad); if (bad === 1) setLang(Object.keys(e).some((k) => k.endsWith('_ru')) ? 'ru' : 'uz'); }
    setErr(e);
    if (Object.keys(e).length) { toast('error', 'Проверьте поля'); return; }

    const svc: CatalogService = { ...f, id: sid, name: f.name.trim(), type: f.type.trim(), description: f.description.trim(), about, video: { ru: video.ru.trim(), uz: video.uz.trim() } };
    m.addService(svc);
    const log = (action: string, details?: string) => m.log('gluon', 'admin', { section: 'services', action, target: svc.name, details });
    const splitText = `сервису ${payout.kind === 'fixed' ? sum(payout.value) : `${payout.value}%`}, банкам ${share.def}% комиссии Gluon`;
    if (isNew) {
      b.setPrice(sid, { price, tariffs: sorted, active, payout, bankShare: share });
      log('Добавил сервис', `${tariffText(sorted)} · ${splitText}`);
      toast('success', `${svc.name} добавлен. Кабинет выдаётся в «Партнёры»`);
    } else {
      const old = p0?.price ?? 0;
      const now = dueNow(start);
      b.setPrice(sid, {
        payout, bankShare: share, active,
        ...(priceChanged
          ? now
            ? { price, tariffs: sorted, legacy: mode === 'new' ? (p0?.legacy ?? tariffsOf(p0)) : undefined, changed: { at: today(), start, mode, from: old }, pending: undefined }
            : { pending: { tariffs: sorted, start, mode, at: today() } }
          : {}),
      });
      if (priceChanged) log(now ? 'Изменил цену сервиса' : 'Запланировал новую цену', `${tariffText(sorted)} · с ${start} · ${mode === 'all' ? 'для всех со следующей оплаты' : 'только для новых клиентов'}`);
      const p = p0 ?? { payout: undefined, bankShare: undefined };
      if (JSON.stringify(p.payout) !== JSON.stringify(payout) || JSON.stringify(p.bankShare) !== JSON.stringify(share)) log('Изменил распределение платежа', splitText);
      const aboutChanged = JSON.stringify(initial?.about) !== JSON.stringify(about) || JSON.stringify(initial?.video) !== JSON.stringify(svc.video);
      const signInChanged = signInOf(initial) !== signInOf(svc);
      if (aboutChanged) log('Изменил описание и видео');
      const openInChanged = openInOf(initial) !== openInOf(svc);
      if (signInChanged) log('Изменил способ входа', SIGN_IN_LABEL[signInOf(svc)]);
      if (openInChanged) log('Изменил, где открывается сервис', OPEN_IN_LABEL[openInOf(svc)]);
      const accountsChanged = accountsOf(initial) !== accountsOf(svc);
      if (accountsChanged) log('Изменил вход для существующих аккаунтов', ACCOUNTS_LABEL[accountsOf(svc)]);
      if (!aboutChanged && !signInChanged && !openInChanged && !accountsChanged && !priceChanged) log('Изменил сервис');
      toast('success', priceChanged && !now ? `Сервис сохранён. Новая цена начнёт действовать ${start}` : 'Сервис сохранён');
    }
    nav(`/admin/services/${sid}`);
  };

  const stepErr = (st: number) => Object.keys(err).some((k) => (st === 0 ? ['name', 'type', 'description'].includes(k) : st === 1 ? /^(about|video)_/.test(k) : (['price', 'payout', 'share', 'start'].includes(k) || /^t\d+$/.test(k))));
  const last = step === STEPS.length - 1;

  return (
    <div className="col gap-16">
      <div className="row between wrap gap-12">
        <div className="col gap-4">
          <Link to={back} className="btn-link t-sm row gap-4"><ArrowLeft size={14} /> {isNew ? 'Сервисы' : f.name}</Link>
          <h1 className="h4">{isNew ? 'Новый сервис' : `Изменить ${f.name}`}</h1>
        </div>
        <div className="row gap-8">
          <button className="btn btn-secondary" onClick={() => nav(back)}>Отмена</button>
          {!isNew && <button className="btn btn-primary" onClick={save}>Сохранить</button>}
        </div>
      </div>

      <ol className="wz-steps">
        {STEPS.map((t, i) => (
          <li key={t}>
            <button type="button" className={clsx('wz-step', i === step && 'on', i < step && 'done', stepErr(i) && 'bad')} onClick={() => (i <= step || !isNew ? (setStep(i), setErr({})) : go(i))}>
              <span className="wz-num">{i < step && isNew ? <Check size={14} /> : i + 1}</span>
              <span className="col"><span className="t-xs muted">Шаг {i + 1}</span><b className="t-sm">{t}</b></span>
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="wz-body">
          <section className="card db-card col gap-16">
            <h3 className="medium">Карточка в магазине</h3>
            <div className="row gap-16 wrap" style={{ alignItems: 'flex-start' }}>
              <LogoUpload value={f.logo} onChange={(logo) => setF({ ...f, logo })} />
              <div className="col gap-12 grow" style={{ minWidth: 240 }}>
                <Field label="Название" error={err.name}><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Например: Moy Sklad" error={!!err.name} disabled={!isNew} /></Field>
                <Field label="Категория" error={err.type}><Input value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} placeholder="Например: Складской учёт" error={!!err.type} /></Field>
              </div>
            </div>
            <Field label="Короткое описание на карточке" error={err.description} hint={`${f.description.length} / 140`}>
              <textarea className="cb-note" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={140} placeholder="Что даёт сервис бизнесу" />
            </Field>
            <div className="row between"><span className="t-sm">Показывать в магазине</span><Switch label="Показывать в магазине" on={active} onChange={setActive} /></div>
          </section>
          <section className="card db-card col gap-12">
            <div className="col gap-4"><h3 className="medium">Вход через Gluon</h3><span className="t-sm muted">Как пользователь Gluon попадает в кабинет сервиса. Сервис проверяет пользователя через API Gluon. Все параметры — по договорённости с сервисом.</span></div>
            <Field label="Способ входа" hint={SIGN_IN_HINT[signInOf(f)]}>
              <Select value={signInOf(f)} onChange={(v) => setF({ ...f, signIn: v as SignIn })} options={(Object.keys(SIGN_IN_LABEL) as SignIn[]).map((k) => ({ value: k, label: SIGN_IN_LABEL[k] }))} />
            </Field>
            <Field label="Где открывается" hint={OPEN_IN_HINT[openInOf(f)]}>
              <Select value={openInOf(f)} onChange={(v) => setF({ ...f, openIn: v as OpenIn })} options={(Object.keys(OPEN_IN_LABEL) as OpenIn[]).map((k) => ({ value: k, label: OPEN_IN_LABEL[k] }))} />
            </Field>
            <Field label="Если аккаунт в сервисе уже есть" hint={ACCOUNTS_HINT[accountsOf(f)]}>
              <Select value={accountsOf(f)} onChange={(v) => setF({ ...f, accounts: v as Accounts })} options={(Object.keys(ACCOUNTS_LABEL) as Accounts[]).map((k) => ({ value: k, label: ACCOUNTS_LABEL[k] }))} />
            </Field>
          </section>

        </div>
      )}

      {step === 1 && (
        <div className="wz-body">
          <section className="card db-card col gap-16">
            <div className="row between wrap gap-12">
              <div className="col gap-4"><h3 className="medium">Описание и видео</h3><span className="t-sm muted">Показываются пользователю на странице сервиса. Заполните на обоих языках.</span></div>
              <div className="tabs-seg">
                {LANGS.map((l) => (
                  <button key={l.id} className={clsx(lang === l.id && 'active')} onClick={() => setLang(l.id)}>
                    {l.label}{(err[`about_${l.id}`] || err[`video_${l.id}`]) && <span className="wz-dot" />}
                  </button>
                ))}
              </div>
            </div>
            <Field label={`Описание · ${lang === 'ru' ? 'RU' : 'UZ'}`} error={err[`about_${lang}`]}>
              <RichTextEditor key={lang} value={about[lang]} error={!!err[`about_${lang}`]} placeholder={lang === 'ru' ? 'Что умеет сервис, кому подходит, что попадёт в Gluon после подключения' : 'Servis nima qila oladi, kimga mos, ulangandan keyin Gluonga nima tushadi'}
                onChange={(html) => setF((x) => ({ ...x, about: { ...(x.about ?? EMPTY), [lang]: html } }))} />
            </Field>
            <Field label={`Видео на YouTube · ${lang === 'ru' ? 'RU' : 'UZ'}`} error={err[`video_${lang}`]} hint="Необязательно. Ссылка вида youtube.com/watch?v=… или youtu.be/…">
              <Input value={video[lang]} onChange={(e) => setF((x) => ({ ...x, video: { ...(x.video ?? EMPTY), [lang]: e.target.value } }))} placeholder="https://youtu.be/…" error={!!err[`video_${lang}`]} />
            </Field>
            {youtubeId(video[lang]) && <YouTubeEmbed url={video[lang]} title={`${f.name} — видео`} />}
          </section>
        </div>
      )}

      {step === 2 && (
        <div className="se-grid">
          <div className="col gap-16">
          <section className="card db-card col gap-16">
            <div className="col gap-4"><h3 className="medium">Варианты оплаты</h3><span className="t-sm muted">Пользователь выбирает один из вариантов при подключении и продлении</span></div>
            <div className="col gap-8">
              <div className="se-trow se-thead t-xs muted"><span>Название</span><span>Срок, мес.</span><span>Цена</span><span>В месяц</span><span /></div>
              {tariffs.map((t, i) => (
                <div key={t.id} className="col gap-4">
                  <div className="se-trow">
                    <Input value={t.name} onChange={(e) => setT(i, { name: e.target.value })} placeholder="Например: Квартал" error={!!err[`t${i}`]} />
                    <Input value={t.months ? String(t.months) : ''} inputMode="numeric" onChange={(e) => setT(i, { months: Math.min(60, digits(e.target.value)) })} placeholder="1" error={!!err[`t${i}`]} />
                    <Input value={money(t.price)} inputMode="numeric" onChange={(e) => setT(i, { price: digits(e.target.value) })} suffixBox="сум" placeholder="0" error={!!err[`t${i}`]} />
                    <span className="t-sm muted">{t.months && t.price ? sum(Math.round(t.price / t.months)) : '—'}</span>
                    <button type="button" className="icon-btn sm" disabled={tariffs.length < 2} onClick={() => { setTariffs(tariffs.filter((_, j) => j !== i)); setExT(0); }} aria-label="Удалить вариант" title="Удалить вариант"><X size={14} /></button>
                  </div>
                  {err[`t${i}`] && <span className="t-xs" style={{ color: 'var(--error)' }}>{err[`t${i}`]}</span>}
                </div>
              ))}
              {err.price && <span className="t-xs" style={{ color: 'var(--error)' }}>{err.price}</span>}
              <div className="row gap-8 wrap">
                <button type="button" className="btn-link t-sm row gap-4" onClick={() => setTariffs([...tariffs, { id: `t${Date.now().toString(36)}`, name: '', months: 0, price: 0 }])}><Plus size={14} /> Добавить вариант</button>
                {[['Квартал', 3], ['Полгода', 6], ['Год', 12]].filter(([, n]) => !tariffs.some((t) => t.months === n)).map(([name, n]) => (
                  <button key={n} type="button" className="btn btn-secondary btn-sm" onClick={() => setTariffs([...tariffs, { id: `m${n}`, name: name as string, months: n as number, price: price * (n as number) }])}>+ {name}</button>
                ))}
              </div>
            </div>
            {priceChanged && (
              <div className="pf-apply">
                <b className="t-sm">Как применить новую цену</b>
                <label className="checkbox t-sm"><input type="radio" checked={mode === 'all'} onChange={() => setMode('all')} /> Для всех клиентов — со следующей оплаты</label>
                <label className="checkbox t-sm"><input type="radio" checked={mode === 'new'} onChange={() => setMode('new')} /> Только для новых клиентов</label>
                <Field label="Действует с" error={err.start} hint={start && !dueNow(start) ? `До ${start} пользователи платят по текущей цене` : 'Сегодня — изменение применится сразу после сохранения'}>
                  <div style={{ maxWidth: 260 }}><DateField value={start} onChange={(v) => setStart(v ?? '')} min={new Date()} placeholder="Выберите дату" /></div>
                </Field>
              </div>
            )}
          </section>

          <section className="card db-card col gap-16">
            <div className="col gap-4"><h3 className="medium">Выплата сервису</h3><span className="t-sm muted">Сколько из каждого платежа уходит самому сервису</span></div>
            <div className="tabs-seg" style={{ alignSelf: 'flex-start' }}>
              <button className={clsx(payout.kind === 'percent' && 'active')} onClick={() => setPayout({ kind: 'percent', value: payout.kind === 'percent' ? payout.value : 70 })}>Процент от цены</button>
              <button className={clsx(payout.kind === 'fixed' && 'active')} onClick={() => setPayout({ kind: 'fixed', value: payout.kind === 'fixed' ? payout.value : Math.round(price * 0.7) })}>Фиксированная сумма</button>
            </div>
            <Field label={payout.kind === 'percent' ? 'Процент сервису' : 'Сумма сервису за каждый месяц'} error={err.payout}>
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
          <div className="col gap-4"><h3 className="medium">Распределение одного платежа</h3><span className="t-sm muted">Пример на выбранный вариант оплаты</span></div>
          {tariffs.length > 1 && <Select value={String(exT)} onChange={(v) => setExT(Number(v))} options={tariffs.map((t, i) => ({ value: String(i), label: `${t.name || 'Без названия'} · ${t.months ? monthsLabel(t.months) : '—'}` }))} />}
          <Select value={example} onChange={setExample} options={[{ value: 'gluon', label: 'Прямой клиент Gluon' }, ...banks.map((bk) => ({ value: bk.id, label: `Клиент банка ${bk.name}` }))]} />
          <div className="row between"><span className="t-sm muted">Клиент платит</span><b>{sum(ex?.price ?? 0)}</b></div>
          <div className="ac-stack">{(ex?.price ?? 0) > 0 && parts.map((pt) => <span key={pt.key} style={{ width: `${(pt.value / ex.price) * 100}%`, background: pt.color }} title={`${pt.label}: ${sum(pt.value)}`} />)}</div>
          <div className="col gap-10">
            {parts.filter((pt) => pt.key !== 'bank' || example !== 'gluon').map((pt) => (
              <div key={pt.key} className="row between t-sm"><span className="row gap-8"><span className="dot" style={{ background: pt.color }} />{pt.label}</span><b>{sum(pt.value)}</b></div>
            ))}
          </div>
          <p className="t-xs muted">Комиссия Gluon = цена − выплата сервису. Фиксированная выплата считается за каждый месяц варианта. Доля банка берётся из комиссии Gluon.</p>
        </aside>
      </div>
      )}

      <div className="wz-foot">
        {step > 0 ? <button className="btn btn-secondary" onClick={() => { setStep(step - 1); setErr({}); }}>Назад</button> : <span />}
        {last
          ? <button className="btn btn-primary" onClick={save}>{isNew ? 'Создать сервис' : 'Сохранить'}</button>
          : <button className="btn btn-primary" onClick={() => go(step + 1)}>Далее: {STEPS[step + 1]}</button>}
      </div>
    </div>
  );
}
