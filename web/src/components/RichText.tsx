import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Bold, Heading2, Italic, Link2, List, ListOrdered, RemoveFormatting, Strikethrough, Underline } from 'lucide-react';

const TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'P', 'BR', 'DIV', 'UL', 'OL', 'LI', 'H2', 'H3', 'A', 'SPAN']);

/** Keep only the formatting the editor can make (no scripts, styles or event attributes). */
export function sanitizeHtml(html: string) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const walk = (el: Element) => {
    [...el.children].forEach((c) => {
      if (c.tagName === 'SCRIPT' || c.tagName === 'STYLE') { c.remove(); return; }
      if (!TAGS.has(c.tagName)) { walk(c); c.replaceWith(...[...c.childNodes]); return; }
      [...c.attributes].forEach((a) => { if (!(c.tagName === 'A' && a.name === 'href')) c.removeAttribute(a.name); });
      if (c.tagName === 'A') {
        const href = c.getAttribute('href') ?? '';
        if (!/^https?:\/\//i.test(href)) c.removeAttribute('href');
        c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener noreferrer');
      }
      walk(c);
    });
  };
  const root = doc.body.firstElementChild!;
  walk(root);
  return root.innerHTML;
}
/** Text without tags — to check that a description is not empty. */
export const plainText = (html = '') => new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? '';

const TOOLS = [
  { cmd: 'bold', icon: Bold, label: 'Жирный (Ctrl+B)' },
  { cmd: 'italic', icon: Italic, label: 'Курсив (Ctrl+I)' },
  { cmd: 'underline', icon: Underline, label: 'Подчёркнутый (Ctrl+U)' },
  { cmd: 'strikeThrough', icon: Strikethrough, label: 'Зачёркнутый' },
  null,
  { cmd: 'heading', icon: Heading2, label: 'Заголовок' },
  { cmd: 'insertUnorderedList', icon: List, label: 'Маркированный список' },
  { cmd: 'insertOrderedList', icon: ListOrdered, label: 'Нумерованный список' },
  { cmd: 'link', icon: Link2, label: 'Ссылка' },
  null,
  { cmd: 'removeFormat', icon: RemoveFormatting, label: 'Убрать форматирование' },
] as const;

/** Small WYSIWYG editor: bold, italic, underline, strike, heading, lists, link. Value is HTML. */
export function RichTextEditor({ value, onChange, placeholder, error, maxLength = 3000 }: { value: string; onChange: (html: string) => void; placeholder?: string; error?: boolean; maxLength?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<Record<string, boolean>>({});
  const [len, setLen] = useState(() => plainText(value).length);

  // set content from outside only when it differs (typing keeps the caret)
  useEffect(() => { if (ref.current && ref.current.innerHTML !== value) ref.current.innerHTML = value; setLen(plainText(value).length); }, [value]);

  const sync = () => {
    const el = ref.current; if (!el) return;
    if (!el.innerText.trim() && !el.querySelector('li')) el.innerHTML = ''; // keep the placeholder visible after clearing
    const html = el.innerText.trim() ? sanitizeHtml(el.innerHTML) : '';
    setLen(el.innerText.trim().length);
    onChange(html);
  };
  const refresh = () => setActive(Object.fromEntries(['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList'].map((c) => [c, document.queryCommandState(c)])));
  const run = (cmd: string) => {
    ref.current?.focus();
    if (cmd === 'heading') {
      const cur = String(document.queryCommandValue('formatBlock')).toLowerCase();
      document.execCommand('formatBlock', false, cur === 'h3' ? 'p' : 'h3');
    } else if (cmd === 'link') {
      const url = window.prompt('Ссылка (https://…)', 'https://');
      if (url && /^https?:\/\/\S+$/i.test(url)) document.execCommand('createLink', false, url);
    } else document.execCommand(cmd);
    refresh(); sync();
  };

  return (
    <div className={clsx('rte', error && 'error')}>
      <div className="rte-bar" role="toolbar" aria-label="Форматирование">
        {TOOLS.map((t, i) => t === null
          ? <span key={i} className="rte-sep" />
          : <button key={t.cmd} type="button" className={clsx('rte-btn', active[t.cmd] && 'on')} title={t.label} aria-label={t.label} onMouseDown={(e) => { e.preventDefault(); run(t.cmd); }}><t.icon size={15} /></button>)}
        <span className={clsx('t-xs rte-count', len > maxLength && 'over')}>{len} / {maxLength}</span>
      </div>
      <div ref={ref} className="rte-area rich" contentEditable suppressContentEditableWarning data-placeholder={placeholder}
        onInput={sync} onKeyUp={refresh} onMouseUp={refresh} onBlur={sync}
        onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }} />
    </div>
  );
}

/** Read-only formatted text made in the editor. */
export function RichTextView({ html, empty = 'Описание не добавлено' }: { html?: string; empty?: string }) {
  if (!plainText(html)) return <p className="t-sm muted">{empty}</p>;
  return <div className="rich" dangerouslySetInnerHTML={{ __html: sanitizeHtml(html!) }} />;
}

/** Video id from youtube.com/watch?v=, youtu.be/, /shorts/, /embed/ links; null if it is not a YouTube link. */
export function youtubeId(url = ''): string | null {
  const m = url.trim().match(/^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?:[?&#/].*)?$/i);
  return m ? m[1] : null;
}

export function YouTubeEmbed({ url, title }: { url?: string; title: string }) {
  const id = youtubeId(url);
  if (!id) return <div className="yt-empty t-sm muted">Видео не добавлено</div>;
  return (
    <div className="yt">
      <iframe src={`https://www.youtube-nocookie.com/embed/${id}`} title={title} allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen loading="lazy" />
    </div>
  );
}
