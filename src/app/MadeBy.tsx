/** Credit for the maker, linking to their LinkedIn, and a WhatsApp contact (opens a chat with a starter message). */
export const MAKER = {
  name: 'Teja',
  url: 'https://www.linkedin.com/in/pranav-teja-manchikatla/',
  whatsapp: `https://wa.me/917207684757?text=${encodeURIComponent('Hi Teja, about dontbunk: ')}`,
};

/** The footer credit: one centred row, "Made by Teja · Found a problem?". */
export function MadeBy() {
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-2.5 text-[13px] text-faint">
      <a href={MAKER.url} target="_blank" rel="noopener noreferrer" className="btn-quiet-muted text-[13px]">
        Made by {MAKER.name}<span className="sr-only"> (opens LinkedIn in a new tab)</span>
      </a>
      <span aria-hidden="true">·</span>
      <a href={MAKER.whatsapp} target="_blank" rel="noopener noreferrer" className="btn-quiet-muted text-[13px]">
        Found a problem?<span className="sr-only"> Message on WhatsApp (opens in a new tab)</span>
      </a>
    </p>
  );
}
