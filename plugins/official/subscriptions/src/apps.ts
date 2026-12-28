import {
  si1password,
  siAppletv,
  siApplemusic,
  siBaidu,
  siBilibili,
  siCanva,
  siClaude,
  siDropbox,
  siDuolingo,
  siFigma,
  siGithub,
  siGithubcopilot,
  siGooglegemini,
  siIcloud,
  siNeteasecloudmusic,
  siNetflix,
  siNotion,
  siObsidian,
  siOpenai,
  siSetapp,
  siSpotify,
  siTicktick,
  siWechat,
  siYoutube,
  siZhihu,
  siTiktok,
  siKuaishou,
  siPrimevideo,
  siHbomax,
  siTwitch,
  siCrunchyroll,
  siPlex,
  siYoutubemusic,
  siTidal,
  siSoundcloud,
  siAudible,
  siEvernote,
  siTodoist,
  siSlack,
  siZoom,
  siGrammarly,
  siDeepl,
  siBitwarden,
  siHuawei,
  siXiaomi,
  siGoogledrive,
  siProtondrive,
  siPerplexity,
  siPoe,
  siSuno,
  siHuggingface,
  siJetbrains,
  siGitlab,
  siGitee,
  siVercel,
  siCloudflare,
  siAlibabacloud,
  siAmazonwebservices,
  siDigitalocean,
  siDribbble,
  siDoubanread,
  siMedium,
  siCoursera,
  siUdemy,
  siLeetcode,
  siTaobao,
  siDazhongdianping,
  siStrava,
  siAmazonprime,
  siQq,
  siSinaweibo,
  siXiaohongshu,
  siTelegram,
  siDiscord,
  siX,
  siApplearcade,
  siPlaystation,
  siSteam,
  type SimpleIcon,
} from 'simple-icons';

export interface AppPreset {
  name: string;
  category: string;
  color: string;
  icon?: SimpleIcon;
  aliases?: string[];
  tile?: string;
  mark?: string;
  ink?: string;
  full?: boolean;
}

// A short wordmark is used for brands without bundled vector artwork.
function group(
  category: string,
  entries: [string, string, string | SimpleIcon, ...string[]][],
): AppPreset[] {
  return entries.map(([name, color, logo, ...aliases]) => ({
    name,
    category,
    color,
    aliases,
    tile: color,
    ink: '#fff',
    ...(typeof logo === 'string' ? { mark: logo } : { icon: logo }),
  }));
}

