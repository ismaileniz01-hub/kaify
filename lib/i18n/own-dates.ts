/**
 * Chrome has no month and weekday names for these languages: it writes
 * "Wed, Dec 30" or "M12 30, Wed" instead. The words and the order come from CLDR.
 */
type Words = {
  /** Months next to a day, and alone where that differs. */
  months: string;
  monthsAlone?: string;
  monthsShort: string;
  /** Weekdays from Sunday on. */
  days: string;
  daysShort: string;
  daysNarrow: string;
  /** {w} weekday, {d} day, {m} month, {y} year. */
  dayMonth: string;
  dayMonthYear: string;
  monthYear: string;
  weekdayDay: string;
  /** {x} is the date without its weekday. */
  weekdayDate: string;
};

const WORDS: Record<string, Words> = {
  be: {
    months: "студзеня,лютага,сакавіка,красавіка,мая,чэрвеня,ліпеня,жніўня,верасня,кастрычніка,лістапада,снежня",
    monthsAlone: "студзень,люты,сакавік,красавік,май,чэрвень,ліпень,жнівень,верасень,кастрычнік,лістапад,снежань",
    monthsShort: "сту,лют,сак,кра,мая,чэр,ліп,жні,вер,кас,ліс,сне",
    days: "нядзеля,панядзелак,аўторак,серада,чацвер,пятніца,субота",
    daysShort: "нд,пн,аў,ср,чц,пт,сб",
    daysNarrow: "н,п,а,с,ч,п,с",
    dayMonth: "{d} {m}",
    dayMonthYear: "{d} {m} {y} г.",
    monthYear: "{m} {y}",
    weekdayDay: "{w}, {d}",
    weekdayDate: "{w}, {x}",
  },
  is: {
    months: "janúar,febrúar,mars,apríl,maí,júní,júlí,ágúst,september,október,nóvember,desember",
    monthsShort: "jan.,feb.,mar.,apr.,maí,jún.,júl.,ágú.,sep.,okt.,nóv.,des.",
    days: "sunnudagur,mánudagur,þriðjudagur,miðvikudagur,fimmtudagur,föstudagur,laugardagur",
    daysShort: "sun.,mán.,þri.,mið.,fim.,fös.,lau.",
    daysNarrow: "S,M,Þ,M,F,F,L",
    dayMonth: "{d}. {m}",
    dayMonthYear: "{d}. {m} {y}",
    monthYear: "{m} {y}",
    weekdayDay: "{w} {d}.",
    weekdayDate: "{w}, {x}",
  },
  mk: {
    months: "јануари,февруари,март,април,мај,јуни,јули,август,септември,октомври,ноември,декември",
    monthsShort: "јан.,фев.,мар.,апр.,мај,јун.,јул.,авг.,сеп.,окт.,ное.,дек.",
    days: "недела,понеделник,вторник,среда,четврток,петок,сабота",
    daysShort: "нед.,пон.,вто.,сре.,чет.,пет.,саб.",
    daysNarrow: "н,п,в,с,ч,п,с",
    dayMonth: "{d} {m}",
    dayMonthYear: "{d} {m} {y} г.",
    monthYear: "{m} {y} г.",
    weekdayDay: "{w}, {d}",
    weekdayDate: "{w}, {x}",
  },
  mt: {
    months: "Jannar,Frar,Marzu,April,Mejju,Ġunju,Lulju,Awwissu,Settembru,Ottubru,Novembru,Diċembru",
    monthsShort: "Jan,Fra,Mar,Apr,Mej,Ġun,Lul,Aww,Set,Ott,Nov,Diċ",
    days: "Il-Ħadd,It-Tnejn,It-Tlieta,L-Erbgħa,Il-Ħamis,Il-Ġimgħa,Is-Sibt",
    daysShort: "Ħad,Tne,Tli,Erb,Ħam,Ġim,Sib",
    daysNarrow: "Ħ,T,T,E,Ħ,Ġ,S",
    dayMonth: "{d} ta’ {m}",
    dayMonthYear: "{d} ta’ {m} {y}",
    monthYear: "{m} {y}",
    weekdayDay: "{w}, {d}",
    weekdayDate: "{w}, {x}",
  },
  yo: {
    months: "Oṣù Ṣẹ́rẹ́,Oṣù Èrèlè,Oṣù Ẹrẹ̀nà,Oṣù Ìgbé,Oṣù Ẹ̀bibi,Oṣù Òkúdu,Oṣù Agẹmọ,Oṣù Ògún,Oṣù Owewe,Oṣù Ọ̀wàrà,Oṣù Bélú,Oṣù Ọ̀pẹ̀",
    monthsShort: "Ṣẹ́rẹ́,Èrèlè,Ẹrẹ̀nà,Ìgbé,Ẹ̀bibi,Òkúdu,Agẹmọ,Ògún,Owewe,Ọ̀wàrà,Bélú,Ọ̀pẹ̀",
    days: "Àìkú,Ajé,Ìsẹ́gun,Ọjọ́rú,Ọjọ́bọ,Ẹtì,Àbámẹ́ta",
    daysShort: "Àìkú,Ajé,Ìsẹ́gun,Ọjọ́rú,Ọjọ́bọ,Ẹtì,Àbámẹ́ta",
    daysNarrow: "À,A,Ì,Ọ,Ọ,Ẹ,À",
    dayMonth: "{d} {m}",
    dayMonthYear: "{d} {m} {y}",
    monthYear: "{m} {y}",
    weekdayDay: "{w}, {d}",
    weekdayDate: "{w}, {x}",
  },
  az: {
    months: "yanvar,fevral,mart,aprel,may,iyun,iyul,avqust,sentyabr,oktyabr,noyabr,dekabr",
    monthsShort: "yan,fev,mar,apr,may,iyn,iyl,avq,sen,okt,noy,dek",
    days: "bazar,bazar ertəsi,çərşənbə axşamı,çərşənbə,cümə axşamı,cümə,şənbə",
    daysShort: "B.,B.e.,Ç.a.,Ç.,C.a.,C.,Ş.",
    daysNarrow: "B,B,Ç,Ç,C,C,Ş",
    dayMonth: "{d} {m}",
    dayMonthYear: "{d} {m} {y}",
    monthYear: "{m} {y}",
    weekdayDay: "{d}, {w}",
    weekdayDate: "{x}, {w}",
  },
  bs: {
    months: "januar,februar,mart,april,maj,juni,juli,august,septembar,oktobar,novembar,decembar",
    monthsShort: "jan,feb,mar,apr,maj,jun,jul,aug,sep,okt,nov,dec",
    days: "nedjelja,ponedjeljak,utorak,srijeda,četvrtak,petak,subota",
    daysShort: "ned,pon,uto,sri,čet,pet,sub",
    daysNarrow: "n,p,u,s,č,p,s",
    dayMonth: "{d}. {m}",
    dayMonthYear: "{d}. {m} {y}.",
    monthYear: "{m} {y}.",
    weekdayDay: "{w}, {d}.",
    weekdayDate: "{w}, {x}",
  },
  kk: {
    months: "қаңтар,ақпан,наурыз,сәуір,мамыр,маусым,шілде,тамыз,қыркүйек,қазан,қараша,желтоқсан",
    monthsShort: "қаң.,ақп.,нау.,сәу.,мам.,мау.,шіл.,там.,қыр.,қаз.,қар.,жел.",
    days: "жексенбі,дүйсенбі,сейсенбі,сәрсенбі,бейсенбі,жұма,сенбі",
    daysShort: "жс,дс,сс,ср,бс,жм,сб",
    daysNarrow: "Ж,Д,С,С,Б,Ж,С",
    dayMonth: "{d} {m}",
    dayMonthYear: "{y} ж. {d} {m}",
    monthYear: "{y} ж. {m}",
    weekdayDay: "{d}, {w}",
    weekdayDate: "{x}, {w}",
  },
};

