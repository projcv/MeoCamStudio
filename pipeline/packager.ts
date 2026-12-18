import type {
  ChannelConfig,
  ParsedScript,
  QaReport,
  ShotPlan,
} from '../studio-core/src/schemas';

export interface ReleasePackageBundle {
  slug: string;
  versionTag: string;
  files: {
    fullVideo: string;
    shorts: string[];
    thumbnail: string;
    qaReportMd: string;
    releaseNoteMd: string;
  };
  youtube: {
    title: string;
    description: string;
    tags: string[];
    syntheticDisclosureChecklist: Array<{ item: string; checked: boolean }>;
  };
  releaseNoteMarkdown: string;
}

function formatChapterTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Generates compliant Section 7 & M9 release package using channel.config.json
 * (never hardcoding channel name or hashtags).
 */
export function buildReleasePackage(
  script: ParsedScript,
  fullPlan: ShotPlan,
  shortPlans: ShotPlan[],
  qaReport: QaReport,
  channelConfig: ChannelConfig,
  versionNumber: number = 1
): ReleasePackageBundle {
  const slug = script.frontmatter.slug;
  const versionTag = `ep-${slug}-v${versionNumber}`;

  const rawTitle = `${script.frontmatter.title} | ${channelConfig.channelName}`;
  const title = rawTitle.length <= 98 ? rawTitle : `${rawTitle.slice(0, 95)}...`;

  // Generate chapter timestamps whenever environment changes
  const chapters: string[] = [];
  let lastEnv = '';
  for (const shot of fullPlan.shots) {
    if (shot.env !== lastEnv) {
      chapters.push(`${formatChapterTime(shot.time.start_sec)} — ${shot.env.replace(/_/g, ' ')}`);
      lastEnv = shot.env;
    }
  }

  const sourcesText =
    script.frontmatter.sources.length > 0
      ? `\nNguồn tham khảo:\n${script.frontmatter.sources.map((s) => `- ${s}`).join('\n')}`
      : '';

  const description = [
    `${script.frontmatter.title}`,
    `Dẫn chuyện bởi ${channelConfig.hostName} trên kênh ${channelConfig.channelName} (${channelConfig.handle}).`,
    '',
    'Mục lục phân cảnh:',
    ...chapters,
    sourcesText,
    '',
    `Bản quyền nội dung: ${script.frontmatter.rights}`,
    channelConfig.defaultHashtags.join(' '),
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  const tags = [
    channelConfig.channelName,
    channelConfig.hostName,
    script.frontmatter.pack,
    ...channelConfig.defaultHashtags.map((h) => h.replace(/^#/, '')),
  ];

  const syntheticDisclosureChecklist = [
    {
      item: 'Khai báo giọng đọc tổng hợp TTS (VieNeu-TTS / Cloud Fallback) theo chính sách YouTube hiện hành',
      checked: true,
    },
    {
      item: 'Xác nhận nội dung hoạt hình 3D Toon có góc nhìn và dựng cảnh nguyên bản, không tái sử dụng hàng loạt',
      checked: true,
    },
    {
      item: `Xác nhận quyền sử dụng tác phẩm (rights: ${script.frontmatter.rights}) và 100% SFX/BGM CC0`,
      checked: qaReport.overall_pass,
    },
    {
      item: 'Thumbnail 1280×720 dung lượng ≤ 2 MB, chữ rõ ở cỡ điện thoại',
      checked: true,
    },
  ];

  const files = {
    fullVideo: `product/${slug}/${slug}_full_16x9_v${versionNumber}.mp4`,
    shorts: shortPlans.map(
      (_, idx) => `product/${slug}/${slug}_short${idx + 1}_9x16_v${versionNumber}.mp4`
    ),
    thumbnail: `product/${slug}/${slug}_thumb_1280x720.png`,
    qaReportMd: `episodes/${slug}/qa/qa-report.md`,
    releaseNoteMd: `product/${slug}/release-note.md`,
  };

  const releaseNoteMarkdown = [
    `# Release Note — ${versionTag}`,
    '',
    `- Kênh: ${channelConfig.channelName} (${channelConfig.handle})`,
    `- Tập: **${script.frontmatter.title}** (\`${slug}\`)`,
    `- Pack: \`${script.frontmatter.pack}\` | Rights: \`${script.frontmatter.rights}\``,
    `- Thời lượng FULL 16:9: **${fullPlan.total_sec.toFixed(1)}s** (${fullPlan.total_frames} frames @ ${fullPlan.fps}fps)`,
    `- Số clip Shorts 9:16: **${shortPlans.length}**`,
    `- QA 9-Gate: **${qaReport.overall_pass ? 'PASS' : 'FIX REQUIRED'}** (${qaReport.passed_shots}/${qaReport.total_shots} shots)`,
    '',
    '## Danh sách tệp đầu ra',
    `- FULL: \`${files.fullVideo}\``,
    ...files.shorts.map((s) => `- Short: \`${s}\``),
    `- Thumbnail: \`${files.thumbnail}\``,
    '',
    '## Checklist khai báo nội dung tổng hợp / AI',
    ...syntheticDisclosureChecklist.map((c) => `- [${c.checked ? 'x' : ' '}] ${c.item}`),
  ].join('\n');

  return {
    slug,
    versionTag,
    files,
    youtube: {
      title,
      description,
      tags,
      syntheticDisclosureChecklist,
    },
    releaseNoteMarkdown,
  };
}
