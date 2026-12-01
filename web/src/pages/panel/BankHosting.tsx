import { useState } from 'react';
import clsx from 'clsx';
import { CheckCircle2, Cloud, Copy, Loader2, Server, XCircle } from 'lucide-react';
import { Field, Input, PhoneInput } from '../../components/ui';
import type { BankHosting } from '../../lib/merchant';
import { useApp } from '../../lib/store';
import './merchant/merchant.css';

export const genKey = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
export const HOSTING: BankHosting = { where: 'gluon', link: 'ipsec', host: '', port: '500', subnet: '', contact: { name: '', phone: '', email: '' }, psk: '' };
/** Gluon side of the tunnel — what the bank's IT puts into its own VPN settings. */
const GLUON_PEER = { ip: '185.217.131.40', subnet: '10.90.0.0/24' };

/** Where the bank's clients' data is kept: Gluon cloud or the bank's servers over a VPN / tunnel. */
export function HostingSection({ h, onChange, err, bare }: { h: BankHosting; onChange: (h: BankHosting) => void; err: Record<string, string>; bare?: boolean }) {
  const { toast } = useApp();
  const [testing, setTesting] = useState(false);
  const set = (patch: Partial<BankHosting>) => onChange({ ...h, ...patch, check: undefined });
  const copy = (v: string) => { navigator.clipboard?.writeText(v); toast('success', 'Скопировано'); };
  // demo: a filled host answers, an empty one does not
  const test = () => {
    setTesting(true);
    setTimeout(() => {
      setTesting(false);
      const ok = /^[\w.-]+$/.test(h.host) && !!h.subnet;
      onChange({ ...h, check: { ok, at: new Date().toLocaleString('ru-RU').slice(0, 17).replace(',', ''), ms: ok ? 18 + (h.host.length % 30) : undefined } });
      toast(ok ? 'success' : 'error', ok ? 'Соединение установлено' : 'Сервер банка не отвечает');
    }, 1200);
  };
  const ours = [['Адрес Gluon (peer)', GLUON_PEER.ip], ['Подсеть Gluon', GLUON_PEER.subnet], [h.link === 'ipsec' ? 'Общий ключ (PSK)' : 'Публичный ключ Gluon', h.psk]];

  return (
    <section className={clsx('col gap-16', !bare && 'card db-card')}>
      <div className="col gap-4"><h3 className="medium">Хранение данных клиентов</h3><span className="t-sm muted">Где лежат данные клиентов, пришедших через банк: операции, архив, данные сервисов</span></div>
      <div className="bh-where">
        {([['gluon', Cloud, 'Облако Gluon', 'Ничего настраивать не нужно'], ['bank', Server, 'Серверы банка', 'Данные остаются у банка, Gluon подключается по защищённому каналу']] as const).map(([k, Icon, title, text]) => (
          <button key={k} type="button" className={clsx('bh-opt', h.where === k && 'on')} onClick={() => set({ where: k, psk: k === 'bank' && !h.psk ? genKey() : h.psk })}>
            <Icon size={20} /><span className="col"><b className="t-sm">{title}</b><span className="t-xs muted">{text}</span></span>
          </button>
        ))}
      </div>

      {h.where === 'bank' && (
        <>
          <Field label="Тип подключения">
            <div className="tabs-seg" style={{ alignSelf: 'flex-start' }}>
              <button className={clsx(h.link === 'ipsec' && 'active')} onClick={() => set({ link: 'ipsec', port: '500' })}>Site-to-site VPN (IPsec)</button>
              <button className={clsx(h.link === 'wireguard' && 'active')} onClick={() => set({ link: 'wireguard', port: '51820' })}>Туннель WireGuard</button>
            </div>
          </Field>
          <div className="row gap-12 tm-two">
            <Field label="Адрес сервера банка" error={err.host}><Input value={h.host} onChange={(e) => set({ host: e.target.value.trim() })} placeholder="vpn.kapitalbank.uz или 213.230.64.10" error={!!err.host} /></Field>
            <Field label="Порт"><Input value={h.port} inputMode="numeric" onChange={(e) => set({ port: e.target.value.replace(/\D/g, '').slice(0, 5) })} /></Field>
          </div>
          <Field label="Внутренняя подсеть банка" error={err.subnet} hint="Где стоят серверы с данными, например 10.20.0.0/16"><Input value={h.subnet} onChange={(e) => set({ subnet: e.target.value.trim() })} placeholder="10.20.0.0/16" error={!!err.subnet} /></Field>

          <div className="be-block">
            <b className="t-sm">Отдайте ИТ банка — для настройки на их стороне</b>
            {ours.map(([label, v]) => (
              <div key={label} className="row between gap-8 t-sm"><span className="muted">{label}</span><span className="row gap-6 mono-ish" style={{ wordBreak: 'break-all' }}>{v}<button type="button" className="icon-btn sm" onClick={() => copy(v)} aria-label={`Копировать: ${label}`}><Copy size={12} /></button></span></div>
            ))}
            <button type="button" className="btn-link t-xs" style={{ alignSelf: 'flex-start' }} onClick={() => set({ psk: genKey() })}>Сгенерировать новый ключ</button>
          </div>

          <div className="col gap-8">
            <b className="t-sm">Ответственный в ИТ банка</b>
            <div className="row gap-12 tm-two">
              <Field label="ФИО"><Input value={h.contact.name} onChange={(e) => set({ contact: { ...h.contact, name: e.target.value } })} placeholder="Например: Алиев Рустам" /></Field>
              <Field label="Телефон"><PhoneInput value={h.contact.phone} onChange={(v: string) => set({ contact: { ...h.contact, phone: v } })} /></Field>
            </div>
            <Field label="Email" error={err.email}><Input value={h.contact.email} onChange={(e) => set({ contact: { ...h.contact, email: e.target.value.trim() } })} placeholder="it@bank.uz" error={!!err.email} /></Field>
          </div>

          <div className="row between gap-12 wrap bh-check">
            {h.check ? (
              h.check.ok
                ? <span className="row gap-8 t-sm"><CheckCircle2 size={18} color="var(--success)" /> Соединение есть · {h.check.ms} мс · {h.check.at}</span>
                : <span className="row gap-8 t-sm"><XCircle size={18} color="var(--error)" /> Сервер не отвечает · {h.check.at}</span>
            ) : <span className="t-sm muted">Соединение ещё не проверено</span>}
            <button type="button" className="btn btn-secondary btn-sm" disabled={testing} onClick={test}>{testing ? <><Loader2 size={14} className="spin" /> Проверяем…</> : 'Проверить соединение'}</button>
          </div>
        </>
      )}
    </section>
  );
}


/** Errors of the hosting settings (empty when Gluon cloud). */
export function hostingErrors(h: BankHosting): Record<string, string> {
  const e: Record<string, string> = {};
  if (h.where !== 'bank') return e;
  if (!/^[\w.-]{3,}$/.test(h.host)) e.host = 'Укажите адрес сервера';
  if (!/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/.test(h.subnet)) e.subnet = 'Подсеть вида 10.20.0.0/16';
  if (h.contact.email && !/^\S+@\S+\.\S+$/.test(h.contact.email)) e.email = 'Неверный email';
  return e;
}
export const hostingLabel = (h?: BankHosting) => (h?.where === 'bank' ? `Серверы банка · ${h.link === 'ipsec' ? 'IPsec VPN' : 'WireGuard'}` : 'Облако Gluon');
