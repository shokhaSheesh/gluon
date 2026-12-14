import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ChevronRight, Info, Landmark, LayoutGrid, RefreshCw } from 'lucide-react';
import { useApp } from '../../lib/store';
import { SERVICES } from '../../data/mock';
import { SYNC_TIME } from '../../lib/billing';
import { DEMO_CLIENT_ID, KAPITAL_CLIENT_ID, TODAY, fmtDate, useMerchant } from '../../lib/merchant';
import { PeriodFilter, rangeLabel, rangeOf, toMonthly, type Period } from '../panel/merchant/period';
import { BlockView, KpiGrid, dashOf, type Dash, type Kpi } from '../panel/merchant/ServiceData';
import './dashboard.css';

/** Services that send data to Gluon (what we asked for in the data exchange), in the order they appear on the dashboard. */
const DATA_SERVICES = ['salomsavdo', 'clockster'];
/** KPIs that go to the top row when both services are connected; the rest stay in each service's section. */
const MAIN: Record<string, string[]> = {
  salomsavdo: ['Выручка', 'Валовая прибыль', 'Чеков', 'Средний чек'],
  clockster: ['Сотрудников', 'Посещаемость', 'Опозданий', 'Фонд оплаты труда'],
};

/**
 * The client's own dashboard: the same data from Salom Savdo and Clockster that the company's bank sees,
 * mixed into one page. Only services with an active subscription paid through Gluon are shown.
 */
export default function Dashboard() {
  const nav = useNavigate();
  const { session } = useApp();
  const gluonUser = session?.kind !== 'bank';
  const { clients } = useMerchant();
  const c = clients.find((x) => x.id === (gluonUser ? DEMO_CLIENT_ID : KAPITAL_CLIENT_ID));
  const ids = c ? DATA_SERVICES.filter((id) => c.services[id]?.status === 'active') : [];
  // Clockster sends only today and whole months, so with Clockster in the mix the whole page uses that filter
  const monthly = ids.includes('clockster');
  const [picked, setPeriod] = useState<Period>({ key: 'month' });
  const period = monthly ? toMonthly(picked) : picked;

  const dashes = useMemo(
    () => (c ? ids.map((id) => ({ id, svc: SERVICES.find((s) => s.id === id), res: dashOf(c, id, period) })) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [c, ids.join(), period],
  );
  const full = dashes.filter((d): d is typeof d & { res: Dash } => !('empty' in d.res));
  const mixed = full.length > 1;
  const top: Kpi[] = mixed
    ? full.flatMap((d) => d.res.kpis.filter((k) => MAIN[d.id]?.includes(k.label)))
    : full[0]?.res.kpis ?? [];

  const bankBtn = gluonUser ? (
    <button className="d-bank-btn" onClick={() => nav('/app/banking')}>
      <span className="d-bank-ic"><Landmark size={18} /></span>
      <span className="t-sm medium" style={{ textAlign: 'left', lineHeight: 1.25 }}>Предложения<br />банков</span>
      <ChevronRight size={16} />
    </button>
  ) : (
    <button className="d-bank-btn" onClick={() => nav('/app/operations')}>
      <span className="d-bank-ic"><Landmark size={18} /></span>
      <span className="t-sm medium" style={{ textAlign: 'left', lineHeight: 1.25 }}>Операции<br />по счёту</span>
      <ChevronRight size={16} />
    </button>
  );

  if (!ids.length) {
    return (
      <div className="col gap-16">
        <div className="section row between gap-16 d-top"><h3 className="h5">Дашборд</h3>{bankBtn}</div>
        <div className="section col gap-8" style={{ alignItems: 'center', textAlign: 'center', padding: '48px 24px' }}>
          <LayoutGrid size={28} color="var(--text-3)" />
          <h3 className="h5">Здесь появятся данные ваших сервисов</h3>
          <p className="t-sm muted" style={{ maxWidth: 420 }}>Продажи из Salom Savdo и сотрудники из Clockster. Подключите сервис в Gluon — данные начнут приходить на следующий день.</p>
          <button className="btn btn-primary mt-8" onClick={() => nav('/app/store')}>Перейти в магазин сервисов</button>
        </div>
      </div>
    );
  }

  return (
    <div className="col gap-16">
      <div className="section" style={{ padding: '12px 16px' }}>
        <div className="row between gap-16 d-top">
          <div className="col gap-4">
            <h3 className="h5">Дашборд</h3>
            <span className="t-sm muted">{rangeLabel(rangeOf(period))}</span>
          </div>
          <div className="row gap-12 wrap">
            <PeriodFilter value={period} onChange={setPeriod} monthly={monthly} />
            {bankBtn}
          </div>
        </div>
      </div>

      <div className="section col gap-16">
        <div className="row between wrap gap-8">
          <h3 className="h5">Главное</h3>
          <span className="row gap-6 t-xs muted"><RefreshCw size={12} /> Данные обновлены {fmtDate(TODAY)} в {SYNC_TIME}. Синхронизация раз в сутки.</span>
        </div>
        {dashes.filter((d) => 'empty' in d.res).map((d) => <div key={d.id} className="sd-alert sd-note"><Info size={16} /> {'empty' in d.res ? d.res.empty : ''}</div>)}
        {full.flatMap((d) => [
          ...(d.res.note ? [<div key={`${d.id}-n`} className="sd-alert sd-note"><Info size={16} /> {d.res.note}</div>] : []),
          ...(d.res.alerts ?? []).map((a) => <div key={a} className="sd-alert"><AlertTriangle size={16} /> {a}</div>),
        ])}
        {top.length > 0 && <KpiGrid kpis={top} />}
      </div>

      {full.map((d) => {
        const rest = mixed ? d.res.kpis.filter((k) => !MAIN[d.id]?.includes(k.label)) : [];
        return (
          <section key={d.id} className="section col gap-16">
            <h3 className="h5">{d.id === 'clockster' ? 'Сотрудники' : 'Продажи и склад'}</h3>
            {rest.length > 0 && <KpiGrid kpis={rest} />}
            <div className="sd-grid">
              {d.res.blocks.map((b) => <BlockView key={b.title} b={b} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}
