import { msg, type Msg } from "~/i18n/message";

/**
 * Maps spreadsheet headers (e.g. a Google Forms export) to registration
 * fields by fuzzy matching. See docs/DESIGN.md §5 for the assumed form.
 */

const FIELDS = [
  "firstName",
  "lastName",
  "fullName",
  "gender",
  "country",
  "email",
  "emergencyName",
  "emergencyPhone",
  "s1Discipline",
  "s1Ap",
  "s1Pb",
  "s1DiveTime",
  "s2Discipline",
  "s2Ap",
  "s2Pb",
  "s2DiveTime",
] as const;

export type FieldKey = (typeof FIELDS)[number];
/** Field → column index */
export type Mapping = Partial<Record<FieldKey, number>>;

export const FIELD_KEYS: FieldKey[] = [...FIELDS];

/** "Start 2", or "Day 2" when the form has one section per day. */
export const slotName = (n: 1 | 2, byDay: boolean): Msg => msg(byDay ? "slot.day" : "slot.start", { n });

/** A field's name in the Columns panel: "Country", "Start 2 – AP", "Day 2 – AP". */
export function fieldName(key: FieldKey, byDay: boolean): Msg {
  const start = /^s([12])(.+)$/.exec(key);
  if (!start) return msg(`field.${key as PersonField}`);
  return msg(`field.${start[2] as StartField}`, { where: slotName(start[1] === "2" ? 2 : 1, byDay) });
}

/** Lowercase words without accents: "Persönliche Bestleistung (m)" → "personliche bestleistung m". */
const norm = (h: string) =>
  h
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9#]+/g, " ")
    .trim();

/**
 * "Start 2", "Day 2", "Second dive" → 2. Also used for the day picker.
 * Headers are matched in English and German ("Tag 2", "2. Tauchgang", "Zweiter Start"),
 * whatever the app's language: the form's may be another.
 */
