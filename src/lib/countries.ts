/**
 * Country → IOC code ("Canada" → CAN), as AIDA start lists and results show
 * nationality, or back to one full name. Registrations keep what was typed;
 * starts (list, sheets, exports) get the code or the name, per the
 * `countryFormat` setting. A value the table doesn't know is kept as typed
 * and flagged on Athletes, where the organizer can type the code.
 *
 * Each entry: IOC code → names and common spellings. Matching ignores case,
 * accents, punctuation and a leading "the".
 */

// Europe
const EUROPE: Record<string, string[]> = {
  ALB: ["Albania"],
  AND: ["Andorra"],
  ARM: ["Armenia"],
  AUT: ["Austria", "Austrian"],
  AZE: ["Azerbaijan"],
  BEL: ["Belgium", "Belgian"],
  BIH: ["Bosnia and Herzegovina", "Bosnia"],
  BLR: ["Belarus"],
  BUL: ["Bulgaria", "Bulgarian", "BGR"],
  CRO: ["Croatia", "Croatian", "Hrvatska", "HRV"],
  CYP: ["Cyprus"],
  CZE: ["Czech Republic", "Czechia", "Czech"],
  DEN: ["Denmark", "Danish", "DNK"],
  ESP: ["Spain", "Spanish", "España"],
  EST: ["Estonia", "Estonian"],
  FIN: ["Finland", "Finnish"],
  FRA: ["France", "French"],
  GBR: ["Great Britain", "United Kingdom", "UK", "GB", "Britain", "British", "England", "English", "Scotland", "Scottish", "Wales", "Welsh", "Northern Ireland"],
  GEO: ["Georgia"],
  GER: ["Germany", "German", "Deutschland", "DEU"],
  GRE: ["Greece", "Greek", "GRC"],
  HUN: ["Hungary", "Hungarian"],
  IRL: ["Ireland", "Irish"],
  ISL: ["Iceland"],
  ITA: ["Italy", "Italian", "Italia"],
  KOS: ["Kosovo"],
  LAT: ["Latvia", "Latvian", "LVA"],
  LIE: ["Liechtenstein"],
  LTU: ["Lithuania", "Lithuanian"],
  LUX: ["Luxembourg"],
  MDA: ["Moldova", "Republic of Moldova"],
  MKD: ["North Macedonia", "Macedonia"],
  MLT: ["Malta"],
  MNE: ["Montenegro"],
  MON: ["Monaco"],
  NED: ["Netherlands", "Holland", "Dutch", "Nederland", "NLD"],
  NOR: ["Norway", "Norwegian"],
  POL: ["Poland", "Polish", "Polska"],
  POR: ["Portugal", "Portuguese", "PRT"],
  ROU: ["Romania", "Romanian"],
  RUS: ["Russia", "Russian Federation", "Russian"],
  SLO: ["Slovenia", "Slovenian", "SVN"],
  SMR: ["San Marino"],
  SRB: ["Serbia", "Serbian"],
  SUI: ["Switzerland", "Swiss", "Schweiz", "Suisse", "CHE"],
  SVK: ["Slovakia", "Slovak"],
  SWE: ["Sweden", "Swedish"],
  TUR: ["Türkiye", "Turkey", "Turkish"],
  UKR: ["Ukraine", "Ukrainian"],
};

