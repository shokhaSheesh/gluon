import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CircleCheck, Loader2, ShieldCheck } from 'lucide-react';
import { BrandMark, Field, PasswordInput, PhoneInput } from '../../components/ui';
import { SERVICES, type Service } from '../../data/mock';
import { DEMO_ACCOUNTS } from '../../data/accounts';
import { signInOf, useMerchant } from '../../lib/merchant';
import './store.css';

type Phase = 'start' | 'gluon' | 'check' | 'done';

/** Demo: the service remembers the sign-in for this browser session. */
const authKey = (id: string) => `gluon.svcAuth.${id}`;
export const isSignedIn = (id: string) => sessionStorage.getItem(authKey(id)) === '1';

/**
 * The service's own sign-in. password — «Войти через Gluon»: the user types the phone and password of their Gluon account,
 * the service checks them with Gluon's API (POST /partner/auth/check). otp — Gluon passes a one-time code, nothing to type.
 * Shown in a new tab (services agreed to open on their own site) or inside Gluon (onDone → the cabinet).
 */
export function ServiceLoginCard({ svc, onDone }: { svc: Service; onDone?: () => void }) {
  const { clients } = useMerchant();
  const otp = signInOf(svc) === 'otp';
  const [phase, setPhase] = useState<Phase>(otp ? 'check' : 'start');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  const finish = () => {
    sessionStorage.setItem(authKey(svc.id), '1');
    if (onDone) onDone(); else setPhase('done');
  };
  useEffect(() => {
    if (!otp) return;
    const t = setTimeout(finish, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otp]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (phone.length !== 9) { setErr('Введите номер телефона полностью'); return; }
    const ok = DEMO_ACCOUNTS.some((a) => a.platform === 'user' && a.login === phone && a.password === password)
      || clients.some((c) => c.credentials?.login === phone && c.credentials?.password === password);
    if (!ok) { setErr('Неверный телефон или пароль Gluon'); return; }
    setErr(''); setPhase('check');
    setTimeout(finish, 1200);
  };

  return (
    <div className="sl-card">
      <span className="row gap-10"><BrandMark name={svc.name} color={svc.color} text={svc.mark} size={36} /><b style={{ fontSize: 20 }}>{svc.name}</b></span>

      {phase === 'start' && (
        <>
          <h1 className="h4">Вход в {svc.name}</h1>
          <div className="sl-own">
            <span className="t-sm muted">Логин и пароль {svc.name}</span>
            <div className="sl-fake" /><div className="sl-fake" />
            <button className="btn btn-secondary btn-block" disabled>Войти</button>
          </div>
          <div className="sl-or"><span>или</span></div>
          <button className="btn btn-primary btn-block" onClick={() => setPhase('gluon')}>Войти через Gluon</button>
        </>
      )}

      {phase === 'gluon' && (
        <form className="col gap-12" onSubmit={submit} noValidate>
          <h1 className="h4">Войти через Gluon</h1>
          <p className="t-sm muted">Телефон и пароль от вашего аккаунта Gluon.</p>
          <Field label="Телефон"><PhoneInput value={phone} onChange={(v) => { setPhone(v); setErr(''); }} error={!!err} /></Field>
          <Field label="Пароль Gluon" error={err}><PasswordInput value={password} onChange={(e) => { setPassword(e.target.value); setErr(''); }} error={!!err} placeholder="Пароль" /></Field>
          <button className="btn btn-primary btn-block" type="submit">Войти</button>
          <button className="btn btn-ghost btn-block" type="button" onClick={() => setPhase('start')}>Назад</button>
          <p className="row gap-6 t-xs muted"><ShieldCheck size={14} /> {svc.name} проверяет данные в Gluon и не хранит ваш пароль.</p>
        </form>
      )}

      {phase === 'check' && (
        <div className="col gap-12" style={{ alignItems: 'center', padding: '24px 0', textAlign: 'center' }}>
          <Loader2 size={36} className="spin" color="var(--primary)" />
          <b>{otp ? 'Входим через Gluon…' : 'Проверяем через Gluon…'}</b>
        </div>
      )}

      {phase === 'done' && (
        <div className="col gap-12" style={{ alignItems: 'center', padding: '12px 0', textAlign: 'center' }}>
          <CircleCheck size={44} color="var(--success)" />
          <h1 className="h4">Вы вошли в {svc.name}</h1>
          <p className="t-sm muted">Дальше открывается кабинет {svc.name} на его сайте. В следующий раз вход сохранится.</p>
        </div>
      )}
    </div>
  );
}

/** Demo of the service's own login page, opened in a new tab from Gluon (services agreed to open on their site). */
export default function ServiceLogin() {
  const { id } = useParams();
  const svc = SERVICES.find((s) => s.id === id);
  if (!svc) return <div className="sl-page"><div className="sl-card">Сервис не найден</div></div>;
  return (
    <div className="sl-page">
      <p className="sl-note">Демо: так выглядит страница входа на сайте {svc.name}</p>
      <ServiceLoginCard svc={svc} />
    </div>
  );
}
