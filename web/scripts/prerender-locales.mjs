import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const siteUrl = "https://olympiad-intelligence.vercel.app";
const distDir = path.resolve("dist");
const sourceHtml = await readFile(path.join(distDir, "index.html"), "utf8");

const locales = [
  {
    code: "en",
    htmlLang: "en",
    title: "Olympiad Intelligence | Think deeper. Go further.",
    description: "Practice mathematics olympiad problems by topic and competition. Explore a growing problem bank, estimated difficulty, skill tracking, and your practice history.",
  },
  {
    code: "es",
    htmlLang: "es",
    title: "Olympiad Intelligence | Piensa más a fondo. Llega más lejos.",
    description: "Practica problemas de olimpiadas matemáticas por tema y competición. Explora problemas, dificultad estimada y sigue tu progreso con Olympiad Intelligence.",
  },
  {
    code: "tr",
    htmlLang: "tr",
    title: "Olympiad Intelligence | Daha derin düşün. Daha ileri git.",
    description: "Matematik olimpiyatı problemlerini konuya ve yarışmaya göre çöz. Problem bankasını keşfet, tahmini zorlukları incele ve gelişimini takip et.",
  },
  {
    code: "az",
    htmlLang: "az",
    title: "Olympiad Intelligence | Daha dərindən düşün. Daha irəli get.",
    description: "Riyaziyyat olimpiadası məsələlərini mövzu və yarış üzrə məşq et. Məsələləri araşdır, təxmini çətinliyi gör və inkişafını Olympiad Intelligence ilə izlə.",
  },
  {
    code: "zh",
    htmlLang: "zh-CN",
    title: "Olympiad Intelligence | 深入思考，走得更远。",
    description: "按主题和竞赛练习数学奥林匹克题目。探索题库、题目难度估计，并通过 Olympiad Intelligence 跟踪学习进度。",
  },
  {
    code: "ru",
    htmlLang: "ru",
    title: "Olympiad Intelligence | Думай глубже. Достигай большего.",
    description: "Решайте математические олимпиадные задачи по темам и соревнованиям. Изучайте подборку задач, примерную сложность и отслеживайте свой прогресс.",
  },
  {
    code: "fr",
    htmlLang: "fr",
    title: "Olympiad Intelligence | Réfléchissez plus loin. Allez plus loin.",
    description: "Entraînez-vous avec des problèmes d’olympiades de mathématiques par thème et concours. Explorez les difficultés estimées et suivez vos progrès.",
  },
  {
    code: "de",
    htmlLang: "de",
    title: "Olympiad Intelligence | Denke tiefer. Gehe weiter.",
    description: "Übe Mathematik-Olympiadeaufgaben nach Thema und Wettbewerb. Entdecke Aufgaben, geschätzte Schwierigkeitsgrade und verfolge deinen Lernfortschritt.",
  },
];

function escapeAttribute(value) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

function updateMeta(html, attribute, name, content) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`<meta\\s+${attribute}=["']${escapedName}["']\\s+content=["'][^"']*["']\\s*\\/?>`, "i");
  const tag = `<meta ${attribute}="${name}" content="${escapeAttribute(content)}" />`;
  return pattern.test(html) ? html.replace(pattern, tag) : html.replace("</head>", `  ${tag}\\n  </head>`);
}

function renderLocale(locale) {
  const pageUrl = `${siteUrl}/${locale.code}`;
  const alternatives = locales.map((item) =>
    `  <link rel="alternate" hreflang="${item.htmlLang}" href="${siteUrl}/${item.code}" />`
  ).join("\\n");
  const links = [
    `  <link rel="canonical" href="${pageUrl}" />`,
    alternatives,
    `  <link rel="alternate" hreflang="x-default" href="${siteUrl}/en" />`,
  ].join("\\n");

  let html = sourceHtml.replace(/<html\\s+lang=["'][^"']*["']>/i, `<html lang="${locale.htmlLang}">`);
  html = updateMeta(html, "name", "description", locale.description);
  html = updateMeta(html, "property", "og:url", pageUrl);
  html = updateMeta(html, "property", "og:title", locale.title);
  html = updateMeta(html, "property", "og:description", locale.description);
  html = updateMeta(html, "name", "twitter:title", locale.title);
  html = updateMeta(html, "name", "twitter:description", locale.description);
  html = html.replace(/<title>[^<]*<\\/title>/i, `<title>${locale.title}</title>`);

  const canonicalAndAlternates = html.includes('rel="canonical"')
    ? ""
    : links;
  if (canonicalAndAlternates) {
    html = html.replace("</head>", `  ${canonicalAndAlternates}\\n</head>`);
  } else {
    html = html.replace(
      /<link rel="canonical" href="[^"]*"\\s*\\/>/i,
      `<link rel="canonical" href="${pageUrl}" />`,
    );
  }

  html = html.replace(
    /<script id="oi-software-app-jsonld" type="application\\/ld\\+json">[\\s\\S]*?<\\/script>/i,
    (match) => {
      const json = match.match(/>[\\s\\S]*?<\\/script>/i)?.[0].slice(1).replace(/<\\/script>$/i, "").trim();
      if (!json) return match;
      const data = JSON.parse(json);
      data.description = locale.description;
      data.inLanguage = locale.htmlLang;
      data.url = pageUrl;
      return `<script id="oi-software-app-jsonld" type="application/ld+json">\\n      ${JSON.stringify(data)}\\n    </script>`;
    },
  );
  return html;
}

for (const locale of locales) {
  const html = renderLocale(locale);
  const localeDir = path.join(distDir, locale.code);
  await mkdir(localeDir, { recursive: true });
  await writeFile(path.join(localeDir, "index.html"), html, "utf8");
}

// The root URL redirects to /en in vercel.json; keep a sensible fallback document too.
await writeFile(path.join(distDir, "index.html"), renderLocale(locales[0]), "utf8");
console.log(`Generated static SEO documents for ${locales.length} locales.`);
