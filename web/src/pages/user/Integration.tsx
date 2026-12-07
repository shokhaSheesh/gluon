import { useState, type ReactNode } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useBilling } from '../../lib/billing';
import { accountsOf, openInOf, signInOf } from '../../lib/merchant';
import { useServiceInfo } from '../../lib/serviceInfo';
import { ServiceLoginCard, accountChoice, isSignedIn } from './ServiceLogin';
import clsx from 'clsx';
import { Boxes, ChevronLeft, CircleHelp, Filter, Package, Pencil, Plus, Search, Settings, ShoppingCart, Trash2, Truck, Users, CreditCard, MapPin, Store, BarChart3, ArrowLeftRight, FileText, ChevronDown } from 'lucide-react';
import { BrandMark, Badge, Pagination, usePaging } from '../../components/ui';
import { SERVICES } from '../../data/mock';
import './integration.css';

type Cell = string | number | { badge: string; kind: 'success' | 'error' | 'warning' | 'info' | 'neutral' } | { link: string } | { img: string; text: string };
interface Config {
  menu: { label: string; icon: ReactNode; count?: number; children?: string[] }[];
  active: string;
  title: string;
  count?: string;
  stats?: { label: string; value: string; unit: string; icon: ReactNode }[];
  chips?: string[];
  createLabel: string;
  searchPh: string;
  columns: string[];
  rows: Cell[][];
  actions?: boolean;
  accent: string;
}

const thumb = (e: string) => e;

