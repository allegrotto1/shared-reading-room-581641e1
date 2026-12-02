const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DOI_PATTERN = /^10\.\d{4,9}\/[^\s<>"\\]+$/iu;
const DOI_URL = /^https?:\/\/(?:dx\.)?doi\.org\//iu;
const DOI_LABEL = /^doi\s*:\s*/iu;
const SUFFIX_PATTERN = /^(?:Jr\.?|Sr\.?|II|III|IV|V)$/iu;

function clean(value) {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim().replace(/\s+/gu, ' ')
    : '';
}

function sentence(value) {
  return value && (/[.?!。？！]$/u.test(value) ? value : `${value}.`);
}

function italicSentence(value) {
  return [{ text: value, italic: true }, { text: sentence(value).slice(value.length) }];
}

function joinSections(sections) {
  const parts = [];
  for (const section of sections) {
    const tokens = (Array.isArray(section) ? section : [{ text: section }]).filter(part => part.text);
    if (!tokens.length) continue;
    if (parts.length) parts.push({ text: ' ' });
    parts.push(...tokens);
  }
  return parts;
}

function asAuthor(value) {
  if (typeof value === 'string') {
    const literal = clean(value);
    const fields = literal.split(',').map(clean);
    const [family, given, suffix] = fields;
    if (family && given && fields.length <= 3 && (!suffix || SUFFIX_PATTERN.test(suffix))) {
      return { family, given, suffix };
    }
    return { literal };
  }
  return {
    family: clean(value?.family),
    given: clean(value?.given),
    suffix: clean(value?.suffix),
    literal: clean(value?.literal),
  };
}

function authorsFrom(value) {
  const values = typeof value === 'string' ? value.split(/\r?\n/u) : value;
  return (Array.isArray(values) ? values : []).map(asAuthor).filter(author =>
    author.literal || author.family || author.given,
  );
}

function initials(given) {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(given)) {
    return given;
  }
  const names = given.match(/\p{L}[\p{L}\p{M}]*(?:[-‐‑]\p{L}[\p{L}\p{M}]*)*/gu) ?? [];
  return names.map(name => name.split(/[-‐‑]/u).map(part => `${[...part][0].toUpperCase()}.`).join('-')).join(' ');
}

function apaAuthors(authors) {
  const names = authors.map(({ literal, family, given, suffix }) =>
    literal || [family, initials(given), suffix].filter(Boolean).join(', '),
  );
  if (names.length < 2) return names[0] ?? '';
  if (names.length > 20) return `${names.slice(0, 19).join(', ')}, . . . ${names.at(-1)}`;
  return `${names.slice(0, -1).join(', ')}, & ${names.at(-1)}`;
}

function chicagoAuthors(authors) {
  const names = authors.map(({ literal, family, given, suffix }, index) => {
    const parts = index === 0 ? [family, given].filter(Boolean).join(', ') : [given, family].filter(Boolean).join(' ');
    return literal || [parts, suffix].filter(Boolean).join(', ');
  });
  if (names.length < 2) return names[0] ?? '';
  if (names.length === 2) return `${names[0]}${names[0].includes(',') ? ',' : ''} and ${names[1]}`;
  if (names.length > 6) return `${names.slice(0, 3).join(', ')}, et al.`;
  return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
}

function publicationDate(value) {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/u.exec(clean(value));
  if (!match || +match[1] === 0) return {};
  const [, year, month, day] = match;
  if (!month || !MONTHS[+month - 1]) return { year };
  const maxDay = new Date(Date.UTC(+year + 400, +month, 0)).getUTCDate();
  return { year, month: MONTHS[+month - 1], day: +day > 0 && +day <= maxDay ? +day : undefined };
}

function canonicalDoi(value) {
  let doi = clean(value).replace(DOI_LABEL, '');
  try {
    if (DOI_URL.test(doi)) doi = new URL(doi).pathname.slice(1);
    if (/%[\da-f]{2}/iu.test(doi)) doi = decodeURIComponent(doi);
  } catch {
    return '';
  }
  return DOI_PATTERN.test(doi) ? doi : '';
}

function httpUrl(value) {
  const source = clean(value);
  try {
    const parsed = new URL(source);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : '';
  } catch {
    return '';
  }
}

function sourceUrl(doi, url) {
  const value = canonicalDoi(doi) || (DOI_URL.test(clean(url)) ? canonicalDoi(url) : '');
  if (!value) return httpUrl(url);
  return `https://doi.org/${encodeURI(value).replace(/[?#]/gu, character => encodeURIComponent(character))}`;
}