// Only names, categories and brand artwork are preset. Prices depend on the user's plan.
export const apps: AppPreset[] = [
  { name: '腾讯视频', category: '视频娱乐', color: '#268aff', aliases: ['腾讯视频会员', 'WeTV'] },
  {
    name: 'Apple Music',
    category: '音乐音频',
    color: '#fa3057',
    icon: siApplemusic,
    full: true,
    aliases: ['苹果音乐'],
  },
  {
    name: 'ChatGPT',
    category: 'AI 工具',
    color: '#10a37f',
    icon: siOpenai,
    ink: '#16181d',
    aliases: ['OpenAI', 'GPT'],
  },
  {
    name: 'Netflix',
    category: '视频娱乐',
    color: '#ed1822',
    icon: siNetflix,
    tile: '#111114',
    aliases: ['奈飞', '网飞'],
  },
  {
    name: '哔哩哔哩',
    category: '视频娱乐',
    color: '#f86298',
    icon: siBilibili,
    tile: '#f86298',
    ink: '#fff',
    aliases: ['Bilibili', 'B站'],
  },
  {
    name: 'Spotify',
    category: '音乐音频',
    color: '#19bd61',
    icon: siSpotify,
    tile: '#121b16',
    ink: '#1ed760',
  },
  {
    name: '网易云音乐',
    category: '音乐音频',
    color: '#e53139',
    icon: siNeteasecloudmusic,
    ink: '#fff',
    tile: '#e53139',
    aliases: ['网易云', 'NetEase Cloud Music'],
  },
  {
    name: 'iCloud+',
    category: '云存储',
    color: '#258cf8',
    icon: siIcloud,
    aliases: ['iCloud', '苹果云'],
  },
  {
    name: '爱奇艺',
    category: '视频娱乐',
    color: '#10b657',
    aliases: ['iQIYI'],
    tile: '#14201c',
    ink: '#16df6d',
  },
  {
    name: 'Apple TV+',
    category: '视频娱乐',
    color: '#64687e',
    icon: siAppletv,
    tile: '#17171a',
    ink: '#fff',
    aliases: ['Apple TV'],
  },
  {
    name: 'YouTube',
    category: '视频娱乐',
    color: '#f13232',
    icon: siYoutube,
    aliases: ['油管', 'YouTube Premium'],
  },
  {
    name: 'QQ 音乐',
    category: '音乐音频',
    color: '#09bf85',
    tile: '#17c985',
    aliases: ['QQ音乐', 'QQ Music'],
  },
  { name: 'Claude', category: 'AI 工具', color: '#d46c46', icon: siClaude, aliases: ['Anthropic'] },
  {
    name: 'Gemini',
    category: 'AI 工具',
    color: '#6a79ef',
    icon: siGooglegemini,
    aliases: ['Google Gemini'],
  },
  { name: 'Notion', category: '效率工具', color: '#868899', icon: siNotion, ink: '#171717' },
  { name: 'GitHub', category: '开发工具', color: '#68728a', icon: siGithub, ink: '#161719' },
  {
    name: 'GitHub Copilot',
    category: '开发工具',
    color: '#785ae4',
    icon: siGithubcopilot,
    ink: '#171924',
  },
  {
    name: 'Figma',
    category: '设计工具',
    color: '#995cf6',
    icon: siFigma,
    tile: '#202123',
    ink: '#fff',
  },
  { name: 'Canva', category: '设计工具', color: '#00b7c9', icon: siCanva, aliases: ['可画'] },
  { name: 'Setapp', category: '效率工具', color: '#dd549c', icon: siSetapp },
  { name: 'Obsidian', category: '效率工具', color: '#855ce7', icon: siObsidian },
  {
    name: '滴答清单',
    category: '效率工具',
    color: '#4878ed',
    icon: siTicktick,
    aliases: ['TickTick'],
  },
  {
    name: '百度网盘',
    category: '云存储',
    color: '#3857f3',
    icon: siBaidu,
    aliases: ['百度云', 'Baidu'],
  },
  { name: 'Dropbox', category: '云存储', color: '#156bea', icon: siDropbox },
  { name: '1Password', category: '效率工具', color: '#168bd9', icon: si1password },
  { name: '微信读书', category: '阅读学习', color: '#219cf1', icon: siWechat, aliases: ['WeRead'] },
  {
    name: '知乎',
    category: '阅读学习',
    color: '#0084ff',
    icon: siZhihu,
    full: true,
    aliases: ['盐选', 'Zhihu'],
  },
  {
    name: '多邻国',
    category: '阅读学习',
    color: '#61b617',
    icon: siDuolingo,
    aliases: ['Duolingo'],
  },
  {
    name: '美团',
    category: '生活服务',
    color: '#e9b600',
    tile: '#ffdc24',
    ink: '#1a1904',
    aliases: ['Meituan'],
  },
  ...group('视频娱乐', [
    ['优酷', '#1793ff', '优酷', 'Youku'],
    ['芒果 TV', '#ff7800', 'M', '芒果', 'MangoTV', '湖南卫视'],
    ['咪咕视频', '#f55a77', '咪咕', 'Migu'],
    ['抖音', '#171b29', siTiktok, 'Douyin', 'TikTok'],
    ['快手', '#ff5300', siKuaishou, 'Kuaishou'],
    ['Disney+', '#1362ba', 'D+', '迪士尼', 'Disney'],
    ['Prime Video', '#129dde', siPrimevideo, '亚马逊视频', 'PrimeVideo'],
    ['HBO Max', '#5730d7', siHbomax, 'HBO'],
    ['Twitch', '#8854e4', siTwitch],
    ['Crunchyroll', '#f47521', siCrunchyroll],
    ['Plex', '#d79b14', siPlex],
  ]),
  ...group('音乐音频', [
    ['YouTube Music', '#eb1d29', siYoutubemusic, 'YTMusic', '油管音乐'],
    ['酷狗音乐', '#2297ff', 'K', '酷狗', 'Kugou'],
    ['酷我音乐', '#ecad08', 'K', '酷我', 'Kuwo'],
    ['喜马拉雅', '#fa572a', '喜', 'Ximalaya'],
    ['汽水音乐', '#242333', '汽水', 'Qishui'],
    ['小宇宙', '#5780f8', '宇', 'Xiaoyuzhou'],
    ['TIDAL', '#263040', siTidal],
    ['SoundCloud', '#ff5500', siSoundcloud],
    ['Audible', '#e68615', siAudible],
  ]),
  ...group('效率工具', [
    ['Microsoft 365', '#3365cf', '365', 'Office365', 'MicrosoftOffice', '微软365', 'M365'],
    ['WPS 会员', '#e53044', 'W', 'WPS', '金山文档'],
    ['印象笔记', '#00a82d', siEvernote, 'Evernote'],
    ['飞书', '#407aff', '飞', 'Lark', 'Feishu'],
    ['Todoist', '#de483a', siTodoist],
    ['Slack', '#662871', siSlack],
    ['Zoom', '#237bfd', siZoom],
    ['Grammarly', '#12b886', siGrammarly],
    ['DeepL', '#183959', siDeepl],
    ['Bitwarden', '#165ddc', siBitwarden],
  ]),
  ...group('云存储', [
    ['阿里云盘', '#7068ee', '云', '阿里网盘', '阿里云盘会员', 'AliyunDrive'],
    ['夸克网盘', '#3478f6', 'Q', '夸克', 'Quark'],
    ['115 网盘', '#4586ee', '115', '115云盘'],
    ['迅雷', '#2e7eff', '迅', 'Xunlei'],
    ['华为云空间', '#d83647', siHuawei, 'HuaweiCloud'],
    ['小米云服务', '#f97716', siXiaomi, '小米云', 'MiCloud', 'XiaomiCloud'],
    ['Google One', '#4385f5', siGoogledrive, 'GoogleDrive', '谷歌云盘', '谷歌网盘'],
    ['OneDrive', '#267dd7', '云', '微软云盘', 'MicrosoftOneDrive'],
    ['Proton Drive', '#7755ee', siProtondrive],
  ]),
  ...group('AI 工具', [
    ['Cursor', '#3e4351', 'C'],
    ['DeepSeek', '#426bf2', 'D', '深度求索'],
    ['豆包', '#6088f6', '豆', 'Doubao'],
    ['Kimi', '#202430', 'K', '月之暗面', 'Moonshot'],
    ['千问', '#7058f5', 'Q', '通义千问', 'Qwen'],
    ['Grok', '#23242a', 'G', 'xAI'],
    ['Perplexity', '#198688', siPerplexity],
    ['Poe', '#7150bb', siPoe],
    ['Suno', '#21232d', siSuno],
    ['Midjourney', '#49567c', 'MJ', 'MJ'],
    ['Hugging Face', '#e7a405', siHuggingface],
  ]),
  ...group('开发工具', [
    ['JetBrains', '#322f43', siJetbrains, 'IntelliJ', 'IDEA', 'PyCharm', 'WebStorm'],
    ['GitLab', '#eb6a2c', siGitlab],
    ['Gitee', '#c71d23', siGitee, '码云'],
    ['Vercel', '#212531', siVercel],
    ['Cloudflare', '#ed8426', siCloudflare],
    ['阿里云', '#ff6a00', siAlibabacloud, 'AlibabaCloud', '阿里云服务器'],
    ['腾讯云', '#1681f8', '云', 'TencentCloud'],
    ['AWS', '#cf810c', siAmazonwebservices, '亚马逊云'],
    ['DigitalOcean', '#1879ef', siDigitalocean],
  ]),
  ...group('设计工具', [
    ['Adobe CC', '#e5282d', 'A', 'Adobe', 'CreativeCloud', 'Photoshop', 'Lightroom'],
    ['剪映', '#262531', '剪', 'CapCut'],
    ['Dribbble', '#eb4a8b', siDribbble],
  ]),
  ...group('阅读学习', [
    ['豆瓣阅读', '#3577ab', siDoubanread, '豆瓣读书'],
    ['得到', '#ef7d24', '得'],
    ['起点读书', '#ce383b', '起点', '起点'],
    ['番茄小说', '#f4592a', '番茄'],
    ['Medium', '#202526', siMedium],
    ['Coursera', '#075ed5', siCoursera],
    ['Udemy', '#9945e0', siUdemy],
    ['力扣', '#e5991b', siLeetcode, 'LeetCode'],
  ]),
  ...group('生活服务', [
    ['京东 PLUS', '#e1312d', 'JD', '京东', 'JD'],
    ['淘宝 88VIP', '#ff6026', siTaobao, '淘宝', '88VIP', '天猫', 'Taobao'],
    ['饿了么', '#0f9bfb', '饿', 'Eleme'],
    ['大众点评', '#ff7829', siDazhongdianping],
    ['Keep', '#55456d', 'K', 'Keep会员'],
    ['Strava', '#ef5316', siStrava],
    ['Amazon Prime', '#2293ca', siAmazonprime, '亚马逊Prime'],
  ]),
  ...group('社交通讯', [
    ['QQ 会员', '#1c9ef1', siQq, 'QQ超级会员', 'QQVIP', 'QQSVIP'],
    ['微博', '#e33736', siSinaweibo, '新浪微博', 'Weibo'],
    ['小红书', '#fb244b', siXiaohongshu, 'Xiaohongshu'],
    ['Telegram', '#279fdd', siTelegram, '电报'],
    ['Discord', '#5865f2', siDiscord, 'Nitro'],
    ['X Premium', '#23272f', siX, 'Twitter', '推特'],
  ]),
  ...group('游戏', [
    ['Apple Arcade', '#dc4761', siApplearcade],
    ['PlayStation Plus', '#1648a5', siPlaystation, 'PSPlus', 'PSN', '索尼会员'],
    ['Xbox Game Pass', '#178329', 'X', 'XGP', 'GamePass', 'Xbox'],
    ['Nintendo Switch Online', '#e8242d', 'N', 'NSO', 'Switch', '任天堂', 'Nintendo'],
    ['Steam', '#20425d', siSteam, '蒸汽平台'],
  ]),
];

export const appCategories = [...new Set(apps.map((app) => app.category))];
export const normalize = (name: string) => name.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const aliases = apps
  .flatMap((app) =>
    [app.name, ...(app.aliases ?? [])].map((name) => ({
      alias: normalize(name),
      app,
    })),
  )
  .sort((a, b) => b.alias.length - a.alias.length);

const exact = new Map(aliases.map(({ alias, app }) => [alias, app]));
export function findApp(name: string) {
  const query = normalize(name);
  if (exact.has(query)) return exact.get(query);
  return aliases.find(({ alias }) => query.startsWith(alias))?.app;
}
export function searchApps(query: string, category = '') {
  const key = normalize(query);
  return apps.filter(
    (app) =>
      (!category || app.category === category) &&
      [app.name, app.category, ...(app.aliases ?? [])].some((word) =>
        normalize(word).includes(key),
      ),
  );
}

const palette = [
  '#477ce2',
  '#bc60c1',
  '#ec8446',
  '#16a094',
  '#6c65d7',
  '#de5a79',
  '#3484b8',
  '#609d3a',
];
export function nameColor(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length];
}