const CONFIGS: Record<string, Config> = {
  billz: {
    accent: '#1677FF',
    menu: [{ label: 'Товары', icon: <ShoppingCart size={18} />, children: ['Каталог', 'Справочник', 'Импорт', 'Инвентаризация', 'Трансфер', 'Переоценка', 'Списание'] }],
    active: 'Каталог', title: 'Каталог',
    stats: [
      { label: 'Наименований', value: '15 000', unit: 'шт', icon: <Boxes size={18} /> },
      { label: 'Товарных единиц', value: '50 000', unit: 'шт', icon: <Package size={18} /> },
      { label: 'Сумма по цене поставки', value: '5.5 млрд', unit: 'сум', icon: <CreditCard size={18} /> },
      { label: 'Сумма по цене продажи', value: '7.5 млрд', unit: 'сум', icon: <BarChart3 size={18} /> },
    ],
    chips: ['Все (10 000)', 'Активные (9 500)', 'Неактивные (500)', 'Малый остаток (700)', 'Нулевой остаток (100)'],
    createLabel: 'Создать', searchPh: 'Артикул, баркод, наименование',
    columns: ['Фото', 'Наименование', 'Артикул', 'Баркод', 'Категория', 'Кол-во'],
    rows: [
      [thumb('👕'), { link: 'Футболка Basic' }, 'TSH-57313', '579135791397', 'Футболки', '1 500 шт'],
      [thumb('🎁'), { link: 'Подарочная упаковка' }, 'GIT-13573', '957135791397', 'Отсутствует', '—'],
      [thumb('👖'), { link: 'Джинсы Style' }, 'JNS-57313', '579135791393', 'Брюки', '300 шт'],
      [thumb('🧥'), { link: 'Комплект Basic' }, 'TSH-13573', '975135791397', 'Футболки, Брюки', '70 шт'],
      [thumb('👟'), { link: 'Кроссовки Run' }, 'SNK-24680', '579135791401', 'Обувь', '120 шт'],
      [thumb('🧢'), { link: 'Кепка Classic' }, 'CAP-11223', '579135791455', 'Аксессуары', '640 шт'],
    ],
  },
  salomsavdo: {
    accent: '#0E9F6E',
    menu: [
      { label: 'Продажи', icon: <FileText size={18} />, children: ['Чеки', 'Возвраты', 'Смены'] },
      { label: 'Товары', icon: <Package size={18} />, children: ['Каталог', 'Весовые товары', 'Остатки'] },
      { label: 'Кассы и весы', icon: <Store size={18} /> },
      { label: 'Отчёты', icon: <BarChart3 size={18} /> },
      { label: 'Настройки', icon: <Settings size={18} /> },
    ],
    active: 'Чеки', title: 'Чеки', count: '1 864 чека за месяц',
    stats: [
      { label: 'Выручка за сегодня', value: '18.4 млн', unit: 'сум', icon: <CreditCard size={18} /> },
      { label: 'Чеков за сегодня', value: '214', unit: 'шт', icon: <FileText size={18} /> },
      { label: 'Средний чек', value: '86 000', unit: 'сум', icon: <BarChart3 size={18} /> },
      { label: 'Весовых товаров продано', value: '312', unit: 'кг', icon: <Boxes size={18} /> },
    ],
    chips: ['Все', 'Наличные', 'Карта', 'Click / Payme', 'Возвраты'],
    createLabel: 'Новая продажа', searchPh: 'Номер чека, кассир, товар',
    columns: ['№ чека', 'Время', 'Касса', 'Товаров', 'Сумма', 'Оплата'],
    rows: [
      ['#58213', '14:52', 'Касса 1', 6, '124 500 сум', { badge: 'Карта', kind: 'info' }],
      ['#58212', '14:47', 'Касса 2 (весы)', 3, '46 200 сум', { badge: 'Наличные', kind: 'success' }],
      ['#58211', '14:41', 'Касса 1', 11, '312 000 сум', { badge: 'Click', kind: 'neutral' }],
      ['#58210', '14:35', 'Касса 2 (весы)', 2, '18 700 сум', { badge: 'Наличные', kind: 'success' }],
      ['#58209', '14:30', 'Касса 1', 1, '−54 000 сум', { badge: 'Возврат', kind: 'error' }],
      ['#58208', '14:22', 'Касса 1', 4, '98 300 сум', { badge: 'Payme', kind: 'neutral' }],
    ],
  },
  robohub: {
    accent: '#6D5DF6',
    menu: [
      { label: 'Заказы', icon: <FileText size={18} />, count: 12 },
      { label: 'Агрегаторы', icon: <Store size={18} /> },
      { label: 'Меню', icon: <Package size={18} /> },
      { label: 'Филиалы', icon: <MapPin size={18} /> },
      { label: 'Отчёты', icon: <BarChart3 size={18} /> },
      { label: 'Настройки', icon: <Settings size={18} /> },
    ],
    active: 'Заказы', title: 'Заказы', count: '1 248 заказов',
    chips: ['Все', 'Новые (12)', 'Готовятся (8)', 'В пути (5)', 'Доставлены', 'Отменены'],
    createLabel: 'Новый заказ', searchPh: 'Номер заказа, клиент, телефон',
    columns: ['№', 'Источник', 'Клиент', 'Филиал', 'Сумма', 'Статус', 'Время'],
    rows: [
      ['#10482', 'Telegram-бот', 'Азиз Каримов', 'Чиланзар', '186 000 сум', { badge: 'Новый', kind: 'info' }, '12:41'],
      ['#10481', 'Uzum Tezkor', 'Малика С.', 'Юнусабад', '94 000 сум', { badge: 'Готовится', kind: 'warning' }, '12:38'],
      ['#10480', 'Yandex Eats', 'Jasur R.', 'Чиланзар', '312 000 сум', { badge: 'В пути', kind: 'neutral' }, '12:30'],
      ['#10479', 'Wolt', 'Нигора А.', 'Мирабад', '58 000 сум', { badge: 'Доставлен', kind: 'success' }, '12:12'],
      ['#10478', 'Сайт', 'Бекзод Т.', 'Юнусабад', '140 000 сум', { badge: 'Отменён', kind: 'error' }, '11:57'],
      ['#10477', 'Telegram-бот', 'Ольга П.', 'Мирабад', '226 000 сум', { badge: 'Доставлен', kind: 'success' }, '11:40'],
    ],
  },
  clockster: {
    accent: '#F26B1D',
    menu: [
      { label: 'Сотрудники', icon: <Users size={18} /> },
      { label: 'Посещаемость', icon: <FileText size={18} />, children: ['Сегодня', 'Табель', 'Опоздания'] },
      { label: 'Графики работы', icon: <ArrowLeftRight size={18} /> },
      { label: 'Отчёты', icon: <BarChart3 size={18} /> },
      { label: 'Настройки', icon: <Settings size={18} /> },
    ],
    active: 'Сегодня', title: 'Посещаемость сегодня',
    stats: [
      { label: 'Сотрудников', value: '48', unit: 'чел.', icon: <Users size={18} /> },
      { label: 'На работе', value: '41', unit: 'чел.', icon: <Boxes size={18} /> },
      { label: 'Опоздали', value: '5', unit: 'чел.', icon: <ArrowLeftRight size={18} /> },
      { label: 'Отсутствуют', value: '2', unit: 'чел.', icon: <Package size={18} /> },
    ],
    chips: ['Все', 'На работе (41)', 'Опоздали (5)', 'Отсутствуют (2)'],
    createLabel: 'Добавить сотрудника', searchPh: 'Имя, должность, отдел',
    columns: ['Сотрудник', 'Отдел', 'Приход', 'Уход', 'Отработано', 'Статус'],
    rows: [
      ['Каримов Азиз', 'Продажи', '08:54', '—', '6 ч 10 мин', { badge: 'На работе', kind: 'success' }],
      ['Саидова Малика', 'Бухгалтерия', '09:21', '—', '5 ч 43 мин', { badge: 'Опоздание', kind: 'warning' }],
      ['Рахимов Бобур', 'Склад', '08:47', '13:05', '4 ч 18 мин', { badge: 'Ушёл', kind: 'neutral' }],
      ['Юсупова Дилноза', 'Продажи', '—', '—', '—', { badge: 'Отсутствует', kind: 'error' }],
      ['Турсунов Жасур', 'Доставка', '08:59', '—', '6 ч 05 мин', { badge: 'На работе', kind: 'success' }],
    ],
  },
  delever: {
    accent: '#7A3FF2',
    menu: [
      { label: 'Заказы', icon: <FileText size={18} />, count: 5 },
      { label: 'Курьеры', icon: <Truck size={18} /> },
      { label: 'Зоны доставки', icon: <MapPin size={18} /> },
      { label: 'Клиенты', icon: <Users size={18} /> },
      { label: 'Аналитика', icon: <BarChart3 size={18} /> },
      { label: 'Настройки', icon: <Settings size={18} /> },
    ],
    active: 'Курьеры', title: 'Курьеры', count: '24 курьера',
    chips: ['Все', 'На линии (14)', 'Свободны (6)', 'Не в сети (4)'],
    createLabel: 'Добавить курьера', searchPh: 'Имя, телефон',
    columns: ['Курьер', 'Телефон', 'Транспорт', 'Заказов сегодня', 'Рейтинг', 'Статус'],
    rows: [
      ['Шерзод Алиев', '+998 90 111 22 33', 'Мото', 14, '4.9', { badge: 'На линии', kind: 'success' }],
      ['Дилшод Р.', '+998 91 222 33 44', 'Авто', 9, '4.8', { badge: 'Доставляет', kind: 'info' }],
      ['Анвар К.', '+998 93 333 44 55', 'Вело', 6, '4.7', { badge: 'Свободен', kind: 'neutral' }],
      ['Сардор М.', '+998 94 444 55 66', 'Мото', 0, '4.6', { badge: 'Не в сети', kind: 'error' }],
      ['Умид Т.', '+998 97 555 66 77', 'Авто', 11, '4.9', { badge: 'На линии', kind: 'success' }],
    ],
  },
};

