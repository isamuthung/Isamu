/**
 * One-shot HTML → MDX extractor for the Isamu site migration.
 * Run: node scripts/extract-content.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('C:/Users/isamu/dev/Isamu');
const OUT_WRITINGS = path.join(ROOT, 'src/content/writings');
const OUT_ABOUT = path.join(ROOT, 'src/content/about');

fs.mkdirSync(OUT_WRITINGS, { recursive: true });
fs.mkdirSync(OUT_ABOUT, { recursive: true });

function escapeYaml(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function htmlToText(html) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<em>([\s\S]*?)<\/em>/gi, '_$1_')
    .replace(/<i>([\s\S]*?)<\/i>/gi, '_$1_')
    .replace(/<strong>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&ldquo;/g, '"')
    .replace(/&rdquo;/g, '"')
    .replace(/&lsquo;/g, "'")
    .replace(/&rsquo;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '…')
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractParas(sectionHtml) {
  const paras = [...sectionHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) =>
    htmlToText(m[1]),
  );
  return paras.filter(Boolean);
}

function extractFigures(html) {
  const figures = [];
  const figRe = /<figure\s+([^>]*)>([\s\S]*?)<\/figure>/gi;
  let m;
  while ((m = figRe.exec(html))) {
    const attrs = m[1];
    const body = m[2];
    const isVideo = /video-container/.test(attrs) || /iframe/.test(body);
    if (isVideo) {
      const yt = body.match(/youtube\.com\/embed\/([\w-]+)/);
      const caption = (body.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i) || [])[1];
      const title = (body.match(/title="([^"]*)"/i) || [])[1];
      figures.push({
        index: m.index,
        md: `<Video youtubeId="${yt?.[1] || ''}" caption="${escapeAttr(htmlToText(caption || title || ''))}" />`,
      });
    } else {
      const src = (body.match(/src="([^"]+)"/i) || [])[1] || '';
      const alt = (body.match(/alt="([^"]*)"/i) || [])[1] || '';
      const caption = (body.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i) || [])[1];
      const orientation = (attrs.match(/data-orientation="([^"]+)"/) || [])[1] || 'horizontal';
      figures.push({
        index: m.index,
        md: `<Figure src="${src}" alt="${escapeAttr(alt)}" caption="${escapeAttr(htmlToText(caption || alt))}" orientation="${orientation}" />`,
      });
    }
  }
  return figures;
}

function escapeAttr(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, ' ')
    .trim();
}

/** Extract project-style pages: sections + figures interleaved by DOM order */
function extractProjectBody(html) {
  const main = (html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ||
    html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) || [, html])[1];

  // Strip hero header
  const withoutHero = main.replace(/<header[\s\S]*?<\/header>/i, '');

  // Walk content-sections and figures in order
  const parts = [];
  const tokenRe =
    /<(section\s+class="content-section"[^>]*>[\s\S]*?<\/section>|figure\s+[^>]*>[\s\S]*?<\/figure>)/gi;
  // Simpler: find all section and figure start positions
  const items = [];
  for (const m of withoutHero.matchAll(/<section\s+class="content-section"[^>]*>/gi)) {
    items.push({ type: 'section', index: m.index });
  }
  for (const m of withoutHero.matchAll(/<figure\s+/gi)) {
    items.push({ type: 'figure', index: m.index });
  }
  items.sort((a, b) => a.index - b.index);

  for (const item of items) {
    if (item.type === 'section') {
      const slice = withoutHero.slice(item.index);
      const end = slice.search(/<\/section>/i);
      const sectionHtml = end >= 0 ? slice.slice(0, end) : slice;
      for (const p of extractParas(sectionHtml)) {
        parts.push(p);
      }
    } else {
      const slice = withoutHero.slice(item.index);
      const end = slice.search(/<\/figure>/i);
      const figHtml = end >= 0 ? slice.slice(0, end + 9) : slice;
      const figs = extractFigures(figHtml);
      for (const f of figs) parts.push(f.md);
    }
  }

  // Courage-style: podcast banner outside figure pattern
  if (!parts.length) {
    for (const p of extractParas(withoutHero)) parts.push(p);
  }

  return parts.join('\n\n');
}