// The Americas and the Caribbean
const AMERICAS: Record<string, string[]> = {
  ANT: ["Antigua and Barbuda", "Antigua"],
  ARG: ["Argentina", "Argentinian", "Argentine"],
  ARU: ["Aruba"],
  BAH: ["Bahamas"],
  BAR: ["Barbados"],
  BER: ["Bermuda"],
  BIZ: ["Belize"],
  BOL: ["Bolivia"],
  BRA: ["Brazil", "Brazilian", "Brasil"],
  CAN: ["Canada", "Canadian"],
  CAY: ["Cayman Islands", "Cayman"],
  CHI: ["Chile", "Chilean", "CHL"],
  COL: ["Colombia", "Colombian"],
  CRC: ["Costa Rica", "Costa Rican"],
  CUB: ["Cuba"],
  DMA: ["Dominica"],
  DOM: ["Dominican Republic"],
  ECU: ["Ecuador"],
  ESA: ["El Salvador"],
  GRN: ["Grenada"],
  GUA: ["Guatemala"],
  GUY: ["Guyana"],
  HAI: ["Haiti"],
  HON: ["Honduras"],
  ISV: ["US Virgin Islands", "United States Virgin Islands"],
  IVB: ["British Virgin Islands"],
  JAM: ["Jamaica"],
  LCA: ["Saint Lucia", "St Lucia"],
  MEX: ["Mexico", "Mexican", "México"],
  NCA: ["Nicaragua"],
  PAN: ["Panama"],
  PAR: ["Paraguay", "PRY"],
  PER: ["Peru"],
  PUR: ["Puerto Rico"],
  SKN: ["Saint Kitts and Nevis", "St Kitts and Nevis"],
  SUR: ["Suriname"],
  TTO: ["Trinidad and Tobago", "Trinidad"],
  URU: ["Uruguay", "URY"],
  // Alaska and Hawaii: seen in a real ECAC export.
  USA: ["United States", "United States of America", "US", "America", "American", "Alaska", "Hawaii"],
  VEN: ["Venezuela"],
  VIN: ["Saint Vincent and the Grenadines", "St Vincent and the Grenadines"],
};

// Asia and the Middle East
const ASIA: Record<string, string[]> = {
  AFG: ["Afghanistan"],
  BAN: ["Bangladesh"],
  BHU: ["Bhutan"],
  BRN: ["Bahrain"],
  BRU: ["Brunei"],
  CAM: ["Cambodia"],
  CHN: ["China", "Chinese", "PRC", "People's Republic of China"],
  HKG: ["Hong Kong", "Hong Kong China"],
  INA: ["Indonesia", "Indonesian", "IDN"],
  IND: ["India", "Indian"],
  IRI: ["Iran", "IRN"],
  IRQ: ["Iraq"],
  ISR: ["Israel", "Israeli"],
  JOR: ["Jordan"],
  JPN: ["Japan", "Japanese"],
  KAZ: ["Kazakhstan"],
  KGZ: ["Kyrgyzstan"],
  KOR: ["South Korea", "Korea", "Republic of Korea", "Korean"],
  KSA: ["Saudi Arabia", "SAU"],
  KUW: ["Kuwait"],
  LAO: ["Laos"],
  LBN: ["Lebanon"],
  MAS: ["Malaysia", "Malaysian", "MYS"],
  MDV: ["Maldives"],
  MGL: ["Mongolia"],
  MYA: ["Myanmar", "Burma"],
  NEP: ["Nepal"],
  OMA: ["Oman"],
  PAK: ["Pakistan"],
  PHI: ["Philippines", "Filipino", "Filipina", "PHL"],
  PLE: ["Palestine"],
  PRK: ["North Korea", "DPRK"],
  QAT: ["Qatar"],
  SGP: ["Singapore", "Singaporean"],
  SRI: ["Sri Lanka"],
  SYR: ["Syria"],
  THA: ["Thailand", "Thai"],
  TJK: ["Tajikistan"],
  TKM: ["Turkmenistan"],
  TLS: ["Timor-Leste", "East Timor"],
  TPE: ["Chinese Taipei", "Taiwan", "Taiwanese", "TWN"],
  UAE: ["United Arab Emirates", "Emirates", "ARE"],
  UZB: ["Uzbekistan"],
  VIE: ["Vietnam", "Viet Nam", "Vietnamese", "VNM"],
  YEM: ["Yemen"],
};

// Oceania
const OCEANIA: Record<string, string[]> = {
  ASA: ["American Samoa"],
  AUS: ["Australia", "Australian"],
  COK: ["Cook Islands"],
  FIJ: ["Fiji"],
  FSM: ["Micronesia", "Federated States of Micronesia"],
  GUM: ["Guam"],
  KIR: ["Kiribati"],
  MHL: ["Marshall Islands"],
  NRU: ["Nauru"],
  NZL: ["New Zealand", "NZ", "Aotearoa", "New Zealander", "Kiwi"],
  PLW: ["Palau"],
  PNG: ["Papua New Guinea"],
  SAM: ["Samoa"],
  SOL: ["Solomon Islands"],
  TGA: ["Tonga"],
  TUV: ["Tuvalu"],
  VAN: ["Vanuatu"],
};

