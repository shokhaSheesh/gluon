import { Badge, Pagination, usePaging } from '../../../components/ui';
import { syncLog, syncState, type SyncRun, useMerchant } from '../../../lib/merchant';

/** Gluon users of the service whose data Gluon syncs (paid through Gluon). */
export function useSyncedAccounts(svc: string) {
  return useMerchant().clients.filter((c) => c.services[svc]?.status === 'active').length;
}

export function SyncBadge({ run }: { run?: SyncRun }) {
  const st = syncState(run);
  if (st === 'ok') return <Badge kind="success">Успешно</Badge>;
  if (st === 'partial') return <Badge kind="warning">С ошибками</Badge>;
  if (st === 'error') return <Badge kind="error">Не удалась</Badge>;
  return <Badge kind="neutral">Ещё не было</Badge>;
}

/** Last sync in one line: result, time, how many accounts loaded. */
export function SyncSummary({ svc }: { svc: string }) {
  const accounts = useSyncedAccounts(svc);
  const last = syncLog(svc, accounts, 1)[0];
  return (
    <div className="col gap-8">
      <span className="row gap-8 wrap"><SyncBadge run={last} /><span className="t-sm muted">{last.date}, {last.time}</span></span>
      <span className="t-sm">Загружено аккаунтов: <b>{last.ok}</b> из {accounts}{last.failed ? <> · ошибок: <b style={{ color: 'var(--error)' }}>{last.failed}</b></> : null}</span>
      {last.error && <span className="t-xs muted">{last.error}</span>}
      <span className="t-xs muted">Синхронизация раз в сутки, в 06:00. Данные только по пользователям, оплатившим через Gluon.</span>
    </div>
  );
}

/** Daily syncs of the last two weeks. */
export function SyncHistory({ svc }: { svc: string }) {
  const accounts = useSyncedAccounts(svc);
  const runs = syncLog(svc, accounts);
  const pg = usePaging();
  return (
    <>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Дата</th><th>Результат</th><th>Загружено</th><th>Ошибок</th><th>Причина</th><th>Длительность</th></tr></thead>
          <tbody>
            {pg.slice(runs).map((r) => (
              <tr key={r.date}>
                <td style={{ whiteSpace: 'nowrap' }}>{r.date}, {r.time}</td>
                <td><SyncBadge run={r} /></td>
                <td>{r.ok} из {r.ok + r.failed}</td>
                <td>{r.failed || '—'}</td>
                <td className="t-sm muted">{r.error ?? '—'}</td>
                <td>{(r.ms / 1000).toFixed(1).replace('.', ',')} с</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination {...pg.bar(runs.length)} />
    </>
  );
}
