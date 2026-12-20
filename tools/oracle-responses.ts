/**
 * Перевірка скрипту оцінювання: відповіді-«оракули» з еталонних розв'язань (responses/_oracle)
 * і порожні відповіді (responses/_empty).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { makeWork, listFiles, isModelFile } from './workspace.ts';
import { loadCases } from './build-runs.ts';

const root = process.argv[2] ?? '.';
for (const d of ['_oracle', '_empty']) mkdirSync(join(root, 'responses', d), { recursive: true });
for (const c of loadCases(root)) {
  const before = makeWork(root, [join(root, 'cases', c.id, 'change.patch')]);
  const after = makeWork(root, [join(root, 'cases', c.id, 'change.patch'), join(root, 'cases', c.id, 'solution.patch')]);
  const side = (f: string) => (c.update === 'model' ? isModelFile(f) : !isModelFile(f));
  const fa = listFiles(after).filter(side), fb = listFiles(before).filter(side);
  const blocks: string[] = [];
  for (const f of fa) {
    const a = readFileSync(join(after, f), 'utf8');
    if (!existsSync(join(before, f)) || readFileSync(join(before, f), 'utf8') !== a) blocks.push(`=== FILE: ${f} ===\n\`\`\`\n${a.replace(/\n$/, '')}\n\`\`\`\n=== END ===`);
  }
  for (const f of fb) if (!fa.includes(f)) blocks.push(`=== DELETE: ${f} ===`);
  const text = `## ЗМІНИ\n- (еталон)\n## ФАЙЛИ\n${blocks.join('\n\n')}\n`;
  for (const a of ['baseline', 'pipeline']) {
    writeFileSync(join(root, 'responses', '_oracle', `${c.id}_${a}.txt`), text);
    writeFileSync(join(root, 'responses', '_empty', `${c.id}_${a}.txt`), '## ЗМІНИ\n- немає\n## ФАЙЛИ\n');
  }
  rmSync(before, { recursive: true, force: true }); rmSync(after, { recursive: true, force: true });
}
