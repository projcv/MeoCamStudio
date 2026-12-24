/**
 * GĐ6 §6.1 — Automated Modular Skill Generator (`npm run skill:build`)
 *
 * Generates layered `.agents/skills/meocam-studio/` reference files directly from
 * single-source-of-truth registries in `studio-core/src/`:
 *   - `grammar.md`
 *   - `directing.md`
 *   - `diagrams.md`
 *   - `interactions.md`
 *   - `scenes/README.md`
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { ALL_SCENE_SPECS_V3 } from '../studio-core/src/scene/specs/index';
import { listRegisteredInteractions } from '../studio-core/src/world/interactionRegistry';
import { IMPACT_LIMITS, IMPACT_STYLES, SAFE_AREAS } from '../studio-core/src/text/layoutText';

const OUT_DIR = path.resolve('.agents/skills/meocam-studio');
const SCENES_DIR = path.join(OUT_DIR, 'scenes');

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function buildGrammarMd(): string {
  return [
    '# Grammar — Cú pháp kịch bản Méo Cam 3D Studio (Auto-generated)',
    '',
    '> Tệp này được sinh tự động bởi `npm run skill:build`. Không sửa tay.',
    '',
    '## Quy trình viết kịch bản 4 bước',
    '1. **Ý định:** chủ đề, khán giả, thời lượng, danh sách ràng buộc người dùng.',
    '2. **Dàn cảnh:** chọn `## @scene <id>`, khai báo `@cast`, `@rule` (vai, vùng, cấm/bắt buộc).',
    '3. **Bảng beat:** mục đích, lời thoại, hành động, cảm xúc, ý đồ máy.',
    '4. **Kịch bản DSL:** chỉ nêu ý đồ (ai, làm gì, với vật nào); tọa độ/ghế/góc máy do engine giải.',
    '',
    '## Lệnh cốt lõi',
    '- `## @scene <scene_id> time=day|night|sunset`',
    '- `@cast <actor_id> role=<vai> home=<vùng> may=<...> may_not=<...>`',
    '- `@rule role=<vai> forbid=<verb|verb(target)> | require_zone=<vùng>`',
    '- `@impact "CHỮ NGẮN" style=' + IMPACT_STYLES.join('|') + ' on="<từ khóa>" intensity=1..3`',
    '- `{#L001 mood=... speaker=... partner=... cam=... framing=... visual=... act=<verb>(target)} Lời thoại.`',
    '',
  ].join('\n');
}

function buildDirectingMd(): string {
  return [
    '# Directing — Ngữ pháp máy quay & Nhịp beat (Auto-generated)',
    '',
    '> Tệp này được sinh tự động bởi `npm run skill:build`. Không sửa tay.',
    '',
    '## Beat & Chuyển động',
    '- Gom câu liên tiếp cùng cảnh, cùng người nói, cùng ý thành một **beat** liên tục (`compileCameraBeats`).',
    '- Không reset vận tốc về 0 tại ranh giới câu trong cùng beat (`cruiseProgress`).',
    '- `steppedTwos` mặc định **tắt**; camera và tịnh tiến thân luôn lấy mẫu theo fps xuất.',
    '',
    '## Luật mặt & lưng (mọi shot)',
    '- Chủ thể chính phải lộ mặt (góc mặt ≤ 60° so với máy), trừ khi kịch bản ghi rõ quay lưng.',
    '- **OTS mặc định TẮT trên `9:16`** và với dáng người to tròn; tự hạ xuống shot đơn có ghi log.',
    '- Khi nằm/ngủ: góc 3/4 từ cạnh bên phía đầu, hơi cao.',
    '',
    '## Kết thúc video',
    '- Đoạn kết có câu hỏi gợi mở chủ đề và lời kêu gọi đăng ký **Méo Cam Studio**.',
    '',
  ].join('\n');
}

function buildDiagramsMd(): string {
  const s916 = SAFE_AREAS['9x16'];
  const s169 = SAFE_AREAS['16x9'];
  return [
    '# Diagrams & Text — Giới hạn chữ, vùng an toàn & `@impact` (Auto-generated)',
    '',
    '> Tệp này được sinh tự động bởi `npm run skill:build`. Không sửa tay.',
    '',
    '## Vùng an toàn',
    `- **9:16**: top ${(s916.top * 100).toFixed(0)}%, bottom ${(s916.bottom * 100).toFixed(0)}%, left ${(s916.left * 100).toFixed(0)}%, right ${(s916.right * 100).toFixed(0)}%`,
    `- **16:9**: top ${(s169.top * 100).toFixed(0)}%, bottom ${(s169.bottom * 100).toFixed(0)}%, left ${(s169.left * 100).toFixed(0)}%, right ${(s169.right * 100).toFixed(0)}%`,
    '',
    '## Quy tắc dàn chữ (`layoutText`)',
    '- Không cắt chữ bằng `...`, không tràn khỏi hộp.',
    '- Nếu không vừa ở cỡ chữ tối thiểu đọc được → lỗi `TEXT_OVERFLOW` để rút ngắn nội dung.',
    '',
    '## Giới hạn `@impact`',
    `- Styles: \`${IMPACT_STYLES.join('`, `')}\``,
    `- Tối đa **${IMPACT_LIMITS.maxWords} từ**, **${IMPACT_LIMITS.maxLines} dòng**.`,
    `- Giãn cách tối thiểu: **${IMPACT_LIMITS.minCooldownSec} giây** giữa 2 cue.`,
    `- Chớp màn hình: ≤ **${IMPACT_LIMITS.maxFlashesPerSec} lần/giây**.`,
    '',
  ].join('\n');
}

function buildInteractionsMd(): string {
  const list = listRegisteredInteractions();
  const rows = list
    .map(
      (d) =>
        `| \`${d.verb}\` | ${d.category} | ${d.requiresTarget} | ${d.durationSec.min}–${d.durationSec.max}s (mặc định ${d.durationSec.default}s) |`
    )
    .join('\n');
  return [
    `# Interactions — Danh mục động từ chuẩn (${list.length} mục, Auto-generated)`,
    '',
    '> Tệp này được sinh tự động từ `studio-core/src/world/interactionRegistry.ts` bởi `npm run skill:build`.',
    '',
    '| Verb | Nhóm | Yêu cầu đích | Thời lượng tự nhiên |',
    '|---|---|---|---|',
    rows,
    '',
  ].join('\n');
}

function buildScenesReadmeMd(): string {
  const rows = ALL_SCENE_SPECS_V3.map(
    (s) => `| \`${s.id}\` | ${s.titleVi} | ${s.kind} | ${s.category} | ${s.stageMarks.length} | ${s.props.length} |`
  ).join('\n');
  return [
    `# Scenes — Danh mục bối cảnh chuẩn V3 (${ALL_SCENE_SPECS_V3.length} cảnh, Auto-generated)`,
    '',
    '> Tệp này được sinh tự động từ `studio-core/src/scene/specs/index.ts` bởi `npm run skill:build`.',
    '',
    '| Scene ID | Tên | Loại | Nhóm | Stage Marks | Props |',
    '|---|---|---|---|---:|---:|',
    rows,
    '',
  ].join('\n');
}

function main(): void {
  ensureDir(OUT_DIR);
  ensureDir(SCENES_DIR);

  const files: Record<string, string> = {
    [path.join(OUT_DIR, 'grammar.md')]: buildGrammarMd(),
    [path.join(OUT_DIR, 'directing.md')]: buildDirectingMd(),
    [path.join(OUT_DIR, 'diagrams.md')]: buildDiagramsMd(),
    [path.join(OUT_DIR, 'interactions.md')]: buildInteractionsMd(),
    [path.join(SCENES_DIR, 'README.md')]: buildScenesReadmeMd(),
  };

  for (const [filePath, content] of Object.entries(files)) {
    fs.writeFileSync(filePath, content, 'utf8');
  }

  console.log(
    `[skill:build] Generated ${Object.keys(files).length} modular skill files (${ALL_SCENE_SPECS_V3.length} scenes, ${listRegisteredInteractions().length} interactions).`
  );
}

main();
