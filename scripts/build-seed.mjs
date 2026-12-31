// Turns public/data/projects.json into seed/seed.sql, which fills the database on every deploy.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const projects = JSON.parse(readFileSync(new URL('public/data/projects.json', root), 'utf8'));
const q = (v) => (typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);

const sql = [`DELETE FROM projects WHERE id NOT IN (${projects.map((p) => q(p.id)).join(', ')});`, 'DELETE FROM pieces;'];
projects.forEach((p, i) => {
  const row = [p.id, p.section, p.company, p.client, p.title, p.description, p.unit, p.columns, p.backdrop, i + 1];
  sql.push(
    `INSERT INTO projects (id, section, company, client, title, description, unit, columns, backdrop, sort) VALUES (${row.map(q).join(', ')}) ` +
      'ON CONFLICT (id) DO UPDATE SET section = excluded.section, company = excluded.company, client = excluded.client, unit = excluded.unit, ' +
      'columns = excluded.columns, backdrop = excluded.backdrop, sort = excluded.sort, ' +
      'title = CASE WHEN edited THEN title ELSE excluded.title END, ' +
      'description = CASE WHEN edited THEN description ELSE excluded.description END;'
  );
  p.pieces.forEach((c, n) => {
    const piece = [p.id, n + 1, c.src, c.thumb, c.w, c.h, c.cover, c.gallery ? 1 : 0];
    sql.push(`INSERT INTO pieces (project_id, position, src, thumb, w, h, cover, gallery) VALUES (${piece.map(q).join(', ')});`);
  });
});
mkdirSync(new URL('seed/', root), { recursive: true });
writeFileSync(new URL('seed/seed.sql', root), sql.join('\n') + '\n');
console.log(`seed/seed.sql: ${projects.length} projects`);
