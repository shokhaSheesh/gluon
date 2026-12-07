import { useState } from 'react';
import { Copy, KeyRound, RefreshCw, TriangleAlert } from 'lucide-react';
import { ConfirmModal, Modal } from '../../../components/ui';
import { ACCOUNTS_HINT, ACCOUNTS_LABEL, OPEN_IN_HINT, OPEN_IN_LABEL, accountsOf, SIGN_IN_HINT, SIGN_IN_LABEL, currentActor, maskKey, openInOf, signInOf, useMerchant } from '../../../lib/merchant';
import { useServiceInfo } from '../../../lib/serviceInfo';
import { useApp } from '../../../lib/store';
import { SyncHistory, SyncSummary } from './SyncStatus';
import './merchant.css';

/**
 * Service cabinet → «Интеграция»: the key Gluon issued to the service (for its calls to Gluon's API:
 * sign-in through Gluon, subscription status) and the daily data sync.
 */
export default function ServiceIntegration() {
  const { session, toast } = useApp();
  const m = useMerchant();
  const svc = session?.orgId ?? '';
  const info = useServiceInfo(svc);
  const key = m.serviceKeys?.[svc];
  const [ask, setAsk] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const name = info?.name ?? svc;
  const signIn = signInOf(info ?? { id: svc });
  const openIn = openInOf(info ?? { id: svc });
  const accounts = accountsOf(info ?? { id: svc });
  const copy = (v: string) => { navigator.clipboard?.writeText(v); toast('success', 'Ключ скопирован'); };

  const rotate = () => {
    const k = m.rotateServiceKey(svc);
    const team = m.teamOf(svc, 'service');
    m.log(svc, 'service', { section: 'integration', action: 'Заменил ключ Gluon', target: name, details: 'Прежний ключ отключён', actor: team ? currentActor(team) : undefined });
    setAsk(false); setFresh(k);
  };

  return (
    <div className="col gap-16">
      <div><h1 className="h4">Интеграция</h1><p className="t-sm muted">Подключение {name} к Gluon: ключ для запросов в Gluon и синхронизация данных</p></div>

      <div className="si-grid">
        <section className="card db-card col gap-12">
          <h3 className="medium row gap-8"><KeyRound size={18} /> Ключ Gluon</h3>
          <p className="t-sm muted">Этим ключом {name} обращается к API Gluon: вход пользователей через Gluon и статус подписки. Ключ не истекает.</p>
          <div className="si-key">
            <code>{key ? maskKey(key.key) : '—'}</code>
            {key && <span className="t-xs muted">Создан {key.created}</span>}
          </div>
          <button className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={() => setAsk(true)}><RefreshCw size={16} /> Заменить ключ</button>
          <p className="t-xs muted">Замените ключ, если он мог попасть к посторонним. Прежний ключ перестанет работать сразу.</p>
        </section>

        <section className="card db-card col gap-12">
          <h3 className="medium">Вход пользователей Gluon</h3>
          <b>{SIGN_IN_LABEL[signIn]}</b>
          <p className="t-sm muted">{SIGN_IN_HINT[signIn]}.</p>
          <b>{OPEN_IN_LABEL[openIn]}</b>
          <p className="t-sm muted">{OPEN_IN_HINT[openIn]}.</p>
          <b>{ACCOUNTS_LABEL[accounts]}</b>
          <p className="t-sm muted">{accounts === 'link' ? `${ACCOUNTS_HINT.link}. После входа в существующий аккаунт сохраните на нём gluon_user_id — иначе данные не попадут в синхронизацию. ` : ''}Все параметры настраивает Gluon по договорённости с вами.</p>
          <div className="db-divider" />
          <h3 className="medium">Последняя синхронизация</h3>
          <SyncSummary svc={svc} />
        </section>
      </div>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '18px 20px' }}><h3 className="medium">Синхронизация данных</h3><p className="t-sm muted">Gluon забирает данные раз в сутки. Если загрузка не удалась, Gluon повторит её в следующий раз.</p></div>
        <SyncHistory svc={svc} />
      </section>

      <ConfirmModal open={ask} onClose={() => setAsk(false)} confirmText="Заменить" onConfirm={rotate}
        text={`Заменить ключ Gluon? Прежний ключ перестанет работать сразу — пока вы не поставите новый, вход через Gluon в ${name} не будет работать.`} />
      <Modal open={!!fresh} onClose={() => setFresh(null)} title="Новый ключ Gluon" width={520}>
        <div className="col gap-16" style={{ padding: 24 }}>
          <div className="bl-alert" style={{ margin: 0 }}><TriangleAlert size={18} /><span className="t-sm">Ключ показывается один раз. Скопируйте его и сохраните на своём сервере.</span></div>
          <div className="si-key full"><code>{fresh}</code><button className="icon-btn sm" onClick={() => fresh && copy(fresh)} aria-label="Копировать ключ"><Copy size={14} /></button></div>
          <button className="btn btn-primary" onClick={() => setFresh(null)}>Я сохранил ключ</button>
        </div>
      </Modal>
    </div>
  );
}