// Africa
const AFRICA: Record<string, string[]> = {
  ALG: ["Algeria"],
  ANG: ["Angola"],
  BDI: ["Burundi"],
  BEN: ["Benin"],
  BOT: ["Botswana"],
  BUR: ["Burkina Faso"],
  CAF: ["Central African Republic"],
  CGO: ["Congo", "Republic of the Congo"],
  CHA: ["Chad"],
  CIV: ["Côte d'Ivoire", "Ivory Coast"],
  CMR: ["Cameroon"],
  COD: ["DR Congo", "Democratic Republic of the Congo", "DRC"],
  COM: ["Comoros"],
  CPV: ["Cape Verde", "Cabo Verde"],
  DJI: ["Djibouti"],
  EGY: ["Egypt", "Egyptian"],
  ERI: ["Eritrea"],
  ETH: ["Ethiopia"],
  GAB: ["Gabon"],
  GAM: ["Gambia"],
  GBS: ["Guinea-Bissau"],
  GEQ: ["Equatorial Guinea"],
  GHA: ["Ghana"],
  GUI: ["Guinea"],
  KEN: ["Kenya"],
  LBA: ["Libya"],
  LBR: ["Liberia"],
  LES: ["Lesotho"],
  MAD: ["Madagascar"],
  MAR: ["Morocco"],
  MAW: ["Malawi"],
  MLI: ["Mali"],
  MOZ: ["Mozambique"],
  MRI: ["Mauritius"],
  MTN: ["Mauritania"],
  NAM: ["Namibia"],
  NGR: ["Nigeria"],
  NIG: ["Niger"],
  RSA: ["South Africa", "South African", "ZAF"],
  RWA: ["Rwanda"],
  SEN: ["Senegal"],
  SEY: ["Seychelles"],
  SLE: ["Sierra Leone"],
  SOM: ["Somalia"],
  SSD: ["South Sudan"],
  STP: ["São Tomé and Príncipe"],
  SUD: ["Sudan"],
  SWZ: ["Eswatini", "Swaziland"],
  TAN: ["Tanzania"],
  TOG: ["Togo"],
  TUN: ["Tunisia"],
  UGA: ["Uganda"],
  ZAM: ["Zambia"],
  ZIM: ["Zimbabwe"],
};

