import { LOCALE_PICKER_OPTIONS } from "@/lib/i18n/locale-picker";
import { DEVICE_TAG_ALIASES } from "@/lib/i18n/device-tags";
import { LANG_WAIT_CLASS } from "@/lib/i18n/lang-wait";

/**
 * Pages are built once, in English. For a reader of another language this
 * script runs before the first paint: it sets the language and direction of
 * the document and keeps the page hidden until LangProvider has the texts, so
 * nobody sees English for a moment. It gives up by itself after LANG_WAIT_MS.
 */
export const LANG_WAIT_MS = 1_500;

const CODES = LOCALE_PICKER_OPTIONS.map((option) => option.code);

export const LANG_BOOT_SCRIPT = `(function(){try{
var C=${JSON.stringify(CODES)},A=${JSON.stringify(DEVICE_TAG_ALIASES)},d=document.documentElement;
function f(t){t=String(t||"").toLowerCase().replace(/_/g,"-");var p=t.split("-")[0],w=[t,p,String(A[p]||"").toLowerCase()];
for(var i=0;i<3;i++)for(var j=0;j<C.length;j++)if(w[i]&&C[j].toLowerCase()===w[i])return C[j];return""}
var s="";try{s=localStorage.getItem("kaify-lang")||""}catch(e){}
var l=C.indexOf(s)>=0?s:"",n=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language];
for(var i=0;!l&&i<n.length;i++)l=f(n[i]);
if(!l||l==="en")return;
d.lang=l;if(/^(ar|he|fa|ur)$/.test(l))d.dir="rtl";
d.classList.add("${LANG_WAIT_CLASS}");setTimeout(function(){d.classList.remove("${LANG_WAIT_CLASS}")},${LANG_WAIT_MS});
}catch(e){}})();`;

/** CSP hash of LANG_BOOT_SCRIPT; tests/ui/lang-boot.test.ts keeps it right. */
export const LANG_BOOT_CSP_HASH = "sha256-yj8OiSiqAlpdr9oCx+2J8qcz7CMU5PiFE7LRu03C1po=";
