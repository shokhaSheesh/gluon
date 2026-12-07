import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { BrandMark } from '../../components/ui';
import { SERVICES, type Service } from '../../data/mock';
import { useApp } from '../../lib/store';
import { SERVICE_IDS, bannerState, orderedServices, recommendedFor, openInOf, useMerchant } from '../../lib/merchant';
import { bannerBg } from '../panel/AdminBanners';
import { sum, useBilling } from '../../lib/billing';
import { useOpenService } from './openService';
import './store.css';

type St = 'connected' | 'available';
const STATUS: Record<St, { label: string; cls: string }> = {
  connected: { label: 'Подключен', cls: 'badge-info' },
  available: { label: 'Не подключен', cls: 'badge-neutral' },
};
type Item = Service & { st: St; rec?: boolean };

export default function Store() {
  const { session } = useApp();
  const nav = useNavigate();
  const { bankServices, banners, recommended, serviceOrder } = useMerchant();
  const order = orderedServices(serviceOrder);
  // a partner bank can hide services from its clients (already connected ones stay)
  const allowed = session?.kind === 'bank' && session.orgId ? (bankServices[session.orgId] ?? SERVICE_IDS) : null;
  const { prices, linked } = useBilling();
  const open = useOpenService();
  const [slide, setSlide] = useState(0);

  // Services take their state from billing (shared with the «Сервисы» switcher).
  const items: Item[] = [
    // hidden by Gluon admin («В магазине» off) or by the client's bank → not offered; already connected ones stay
    ...[...SERVICES].sort((a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99)).map((s) => ({ ...s, st: (linked[s.id] ?? 'available') as St }))
      .filter((s) => s.st !== 'available' || ((prices[s.id]?.active ?? true) && (!allowed || allowed.includes(s.id)))),
  ];
  const priceOf = (s: Service) => (prices[s.id] ? `от ${sum(prices[s.id].price)}` : s.price);

  // connected → open the service (inside Gluon or in a new tab); otherwise → its page to pay
  const act = (s: Item) => (s.st === 'connected' ? open(s) : nav(`/app/store/${s.id}`));

  const mine = items.filter((s) => s.st !== 'available');
  const recIds = recommendedFor(recommended, session?.kind === 'bank' ? session.orgId : undefined);
  const recList = items.filter((s) => s.st === 'available').map((s) => ({ ...s, rec: recIds.includes(s.id) })).sort((a, b) => Number(!!b.rec) - Number(!!a.rec));
  // banners: admin's order, only the ones on air today (switched on + inside their period) for services this client can see
  const offers = banners.filter((bn) => bannerState(bn) === 'live').map((bn) => ({ bn, s: items.find((x) => x.id === bn.service) })).filter((x): x is { bn: typeof x.bn; s: Item } => !!x.s);

  return (
    <div className="col gap-16">
      <section className="section">
        <div className="row between">
          <h2 className="h5">Специальные предложения</h2>
          <div className="row gap-8">
            <button className="icon-btn sm" onClick={() => setSlide((x) => Math.max(0, x - 1))} aria-label="prev"><ChevronLeft size={16} /></button>
            <button className="icon-btn sm" onClick={() => setSlide((x) => Math.min(Math.max(0, offers.length - 4), x + 1))} aria-label="next"><ChevronRight size={16} /></button>
          </div>
        </div>
        <div className="st-offers">
          <div className="st-track" style={{ transform: `translateX(calc(${-slide} * (25% + 4px)))` }}>
            {offers.map(({ bn, s }) => (
              <div key={bn.id} className="st-offer" style={{ background: bn.image ? `linear-gradient(180deg, rgba(0,0,0,.05) 30%, rgba(0,0,0,.65)), ${bannerBg(bn, s.color)}` : bannerBg(bn, s.color) }}>
                <span className="badge badge-success" style={{ alignSelf: 'flex-start' }}>Специальное предложение</span>
                {bn.image ? <span /> : <p className="st-offer-title">{bn.title}</p>}
                <div className="row between">
                  <span className="row gap-8"><BrandMark name={s.name} color="#ffffff33" text={s.mark} size={30} /><span><b>{s.name}</b><br /><span className="t-xs">{priceOf(s)}</span></span></span>
                  <button className="btn btn-secondary btn-sm" onClick={() => act(s)}>
                    {s.st === 'connected' ? 'Открыть' : 'Подключить'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ServiceGrid title="Мои сервисы" items={mine} onAct={act} />
      <ServiceGrid title="Рекомендованные сервисы" items={recList} onAct={act} priceOf={priceOf} />

    </div>
  );
}

function ServiceGrid({ title, items, onAct, priceOf }: { title: string; items: Item[]; onAct: (s: Item) => void; priceOf?: (s: Service) => string }) {
  const nav = useNavigate();
  return (
    <section className="section">
      <h2 className="h5">{title}</h2>
      <div className="st-grid">
        {items.map((s) => {
          const st = STATUS[s.st];
          return (
            <div key={s.id} className="st-card clickable" role="link" tabIndex={0} onClick={() => nav(`/app/store/${s.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') nav(`/app/store/${s.id}`); }}>
              <div className="row between">
                <BrandMark name={s.name} color={s.color} text={s.mark} size={34} />
                <span className="row gap-6">{s.rec && <span className="badge badge-primary">Рекомендуем</span>}<span className={`badge ${st.cls}`}>{st.label}</span></span>
              </div>
              <p className="medium mt-8">{s.name}</p>
              <p className="t-xs muted st-desc">{s.description}</p>
              {priceOf && <p className="t-sm semibold">{priceOf(s)}{s.price !== 'Бесплатно' && s.price !== '—' ? ' / мес' : ''}</p>}
              <button className={`btn btn-sm btn-block st-btn ${s.st} ${s.st === 'connected' ? 'btn-primary' : 'btn-secondary'}`} onClick={(e) => { e.stopPropagation(); onAct(s); }}>
                {s.st === 'connected' ? 'Открыть' : 'Подключить'}
                {s.st === 'connected' && openInOf(s) === 'tab' && <ExternalLink size={14} />}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