/** German names, where they aren't the English ones. Only read, never shown: sheets are in English. */
const GERMAN: Record<string, string[]> = {
  ALB: ["Albanien"], ARM: ["Armenien"], AZE: ["Aserbaidschan"],
  AUT: ["Österreich", "Oesterreich", "österreichisch", "Österreicher", "Österreicherin", "AT"],
  BEL: ["Belgien"], BIH: ["Bosnien und Herzegowina", "Bosnien"], BLR: ["Belarus", "Weißrussland", "Weissrussland"],
  BUL: ["Bulgarien"], CRO: ["Kroatien"], CYP: ["Zypern"], CZE: ["Tschechien", "Tschechische Republik"], DEN: ["Dänemark"],
  ESP: ["Spanien"], EST: ["Estland"], FIN: ["Finnland"], FRA: ["Frankreich"],
  GBR: ["Großbritannien", "Grossbritannien", "Vereinigtes Königreich", "Schottland", "Nordirland"], GEO: ["Georgien"],
  GER: ["Bundesrepublik Deutschland", "deutsch", "Deutsche", "Deutscher", "DE", "BRD"], GRE: ["Griechenland"], HUN: ["Ungarn"],
  IRL: ["Irland"], ISL: ["Island"], ITA: ["Italien"], LAT: ["Lettland"], LTU: ["Litauen"], LUX: ["Luxemburg"],
  MDA: ["Moldau", "Moldawien"], MKD: ["Nordmazedonien", "Mazedonien"], NED: ["Niederlande", "Die Niederlande"], NOR: ["Norwegen"],
  POL: ["Polen"], ROU: ["Rumänien"], RUS: ["Russland", "Russische Föderation", "Rußland"], SLO: ["Slowenien"], SRB: ["Serbien"],
  SUI: ["Die Schweiz", "schweizerisch", "Schweizer", "Schweizerin", "CH"], SVK: ["Slowakei"], SWE: ["Schweden"], TUR: ["Türkei"],
  ARG: ["Argentinien"], BOL: ["Bolivien"], BRA: ["Brasilien"], CAN: ["Kanada"], COL: ["Kolumbien"], CUB: ["Kuba"],
  DOM: ["Dominikanische Republik"], JAM: ["Jamaika"], MEX: ["Mexiko"], TTO: ["Trinidad und Tobago"],
  USA: ["Vereinigte Staaten", "Vereinigte Staaten von Amerika", "Amerika"],
  BAN: ["Bangladesch"], CAM: ["Kambodscha"], HKG: ["Hongkong"], INA: ["Indonesien"], IND: ["Indien"], IRQ: ["Irak"],
  JOR: ["Jordanien"], KAZ: ["Kasachstan"], KGZ: ["Kirgisistan"], KOR: ["Südkorea", "Republik Korea"], KSA: ["Saudi-Arabien"],
  LBN: ["Libanon"], MDV: ["Malediven"], MGL: ["Mongolei"], PHI: ["Philippinen"], PLE: ["Palästina"], PRK: ["Nordkorea"],
  QAT: ["Katar"], SGP: ["Singapur"], SYR: ["Syrien"], TJK: ["Tadschikistan"], UAE: ["Vereinigte Arabische Emirate", "VAE"],
  UZB: ["Usbekistan"], YEM: ["Jemen"],
  AUS: ["Australien"], FIJ: ["Fidschi"], NZL: ["Neuseeland"], PNG: ["Papua-Neuguinea"],
  ALG: ["Algerien"], BOT: ["Botsuana"], CIV: ["Elfenbeinküste"], CMR: ["Kamerun"], CHA: ["Tschad"], CPV: ["Kap Verde"],
  DJI: ["Dschibuti"], EGY: ["Ägypten", "Aegypten"], ETH: ["Äthiopien"], GAB: ["Gabun"], KEN: ["Kenia"], LBA: ["Libyen"],
  MAD: ["Madagaskar"], MAR: ["Marokko"], MOZ: ["Mosambik"], MTN: ["Mauretanien"], RSA: ["Südafrika"], RWA: ["Ruanda"],
  SEY: ["Seychellen"], TAN: ["Tansania"], TUN: ["Tunesien"], ZAM: ["Sambia"], ZIM: ["Simbabwe"],
};

/**
 * Chinese names, in Hong Kong, Taiwan and Simplified spellings. Like the
 * German ones, only read. The places AIDA athletes are likely to come from;
 * anything else is flagged and can be typed as a code.
 */
