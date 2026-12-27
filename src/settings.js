// Every setting in the admin panel: its form, its starting value and its limits.
// The server and the browser both read this file.
const text = (name, label, more = {}) => ({ name, label, type: 'text', ...more });
const area = (name, label, more = {}) => ({ name, label, type: 'textarea', ...more });
const toggle = (name, label, more = {}) => ({ name, label, type: 'toggle', ...more });
const select = (name, label, options, more = {}) => ({ name, label, type: 'select', options, ...more });
const number = (name, label, min, max, more = {}) => ({ name, label, type: 'number', min, max, ...more });

export const templateHelp = 'You can use %title%, %site%, %tagline%, %category% and %sep%.';

export const groups = {
  general: {
    title: 'General',
    fields: [
      text('name', 'Site name'),
      text('tagline', 'Tagline', { help: 'A few words that say what you do.' }),
      select('homepage', 'Homepage', 'pages', { help: 'The page visitors see first.' }),
      text('url', 'Site address', { placeholder: 'https://example.com', help: 'Your domain once the site is online. Used in links, the sitemap and link previews.' }),
      select('language', 'Site language', [['en', 'English'], ['ur', 'Urdu (right to left)']]),
      text('timezone', 'Time zone', { help: 'For example Asia/Karachi.' }),
      number('perPage', 'Posts on each blog page', 1, 50),
      toggle('showCode', 'Show a “View code” link on projects that have one'),
      toggle('maintenance', 'Maintenance mode', { help: 'Visitors see a short notice. You still see the site while you are logged in.' }),
      text('maintenanceText', 'Maintenance notice', { when: ['maintenance', true] }),
    ],
  },
  contact: {
    title: 'Contact details',
    fields: [
      text('phone', 'Phone'),
      text('whatsapp', 'WhatsApp number', { help: 'With country code, for example 923001234567. Adds a WhatsApp link to the contact section.' }),
      text('email', 'Public email', { help: 'Leave empty to keep it off the site.' }),
      text('location', 'Location'),
      text('notify', 'Send new messages to', { help: 'Needs the SMTP lines in .env. Messages are always saved in the panel too.' }),
      { name: 'social', label: 'Social profiles', type: 'list', item: 'profile', fields: [text('label', 'Name', { placeholder: 'Instagram' }), { name: 'url', label: 'Address', type: 'text', format: 'web' }] },
    ],
  },
  comments: {
    title: 'Comments',
    fields: [
      toggle('on', 'Allow comments on posts'),
      toggle('moderate', 'Hold every comment until someone approves it', { when: ['on', true] }),
      number('closeAfter', 'Close comments after this many days', 0, 3650, { help: '0 keeps them open.', when: ['on', true] }),
      area('blocked', 'Blocked words', { help: 'One per line. Comments that contain them go to spam.', when: ['on', true] }),
    ],
  },
  appearance: {
    title: 'Appearance',
    fields: [
      { name: 'logo', label: 'Logo', type: 'image', help: 'Leave empty to show the site name as text.' },
      { name: 'favicon', label: 'Browser tab icon', type: 'image', help: 'A square picture works best.' },
      { name: 'accent', label: 'Accent', type: 'color' },
      { name: 'paper', label: 'Background', type: 'color' },
      { name: 'ink', label: 'Text', type: 'color' },
      { name: 'accentDark', label: 'Accent, lights off', type: 'color' },
      { name: 'paperDark', label: 'Background, lights off', type: 'color' },
      { name: 'inkDark', label: 'Text, lights off', type: 'color' },
      select('lights', 'First visit starts with', [['on', 'Lights on'], ['off', 'Lights off']]),
      toggle('showLights', 'Show the lights switch'),
      area('css', 'Additional CSS', { code: true, help: 'Loaded after the site’s own styles.' }),
    ],
  },
  titles: {
    title: 'Titles and sharing',
    fields: [
      select('separator', 'Separator', [['|', '|'], ['-', '-'], ['–', '–'], [',', ','], [':', ':']]),
      text('page', 'Pages', { help: templateHelp }),
      text('post', 'Posts'),
      text('project', 'Projects'),
      text('term', 'Categories and tags'),
      text('blogTitle', 'Blog title'),
      area('blogDescription', 'Blog description'),
      { name: 'shareImage', label: 'Default sharing picture', type: 'image', help: 'Shown on WhatsApp and Facebook when a page has no picture of its own. 1200 by 630 is ideal.' },
      text('twitter', 'X username', { placeholder: '@name' }),
    ],
  },
  search: {
    title: 'Search engines',
    fields: [
      toggle('discourage', 'Ask search engines not to index this site', { help: 'Use this while the site is still being built.' }),
      select('orgType', 'This site belongs to', [['Organization', 'A company'], ['ProfessionalService', 'A local business'], ['Person', 'A person']]),
      text('orgName', 'Its name', { help: 'Leave empty to use the site name.' }),
      { name: 'orgLogo', label: 'Its logo', type: 'image' },
      toggle('sitemap', 'Publish a sitemap at /sitemap.xml'),
      toggle('sitemapTerms', 'Include categories in the sitemap'),
      toggle('indexTags', 'Let search engines index tag pages'),
      toggle('blockAi', 'Ask AI companies not to train on this site', { help: 'Adds their crawlers to robots.txt.' }),
      area('robots', 'Extra lines for robots.txt', { code: true }),
      text('google', 'Google verification code', { help: 'From Search Console, the “HTML tag” method. Paste the whole tag or only the code.' }),
      text('bing', 'Bing verification code'),
      text('yandex', 'Yandex verification code'),
      text('pinterest', 'Pinterest verification code'),
      text('analytics', 'Google Analytics ID', { placeholder: 'G-XXXXXXXXXX' }),
    ],
  },
};

export const defaults = {
  general: { name: 'My site', tagline: '', homepage: '', url: '', language: 'en', timezone: 'Asia/Karachi', perPage: 9, showCode: false, maintenance: false, maintenanceText: 'We’re making changes. The site will be back shortly.' },
  contact: { phone: '', whatsapp: '', email: '', location: '', notify: '', social: [] },
  comments: { on: true, moderate: true, closeAfter: 0, blocked: '' },
  appearance: { logo: '', favicon: '', accent: '#b9371f', paper: '#e9eaeb', ink: '#000000', accentDark: '#cf4a30', paperDark: '#0d0d0d', inkDark: '#f1f1f0', lights: 'on', showLights: true, css: '' },
  titles: { separator: '|', page: '%title% %sep% %site%', post: '%title% %sep% %site%', project: '%title% %sep% %site%', term: '%title% %sep% %site%', blogTitle: 'Blog', blogDescription: '', shareImage: '', twitter: '' },
  search: { discourage: false, orgType: 'Organization', orgName: '', orgLogo: '', sitemap: true, sitemapTerms: true, indexTags: false, blockAi: false, robots: '', google: '', bing: '', yandex: '', pinterest: '', analytics: '' },
  menus: { header: [], footer: [] },
};
