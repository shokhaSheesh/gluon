import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import { Field, Input, Select } from '../../components/ui';
import { BankCardView } from '../../components/BankCardView';
import { BANK_LOGOS } from '../../assets';
import { slug, useMerchant, type BankCard, type BankTerm } from '../../lib/merchant';
import { useApp } from '../../lib/store';
import { LogoUpload } from './AdminForms';
import { Switch } from './AdminServices';
import '../user/banking.css';
import './merchant/merchant.css';

/** Rows of «label — value» typed by the admin. */
function RowsEditor({ rows, onChange, labelPh, valuePh, addText }: { rows: BankTerm[]; onChange: (r: BankTerm[]) => void; labelPh: string; valuePh: string; addText: string }) {
  const set = (i: number, patch: Partial<BankTerm>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="col gap-8">
      {rows.map((r, i) => (
        <div key={i} className="be-row">
          <Input value={r.label} onChange={(e) => set(i, { label: e.target.value })} placeholder={labelPh} />
          <Input value={r.value} onChange={(e) => set(i, { value: e.target.value })} placeholder={valuePh} />
          <button type="button" className="icon-btn sm" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Удалить"><X size={14} /></button>
        </div>
      ))}
      <button type="button" className="btn-link t-sm row gap-4" style={{ alignSelf: 'flex-start' }} onClick={() => onChange([...rows, { label: '', value: '' }])}><Plus size={14} /> {addText}</button>
    </div>
  );
}

const NEW: BankCard = { id: '', name: '', rating: 4.5, online: true, perk: '', terms: [{ label: 'Обслуживание', value: '' }, { label: 'Открытие счёта', value: '' }], products: [], active: true };

