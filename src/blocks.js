// The sections a page can be built from. The editor makes its forms from this list and
// the server uses the same list to check what it is sent. Each has a template of the
// same name in views/blocks. `inline` fields are typed directly on the page.
const t = (name, label, more = {}) => ({ name, label, type: 'text', inline: true, ...more });
const link = (name, label, more = {}) => ({ name, label, type: 'link', ...more });
const pick = (name, label, options, more = {}) => ({ name, label, type: 'select', options, ...more });

const lorem = { q: 'A question customers ask', a: 'A short, direct answer.' };

export const blocks = {
  text: {
    label: 'Text', icon: 'text', group: 'Basics', about: 'Paragraphs, headings, lists, tables and pictures',
    fields: [
      { name: 'html', label: 'Text', type: 'rich', inline: true, placeholder: 'Write here' },
      t('label', 'Side heading', { placeholder: 'Side heading', help: 'A small heading in the left column.' }),
      pick('place', 'Position', [['right', 'Right column'], ['center', 'Center'], ['wide', 'Full width']]),
      { name: 'large', label: 'Large text', type: 'toggle' },
    ],
    start: { html: '', label: '', place: 'right', large: false },
  },
  banner: {
    label: 'Page heading', icon: 'heading-1', group: 'Basics', about: 'The big title at the top of a page',
    fields: [t('title', 'Title', { placeholder: 'Page title' }), t('text', 'Introduction', { long: true, placeholder: 'One or two sentences' }), t('button', 'Button', { placeholder: 'Button text' }), link('href', 'Button link'), { name: 'image', label: 'Picture', type: 'image' }],
    start: { title: 'Page title', text: '', button: '', href: '', image: '' },
  },
  image: {
    label: 'Picture', icon: 'image', group: 'Basics', about: 'One picture with a caption',
    fields: [{ name: 'image', label: 'Picture', type: 'image' }, t('caption', 'Caption', { placeholder: 'Caption' }), pick('size', 'Width', [['wide', 'Wide'], ['full', 'Edge to edge'], ['column', 'Right column']]), link('href', 'Link')],
    start: { image: '', caption: '', size: 'wide', href: '' },
  },
  gallery: {
    label: 'Gallery', icon: 'images', group: 'Basics', about: 'Several pictures in a grid',
    fields: [{ name: 'images', label: 'Pictures', type: 'images' }, pick('columns', 'Columns', [['2', '2'], ['3', '3'], ['4', '4']]), { name: 'crop', label: 'Crop to the same shape', type: 'toggle' }],
    start: { images: [], columns: '3', crop: true },
  },
  media: {
    label: 'Picture and text', icon: 'panel-left', group: 'Basics', about: 'A picture beside your words',
    fields: [{ name: 'image', label: 'Picture', type: 'image' }, { name: 'html', label: 'Text', type: 'rich', inline: true, placeholder: 'Write here' }, pick('side', 'Picture side', [['left', 'Left'], ['right', 'Right']])],
    start: { image: '', html: '<h2>Heading</h2><p></p>', side: 'left' },
  },
  columns: {
    label: 'Columns', icon: 'columns-3', group: 'Basics', about: 'Two to four columns of text',
    fields: [{ name: 'items', label: 'Columns', type: 'list', item: 'column', max: 4, fields: [{ name: 'html', label: 'Text', type: 'rich', inline: true, placeholder: 'Write here' }] }],
    start: { items: [{ html: '<h3>First</h3><p></p>' }, { html: '<h3>Second</h3><p></p>' }] },
  },
  buttons: {
    label: 'Buttons', icon: 'square-mouse-pointer', group: 'Basics', about: 'One or more links that stand out',
    fields: [{ name: 'items', label: 'Buttons', type: 'list', item: 'button', max: 6, fields: [t('label', 'Text', { placeholder: 'Button' }), link('href', 'Link'), pick('style', 'Style', [['solid', 'Solid'], ['brick', 'Underlined']])] }, pick('place', 'Position', [['left', 'Left'], ['right', 'Right column'], ['center', 'Center']])],
    start: { items: [{ label: 'Contact us', href: '/contact', style: 'solid' }], place: 'left' },
  },
  quote: {
    label: 'Quote', icon: 'quote', group: 'Basics', about: 'Words from a customer',
    fields: [t('text', 'Quote', { long: true, placeholder: 'What they said' }), t('name', 'Name', { placeholder: 'Name' }), t('role', 'Role or company', { placeholder: 'Role or company' })],
    start: { text: '', name: '', role: '' },
  },
  list: {
    label: 'List with details', icon: 'list', group: 'Basics', about: 'Services, steps or prices in rows',
    fields: [t('heading', 'Heading', { placeholder: 'Heading' }), { name: 'items', label: 'Rows', type: 'list', item: 'row', fields: [t('title', 'Title', { placeholder: 'Title' }), t('text', 'Details', { long: true, placeholder: 'Details' }), link('href', 'Link')] }],
    start: { heading: 'Services', items: [{ title: 'First service', text: 'What it includes.', href: '' }, { title: 'Second service', text: 'What it includes.', href: '' }] },
  },
  faq: {
    label: 'Questions', icon: 'circle-help', group: 'Basics', about: 'Answers that open on click. Google can read them as an FAQ',
    fields: [t('heading', 'Heading', { placeholder: 'Heading' }), { name: 'items', label: 'Questions', type: 'list', item: 'question', fields: [t('q', 'Question', { placeholder: 'Question' }), t('a', 'Answer', { long: true, placeholder: 'Answer' })] }],
    start: { heading: 'Questions', items: [lorem, lorem] },
  },
  video: {
    label: 'Video', icon: 'play', group: 'Basics', about: 'YouTube, Vimeo or your own file',
    fields: [{ name: 'url', label: 'YouTube or Vimeo address', type: 'text' }, { name: 'file', label: 'Or a video from your media', type: 'file', kind: 'video' }, t('caption', 'Caption', { placeholder: 'Caption' })],
    start: { url: '', file: '', caption: '' },
  },
  map: {
    label: 'Map', icon: 'map-pin', group: 'Basics', about: 'Google Maps for your address',
    fields: [{ name: 'place', label: 'Address or place', type: 'text' }, { name: 'zoom', label: 'Zoom', type: 'number', min: 3, max: 20 }],
    start: { place: '', zoom: 14 },
  },
  spacer: {
    label: 'Space', icon: 'unfold-vertical', group: 'Basics', about: 'Extra room or a line between sections',
    fields: [pick('size', 'Height', [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]), { name: 'line', label: 'Show a line', type: 'toggle' }],
    start: { size: 'medium', line: false },
  },
  html: {
    label: 'HTML', icon: 'code', group: 'Basics', about: 'Your own markup. Scripts are removed',
    fields: [{ name: 'code', label: 'HTML', type: 'textarea', code: true, html: true }],
    start: { code: '' },
  },
  hero: {
    label: 'Crash headline', icon: 'person-standing', group: 'Crashworthy', about: 'A huge headline with the 3D crash test dummy',
    fields: [t('title', 'Headline', { long: true, placeholder: 'Headline' }), t('text', 'Text', { long: true, placeholder: 'One or two sentences' }), t('button', 'Button', { placeholder: 'Button text' }), link('href', 'Button link'), t('more', 'Second link', { placeholder: 'Second link' }), link('moreHref', 'Second link goes to'), pick('pose', 'The dummy', [['throw', 'Flies into the headline'], ['hang', 'Hangs from a cable'], ['sit', 'Sits on the headline'], ['none', 'Not here']])],
    start: { title: 'Your headline', text: '', button: 'Start a project', href: '/contact', more: '', moreHref: '', pose: 'throw' },
  },
  panel: {
    label: 'Color panel', icon: 'panel-top', group: 'Crashworthy', about: 'A full screen of color. The next one crushes it as people scroll',
    fields: [{ name: 'color', label: 'Color', type: 'color' }, pick('project', 'Show a project', 'projects', { none: 'None', help: 'Uses its pictures, and its name and summary where you leave the text empty.' }), t('title', 'Title', { long: true, placeholder: 'Title' }), t('text', 'Text', { long: true, placeholder: 'Text' }), t('button', 'Button', { placeholder: 'Button text' }), link('href', 'Button link')],
    start: { color: '#1b46f5', project: '', title: '', text: '', button: '', href: '' },
  },
  intro: {
    label: 'Statement', icon: 'whole-word', group: 'Crashworthy', about: 'Large words that darken as people read',
    fields: [t('main', 'First part', { long: true, placeholder: 'First part' }), t('more', 'Second part', { long: true, placeholder: 'Second part' })],
    start: { main: 'Say the one thing people should remember.', more: '' },
  },
  work: {
    label: 'Projects', icon: 'layout-grid', group: 'Crashworthy', about: 'Your projects as color bands, large pictures or a list',
    fields: [t('heading', 'Heading', { placeholder: 'Heading (hidden when empty)' }), pick('source', 'Which projects', [['featured', 'Featured'], ['other', 'Not featured'], ['all', 'All']]), pick('look', 'Look', [['bands', 'Color bands that open'], ['grid', 'Large pictures'], ['list', 'List']]), { name: 'limit', label: 'How many', type: 'number', min: 0, max: 60, help: '0 shows all of them.' }],
    start: { heading: '', source: 'all', look: 'bands', limit: 0 },
  },
  demos: {
    label: 'Services with demos', icon: 'hand', group: 'Crashworthy', about: 'Each service next to something people can try',
    fields: [{ name: 'items', label: 'Services', type: 'list', item: 'service', max: 8, fields: [t('title', 'Title', { placeholder: 'Title' }), t('text', 'Text', { long: true, placeholder: 'What it includes' }), pick('demo', 'What people can try', [['none', 'Nothing'], ['resize', 'Resize a real site'], ['orders', 'Run a restaurant’s orders'], ['password', 'Crash a password'], ['cleanup', 'Clean up a messy list']])] }],
    start: { items: [{ title: 'First service', text: 'What it includes.', demo: 'resize' }, { title: 'Second service', text: 'What it includes.', demo: 'orders' }] },
  },
  breaker: {
    label: 'Break this form', icon: 'hammer', group: 'Crashworthy', about: 'Two forms take the same six hits. One of them holds',
    fields: [t('title', 'Title', { long: true, placeholder: 'Title' }), t('text', 'Text', { long: true, placeholder: 'Text' }), t('weak', 'Name of the weak form', { placeholder: 'A typical form' }), t('strong', 'Name of the strong form', { placeholder: 'Ours' })],
    start: { title: 'Pick a way to break it.', text: 'Both forms run right here in your browser. Nothing you do is sent anywhere.', weak: 'A typical form', strong: 'Ours' },
  },
  stages: {
    label: 'Stages', icon: 'list-ordered', group: 'Crashworthy', about: 'Numbered steps whose titles stretch as people scroll',
    fields: [t('heading', 'Heading', { placeholder: 'Heading (hidden when empty)' }), { name: 'items', label: 'Stages', type: 'list', item: 'stage', max: 12, fields: [t('title', 'Title', { placeholder: 'Title' }), t('text', 'Text', { long: true, placeholder: 'What happens' })] }],
    start: { heading: '', items: [{ title: 'First step', text: 'What happens.' }, { title: 'Second step', text: 'What happens.' }] },
  },
  compare: {
    label: 'Guest and attacker', icon: 'square-split-horizontal', group: 'Crashworthy', about: 'Drag to see what hides behind a page',
    fields: [t('title', 'Title', { long: true, placeholder: 'Title' }), { name: 'image', label: 'Picture', type: 'image' }, { name: 'checks', label: 'Points', type: 'list', item: 'point', max: 4, fields: [t('title', 'Question', { placeholder: 'Question' }), t('text', 'Answer', { long: true, placeholder: 'Answer' })] }, t('note', 'Note on the left', { long: true, placeholder: 'Note' }), t('more', 'Note on the right', { long: true, placeholder: 'Second note' })],
    start: { title: 'What visitors see, and what we check.', image: '', checks: [{ title: 'Question', text: 'Answer' }], note: 'Drag to compare.', more: '' },
  },
  squeeze: {
    label: 'Resize a site', icon: 'monitor-smartphone', group: 'Crashworthy', about: 'Drag a handle to shrink a project from desktop to phone',
    fields: [t('title', 'Title', { long: true, placeholder: 'Title' }), t('note', 'Note', { long: true, placeholder: 'Note' }), pick('project', 'Project', 'projects', { none: 'The first one', help: 'Needs a computer, a tablet and a phone picture.' }), { name: 'behind', label: 'Words behind the page', type: 'text' }],
    start: { title: 'Squeeze it.', note: 'The page has to fit every screen your customers own.', project: '', behind: 'Still fits.' },
  },
  posts: {
    label: 'Latest posts', icon: 'newspaper', group: 'Crashworthy', about: 'The newest posts from your blog',
    fields: [t('heading', 'Heading', { placeholder: 'Heading' }), { name: 'limit', label: 'How many', type: 'number', min: 1, max: 12 }, pick('category', 'Category', 'categories')],
    start: { heading: 'From the blog', limit: 3, category: '' },
  },
  contact: {
    label: 'Contact form', icon: 'mail', group: 'Crashworthy', about: 'A form with huge fields. Messages arrive in this panel',
    fields: [t('title', 'Title', { long: true, placeholder: 'Title' }), t('text', 'Text', { long: true, placeholder: 'Text' }), { name: 'askPhone', label: 'Ask for a phone number', type: 'toggle' }, t('button', 'Button', { placeholder: 'Send message' }), { name: 'thanks', label: 'After sending, say', type: 'text' }],
    start: { title: 'What are we building?', text: '', askPhone: false, button: 'Send message', thanks: 'Got it. We’ll reply by email.' },
  },
};

