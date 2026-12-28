// The content a new database starts with. A project's pictures are <slug>-1, -2 and so on,
// plus <slug>-tablet and <slug>-phone. After the first run everything is edited in
// the panel at /admin, and changes here no longer do anything.
const shots = (slug, count) => Array.from({ length: count }, (_, i) => `${slug}-${i + 1}`);
const gh = (repo) => `https://github.com/malik7708/${repo}`;

export const site = {
  name: 'Crashworthy',
  tagline: 'Websites, crash-tested',
  // Leave empty to hide it from the site.
  email: '',
  phone: '+92 315 1753668',
  location: '',
  // true adds a "View the code" link to projects that have a public repository.
  showCode: false,
};

// Repositories `npm run github:sync` should leave out.
export const ignoredRepos = ['portfolio'];

/** The pages of the site. Each has its own color and its own layout. `home` is the homepage. */
export const pages = [
  {
    slug: 'home', title: 'Home', color: '#ffc21a',
    seo: { title: 'Crashworthy | Web design and development, crash-tested', description: 'Crashworthy designs and builds websites, online stores and web apps, then hits them with slow phones, bad input and real attack tools before your customers do.' },
    blocks: [
      ['hero', { title: 'We build\nwebsites, then\ncrash them.', text: 'Slow phones, bad input, real attack tools. Every site we make takes the hit before your customers ever see it.', button: 'Start a project', href: '/contact', more: 'See the work', moreHref: '/work', pose: 'throw' }],
      ['panel', { project: 'vt-telecom', color: '#4a2533', text: 'Voice, numbers and SMS for call centers. Buyers send their traffic and get a rate back.', button: 'Open the project' }],
      ['panel', { project: 'lr-fragrances', color: '#e3b04b', text: 'A perfume store with a cart, checkout, order tracking and an admin area.', button: 'Open the project' }],
      ['panel', { project: 'digitaldine', color: '#6a4bd8', text: 'Guests scan a code at the table, order and call a waiter. Staff see every table on one screen.', button: 'Open the project' }],
      ['panel', { color: '#1b46f5', title: 'Sites, stores,\napps, security.', text: 'Four services. Each one comes with something you can try right on the page.', button: 'Try our services', href: '/services' }],
      ['panel', { color: '#ff4a22', title: 'Now you\nbreak one.', text: 'We put two forms side by side. Six ways to wreck them, one click each.', button: 'Go to the crash test', href: '/crash-test' }],
      ['panel', { color: '#1fc16b', title: 'What are\nwe building?', text: 'Tell us what you need. A few plain sentences are plenty.', button: 'Start a project', href: '/contact' }],
    ],
  },
  {
    slug: 'work', title: 'Work', color: '#ffffff',
    seo: { title: 'Work', description: 'Websites, online stores, restaurant and billing systems and security tools built by Crashworthy, each shown on desktop, tablet and phone.' },
    blocks: [['work', { heading: 'Still standing.', source: 'all', look: 'bands' }]],
  },
  {
    slug: 'services', title: 'Services', color: '#1b46f5',
    seo: { title: 'Services', description: 'Websites and online stores, web apps, security testing and automation. Try a working demo of each one on the page.', schema: 'Service' },
    blocks: [
      ['banner', { title: 'Try it before\nyou buy it.', text: 'Every service below comes with something you can push, type into or drag. Go ahead.' }],
      ['demos', { items: [
        { title: 'Websites and stores', text: 'Marketing sites, service pages and shops with a cart, checkout and order tracking. This is a real one we built. Drag the edge and see if it breaks.', demo: 'resize' },
        { title: 'Web apps', text: 'Dashboards for orders, bookings, invoices and payments, with a login for each role. We built the real version of this for restaurants.', demo: 'orders' },
        { title: 'Security testing', text: 'We attack networks and web apps you own, using the same tools criminals use: Nmap, Burp Suite, Wireshark. Then we tell you what to fix first.', demo: 'password' },
        { title: 'Automation', text: 'Scripts and backend jobs that take over the work nobody wants: cleaning lists, moving data, pulling reports.', demo: 'cleanup' },
      ] }],
      ['faq', { heading: 'Good questions', items: [
        { q: 'What does it cost?', a: 'It depends on the size of the job. Tell us what you need and we’ll send a price and a timeline before any work starts.' },
        { q: 'Can I edit the site myself?', a: 'Yes. You get a panel where you can change text, pictures, pages and search settings without touching code.' },
        { q: 'Do you work remotely?', a: 'Yes. We work online with clients anywhere, and we’ll find a call time that fits your day.' },
        { q: 'Will you test a site you didn’t build?', a: 'Yes, as long as you own it or can show us written permission from whoever does.' },
      ] }],
      ['buttons', { items: [{ label: 'Start a project', href: '/contact', style: 'solid' }, { label: 'Watch us break things', href: '/crash-test', style: 'brick' }], place: 'right' }],
    ],
  },
  {
    slug: 'crash-test', title: 'Crash test', color: '#ff4a22',
    seo: { title: 'The crash test', description: 'Two contact forms, six ways to break them. See what Crashworthy does to every website before it goes live.' },
    blocks: [
      ['hero', { title: 'Go ahead,\nbreak it.', text: 'Car makers crash the car in a lab so nobody finds out on the road. We do that with websites.', button: '', href: '', more: '', moreHref: '', pose: 'hang' }],
      ['breaker', { title: 'Two forms. Six hits.', text: 'Pick a way to wreck them. Both run right here in your browser, and nothing you do is sent anywhere.', weak: 'A typical form', strong: 'Ours' }],
      ['stages', { heading: 'What every site goes through', items: [
        { title: 'Slow it down.', text: 'We load it like a cheap phone on a weak signal would. Whatever takes too long gets cut.' },
        { title: 'Squeeze it.', text: 'Every page is checked at desktop, tablet and phone width, with large text switched on.' },
        { title: 'Feed it garbage.', text: 'Empty fields, emoji names, endless messages, ten clicks where one was enough.' },
        { title: 'Attack it.', text: 'We go after it with Nmap, Burp Suite and Wireshark, looking for the way in.' },
        { title: 'Fix it. Go again.', text: 'Whatever broke gets repaired, and the test starts over from the top.' },
      ] }],
      ['compare', { title: 'Your guest sees a menu.\nWe see ways in.', image: 'digitaldine-2', checks: [
        { title: 'Can someone fake a table?', text: 'No. A scanned QR code has to match a table in the database before the menu trusts it.' },
        { title: 'Can an order carry an attack?', text: 'No. What a guest types at checkout is saved with prepared statements, so it never runs as SQL.' },
        { title: 'Can one table spam the waiter?', text: 'No. The system looks for a call that’s still pending before it adds another.' },
      ], note: 'Drag to compare. This is DigitalDine, an ordering system we built for restaurants.', more: 'Our security work is certified: Certified Ethical Hacker (CEH), Cisco Certified Network Associate (CCNA) and an Advanced Diploma in Cybersecurity.' }],
      ['buttons', { items: [{ label: 'Test my site', href: '/contact', style: 'solid' }], place: 'left' }],
    ],
  },
  {
    slug: 'about', title: 'About', color: '#ffb1cf',
    seo: { title: 'About', description: 'Crashworthy is a small web studio that designs, builds and attacks its own work, so problems show up in the lab and not in front of your customers.', schema: 'AboutPage' },
    blocks: [
      ['hero', { title: 'Better it\nbreaks here.', text: 'We’re a small web studio. The one sitting down has the hardest job.', button: '', href: '', more: '', moreHref: '', pose: 'sit' }],
      ['intro', { main: 'The people who design your site also write the code, and then do their best to ruin it.', more: 'It’s a strange way to treat your own work. It’s also why we sleep fine after launch.' }],
      ['list', { heading: 'What it’s like to work with us', items: [
        { title: 'You hear it straight', text: 'What’s broken, what it takes to fix, and what can wait. In plain English.', href: '' },
        { title: 'You see it early', text: 'You get a working link while we build, so nothing on launch day is a surprise.', href: '' },
        { title: 'You run it yourself', text: 'Change words, pictures and pages from a simple panel. No code, no waiting on us.', href: '' },
      ] }],
      ['list', { heading: 'Certified', items: [
        { title: 'Certified Ethical Hacker', text: 'CEH, 2025', href: '' },
        { title: 'Cisco Certified Network Associate', text: 'CCNA, 2025', href: '' },
        { title: 'Advanced Diploma in Cybersecurity', text: '2025', href: '' },
      ] }],
      ['buttons', { items: [{ label: 'Start a project', href: '/contact', style: 'solid' }, { label: 'See the work', href: '/work', style: 'brick' }], place: 'right' }],
    ],
  },
  {
    slug: 'contact', title: 'Start a project', color: '#1fc16b',
    seo: { title: 'Start a project', description: 'Tell Crashworthy what you need built, fixed or tested. We reply by email with questions, a price and a timeline.', schema: 'ContactPage' },
    blocks: [['contact', { title: 'What are we building?', text: 'A new site, a store, an app, or something you want us to attack. We’ll reply by email.', askPhone: false, button: 'Send it', thanks: 'Got it. We’ll reply by email.' }]],
  },
];

