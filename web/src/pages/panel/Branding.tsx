import { useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, CheckCircle2, Copy, Globe, Loader2, ShieldCheck, Trash2, Home, ImageUp, LayoutGrid, RotateCcw, ArrowLeftRight, Archive, ShoppingBag } from 'lucide-react';
import { Badge, ConfirmModal, Field, Input } from '../../components/ui';
import { BRAND_PRESETS, brandFor, useBranding, type Brand } from '../../lib/branding';
import { useApp } from '../../lib/store';
import './branding.css';

/** Bank cabinet: white-label settings for the bank's clients (logo, name, main colour). */
export default function Branding() {
  const { session, toast } = useApp();
  const { brands, save, reset, logoOf } = useBranding();
  const bankId = session?.orgId ?? 'kapital';
  const current = brandFor(brands, bankId, session?.org);
  const [f, setF] = useState<Brand>(current);
  const file = useRef<HTMLInputElement>(null);
  const valid = /^#[0-9a-f]{6}$/i.test(f.primary);
  const changed = JSON.stringify({ ...f, domain: undefined }) !== JSON.stringify({ ...current, domain: undefined });
  const [host, setHost] = useState('');
  const [hostErr, setHostErr] = useState('');
  const [checking, setChecking] = useState(false);
  const [removeDomain, setRemoveDomain] = useState(false);
  const dom = current.domain;
  const now = () => new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  const setDomain = (domain: Brand['domain']) => { save({ ...current, domain }); setF((x) => ({ ...x, domain })); };
  const copy = (v: string) => { navigator.clipboard?.writeText(v); toast('success', 'Скопировано'); };
  const addDomain = () => {
    const h = host.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(h)) { setHostErr('Введите адрес вида business.kapitalbank.uz'); return; }
    if (h.endsWith('.gluon.uz')) { setHostErr('Это адрес Gluon — укажите домен вашего банка'); return; }
    setHostErr(''); setHost('');
    setDomain({ host: h, status: 'pending', added: now() });
    toast('info', 'Добавьте CNAME-запись у вашего DNS-провайдера и нажмите «Проверить»');
  };
  // demo: the first check finds the record; real check — DNS lookup of the CNAME, then an SSL certificate is issued
  const check = () => {
    if (!dom) return;
    setChecking(true);
    setTimeout(() => { setChecking(false); setDomain({ ...dom, status: 'active', checked: now() }); toast('success', `${dom.host} подключён, SSL-сертификат выпущен`); }, 1200);
  };

  const upload = (fl?: File) => {
    if (!fl) return;
    if (fl.size > 1024 * 1024) { toast('error', 'Логотип должен быть меньше 1 МБ'); return; }
    const r = new FileReader();
    r.onload = () => setF((x) => ({ ...x, logo: String(r.result) }));
    r.readAsDataURL(fl);
  };

  return (
    <div className="col gap-20">
      <div className="row between wrap gap-12">
        <div>
          <h1 className="h4">Брендинг</h1>
          <p className="t-sm muted">Ваши клиенты увидят Gluon под вашим логотипом и в ваших цветах.</p>
        </div>
        <div className="row gap-12">
          <button className="btn btn-ghost btn-sm" onClick={() => { reset(bankId); setF(brandFor({}, bankId, session?.org)); toast('info', 'Настройки сброшены'); }}><RotateCcw size={14} /> Сбросить</button>
          <button className="btn btn-primary" disabled={!changed || !valid} onClick={() => { save(f); toast('success', 'Брендинг сохранён — клиенты увидят его при следующем входе'); }}>Сохранить</button>
        </div>
      </div>

      <div className="br-grid">
        <div className="card col gap-20" style={{ padding: 20 }}>
          <Field label="Название платформы для клиентов">
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Например: Kapitalbank Business" />
          </Field>

          <div className="field">
            <span className="label">Логотип</span>
            <div className="br-logo">
              <span className="br-logo-box"><img src={logoOf(f)} alt="" /></span>
              <div className="col gap-6">
                <div className="row gap-8">
                  <button className="btn btn-secondary btn-sm" onClick={() => file.current?.click()}><ImageUp size={14} /> Загрузить</button>
                  {f.logo && <button className="btn btn-ghost btn-sm" onClick={() => setF({ ...f, logo: undefined })}>Убрать</button>}
                </div>
                <span className="t-xs muted">PNG или SVG, горизонтальный, до 1 МБ</span>
              </div>
              <input ref={file} type="file" hidden accept="image/png,image/svg+xml,image/jpeg" onChange={(e) => upload(e.target.files?.[0])} />
            </div>
          </div>

          <div className="field">
            <span className="label">Основной цвет</span>
            <div className="row gap-8 wrap">
              {BRAND_PRESETS.map((c) => (
                <button key={c} className={clsx('br-swatch', f.primary.toLowerCase() === c.toLowerCase() && 'on')} style={{ background: c }} onClick={() => setF({ ...f, primary: c })} aria-label={c}>
                  {f.primary.toLowerCase() === c.toLowerCase() && <Check size={14} color="#fff" />}
                </button>
              ))}
            </div>
            <div className="row gap-8 mt-8">
              <input type="color" className="br-picker" value={valid ? f.primary : '#000000'} onChange={(e) => setF({ ...f, primary: e.target.value })} />
              <div style={{ width: 140 }}><Input value={f.primary} onChange={(e) => setF({ ...f, primary: e.target.value })} error={!valid} /></div>
            </div>
            <span className="hint">Используется для кнопок, активных вкладок, графиков и акцентов.</span>
          </div>

          <div className="field">
            <span className="label">Адрес для клиентов</span>
            <div className="br-domain"><Globe size={16} /> https://{dom?.status === 'active' ? dom.host : f.subdomain}</div>
            <span className="hint">{dom?.status === 'active'
              ? <>Клиенты открывают платформу на вашем домене без перенаправления. {f.subdomain} тоже работает и ведёт сюда.</>
              : 'Клиенты, вошедшие с любого адреса, автоматически перенаправляются сюда.'}</span>
          </div>

          <div className="field">
            <span className="label">Свой домен</span>
            {!dom ? (
              <div className="col gap-8">
                <div className="row gap-8">
                  <div className="grow"><Input value={host} onChange={(e) => { setHost(e.target.value); setHostErr(''); }} placeholder="business.kapitalbank.uz" error={!!hostErr} /></div>
                  <button className="btn btn-secondary" onClick={addDomain}>Подключить</button>
                </div>
                {hostErr ? <span className="t-xs" style={{ color: 'var(--error)' }}>{hostErr}</span> : <span className="hint">Поддомен вашего банка. Платформа откроется прямо на нём, без перехода на gluon.uz.</span>}
              </div>
            ) : (
              <div className="br-dns">
                <div className="row between gap-8 wrap">
                  <b className="row gap-8"><Globe size={16} /> {dom.host}</b>
                  {dom.status === 'active' ? <Badge kind="success">Подключён</Badge> : <Badge kind="warning">Ожидает DNS-запись</Badge>}
                </div>
                {dom.status !== 'active' && <p className="t-sm muted">Добавьте эту запись у DNS-провайдера вашего домена. Обновление DNS обычно занимает от 5 минут до нескольких часов.</p>}
                <table className="br-dns-table">
                  <thead><tr><th>Тип</th><th>Имя</th><th>Значение</th></tr></thead>
                  <tbody><tr>
                    <td><b>CNAME</b></td>
                    <td><span className="row gap-6">{dom.host.split('.')[0]}<button className="icon-btn sm" onClick={() => copy(dom.host.split('.')[0])} aria-label="Копировать имя"><Copy size={12} /></button></span></td>
                    <td><span className="row gap-6">{f.subdomain}<button className="icon-btn sm" onClick={() => copy(f.subdomain)} aria-label="Копировать значение"><Copy size={12} /></button></span></td>
                  </tr></tbody>
                </table>
                {dom.status === 'active'
                  ? <span className="t-xs muted row gap-6"><ShieldCheck size={14} color="var(--success)" /> SSL-сертификат выпущен автоматически · проверено {dom.checked}</span>
                  : <span className="t-xs muted">Добавлен {dom.added}</span>}
                <div className="row gap-8">
                  {dom.status !== 'active' && <button className="btn btn-primary btn-sm" disabled={checking} onClick={check}>{checking ? <><Loader2 size={14} className="spin" /> Проверяем…</> : <><CheckCircle2 size={14} /> Проверить</>}</button>}
                  <button className="btn btn-ghost btn-sm" onClick={() => setRemoveDomain(true)}><Trash2 size={14} /> Отключить домен</button>
                </div>
              </div>
            )}
          </div>
        </div>

        <ConfirmModal open={removeDomain} onClose={() => setRemoveDomain(false)} confirmText="Отключить"
          text={`Отключить ${dom?.host}? Клиенты снова будут открывать платформу на ${f.subdomain}.`}
          onConfirm={() => { setDomain(undefined); setRemoveDomain(false); toast('info', 'Свой домен отключён'); }} />
        <div className="card" style={{ padding: 20 }}>
          <p className="medium" style={{ marginBottom: 12 }}>Предпросмотр</p>
          <Preview brand={f} logo={logoOf(f)} />
        </div>
      </div>
    </div>
  );
}

