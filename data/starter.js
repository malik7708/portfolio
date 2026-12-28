// The content a new database starts with. A project's pictures are <slug>-1, -2 and so on,
// plus <slug>-tablet and <slug>-phone. After the first run everything is edited in
// the panel at /admin, and changes here no longer do anything.
const shots = (slug, count) => Array.from({ length: count }, (_, i) => `${slug}-${i + 1}`);
const gh = (repo) => `https://github.com/malik7708/${repo}`;

export const site = {
  name: 'Crashworthy',
  tagline: 'Websites that hold up',
  // Leave empty to hide it from the site.
  email: '',
  phone: '+92 315 1753668',
  location: '',
  // true adds a "View the code" link to projects that have a public repository.
  showCode: false,
};

// Repositories `npm run github:sync` should leave out.
export const ignoredRepos = ['portfolio'];

/** The pages of the site, each with its own layout. `home` is the homepage. */
export const pages = [
  {
    slug: 'home', title: 'Home',
    seo: { title: 'Crashworthy | Web design and development', description: 'Crashworthy designs and builds websites, online stores and web apps, and tests each one for speed, security and every screen size before it goes live.' },
    blocks: [
      ['hero', { title: 'We design and build websites that hold up.', text: 'Company sites, stores and web apps, tested for speed, security and every screen before they go live.', button: 'Start a project', href: '/contact', more: '', moreHref: '', show: 'projects', limit: 5 }],
      ['list', { heading: 'What we do', look: 'cells', items: [
        { title: 'Websites and stores', text: 'Company sites, service pages and shops with a cart, checkout and order tracking.', href: '/services', figure: 'screens' },
        { title: 'Web apps', text: 'Dashboards for orders, bookings, invoices and payments, with a login for each role.', href: '/services', figure: 'board' },
        { title: 'Security testing', text: 'We look for the ways into a network or web app you own, and tell you what to fix first.', href: '/services', figure: 'scan' },
        { title: 'Automation', text: 'Scripts that clean lists, move data and pull reports, so nobody has to do it by hand.', href: '/services', figure: 'tidy' },
      ] }],
      ['work', { heading: 'More of our work', source: 'featured', look: 'grid', skip: 5, limit: 4, more: 'All projects', href: '/work' }],
      ['stages', { heading: 'How a project runs', look: 'stairs', items: [
        { title: 'Talk', text: 'You tell us what you need. We reply with questions, a price and a timeline.' },
        { title: 'Design', text: 'You see the main pages early, on a working link, and tell us what to change.' },
        { title: 'Build', text: 'We write the code, add your content and set up a panel where you can edit it yourself.' },
        { title: 'Test and launch', text: 'We check speed, security and every screen size, fix what we find and put the site live.' },
      ] }],
      ['panel', { title: 'Have a project in mind?', text: 'Tell us about it in a few sentences. We’ll reply by email with questions, a price and a timeline.', button: 'Start a project', href: '/contact' }],
    ],
  },
  {
    slug: 'work', title: 'Work',
    seo: { title: 'Our work', description: 'Websites, online stores, restaurant and billing systems and security tools built by Crashworthy, each shown on desktop, tablet and phone.' },
    blocks: [
      ['banner', { title: 'Our work', text: 'Company sites, stores and systems we’ve designed and built. Open one to see it on a desktop, a tablet and a phone.' }],
      ['work', { source: 'featured', look: 'mixed' }],
      ['work', { heading: 'Security tools and training', source: 'other', look: 'list' }],
      ['panel', { title: 'Want something like this?', text: 'Tell us which project is closest to what you need, and we’ll start from there.', button: 'Start a project', href: '/contact' }],
    ],
  },
  {
    slug: 'services', title: 'Services',
    seo: { title: 'Services', description: 'Websites and online stores, web apps, security testing and automation. Try a small working demo of each one on the page.', schema: 'Service' },
    blocks: [
      ['banner', { title: 'What we can do for you', text: 'Four services, each with a small demo you can try right here.' }],
      ['demos', { items: [
        { title: 'Websites and stores', text: 'Company sites, service pages and shops with a cart, checkout and order tracking. They load fast, fit every screen and come with a panel to edit them.\n\nDrag the edge of this one to see it on a tablet and a phone.', demo: 'resize' },
        { title: 'Web apps', text: 'Dashboards for orders, bookings, invoices and payments, with a login for each role.\n\nThis is a small version of the ordering system we built for restaurants.', demo: 'orders' },
        { title: 'Security testing', text: 'We test networks and web apps you own with the tools attackers use, such as Nmap, Burp Suite and Wireshark. You get a list of what we found and what to fix first.\n\nPasswords are often the first way in. See how long one would last.', demo: 'password' },
        { title: 'Automation', text: 'Scripts and backend jobs that take over repetitive work: cleaning lists, moving data between systems, pulling reports.\n\nRun this one on a messy customer list.', demo: 'cleanup' },
      ] }],
      ['faq', { heading: 'Questions', items: [
        { q: 'What does it cost?', a: 'It depends on the size of the job. Tell us what you need and we’ll send a price and a timeline before any work starts.' },
        { q: 'Can I edit the site myself?', a: 'Yes. You get a panel where you can change text, pictures, pages and search settings without touching code.' },
        { q: 'Do you work remotely?', a: 'Yes. We work online with clients anywhere, and we’ll find a call time that fits your day.' },
        { q: 'Will you test a site you didn’t build?', a: 'Yes, as long as you own it or can show us written permission from whoever does.' },
      ] }],
      ['panel', { title: 'Not sure which one you need?', text: 'Describe the problem and we’ll suggest the simplest way to solve it.', button: 'Start a project', href: '/contact' }],
    ],
  },
  {
    slug: 'crash-test', title: 'How we test',
    seo: { title: 'How we test', description: 'See how Crashworthy tests every website for speed, screen sizes, bad input and security before it goes live, and try one of the tests yourself.' },
    blocks: [
      ['banner', { title: 'We test every site before your customers do', text: 'Speed, screen sizes, bad input and security. You can try one of the tests yourself.', tone: 'dark' }],
      ['breaker', { title: 'Try to break this form', text: 'Pick a test and compare. Everything runs in your browser, and nothing is sent anywhere.', weak: 'A typical form', strong: 'Our form' }],
      ['stages', { heading: 'What every site goes through', look: 'bars', items: [
        { title: 'Speed', text: 'We load it the way a cheap phone on a weak signal would, and cut whatever takes too long.' },
        { title: 'Screens', text: 'We check every page at desktop, tablet and phone width, and with large text switched on.' },
        { title: 'Bad input', text: 'We send empty fields, very long messages and ten clicks where one was enough.' },
        { title: 'Security', text: 'We look for a way in with Nmap, Burp Suite and Wireshark.' },
        { title: 'Repeat', text: 'We fix whatever failed, then run the tests again from the start.' },
      ] }],
      ['compare', { title: 'What a guest sees, and what we check', image: 'digitaldine-2', checks: [
        { title: 'Can someone fake a table?', text: 'No. A scanned QR code has to match a table in the database before the menu trusts it.' },
        { title: 'Can an order carry an attack?', text: 'No. What a guest types at checkout is saved with prepared statements, so it never runs as SQL.' },
        { title: 'Can one table spam the waiter?', text: 'No. The system looks for a call that’s still pending before it adds another.' },
      ], note: 'Drag to compare. This is DigitalDine, an ordering system we built for restaurants.', more: 'Our security work is certified: Certified Ethical Hacker (CEH), Cisco Certified Network Associate (CCNA) and an Advanced Diploma in Cybersecurity.' }],
      ['panel', { title: 'Want us to test your site?', text: 'We can test any site you own, even if someone else built it.', button: 'Ask for a test', href: '/contact' }],
    ],
  },
  {
    slug: 'about', title: 'About',
    seo: { title: 'About', description: 'Crashworthy is a small web studio. The same people design, build and test your site, and you talk to them directly.', schema: 'AboutPage' },
    blocks: [
      ['banner', { title: 'A small studio that does the whole job', text: 'The people who design your site also write the code and test it. You talk to them directly, from the first message to launch.' }],
      ['work', { source: 'featured', look: 'phones', limit: 8 }],
      ['intro', { main: 'Our name is an engineering word. A crashworthy car or aircraft is one that protects the people inside when something goes wrong.', more: 'Websites run into trouble too: a slow phone, a form filled in wrong, someone looking for a way in. We plan for it from the first day, so your customers never have to notice.' }],
      ['list', { heading: 'What it’s like to work with us', items: [
        { title: 'You hear it straight', text: 'What’s broken, what it takes to fix, and what can wait. In plain English.', href: '' },
        { title: 'You see it early', text: 'You get a working link while we build, so nothing on launch day is a surprise.', href: '' },
        { title: 'You run it yourself', text: 'Change words, pictures and pages from a simple panel, without code and without waiting for us.', href: '' },
      ] }],
      ['list', { heading: 'Certifications', look: 'cells', items: [
        { title: 'Certified Ethical Hacker', text: 'CEH, 2025', href: '' },
        { title: 'Cisco Certified Network Associate', text: 'CCNA, 2025', href: '' },
        { title: 'Advanced Diploma in Cybersecurity', text: '2025', href: '' },
      ] }],
      ['panel', { title: 'Let’s talk about your site', text: 'A new one, or one that needs help. A few sentences are enough to start.', button: 'Start a project', href: '/contact' }],
    ],
  },
  {
    slug: 'contact', title: 'Start a project',
    seo: { title: 'Start a project', description: 'Tell Crashworthy what you need built, fixed or tested. We reply by email with questions, a price and a timeline.', schema: 'ContactPage' },
    blocks: [['contact', { title: 'Tell us about your project', text: 'A new site, a store, an app, or something you want tested. A few sentences are plenty.', askPhone: false, button: 'Send message', thanks: 'Thank you, your message is in. We’ll reply by email.', next: 'What happens next', steps: [{ text: 'We read your message and reply by email with a few questions.' }, { text: 'You get a price and a timeline before any work starts.' }, { text: 'You follow the work on a private link until launch.' }] }]],
  },
];