export function startNumberOf(header: string): 1 | 2 | null {
  const h = norm(header);
  if (/\b(start|dive|attempt|discipline|day)\s*(no|number|#)?\s*(2|two)\b|\b(2nd|second)\b/.test(h)) return 2;
  if (/\b(tag|tauchgang|versuch|disziplin)\s*(nr|nummer|#)?\s*2\b|\b2 (start|tag|tauchgang|versuch|disziplin)\b|\bzweite[nrs]?\b/.test(h)) return 2;
  if (/\b(start|dive|attempt|discipline|day)\s*(no|number|#)?\s*(1|one)\b|\b(1st|first)\s+(start|dive|attempt|discipline|day)\b/.test(h)) return 1;
  if (/\b(tag|tauchgang|versuch|disziplin)\s*(nr|nummer|#)?\s*1\b|\b(1|erste[nrs]?) (start|tag|tauchgang|versuch|disziplin)\b/.test(h)) return 1;
  // "第二天", "第 2 項", "項目二"
  const zh = /第\s*([一二12])\s*[天日項项個个次輪轮潛潜場场]|(?:項目|项目|比賽日|比赛日)\s*([一二12])(?!\d)/.exec(header);
  if (zh) return /[二2]/.test(zh[1] ?? zh[2]) ? 2 : 1;
  return null;
}

type StartField = "Discipline" | "Ap" | "Pb" | "DiveTime";
type PersonField = Exclude<FieldKey, `s${1 | 2}${StartField}`>;

/** The field a header names, with start fields left unnumbered. */
function headerField(header: string): PersonField | StartField | null {
  // Chinese first: in "PB 日期" it's the Chinese that says it isn't the PB.
  const zh = chineseField(header);
  if (zh) return zh === "other" ? null : zh;

  const h = norm(header);
  if (!h ||/^(timestamp|zeitstempel)$|\bsubmitted\b/.test(h)) return null;

  if (/\bemergency\b|\bice\b|\bnotfall/.test(h)) {
    return !/\bname\b/.test(h) && /\b(phone|number|tel|telephone|mobile|cell)\b|telefon|handy|mobil|nummer/.test(h)
      ? "emergencyPhone"
      : "emergencyName";
  }

  // "Personal Best Date", "Conditions of Personal Best": not the PB itself.
  if (/\b(date|conditions?|location|where|notes?)\b/.test(h)) return null;
  if (/\b(datum|bedingungen|ort|wo|notiz(en)?|[ab][en]merkung(en)?)\b/.test(h)) return null;

  if (/\bpb\b|personal best|\bpersonal record\b/.test(h)) return "Pb";
  if (/\bap\b|\bannounce(d|ment)?\b/.test(h)) return "Ap";
  if (/\bdiscipline\b/.test(h)) return "Discipline";
  if (/\bdive time\b|\bduration\b|\btime\b/.test(h)) return "DiveTime";

  if (/\bfirst name\b|\bfirstname\b|\bgiven name\b/.test(h)) return "firstName";
  if (/\blast name\b|\blastname\b|\bsurname\b|\bfamily name\b/.test(h)) return "lastName";
  if (/\be ?mail\b/.test(h)) return "email";
  if (/\bgender\b|\bsex\b/.test(h)) return "gender";
  if (/\bcountry\b|\bnationality\b|\bnation\b/.test(h)) return "country";
  if (/\bname\b/.test(h) && !/\b(club|team|coach|instructor|vereins?|trainers?|tauchschule)\b/.test(h)) return "fullName";
  return germanField(h);
}

/** The same for German headers. `h` has no accents: "nationalitat". */
function germanField(h: string): PersonField | StartField | null {
  if (/\bbest(leistung|zeit|weite|tiefe)\b/.test(h)) return "Pb";
  if (/\b(an(gekundigt|gesagt)\w*|ansage|ankundigung)\b/.test(h)) return "Ap";
  if (/\bdisziplin(en)?\b/.test(h)) return "Discipline";
  if (/\b(tauchzeit|tauchdauer|dauer|zeit)\b/.test(h)) return "DiveTime";

  if (/\bvor(name)? (und )?(nach|familien|zu)name\b/.test(h)) return "fullName";
  if (/\bvorname\b/.test(h)) return "firstName";
  if (/\b(nach|familien|zu)name\b/.test(h)) return "lastName";
  if (/\bgeschlecht\b/.test(h)) return "gender";
  if (/\b(land|herkunftsland|nationalitat|staatsangehorigkeit|staatsburgerschaft)\b/.test(h)) return "country";
  return null;
}

/**
 * The same for Chinese headers, in Traditional or Simplified characters, with
 * or without English beside them ("姓名 Name"). "other" is a known question the
 * app has no use for; null leaves it to the English and German words.
 */
function chineseField(header: string): PersonField | StartField | "other" | null {
  if (!/\p{Script=Han}/u.test(header)) return null;
  if (/緊急|紧急/.test(header)) {
    return !/姓名|名稱|名称/.test(header) && /電話|电话|手提|手機|手机|號碼|号码/.test(header) ? "emergencyPhone" : "emergencyName";
  }
  if (/時間戳|时间戳|日期|地點|地点|條件|条件|備註|备注|附註|附注|教練|教练|導師|导师|屬會|属会|會名|俱樂部|俱乐部|學校|学校|別稱|别称|暱稱|昵称/.test(header)) return "other";

  if (/個人最佳|个人最佳|最佳成績|最佳成绩|個人[紀記]錄|个人[纪记]录/.test(header)) return "Pb";
  if (/預報|预报|申報|申报|預告|预告|宣告/.test(header)) return "Ap";
  if (/(潛水|潜水|下潛|下潜|閉氣|闭气|預計|预计)(所需)?(時間|时间)|潛時|潜时|時長|时长|^\s*(時間|时间)/.test(header)) return "DiveTime";
  if (/項目|项目/.test(header) && !/\b(ap|pb)\b/i.test(header)) return "Discipline";

  if (/姓名|全名/.test(header)) return "fullName";
  if (/姓氏|^\s*(中文|英文)?姓(?!\p{Script=Han})/u.test(header)) return "lastName";
  if (/名字|^\s*(中文|英文)?名(?!\p{Script=Han})/u.test(header)) return "firstName";
  if (/性別|性别/.test(header)) return "gender";
  if (/(國家|国家)(?!隊|队|[紀記]錄|[纪记]录)|國籍|国籍|代表地區|代表地区/.test(header)) return "country";
  if (/電郵|电邮|電子郵件|电子邮件|郵箱|邮箱/.test(header)) return "email";
  return null;
}

const isStartField = (f: string): f is StartField =>
  f === "Discipline" || f === "Ap" || f === "Pb" || f === "DiveTime";

/** Classifies one header on its own, or returns null when it isn't a known field. */
export function classifyHeader(header: string): FieldKey | null {
  const field = headerField(header);
  if (!field || !isStartField(field)) return field;
  return `s${startNumberOf(header) ?? 1}${field}`;
}

/** A results file's columns. `private` ones (contact details, birth dates) are never shown. */
export type ResultField =
  | "name"
  | "firstName"
  | "lastName"
  | "gender"
  | "country"
  | "discipline"
  | "ap"
  | "pb"
  | "time"
  | "rp"
  | "card"
  | "notes"
  | "points"
  | "rank"
  | "private";

/** Classifies a results file's header: the Results and Judge sheets' own headers, and common variants. */
export function resultField(header: string): ResultField | null {
  const h = norm(header);
  if (/^timestamp$|\b(phone|mobile|telephone|birth|dob|medical|address)\b/.test(h)) return "private";
  if (/^zeitstempel$|telefon|\bhandy|\bmobilnummer\b|\bgeburt|\b(anschrift|adresse)\b|\bmedizin/.test(h)) return "private";
  if (/^rp\b|^reali[sz]ed performance\b/.test(h)) return "rp";
  if (/^(card|card colou?r|result|karte)$/.test(h)) return "card";
  if (/^(notes?|remarks?|comments?|penalty|penalties|[ab][en]merkung(en)?)$/.test(h)) return "notes";
  if (/^(points?|pts|score|punkte)$/.test(h)) return "points";
  if (/^(rank|ranking|place|rang|platz|platzierung)$/.test(h)) return "rank";
  if (/^(dive )?time$|^(tauch)?zeit$/.test(h)) return "time";
  if (h === "disc" || h === "disp") return "discipline";
  // Chinese, without its spaces and any English or signs beside it.
  const zh = header.replace(/[^\p{Script=Han}]/gu, "");
  if (/時間戳|时间戳|電話|电话|手提|手機|手机|地址|出生|醫療|医疗|健康/.test(zh)) return "private";
  if (/^(實際|实际)(成績|成绩|表現|表现)$/.test(zh)) return "rp";
  if (/^([卡咭牌]|卡片|[卡咭牌](色|顏色|颜色)|裁決|裁决|判決|判决)$/.test(zh)) return "card";
  if (/^(備註|备注|附註|附注|罰則|罚则|處罰|处罚)$/.test(zh)) return "notes";
  if (/^(分數|分数|得分|積分|积分)$/.test(zh)) return "points";
  if (/^(名次|排名)$/.test(zh)) return "rank";
  if (/^(潛水|潜水)?(時間|时间)$/.test(zh)) return "time";
  const field = headerField(header);
  switch (field) {
    case "fullName":
      return "name";
    case "email":
    case "emergencyName":
    case "emergencyPhone":
      return "private";
    case "Discipline":
      return "discipline";
    case "Ap":
      return "ap";
    case "Pb":
      return "pb";
    case "DiveTime":
      return null;
    default:
      return field;
  }
}

/** A header row with a name and an RP column: results, not sign-ups. */
export function isResultsHeader(headers: string[]): boolean {
  const fields = headers.map(resultField);
  return fields.includes("rp") && fields.some((f) => f === "name" || f === "firstName" || f === "lastName");
}

/**
 * First matching column wins for each field. A header that names a start
 * ("Start 2", "Day 2") opens that start's section, even when its field isn't
 * recognised, and unnumbered start columns after it belong to that section:
 * `Day 2 Discipline, Personal Best, Dive Time` all map to start 2.
 */
export function autoMap(headers: string[]): Mapping {
  const mapping: Mapping = {};
  let section: 1 | 2 = 1;
  headers.forEach((header, i) => {
    section = startNumberOf(header) ?? section;
    const field = headerField(header);
    if (!field) return;
    const key: FieldKey = isStartField(field) ? `s${section}${field}` : field;
    if (mapping[key] === undefined) mapping[key] = i;
  });
  // A form can ask for the name in both (中文全名, 英文全名): the sheets are in English, so that one is used.
  const both = headers.some((h) => /中文/.test(h) && headerField(h) === "fullName");
  const english = both ? headers.findIndex((h) => /英文|\benglish\b/i.test(h) && headerField(h) === "fullName") : -1;
  if (english >= 0) mapping.fullName = english;
  // 名字 on its own is the whole name, not the given name.
  if (mapping.lastName === undefined && mapping.fullName === undefined && /名字/.test(headers[mapping.firstName ?? -1] ?? "")) {
    mapping.fullName = mapping.firstName;
    delete mapping.firstName;
  }
  // A file with only the second section (e.g. a "Day 2" tab) is one start.
  if (!START_FIELDS.some((f) => mapping[`s1${f}`] !== undefined)) {
    for (const f of START_FIELDS) {
      if (mapping[`s2${f}`] === undefined) continue;
      mapping[`s1${f}`] = mapping[`s2${f}`];
      delete mapping[`s2${f}`];
    }
  }
  if (mapping.firstName !== undefined && mapping.lastName !== undefined) {
    delete mapping.fullName;
  }
  return mapping;
}

/** Fields every row needs; when one has no column, every row fails. */
export function missingRequired(mapping: Mapping): RequiredField[] {
  const has = (k: FieldKey) => mapping[k] !== undefined;
  const missing: RequiredField[] = [];
  if (!has("fullName") && !has("firstName") && !has("lastName")) missing.push("fullName");
  if (!has("s1Discipline")) missing.push("s1Discipline");
  if (!has("s1Ap")) missing.push("s1Ap");
  return missing;
}

export type RequiredField = "fullName" | "s1Discipline" | "s1Ap";

const START_FIELDS = ["Discipline", "Ap", "Pb", "DiveTime"] as const;

/** True when any start-2 column is mapped. */
export const hasStart2 = (mapping: Mapping) =>
  START_FIELDS.some((f) => mapping[`s2${f}`] !== undefined);

/**
 * True when the form numbers its sections by day (one start list per day),
 * otherwise the starts are two starts on one day.
 */
export const numbersDays = (headers: string[]): boolean => headers.some((h) => /\bday\s*(1|2|one|two)\b|\btag\s*[12]\b|\b[12]\.\s*tag\b|第\s*[一二12]\s*[天日]|(比賽日|比赛日)\s*[一二12]/i.test(h));

/** Keeps one start's columns as start 1, for importing one day of a two-day form. */
export function selectStart(mapping: Mapping, n: 1 | 2): Mapping {
  const out: Mapping = { ...mapping };
  for (const f of START_FIELDS) {
    if (n === 2) {
      if (mapping[`s2${f}`] === undefined) delete out[`s1${f}`];
      else out[`s1${f}`] = mapping[`s2${f}`];
    }
    delete out[`s2${f}`];
  }
  return out;
}

/** Mapping ↔ URL search params (`m.firstName=2`), so the preview is GET-able. */
export function mappingFromParams(params: URLSearchParams, columnCount: number): Mapping | null {
  if (!params.has("mapped")) return null;
  const mapping: Mapping = {};
  for (const key of FIELD_KEYS) {
    const raw = params.get(`m.${key}`);
    if (raw === null || raw === "") continue;
    const i = Number(raw);
    if (Number.isInteger(i) && i >= 0 && i < columnCount) mapping[key] = i;
  }
  return mapping;
}