const HANDLED = new Set(["weekday", "day", "month", "year"]);

/** The date in one of the languages above; null when the browser can write it itself. */
export function ownDate(date: Date, lang: string, options: Intl.DateTimeFormatOptions = {}): string | null {
  const words = WORDS[lang];
  const { weekday, day, month, year } = options;
  const named = Boolean(weekday) || month === "long" || month === "short";
  if (!words || !named || Number.isNaN(date.getTime())) return null;
  if (Object.entries(options).some(([key, value]) => value !== undefined && !HANDLED.has(key))) return null;

  const pick = (list: string, index: number) => list.split(",")[index] ?? "";
  const w = weekday
    ? pick(weekday === "long" ? words.days : weekday === "short" ? words.daysShort : words.daysNarrow, date.getDay())
    : "";
  if (!day && !month && !year) return w;

  const monthNames =
    month === "short" ? words.monthsShort : day ? words.months : (words.monthsAlone ?? words.months);
  const fill = (pattern: string) =>
    pattern
      .replace("{w}", w)
      .replace("{d}", String(date.getDate()))
      .replace("{m}", pick(monthNames, date.getMonth()))
      .replace("{y}", String(date.getFullYear()));

  if (!month) return day && w && !year ? fill(words.weekdayDay) : null;
  const pattern = day ? (year ? words.dayMonthYear : words.dayMonth) : year ? words.monthYear : "{m}";
  return w ? words.weekdayDate.replace("{w}", w).replace("{x}", fill(pattern)) : fill(pattern);
}