function extractTextPageBody(html) {
  const content =
    (html.match(/<div\s+class="page-content"[^>]*>([\s\S]*?)<\/div>/i) || [])[1] ||
    (html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) || [])[1] ||
    '';
  return extractParas(content).join('\n\n');
}

function extractCourageBody(html) {
  const parts = [];
  const img = html.match(/src="(\/images\/podcast\.jpg)"/i);
  const spotify = html.match(/href="(https:\/\/open\.spotify\.com[^"]+)"/i);
  if (img) {
    parts.push(
      `<Figure src="${img[1]}" alt="Courage to Create Podcast Banner" caption="" orientation="horizontal" />`,
    );
  }
  if (spotify) {
    parts.push(`[Listen on Spotify](${spotify[1]})`);
  }
  const article = (html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) || [])[1] || html;
  for (const p of extractParas(article)) parts.push(p);
  return parts.join('\n\n');
}

function extractOriginBody(html) {
  const parts = [];
  const sections = [...html.matchAll(/<div\s+class="origin-section"[^>]*>([\s\S]*?)<\/div>\s*(?=<div\s+class="origin-section"|<\/main>)/gi)];
  // Fallback: split by origin-section
  const sectionBlocks = html.split(/<div class="origin-section"/i).slice(1);
  for (const block of sectionBlocks) {
    const layout = (block.match(/data-layout="([^"]+)"/) || [])[1] || 'text-left';
    const textDiv = (block.match(/<div class="origin-text">([\s\S]*?)<\/div>/i) || [])[1] || '';
    const imgsDiv = (block.match(/<div class="origin-images">([\s\S]*?)<\/div>/i) || [])[1] || '';
    const paras = extractParas(textDiv);
    const imgs = [...imgsDiv.matchAll(/<img[^>]+>/gi)].map((m) => {
      const tag = m[0];
      const src = (tag.match(/src="([^"]+)"/) || [])[1] || '';
      const alt = (tag.match(/alt="([^"]*)"/) || [])[1] || '';
      const cls = (tag.match(/class="([^"]*)"/) || [])[1] || 'img-tall';
      return { src, alt, cls };
    });

    if (layout === 'text-right') {
      if (imgs.length) {
        parts.push(
          `<ImagePair images={${JSON.stringify(imgs)}} />`,
        );
      }
      for (const p of paras) parts.push(p);
    } else {
      for (const p of paras) parts.push(p);
      if (imgs.length) {
        parts.push(
          `<ImagePair images={${JSON.stringify(imgs)}} />`,
        );
      }
    }
  }
  return parts.join('\n\n');
}

function writeMdx({ slug, title, description, type, cover, date, body, extraImports = [] }) {
  const imports = [
    `import Figure from '../../components/Figure.astro';`,
    `import Video from '../../components/Video.astro';`,
    `import ImagePair from '../../components/ImagePair.astro';`,
    ...extraImports,
  ];
  // Only import what's used
  const used = [];
  if (body.includes('<Figure ')) used.push(imports[0]);
  if (body.includes('<Video ')) used.push(imports[1]);
  if (body.includes('<ImagePair ')) used.push(imports[2]);

  const fm = [
    '---',
    `title: "${escapeYaml(title)}"`,
    `description: "${escapeYaml(description)}"`,
    `type: "${type}"`,
    cover ? `cover: "${cover}"` : null,
    date ? `date: ${date}` : null,
    'draft: false',
    '---',
    '',
  ]
    .filter((x) => x !== null)
    .join('\n');

  const file = `${fm}${used.length ? used.join('\n') + '\n\n' : ''}${body.trim()}\n`;
  const out = path.join(OUT_WRITINGS, `${slug}.mdx`);
  fs.writeFileSync(out, file, 'utf8');
  console.log('wrote', out);
}

const covers = {
  stanford: '/images/projects/stanford.jpg',
  hakuba: '/images/projects/hakuba.jpg',
  compassionatesystems: '/images/projects/mp.jpg',
  hthm: '/images/projects/hthm.jpg',
  courage: '/images/projects/isamu.jpg',
  summitprep: '/images/projects/summitprep.jpg',
  deeperlearning: '/images/projects/dljapan.jpg',
  ucsd: '/images/projects/ucsd.jpg',
};