export default function Integration() {
  const { id = '' } = useParams();
  const svc = SERVICES.find((s) => s.id === id);
  const cfg = CONFIGS[id];
  const [chip, setChip] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [, setAuthed] = useState(false);
  const pg = usePaging();
  const { linked } = useBilling();
  const info = useServiceInfo(id);
  if (!svc || !cfg) return <Navigate to="/app" replace />;
  // only services paid through Gluon open from Gluon; services agreed to open in a new tab never open here
  if (linked[id] !== 'connected' || openInOf(info ?? svc) === 'tab') return <Navigate to={`/app/store/${id}`} replace />;
  // first open of a service that allows linking: «create» or «I already have an account»; phone + password services: «Войти через Gluon», once
  const askAccount = accountsOf(info ?? svc) === 'link' && !accountChoice(id);
  if (askAccount || (signInOf(info ?? svc) === 'password' && !isSignedIn(id))) return <div className="sl-embed"><ServiceLoginCard svc={svc} onDone={() => setAuthed(true)} /></div>;
  const cur = active ?? cfg.active;

  return (
    <div className="ig" style={{ ['--ig' as string]: cfg.accent }}>
      <aside className={clsx('ig-side', collapsed && 'collapsed')}>
        <div className="row between" style={{ padding: '4px 8px 16px' }}>
          <span className="row gap-8"><BrandMark name={svc.name} color={svc.color} text={svc.mark} size={30} />{!collapsed && <b style={{ fontSize: 18 }}>{svc.name}</b>}</span>
          <button className="icon-btn sm" onClick={() => setCollapsed((c) => !c)} aria-label="collapse"><ChevronLeft size={16} style={{ transform: collapsed ? 'rotate(180deg)' : undefined }} /></button>
        </div>
        <nav className="col gap-2">
          {cfg.menu.map((m) => (
            <div key={m.label}>
              <button className={clsx('ig-link', cur === m.label && 'active')} onClick={() => !m.children && setActive(m.label)}>
                {m.icon}{!collapsed && <span className="grow" style={{ textAlign: 'left' }}>{m.label}</span>}
                {!collapsed && m.count !== undefined && <span className="ig-count">{m.count}</span>}
                {!collapsed && m.children && <ChevronDown size={14} />}
              </button>
              {!collapsed && m.children?.map((c) => (
                <button key={c} className={clsx('ig-link sub', cur === c && 'active')} onClick={() => setActive(c)}>{c}</button>
              ))}
            </div>
          ))}
        </nav>
        {!collapsed && (
          <div className="ig-help"><CircleHelp size={16} /> Нужна помощь?</div>
        )}
      </aside>

      <section className="ig-body">
        <div className="row between gap-12 wrap">
          <div className="row gap-8">
            <h1 className="h3">{cfg.title === cfg.active && cur !== cfg.active ? cur : cfg.title}</h1>
            {cfg.count && <span className="t-sm" style={{ color: 'var(--ig)' }}>{cfg.count}</span>}
          </div>
          <span className="badge badge-success">Синхронизировано · 2 мин назад</span>
        </div>

        {cfg.stats && (
          <div className="ig-stats">
            {cfg.stats.map((s) => (
              <div key={s.label} className="ig-stat">
                <span className="ig-stat-ic">{s.icon}</span>
                <p className="medium t-sm">{s.label}</p>
                <p><b style={{ color: 'var(--ig)', fontSize: 22 }}>{s.value}</b> <span className="medium">{s.unit}</span></p>
              </div>
            ))}
          </div>
        )}

        {cfg.chips && (
          <div className="row gap-8 wrap ig-chips">
            {cfg.chips.map((c, i) => (
              <button key={c} className={clsx('ig-chip', chip === i && 'active')} onClick={() => setChip(i)}>{c}</button>
            ))}
          </div>
        )}

        <div className="row gap-12 wrap">
          <label className="ig-search grow"><Search size={16} /><input placeholder={cfg.searchPh} /></label>
          <button className="btn btn-secondary"><Filter size={16} /> Фильтры</button>
          <button className="btn" style={{ background: 'var(--ig)', color: '#fff' }}><Plus size={16} /> {cfg.createLabel}</button>
        </div>

        <div className="table-wrap card">
          <table className="table">
            <thead><tr><th style={{ width: 36 }}><input type="checkbox" /></th>{cfg.columns.map((c) => <th key={c}>{c}</th>)}{cfg.actions && <th style={{ textAlign: 'right' }}>Action</th>}</tr></thead>
            <tbody>
              {pg.slice(cfg.rows).map((r, i) => (
                <tr key={i}>
                  <td><input type="checkbox" /></td>
                  {r.map((c, j) => <td key={j} className={j === 0 ? 'strong' : undefined}>{renderCell(c, j === 0 && cfg.columns[0] === 'Фото')}</td>)}
                  {cfg.actions && (
                    <td style={{ textAlign: 'right' }}>
                      <span className="row gap-8" style={{ justifyContent: 'flex-end' }}>
                        <button className="ig-act ok" aria-label="edit"><Pencil size={14} /></button>
                        <button className="ig-act no" aria-label="delete"><Trash2 size={14} /></button>
                      </span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card"><Pagination {...pg.bar(cfg.rows.length)} /></div>
      </section>
    </div>
  );
}

function renderCell(c: Cell, isPhoto: boolean) {
  if (typeof c === 'object' && 'badge' in c) return <Badge kind={c.kind}>{c.badge}</Badge>;
  if (typeof c === 'object' && 'link' in c) return <span style={{ color: 'var(--ig)', fontWeight: 500 }}>{c.link}</span>;
  if (typeof c === 'object' && 'img' in c) return <span className="row gap-12"><img className="ig-thumb" src={c.img} alt="" />{c.text}</span>;
  if (isPhoto) return <span className="ig-photo">{c}</span>;
  return c;
}