export const spacing = [['normal', 'Normal'], ['none', 'None'], ['large', 'Large']];
export const newId = () => Math.random().toString(36).slice(2, 10);
// JSON, not structuredClone: rows that start out equal must not stay the same object.
export const makeBlock = (type, data = {}) => ({ id: newId(), type, data: JSON.parse(JSON.stringify({ ...blocks[type].start, ...data })), anchor: '', space: 'normal', hidden: false });

/** Starting points offered when you add a page. */
export const layouts = {
  blank: { label: 'Blank', about: 'A title and an empty text section', make: (title) => [makeBlock('banner', { title }), makeBlock('text')] },
  about: { label: 'About', about: 'Your story, a picture and a quote', make: (title) => [makeBlock('banner', { title, text: 'Say who you are in one sentence.' }), makeBlock('image'), makeBlock('text', { label: 'Our story', html: '<p>How it started, and why you do this work.</p>' }), makeBlock('list', { heading: 'How we work', items: [{ title: 'First thing we care about', text: 'Why it matters to customers.', href: '' }, { title: 'Second thing', text: 'Why it matters to customers.', href: '' }] }), makeBlock('contact')] },
  service: { label: 'Service', about: 'What you offer, questions and a contact form', make: (title) => [makeBlock('banner', { title, text: 'What the customer gets, in one sentence.', button: 'Ask for a price', href: '#contact' }), makeBlock('list', { heading: 'What you get' }), makeBlock('work', { heading: 'Recent work', source: 'featured', look: 'grid', limit: 2 }), makeBlock('faq'), { ...makeBlock('contact'), anchor: 'contact' }] },
  landing: { label: 'Landing page', about: 'The dummy, two color panels and a form', make: (title) => [makeBlock('hero', { title }), makeBlock('panel', { title: 'What you offer.', text: 'Why it matters to customers.' }), makeBlock('panel', { color: '#ff4a22', title: 'Why it works.', text: 'Your best proof.' }), { ...makeBlock('contact'), anchor: 'contact' }] },
  contact: { label: 'Contact', about: 'Form, details and a map', make: (title) => [makeBlock('banner', { title }), makeBlock('contact', { title: 'Send a message.' }), makeBlock('map')] },
};

/** Walks every field of a block, including rows inside lists. */
export function eachField(block, visit) {
  const walk = (fields, data) => {
    for (const field of fields) {
      visit(field, data);
      if (field.type === 'list') for (const row of data[field.name] || []) walk(field.fields, row);
    }
  };
  if (blocks[block.type]) walk(blocks[block.type].fields, block.data);
}