const projects = [
  { slug: 'stanford', file: 'projects/stanford/index.html', title: 'Stanford Reflections', type: 'project', desc: 'Reflections from the first quarter at Stanford University.' },
  { slug: 'hakuba', file: 'projects/hakuba/index.html', title: 'Hakuba, Japan', type: 'project', desc: 'Interning and co-designing summer programs at Hakuba International School.' },
  { slug: 'compassionatesystems', file: 'projects/compassionatesystems/index.html', title: 'Compassionate Systems Framework', type: 'project', desc: 'Working with the Center for Systems Awareness and Youth Leadership Team.' },
  { slug: 'hthm', file: 'projects/hthm/index.html', title: 'High Tech High Mesa', type: 'project', desc: 'Four years of project-based learning at High Tech High Mesa.' },
  { slug: 'courage', file: 'projects/courage/index.html', title: 'Courage to Create', type: 'project', desc: 'A 32-episode podcast chronicling junior year at High Tech High Mesa.', special: 'courage' },
  { slug: 'summitprep', file: 'projects/summitprep/index.html', title: 'Summit Prep', type: 'project', desc: 'Junior-year internship with Matt Darling at Summit Prep High School.' },
  { slug: 'deeperlearning', file: 'projects/deeperlearning/index.html', title: 'Deeper Learning', type: 'project', desc: 'From student ambassador to organizing Deeper Learning Japan.' },
  { slug: 'ucsd', file: 'projects/ucsd/index.html', title: 'AI Research', type: 'project', desc: 'AI and learning research at UC San Diego and the HUMAI Program.' },
];

for (const p of projects) {
  const html = fs.readFileSync(path.join(ROOT, p.file), 'utf8');
  const body = p.special === 'courage' ? extractCourageBody(html) : extractProjectBody(html);
  writeMdx({
    slug: p.slug,
    title: p.title,
    description: p.desc,
    type: p.type,
    cover: covers[p.slug],
    body,
  });
}

// CommonApp
{
  const html = fs.readFileSync(path.join(ROOT, 'writings/commonapp/index.html'), 'utf8');
  writeMdx({
    slug: 'commonapp',
    title: 'CommonApp Essay',
    description: 'College application essay on rebellion, mentorship, and transforming education.',
    type: 'essay',
    date: '2025-03-20',
    body: extractTextPageBody(html),
  });
}

// Thesis one
{
  const html = fs.readFileSync(path.join(ROOT, 'writings/thesis_one/index.html'), 'utf8');
  writeMdx({
    slug: 'thesis-one',
    title: 'Educational Design Thesis #1',
    description: 'On intrinsic learning and the challenges of reimagining education.',
    type: 'thesis',
    date: '2025-08-10',
    body: extractTextPageBody(html),
  });
}

// Origin
{
  const html = fs.readFileSync(path.join(ROOT, 'about/origin/index.html'), 'utf8');
  writeMdx({
    slug: 'origin',
    title: 'Origin',
    description: 'A decade across 11 schools, and the path into educational change.',
    type: 'origin',
    cover: '/images/origin-stanford.jpg',
    body: extractOriginBody(html),
  });
}

// Vision (markdown, not writing)
{
  const vision = `---
title: "Vision"
---

## what is my vision for education?

I aspire for schools to be a marketplace of learning where curiosity drives process, success is measured by the questions students ask, and young people are left with the skills, confidence, and intrinsic motivation to shape fulfilling lives for themselves.

## what is my vision for my life?

I aspire to live an unbounded life immersed in nature, surrounded by good-hearted people, and filled with world-class experiences, and eventually I seek to transform educational systems to allow for young people, everywhere to do the same.

## what is my vision for business?

I aspire to create digital assets that give people back their time, discover the best practices to organize human capital in a world of AI, and democratize opportunities for everyone to live the life they want.
`;
  fs.writeFileSync(path.join(OUT_ABOUT, 'vision.md'), vision, 'utf8');
  console.log('wrote vision.md');
}

console.log('done');