/** Text, address, and true for the one that looks like a button. */
export const menu = [['Work', '/work'], ['Services', '/services'], ['How we test', '/crash-test'], ['About', '/about'], ['Start a project', '/contact', true]];

export const projects = [
  {
    slug: 'vt-telecom', title: 'VT Telecom', category: 'Business telecom', featured: true, color: '#4a1f33',
    summary: 'A site for a company that sells voice routes, phone numbers and SMS to businesses, carriers and call centers. Visitors share their traffic and ask for a rate analysis.',
    features: ['Six services, each with its own page', 'Rate analysis requests', 'Pages on the network and how it works', 'Search metadata and sitemap'],
    tech: ['Node.js', 'HTML', 'CSS', 'JavaScript'], live_url: 'https://vttelecom.com', images: shots('vt-telecom', 3),
  },
  {
    slug: 'lr-fragrances', title: 'LR Fragrances', category: 'Online store', featured: true, color: '#d9a441',
    summary: 'A perfume shop with a product catalog, cart and checkout. Customers can track an order, and the owner manages products and discounts.',
    features: ['Product pages with reviews and discounts', 'Cart, checkout and order confirmation', 'Order tracking, returns and support tickets', 'Admin area for products'],
    tech: ['Python', 'Flask', 'SQLite', 'HTML', 'CSS', 'JavaScript'], repo_url: gh('LR-Fragrances'), images: shots('lr-fragrances', 3),
  },
  {
    slug: 'digitaldine', title: 'DigitalDine', category: 'Restaurant system', featured: true, color: '#3a2a94',
    summary: 'Guests scan the QR code on their table to see the menu, order and call a waiter. Staff follow every table from one dashboard.',
    features: ['A QR code for each table', 'Waiter calls with pending and completed states', 'Orders and revenue by table', 'Menu, banner and reservation management'],
    tech: ['PHP', 'MySQL', 'JavaScript', 'CSS'], repo_url: gh('restaurant_projects'), images: shots('digitaldine', 2),
  },
  {
    slug: 'mg-rawalpindi', title: 'MG Rawalpindi', category: 'Car dealership', featured: true, color: '#8e1423',
    summary: 'A dealership site for MG cars. Buyers compare models, work out monthly payments and book a test drive.',
    features: ['A page for every model, sorted by hybrid, gas, diesel and electric', 'Finance calculator', 'Test drive and call back requests', 'Service, parts and accessories'],
    tech: ['WordPress', 'Avada'], live_url: 'https://mgrawalpindi.com', images: shots('mg-rawalpindi', 3),
  },
  {
    slug: 'voipterminator-telecom', title: 'VoIPTerminator Telecom', category: 'Business telecom', featured: true, color: '#0f6f93',
    summary: 'A site for a business phone company. It explains hosted PBX, SIP trunking and messaging in plain pages, and collects requests for a rate review.',
    features: ['Six services, each with its own page', 'Rate review form with country codes', 'Animated voice network on the homepage', 'Search metadata and sitemap'],
    tech: ['Node.js', 'HTML', 'CSS', 'JavaScript'], live_url: 'https://www.voipterminatortelecom.com', images: shots('voipterminator-telecom', 3),
  },
  {
    slug: 'abbasia-welfare-trust', title: 'Al Abbasia Welfare Trust', category: 'Nonprofit', featured: true, color: '#bfe5cf',
    summary: 'A site for a charity that raises money and signs up volunteers. It runs in two languages, one of them written right to left.',
    features: ['Two full language versions of every page', 'Pages for projects, news, donations and volunteers', 'Photo gallery with filters', 'Remembers each visitor’s language'],
    tech: ['Python', 'Flask', 'Jinja2', 'JavaScript', 'CSS'], repo_url: gh('Abbasia-trust'), live_url: 'https://abbasia-trust.vercel.app', images: shots('abbasia-welfare-trust', 3),
  },
  {
    slug: 'islamabad-pestcontrol', title: 'Islamabad PestControl', category: 'Service business', featured: true, color: '#4c6b17',
    summary: 'A site for a pest control company, with a page for each treatment and a request form that saves to a database.',
    features: ['Separate pages for termite, fumigation and pest services', 'Requests saved with the service people picked', 'Blog and frequently asked questions', 'Search metadata and sitemap'],
    tech: ['Next.js', 'TypeScript', 'Tailwind CSS', 'Prisma', 'PostgreSQL'], repo_url: gh('Pestpro-'), live_url: 'https://pestpro-topaz.vercel.app', images: shots('islamabad-pestcontrol', 3),
  },
  {
    slug: 'speedup-net', title: 'SpeedUP Net', category: 'Billing system', featured: true, color: '#b9c7e8',
    summary: 'A web app that handles invoices, payment tracking and financial reports for an internet provider.',
    features: ['Invoicing', 'Payment tracking', 'Financial reports', 'Secure sign-in'],
    tech: ['PHP', 'MySQL', 'Bootstrap', 'HTML'], images: shots('speedup-net', 3),
  },
  {
    slug: 'eduit', title: 'EduIT', category: 'Training school', featured: true, color: '#b8440a',
    summary: 'A site for IT courses, with a page for each subject and a sign-up form.',
    features: ['Pages for web development, Python, AI, graphic design and cybersecurity', 'Sign-up and contact pages', 'Fits every screen size'],
    tech: ['HTML', 'CSS', 'JavaScript'], repo_url: gh('it-web'), images: shots('eduit', 2),
  },
  {
    slug: 'netscan-pro', title: 'NetScan Pro', category: 'Security tool', color: '#0c3a5e',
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
    slug: 'passguard', title: 'PassGuard', category: 'Security tool', color: '#7a2d52',
    summary: 'Checks how strong a password is and says exactly what to change. The password stays hidden while you type.',
    features: ['Length and character checks', 'A strength rating', 'A list of fixes for weak passwords'],
    tech: ['Python'], images: shots('passguard', 2),
  },
  {
    slug: 'cyber-pro', title: 'Cyber Pro', category: 'Education', color: '#1f4fbf',
    summary: 'A cybersecurity learning site that sorts tools into offensive and defensive, with an admin area for adding more.',
    features: ['Offensive and defensive tool libraries', 'Admin dashboard', 'Lockout after three failed sign-ins'],
    tech: ['Python', 'Flask', 'JavaScript'], repo_url: gh('myapp'), images: shots('cyber-pro', 1),
  },
];