function formatApa(fields) {
  const { authors, title, date, type, publisher, journal, volume, issue, pages, link } = fields;
  const author = apaAuthors(authors);
  const { year = 'n.d.', month, day } = date;
  const writtenDate = type === 'webpage' && month ? `${year}, ${month}${day ? ` ${day}` : ''}` : year;
  const article = type === 'article';
  const work = !title || article ? sentence(title || '[PDF document]') : italicSentence(title);
  const journalAndVolume = [journal, volume].filter(Boolean).join(', ');
  const issuePart = issue ? `${journal && !volume ? ', ' : ''}(${issue})` : '';
  const journalNumber = `${journalAndVolume}${issuePart}`;
  const pagesPart = pages ? `${journalNumber ? ', ' : ''}${pages}` : '';
  const journalTail = sentence(`${journalNumber}${pagesPart}`).slice(journalAndVolume.length);
  const sameAuthorAndPublisher = authors.length === 1 && authors[0].literal?.toLowerCase() === publisher.toLowerCase();
  const source = article
    ? [{ text: journalAndVolume, italic: true }, { text: journalTail }]
    : sameAuthorAndPublisher ? '' : sentence(publisher);
  const parts = author ? [sentence(author), `(${writtenDate}).`, work] : [work, `(${writtenDate}).`];
  return joinSections([...parts, source, link]);
}

function formatChicago(fields) {
  const { authors, title, date, type, publisher, journal, volume, issue, pages, link } = fields;
  const { year, month, day } = date;
  const article = type === 'article';
  const webpage = type === 'webpage';
  const work = title || '[PDF document]';
  const titlePart = !title ? sentence(work) : article || webpage ? `“${sentence(work)}”` : italicSentence(work);
  const issuePart = issue ? `no. ${issue}` : '';
  const periodical = [journal, volume].filter(Boolean).join(' ');
  const journalNumber = [periodical, issuePart].filter(Boolean).join(', ');
  const journalIssue = [journalNumber, year ? `(${year})` : ''].filter(Boolean).join(' ');
  const journalSource = [journalIssue, pages].filter(Boolean).join(': ');
  const longDate = month ? `${month}${day ? ` ${day},` : ''} ${year}` : year;
  const publisherSource = [publisher, webpage ? longDate : year || 'n.d.'].filter(Boolean).join(', ');
  const source = article
    ? [{ text: journal, italic: true }, { text: sentence(journalSource).slice(journal.length) }]
    : sentence(publisherSource);
  return joinSections([sentence(chicagoAuthors(authors)), titlePart, source, sentence(link)]);
}

export function formatCitationParts(metadata = {}, style = 'apa') {
  const { type, title, authors, date, publisher, journal, volume, issue, pages, doi, url } = metadata ?? {};
  const fields = {
    type: clean(type).toLowerCase(),
    title: clean(title),
    authors: authorsFrom(authors),
    date: publicationDate(date),
    publisher: clean(publisher),
    journal: clean(journal),
    volume: clean(volume),
    issue: clean(issue),
    pages: clean(pages).replace(/(\d)\s*[-–—]\s*(?=\d)/gu, '$1–'),
    link: sourceUrl(doi, url),
  };
  if (style === 'apa') return formatApa(fields);
  if (style === 'chicago') return formatChicago(fields);
  throw new RangeError('Unknown citation style');
}

export function formatCitation(metadata, style) {
  return formatCitationParts(metadata, style).map(part => part.text).join('');
}

function metadataText(value) {
  const result = clean(value);
  return /^(?:untitled(?: document)?|unknown|none|n\/a|microsoft word(?:\s*-.*)?)$/iu.test(result) ? '' : result;
}

function doiFromOpening(text) {
  if (typeof text !== 'string') return '';
  const opening = text.split(/^\s*(?:abstract|摘要|references|bibliography|works cited)\s*$/imu, 1)[0];
  const values = new Map();
  for (const match of opening.matchAll(/(?:https?:\/\/(?:dx\.)?doi\.org\/|\bdoi\s*:\s*)10\.\d{4,9}\/[^\s<>"“”\]\\]+/giu)) {
    let value = match[0].replace(/[.,;]+$/u, '');
    while (value.endsWith(')') && value.split(')').length > value.split('(').length) {
      value = value.slice(0, -1);
    }
    const doi = canonicalDoi(value);
    if (doi) values.set(doi.toLowerCase(), doi);
  }
  return values.size === 1 ? [...values.values()][0] : '';
}

// Accept the PDF.js getMetadata() result or a PDF information dictionary.
// CreationDate and ModDate describe the file and do not give its publication date.
export function readPdfMetadata(pdfInfo = {}, firstPageText = '') {
  const info = pdfInfo?.info ?? pdfInfo ?? {};
  const xmp = pdfInfo?.metadata;
  const field = name => xmp?.get?.(name);
  const creators = field('dc:creator') ?? info.Author;
  const creatorLines = Array.isArray(creators) ? creators : String(creators ?? '').split(/[;\n]+/u);
  const title = metadataText(field('dc:title')) || metadataText(info.Title);
  const published = clean(field('prism:publicationdate')).slice(0, 10);
  const journal = clean(field('prism:publicationname'));
  const doi = [field('prism:doi'), field('pdfx:doi'), field('dc:identifier'), info.DOI, info.Custom?.DOI]
    .map(canonicalDoi).find(Boolean) || doiFromOpening(firstPageText);
  return {
    title,
    authors: creatorLines.map(metadataText).filter(Boolean).join('\n'),
    date: publicationDate(published).year ? published : '',
    type: journal ? 'article' : '',
    publisher: clean(field('dc:publisher')),
    journal,
    volume: clean(field('prism:volume')),
    issue: clean(field('prism:number')),
    pages: '',
    doi,
    url: '',
  };
}