const CHINESE: Record<string, string> = {
  HKG: "香港 中國香港 中国香港 香港特別行政區 香港特别行政区 香港人", TPE: "台灣 臺灣 台湾 中華台北 中华台北 中國台灣 中国台湾 中華民國", CHN: "中國 中国 中國內地 中国大陆 中華人民共和國 中华人民共和国",
  JPN: "日本", KOR: "韓國 韩国 南韓 南韩 大韓民國", PRK: "北韓 朝鮮 朝鲜", MGL: "蒙古", SGP: "新加坡 星加坡", MAS: "馬來西亞 马来西亚", THA: "泰國 泰国", VIE: "越南",
  PHI: "菲律賓 菲律宾", INA: "印尼 印度尼西亞 印度尼西亚", IND: "印度", CAM: "柬埔寨", LAO: "老撾 老挝 寮國", MYA: "緬甸 缅甸", BRU: "汶萊 文莱", NEP: "尼泊爾 尼泊尔",
  SRI: "斯里蘭卡 斯里兰卡", MDV: "馬爾代夫 马尔代夫 馬爾地夫", PAK: "巴基斯坦", KAZ: "哈薩克 哈薩克斯坦 哈萨克斯坦", ISR: "以色列", IRI: "伊朗", TUR: "土耳其",
  UAE: "阿聯酋 阿联酋 阿拉伯聯合酋長國", KSA: "沙特阿拉伯 沙地阿拉伯", KUW: "科威特", QAT: "卡塔爾 卡塔尔 卡達", LBN: "黎巴嫩", JOR: "約旦 约旦",
  GBR: "英國 英国", IRL: "愛爾蘭 爱尔兰", FRA: "法國 法国", GER: "德國 德国", AUT: "奧地利 奥地利", SUI: "瑞士", ITA: "意大利 義大利", ESP: "西班牙", POR: "葡萄牙",
  NED: "荷蘭 荷兰", BEL: "比利時 比利时", LUX: "盧森堡 卢森堡", DEN: "丹麥 丹麦", SWE: "瑞典", NOR: "挪威", FIN: "芬蘭 芬兰", ISL: "冰島 冰岛", POL: "波蘭 波兰", CZE: "捷克",
  SVK: "斯洛伐克", SLO: "斯洛文尼亞 斯洛文尼亚", HUN: "匈牙利", CRO: "克羅地亞 克罗地亚", SRB: "塞爾維亞 塞尔维亚", ROU: "羅馬尼亞 罗马尼亚", BUL: "保加利亞 保加利亚", GRE: "希臘 希腊",
  CYP: "塞浦路斯", MLT: "馬耳他 马耳他", EST: "愛沙尼亞 爱沙尼亚", LAT: "拉脫維亞 拉脱维亚", LTU: "立陶宛", UKR: "烏克蘭 乌克兰", RUS: "俄羅斯 俄罗斯", BLR: "白俄羅斯 白俄罗斯",
  USA: "美國 美国", CAN: "加拿大", MEX: "墨西哥", BRA: "巴西", ARG: "阿根廷", CHI: "智利", COL: "哥倫比亞 哥伦比亚", PER: "秘魯 秘鲁", VEN: "委內瑞拉 委内瑞拉", CUB: "古巴", BAH: "巴哈馬 巴哈马",
  AUS: "澳洲 澳大利亞 澳大利亚", NZL: "新西蘭 新西兰 紐西蘭", FIJ: "斐濟 斐济", RSA: "南非", EGY: "埃及", MAR: "摩洛哥", TUN: "突尼西亞 突尼斯", KEN: "肯尼亞 肯尼亚", MRI: "毛里求斯",
};
const CHINESE_ALIASES = new Map(Object.entries(CHINESE).flatMap(([code, names]) => names.split(" ").map((name) => [name, code] as const)));

const ALIASES = new Map<string, string>();
/** Code → the name shown in "Full name" mode: each entry's first name. */
const NAMES = new Map<string, string>();
for (const table of [EUROPE, AMERICAS, ASIA, OCEANIA, AFRICA]) {
  for (const [code, names] of Object.entries(table)) {
    NAMES.set(code, names[0]);
    ALIASES.set(normalize(code), code);
    for (const name of names) ALIASES.set(normalize(name), code);
  }
}
for (const [code, names] of Object.entries(GERMAN)) for (const name of names) ALIASES.set(normalize(name), code);

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[.'’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^the /, "");
}

/** The IOC code for a typed country, or null when it isn't one the table knows. */
export function countryCode(value: string): string | null {
  return ALIASES.get(normalize(value)) ?? CHINESE_ALIASES.get(value.replace(/[^\p{Script=Han}]/gu, "")) ?? null;
}

/** How the list, sheets and exports show a country: CAN or Canada. */
export type CountryFormat = "CODE" | "NAME";

/**
 * What the list, sheets and exports show. Forms can mix "CAN" and "Canada",
 * so both formats convert from either; an unknown value is shown as typed.
 */
export function formatCountry(value: string, format: CountryFormat): string {
  const code = countryCode(value);
  if (!code) return value.trim();
  return format === "CODE" ? code : NAMES.get(code)!;
}