export const menu = [['Work', '/work'], ['Services', '/services'], ['Crash test', '/crash-test'], ['About', '/about'], ['Start a project', '/contact']];

export const projects = [
  {
    slug: 'vt-telecom', title: 'VT Telecom', category: 'Business telecom', featured: true, color: '#4a2533',
    summary: 'A site for a company that sells voice routes, phone numbers and SMS to businesses, carriers and call centers. Visitors share their traffic and ask for a rate analysis.',
    features: ['Six services, each with its own page', 'Rate analysis requests', 'Pages on the network and how it works', 'Search metadata and sitemap'],
    tech: ['Node.js', 'HTML', 'CSS', 'JavaScript'], live_url: 'https://vttelecom.com', images: shots('vt-telecom', 3),
  },
  {
    slug: 'lr-fragrances', title: 'LR Fragrances', category: 'Online store', featured: true, color: '#e3b04b',
    summary: 'A perfume shop with a product catalog, cart and checkout. Customers can track an order, and the owner manages products and discounts.',
    features: ['Product pages with reviews and discounts', 'Cart, checkout and order confirmation', 'Order tracking, returns and support tickets', 'Admin area for products'],
    tech: ['Python', 'Flask', 'SQLite', 'HTML', 'CSS', 'JavaScript'], repo_url: gh('LR-Fragrances'), images: shots('lr-fragrances', 3),
  },
  {
    slug: 'digitaldine', title: 'DigitalDine', category: 'Restaurant system', featured: true, color: '#6a4bd8',
    summary: 'Guests scan the QR code on their table to see the menu, order and call a waiter. Staff follow every table from one dashboard.',
    features: ['A QR code for each table', 'Waiter calls with pending and completed states', 'Orders and revenue by table', 'Menu, banner and reservation management'],
    tech: ['PHP', 'MySQL', 'JavaScript', 'CSS'], repo_url: gh('restaurant_projects'), images: shots('digitaldine', 2),
  },
  {
    slug: 'voipterminator-telecom', title: 'VoIPTerminator Telecom', category: 'Business telecom', featured: true, color: '#16c2e8',
    summary: 'A site for a business phone company. It explains hosted PBX, SIP trunking and messaging in plain pages, and collects requests for a rate review.',
    features: ['Six services, each with its own page', 'Rate review form with country codes', 'Animated voice network on the homepage', 'Search metadata and sitemap'],
    tech: ['Node.js', 'HTML', 'CSS', 'JavaScript'], live_url: 'https://www.voipterminatortelecom.com', images: shots('voipterminator-telecom', 3),
  },
  {
    slug: 'mg-rawalpindi', title: 'MG Rawalpindi', category: 'Car dealership', featured: true, color: '#d3122b',
    summary: 'A dealership site for MG cars. Buyers compare models, work out monthly payments and book a test drive.',
    features: ['A page for every model, sorted by hybrid, gas, diesel and electric', 'Finance calculator', 'Test drive and call back requests', 'Service, parts and accessories'],
    tech: ['WordPress', 'Avada'], live_url: 'https://mgrawalpindi.com', images: shots('mg-rawalpindi', 3),
  },
  {
    slug: 'islamabad-pestcontrol', title: 'Islamabad PestControl', category: 'Service business', featured: true, color: '#c5ee4f',
    summary: 'A site for a pest control company, with a page for each treatment and a request form that saves to a database.',
    features: ['Separate pages for termite, fumigation and pest services', 'Requests saved with the service people picked', 'Blog and frequently asked questions', 'Search metadata and sitemap'],
    tech: ['Next.js', 'TypeScript', 'Tailwind CSS', 'Prisma', 'PostgreSQL'], repo_url: gh('Pestpro-'), live_url: 'https://pestpro-topaz.vercel.app', images: shots('islamabad-pestcontrol', 3),
  },
  {
    slug: 'speedup-net', title: 'SpeedUP Net', category: 'Billing system', featured: true, color: '#1a7a4a',
    summary: 'A web app that handles invoices, payment tracking and financial reports for an internet provider.',
    features: ['Invoicing', 'Payment tracking', 'Financial reports', 'Secure sign-in'],
    tech: ['PHP', 'MySQL', 'Bootstrap', 'HTML'], images: shots('speedup-net', 3),
  },
  {
    slug: 'abbasia-welfare-trust', title: 'Al Abbasia Welfare Trust', category: 'Nonprofit', featured: true, color: '#bfe5cf',
    summary: 'A site for a charity that raises money and signs up volunteers. It runs in two languages, one of them written right to left.',
    features: ['Two full language versions of every page', 'Pages for projects, news, donations and volunteers', 'Photo gallery with filters', 'Remembers each visitor’s language'],
    tech: ['Python', 'Flask', 'Jinja2', 'JavaScript', 'CSS'], repo_url: gh('Abbasia-trust'), live_url: 'https://abbasia-trust.vercel.app', images: shots('abbasia-welfare-trust', 3),
  },
  {
    slug: 'eduit', title: 'EduIT', category: 'Training school', featured: true, color: '#ff8a1e',
    summary: 'A site for IT courses, with a page for each subject and a sign-up form.',
    features: ['Pages for web development, Python, AI, graphic design and cybersecurity', 'Sign-up and contact pages', 'Fits every screen size'],
    tech: ['HTML', 'CSS', 'JavaScript'], repo_url: gh('it-web'), images: shots('eduit', 2),
  },
  {
    slug: 'netscan-pro', title: 'NetScan Pro', category: 'Security tool', color: '#000000',
    summary: 'A network scanner for Kali Linux that finds live hosts, open ports and the services behind them. For networks you own or have permission to test.',
    features: ['Multi-threaded port scanning', 'Host discovery', 'Service banner grabbing', 'MAC address vendor lookup'],
    tech: ['Python', 'Kali Linux'], repo_url: gh('netscan-pro'), images: shots('netscan-pro', 2),
  },
  {
    slug: 'wifi-auditor', title: 'Wi-Fi Auditor', category: 'Security tool', color: '#2b2f77',
    summary: 'Tests how well a Wi-Fi network’s password holds up. For authorized penetration testing only.',
    features: ['Automatic and manual modes', 'Handshake capture', 'Password strength testing'],
    tech: ['Python', 'Kali Linux', 'aircrack-ng', 'hashcat'], repo_url: gh('speedUp'), images: shots('wifi-auditor', 1),
  },
  {
    slug: 'passguard', title: 'PassGuard', category: 'Security tool', color: '#ff9ec4',
    summary: 'Checks how strong a password is and says exactly what to change. The password stays hidden while you type.',
    features: ['Length and character checks', 'A strength rating', 'A list of fixes for weak passwords'],
    tech: ['Python'], images: shots('passguard', 2),
  },
  {
    slug: 'cyber-pro', title: 'Cyber Pro', category: 'Education', color: '#1b7fe0',
    summary: 'A cybersecurity learning site that sorts tools into offensive and defensive, with an admin area for adding more.',
    features: ['Offensive and defensive tool libraries', 'Admin dashboard', 'Lockout after three failed sign-ins'],
    tech: ['Python', 'Flask', 'JavaScript'], repo_url: gh('myapp'), images: shots('cyber-pro', 1),
  },
];
