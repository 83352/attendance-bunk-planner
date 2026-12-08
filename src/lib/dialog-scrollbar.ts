/**
 * A modal dialog holds the page still behind it (`html:has(dialog:modal)` in tokens.css), which hides a classic
 * scrollbar (Windows, Linux): the page would widen by the scrollbar and move sideways behind the scrim. Just
 * before a dialog opens, while that scrollbar is still drawn, this keeps its width as `--scrollbar-width` on
 * <html>, and tokens.css holds the page at its old width with it. Overlay scrollbars (phones, Macs) measure 0.
 * A dialog opened over another keeps the width the first one found. Runs in <head>, before anything can open.
 */
export const dialogScrollbarScript = `document.addEventListener('beforetoggle',function(e){try{`
  + `var d=document.documentElement;if(e.newState==='open'&&e.target instanceof HTMLDialogElement`
  + `&&!document.querySelector('dialog:modal'))d.style.setProperty('--scrollbar-width',`
  + `Math.max(0,innerWidth-d.clientWidth)+'px')}catch(x){}},true)`;
