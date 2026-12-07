/**
 * Link previews for /x/:cubeNumber/wrapped. LinkedIn, WhatsApp and Slack read
 * the HTML without running JavaScript, so the SPA's generic title would be all
 * they show. The server rewrites the title and Open Graph tags of index.html
 * for that one route. A hidden or unknown Wrapped keeps the generic tags.
 */
import fs from 'fs';
import prisma from './prisma';
import { APP_URL } from '../config/env';
import { parseCubeNumber } from '../utils/http';

let template: { path: string; mtime: number; html: string } | null = null;

/** index.html, re-read whenever a new frontend build replaces it. */
function readTemplate(indexPath: string): string | null {
  try {
    const mtime = fs.statSync(indexPath).mtimeMs;
    if (template?.path !== indexPath || template.mtime !== mtime) {
      template = { path: indexPath, mtime, html: fs.readFileSync(indexPath, 'utf8') };
    }
    return template.html;
  } catch {
    return null;
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function setMeta(html: string, attr: 'property' | 'name', key: string, value: string): string {
  const pattern = new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`);
  return html.replace(pattern, `$1${escapeHtml(value)}$2`);
}

/** index.html with the Cube's title and description, or null to serve the plain file. */
export async function wrappedPreviewHtml(indexPath: string, rawCubeNumber: string): Promise<string | null> {
  const cubeNumber = parseCubeNumber(rawCubeNumber);
  if (!cubeNumber) return null;

  const html = readTemplate(indexPath);
  if (!html) return null;

  const profile = await prisma.cubeProfile.findUnique({
    where: { cube_number: cubeNumber },
    select: { wrapped_hidden: true, user: { select: { name: true } } },
  });
  if (!profile?.user || profile.wrapped_hidden) return null;

  const year = new Date().getUTCFullYear();
  const title = `${profile.user.name.trim()}'s ${year} at Iceberg X`;
  const description = `Cube #${cubeNumber}: missions, demo days, badges and the people they built with. Tap to watch their year.`;
  const url = `${APP_URL}/x/${cubeNumber}/wrapped`;

  let out = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`);
  out = setMeta(out, 'property', 'og:url', url);
  out = setMeta(out, 'property', 'og:title', title);
  out = setMeta(out, 'property', 'og:description', description);
  out = setMeta(out, 'name', 'twitter:url', url);
  out = setMeta(out, 'name', 'twitter:title', title);
  out = setMeta(out, 'name', 'twitter:description', description);
  return out.replace('<head>', '<head>\n    <meta name="robots" content="noindex" />');
}
