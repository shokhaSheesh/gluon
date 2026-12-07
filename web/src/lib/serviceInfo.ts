import { SERVICES } from '../data/mock';
import { LOGO_BY_NAME } from '../assets';
import { accountsOf, openInOf, signInOf, useMerchant, type CatalogService, type Lang } from './merchant';

export const EMPTY: Record<Lang, string> = { ru: '', uz: '' };

/** Demo video (official Billz promo) — placeholder until each service sends its own. */
const DEMO_VIDEO = 'https://www.youtube.com/watch?v=ow2fgCwTLD8';

/** Demo descriptions and videos of the built-in services (admin can rewrite them). */
const ABOUT: Record<string, Record<Lang, string>> = {
  billz: {
    ru: '<p><b>Billz</b> — POS-система для розницы: касса, склад, клиенты и финансы в одной программе.</p><ul><li>Продажи и остатки по всем магазинам в реальном времени</li><li>Программа лояльности и база клиентов</li><li>Отчёты по выручке, марже и сотрудникам</li></ul><p>После подключения чеки и остатки приходят в <u>Gluon Архив</u> и дашборд.</p>',
    uz: '<p><b>Billz</b> — chakana savdo uchun POS-tizim: kassa, ombor, mijozlar va moliya bitta dasturda.</p><ul><li>Barcha do‘konlar bo‘yicha savdo va qoldiqlar real vaqtda</li><li>Sodiqlik dasturi va mijozlar bazasi</li><li>Tushum, marja va xodimlar bo‘yicha hisobotlar</li></ul><p>Ulangandan so‘ng cheklar va qoldiqlar <u>Gluon Arxiv</u> va dashboardga tushadi.</p>',
  },
  salomsavdo: {
    ru: '<p><b>Salom Savdo</b> — касса и учёт продаж для магазинов у дома.</p><ul><li>Весовые товары через умные весы</li><li>Склад, приход и списание товара</li><li>Долги покупателей и поставщикам</li></ul><p>Чеки и остатки сразу попадают в Gluon Архив.</p>',
    uz: '<p><b>Salom Savdo</b> — mahalla do‘konlari uchun kassa va savdo hisobi.</p><ul><li>Aqlli tarozilar orqali tortiladigan tovarlar</li><li>Ombor, tovar kirimi va hisobdan chiqarish</li><li>Xaridor va yetkazib beruvchilar qarzlari</li></ul><p>Cheklar va qoldiqlar darhol Gluon Arxivga tushadi.</p>',
  },
  robohub: {
    ru: '<p><b>RoboHub</b> — одна панель для заказов из Telegram-бота, сайта и агрегаторов доставки.</p><ul><li>Все заказы в одном окне</li><li>Меню и стоп-лист для всех каналов сразу</li><li>Статистика по каналам продаж</li></ul>',
    uz: '<p><b>RoboHub</b> — Telegram-bot, sayt va yetkazib berish agregatorlaridan buyurtmalar uchun yagona panel.</p><ul><li>Barcha buyurtmalar bitta oynada</li><li>Barcha kanallar uchun menyu va stop-list</li><li>Savdo kanallari bo‘yicha statistika</li></ul>',
  },
  clockster: {
    ru: '<p><b>Clockster</b> — HR-платформа: учёт сотрудников, приходов и уходов.</p><ul><li>Отметки по Face ID и геолокации</li><li>Графики работы и табель</li><li>Опоздания и переработки в отчётах</li></ul><p>Табель за месяц сохраняется в Gluon Архиве.</p>',
    uz: '<p><b>Clockster</b> — HR-platforma: xodimlar, kelish va ketish hisobi.</p><ul><li>Face ID va geolokatsiya orqali belgilash</li><li>Ish jadvallari va tabel</li><li>Hisobotlarda kechikishlar va qo‘shimcha ish soatlari</li></ul><p>Oylik tabel Gluon Arxivda saqlanadi.</p>',
  },
  delever: {
    ru: '<p><b>Delever</b> — система управления доставкой.</p><ul><li>Курьеры и зоны доставки на карте</li><li>Заказы и их статусы в реальном времени</li><li>Аналитика по времени и стоимости доставки</li></ul>',
    uz: '<p><b>Delever</b> — yetkazib berishni boshqarish tizimi.</p><ul><li>Kuryerlar va yetkazib berish hududlari xaritada</li><li>Buyurtmalar va ularning holati real vaqtda</li><li>Yetkazib berish vaqti va narxi bo‘yicha tahlil</li></ul>',
  },
};
const VIDEO: Record<string, Record<Lang, string>> = Object.fromEntries(Object.keys(ABOUT).map((id) => [id, { ru: DEMO_VIDEO, uz: DEMO_VIDEO }]));

/** The service as shown to admin and users: built-in (data/mock) merged with what admin saved. */
export function useServiceInfo(id?: string): CatalogService | undefined {
  const m = useMerchant();
  const base = SERVICES.find((s) => s.id === id);
  const own = (m.catalog ?? []).find((x) => x.id === id);
  if (own) return { ...own, signIn: signInOf(own), openIn: openInOf(own), accounts: accountsOf(own), about: own.about ?? ABOUT[own.id] ?? EMPTY, video: own.video ?? VIDEO[own.id] ?? EMPTY };
  return base && { id: base.id, name: base.name, type: base.type, description: base.description, color: base.color, logo: LOGO_BY_NAME[base.name], signIn: signInOf(base), openIn: openInOf(base), accounts: accountsOf(base), about: ABOUT[base.id] ?? EMPTY, video: VIDEO[base.id] ?? EMPTY };
}