/** Gluon admin: create or edit a bank of «Предложения банков» on a full page, with the user's card preview. */
export default function AdminBankEdit() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const nav = useNavigate();
  const { toast } = useApp();
  const m = useMerchant();
  const bank = isNew ? undefined : m.banks.find((b) => b.id === id);
  const defs = m.bankProducts;
  const [f, setF] = useState<BankCard>(bank ? { ...bank, logo: bank.logo ?? BANK_LOGOS[bank.id]?.word } : NEW);
  const [err, setErr] = useState('');


  if (!isNew && !bank) return <div className="card empty-state">Банк не найден. <Link to="/admin/banks" className="btn-link">К списку банков</Link></div>;

  const setValue = (pid: string, key: string, value: string) => setF({ ...f, products: f.products.map((p) => (p.productId === pid ? { ...p, values: { ...p.values, [key]: value } } : p)) });
  const free = defs.filter((d) => !f.products.some((p) => p.productId === d.id));
  const clean = (rows: BankTerm[]) => rows.filter((r) => r.label.trim()).map((r) => ({ label: r.label.trim(), value: r.value.trim() }));
  const preview: BankCard = { ...f, terms: f.terms.filter((t) => t.label || t.value) };

  const save = () => {
    if (f.name.trim().length < 2) { setErr('Введите название банка'); window.scrollTo({ top: 0 }); toast('error', 'Проверьте поля'); return; }
    const bid = bank?.id ?? slug(f.name);
    if (!bank && m.banks.some((b) => b.id === bid)) { setErr('Такой банк уже есть'); window.scrollTo({ top: 0 }); return; }
    const b: BankCard = { ...f, id: bid, name: f.name.trim(), perk: f.perk.trim(), terms: clean(f.terms), products: f.products.filter((p) => defs.some((d) => d.id === p.productId)) };
    m.saveBank(b);
    m.log('gluon', 'admin', { section: 'partners', action: bank ? 'Изменил банк' : 'Добавил банк', target: b.name, details: b.products.map((p) => defs.find((d) => d.id === p.productId)?.name).join(', ') || 'без продуктов' });
    toast('success', bank ? 'Банк сохранён' : `${b.name} добавлен. Кабинет выдаётся в «Партнёры»`);
    nav('/admin/banks');
  };

  return (
    <div className="col gap-16">
      <div className="row between wrap gap-12">
        <div className="col gap-4">
          <Link to="/admin/banks" className="btn-link t-sm row gap-4"><ArrowLeft size={14} /> Банки</Link>
          <h1 className="h4">{isNew ? 'Новый банк' : bank!.name}</h1>
        </div>
        <div className="row gap-8">
          <button className="btn btn-secondary" onClick={() => nav('/admin/banks')}>Отмена</button>
          <button className="btn btn-primary" onClick={save}>{isNew ? 'Добавить банк' : 'Сохранить'}</button>
        </div>
      </div>

      <div className="bp-grid">
        <div className="col gap-16">
          <section className="card db-card col gap-16">
            <h3 className="medium">Основное</h3>
            <div className="row gap-16 wrap" style={{ alignItems: 'flex-start' }}>
              <Field label="Логотип"><LogoUpload value={f.logo} onChange={(logo) => setF({ ...f, logo })} wide /></Field>
              <div className="grow" style={{ minWidth: 240 }}>
                <Field label="Название банка" error={err}><Input value={f.name} onChange={(e) => { setF({ ...f, name: e.target.value }); setErr(''); }} placeholder="Например: Ipak Yuli Bank" error={!!err} /></Field>
              </div>
            </div>
            <div className="row gap-12 tm-two">
              <Field label="Рейтинг Gluon"><Input type="number" min={1} max={5} step={0.1} value={f.rating} onChange={(e) => setF({ ...f, rating: Math.min(5, Math.max(1, Number(e.target.value) || 1)) })} /></Field>
              <Field label="Открытие онлайн"><Select value={f.online ? 'yes' : 'no'} onChange={(v) => setF({ ...f, online: v === 'yes' })} options={[{ value: 'yes', label: 'Да' }, { value: 'no', label: 'Нет' }]} /></Field>
            </div>
            <Field label="Главное преимущество"><Input value={f.perk} onChange={(e) => setF({ ...f, perk: e.target.value })} placeholder="Например: 0% за переводы первые 3 месяца" /></Field>
            <div className="row between"><span className="t-sm">Показывать пользователям</span><Switch label="Показывать пользователям" on={f.active} onChange={(active) => setF({ ...f, active })} /></div>
          </section>

          <section className="card db-card col gap-12">
            <div className="col gap-4"><h3 className="medium">Условия на карточке</h3><span className="t-sm muted">Короткие строки под названием банка</span></div>
            <RowsEditor rows={f.terms} onChange={(terms) => setF({ ...f, terms })} labelPh="Название, напр. Обслуживание" valuePh="Значение, напр. Бесплатно" addText="Добавить условие" />
          </section>

          <section className="card db-card col gap-12">
            <div className="col gap-4"><h3 className="medium">Продукты</h3><span className="t-sm muted">Параметры попадают в таблицы сравнения под карточками</span></div>
            {f.products.map((p) => {
              const def = defs.find((d) => d.id === p.productId);
              if (!def) return null;
              return (
                <div key={p.productId} className="be-product">
                  <div className="row between gap-8">
                    <b className="t-sm">{def.name}</b>
                    <button type="button" className="icon-btn sm" onClick={() => setF({ ...f, products: f.products.filter((x) => x.productId !== p.productId) })} aria-label="Убрать продукт" title="Убрать продукт"><Trash2 size={14} color="var(--error)" /></button>
                  </div>
                  {def.params.map((prm) => (
                    <div key={prm.id} className="be-val">
                      <span className="t-sm muted">{prm.label}</span>
                      <Input value={p.values[prm.id] ?? ''} onChange={(e) => setValue(p.productId, prm.id, e.target.value)} placeholder="Значение" />
                    </div>
                  ))}
                  {!def.params.length && <p className="t-xs muted">У продукта нет параметров — добавьте их в «Продукты банков».</p>}
                </div>
              );
            })}
            {free.length > 0
              ? <Select value="" placeholder="Добавить продукт" onChange={(pid) => setF({ ...f, products: [...f.products, { productId: pid, values: {} }] })} options={free.map((d) => ({ value: d.id, label: d.name }))} />
              : <p className="t-xs muted">{defs.length ? 'Все продукты из справочника добавлены' : 'Справочник продуктов пуст — создайте продукты в «Продукты банков»'}</p>}
          </section>
        </div>

        <aside className="bp-preview">
          <span className="t-sm medium">Карточка у пользователя</span>
          <BankCardView b={{ ...preview, name: preview.name || 'Название банка', id: preview.id || 'new' }} />
          <p className="t-xs muted">Так банк выглядит в «Предложения банков». Кабинет банку выдаётся отдельно в «Партнёры».</p>
        </aside>
      </div>
    </div>
  );
}