function Preview({ brand, logo }: { brand: Brand; logo?: string }) {
  const c = /^#[0-9a-f]{6}$/i.test(brand.primary) ? brand.primary : '#385D5D';
  return (
    <div className="br-prev" style={{ ['--c' as string]: c }}>
      <div className="br-prev-top">
        <img src={logo} alt="" className="br-prev-logo" />
        <div className="br-prev-nav">
          <span className="on"><Home size={12} /> Главная</span>
          <span><LayoutGrid size={12} /> Сервисы</span>
          <span><ArrowLeftRight size={12} /> Операции</span>
          <span><Archive size={12} /> Архив</span>
          <span><ShoppingBag size={12} /> Магазин</span>
        </div>
      </div>
      <div className="br-prev-body">
        <div className="br-prev-kpis">
          {['48 789 500 сум', '172 500 сум', '5 000'].map((v) => <div key={v}><span>Показатель</span><b>{v}</b></div>)}
        </div>
        <div className="br-prev-chart">
          <svg viewBox="0 0 300 90" preserveAspectRatio="none">
            <path d="M0 60 C 30 20, 60 70, 90 50 S 150 10, 180 40 S 240 70, 300 30 L300 90 L0 90Z" fill="var(--c)" opacity=".12" />
            <path d="M0 60 C 30 20, 60 70, 90 50 S 150 10, 180 40 S 240 70, 300 30" fill="none" stroke="var(--c)" strokeWidth="2" />
          </svg>
        </div>
        <div className="row gap-8">
          <span className="br-prev-btn">Оплатить</span>
          <span className="br-prev-btn ghost">Подробнее</span>
        </div>
        <p className="br-prev-foot">{brand.name} · работает на платформе Gluon</p>
      </div>
    </div>
  );
}
