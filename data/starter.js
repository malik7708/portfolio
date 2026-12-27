// The content a new database starts with. A project's pictures are <slug>-1, -2 and so on,
// plus <slug>-tablet and <slug>-phone. After the first run everything is edited in
// the panel at /admin, and changes here no longer do anything.
const shots = (slug, count) => Array.from({ length: count }, (_, i) => `${slug}-${i + 1}`);
const gh = (repo) => `https://github.com/malik7708/${repo}`;

export const site = {
  name: 'Pakka',
  // The word on the hero wall. The Urdu font only holds these letters; a word in
  // English also works and uses the site font.
  wallWord: 'پکا',
  title: 'Pakka, websites and web apps that hold up',
  description: 'Pakka builds websites, online stores and web applications in Rawalpindi, Pakistan, and attack-tests them before they go live.',
  // Leave empty to hide it from the site.
  email: '',
  phone: '+92 315 1753668',
  phoneHref: 'tel:+923151753668',
  location: 'Rawalpindi, Pakistan',
  // true adds a "View code" link to projects that have a public repository.
  showCode: false,
};

// Repositories `npm run github:sync` should leave out.
export const ignoredRepos = ['portfolio'];

export const intro = {
  main: 'Pakka is what we call a thing done properly: a brick house, a kept promise, a finished job.',
  more: 'We think a website should earn the word.',
};

// Shown in the comparison. Each point is taken from the DigitalDine code.
export const inspection = {
  project: 'DigitalDine',
  slug: 'digitaldine',
  image: 'digitaldine-2',
  checks: [
    { title: 'Can someone fake a table?', text: 'No. A scanned QR code has to match a table in the database before the menu trusts it.' },
    { title: 'Can an order carry an attack?', text: 'No. What a guest types at checkout is saved with prepared statements, so it never runs as SQL.' },
    { title: 'Can one table spam the waiter?', text: 'No. The system looks for a call that is still pending before it adds another.' },
  ],
};

export const squeeze = { title: 'Pull the brick.', note: 'This is VT Telecom, a real site we built. Shrink it as far as you like.', project: 'vt-telecom', behind: 'Still fits.' };

export const services = [
  { title: 'Websites and stores', text: 'Marketing sites, service pages and shops with a cart, checkout and order tracking.', proof: ['lr-fragrances', 'LR Fragrances'] },
  { title: 'Web applications', text: 'Dashboards and admin panels for orders, bookings, invoices and payments, with a login for each role.', proof: ['digitaldine', 'DigitalDine'] },
  { title: 'Security testing', text: 'Penetration testing for networks and web applications you own, using Nmap, Burp Suite and Wireshark.', proof: ['netscan-pro', 'NetScan Pro'] },
  { title: 'Automation', text: 'Python scrapers, scripts and backend services that take over repetitive work.', proof: ['passguard', 'PassGuard'] },
];

export const projects = [
  {
    slug: 'mg-rawalpindi', title: 'MG Rawalpindi', category: 'Car dealership', featured: true,
    summary: 'The website of an MG car dealership on GT Road, Rawalpindi. Buyers compare models, work out monthly instalments and book a test drive.',
    features: ['A page for every model, sorted by hybrid, petrol, diesel and electric', 'Finance calculator', 'Test drive and call back requests', 'Service, parts and accessories'],
    tech: ['WordPress', 'Avada'], live_url: 'https://mgrawalpindi.com', images: shots('mg-rawalpindi', 3),
  },
  {
    slug: 'vt-telecom', title: 'VT Telecom', category: 'Business telecom', featured: true,
    summary: 'A site for a company that sells voice routes, phone numbers and SMS to businesses, carriers and call centres. Visitors share their traffic and ask for a rate analysis.',
    features: ['Six services, each with its own page', 'Rate analysis requests', 'Pages on the network and how it works', 'Search metadata and sitemap'],
    tech: ['Node.js', 'HTML', 'CSS', 'JavaScript'], live_url: 'https://vttelecom.com', images: shots('vt-telecom', 3),
  },
  {
    slug: 'voipterminator-telecom', title: 'VoIPTerminator Telecom', category: 'Business telecom', featured: true,
    summary: 'A site for a business phone company. It explains hosted PBX, SIP trunking and messaging in plain pages, and collects requests for a rate review.',
    features: ['Six services, each with its own page', 'Rate review form with country codes', 'Animated voice network on the homepage', 'Search metadata and sitemap'],
    tech: ['Node.js', 'HTML', 'CSS', 'JavaScript'], live_url: 'https://www.voipterminatortelecom.com', images: shots('voipterminator-telecom', 3),
  },
  {
    slug: 'lr-fragrances', title: 'LR Fragrances', category: 'Online store', featured: true,
    summary: 'A perfume shop with a product catalogue, cart and checkout. Customers can track an order, and the owner manages products and discounts.',
    features: ['Product pages with reviews and discounts', 'Cart, checkout and order confirmation', 'Order tracking, returns and support tickets', 'Admin area for products'],
    tech: ['Python', 'Flask', 'SQLite', 'HTML', 'CSS', 'JavaScript'], repo_url: gh('LR-Fragrances'), images: shots('lr-fragrances', 3),
  },
  {
    slug: 'digitaldine', title: 'DigitalDine', category: 'Restaurant system', featured: true,
    summary: 'Guests scan the QR code on their table to see the menu, order and call a waiter. Staff follow every table from one dashboard.',
    features: ['A QR code for each table', 'Waiter calls with pending and completed states', 'Orders and revenue by table', 'Menu, banner and reservation management'],
    tech: ['PHP', 'MySQL', 'JavaScript', 'CSS'], repo_url: gh('restaurant_projects'), images: shots('digitaldine', 2),
  },
  {
    slug: 'islamabad-pestcontrol', title: 'Islamabad PestControl', category: 'Service business', featured: true,
    summary: 'A site for a pest control company, with a page for each treatment and an enquiry form that saves to a database.',
    features: ['Separate pages for termite, fumigation and pest services', 'Enquiries saved with the service requested', 'Blog and frequently asked questions', 'Search metadata and sitemap'],
    tech: ['Next.js', 'TypeScript', 'Tailwind CSS', 'Prisma', 'PostgreSQL'], repo_url: gh('Pestpro-'), live_url: 'https://pestpro-topaz.vercel.app', images: shots('islamabad-pestcontrol', 3),
  },
  {
    slug: 'abbasia-welfare-trust', title: 'Al Abbasia Welfare Trust', category: 'Charity', featured: true,
    summary: 'A website for a welfare trust in English and Urdu, including a full right-to-left layout for Urdu readers.',
    features: ['English and Urdu versions of every page', 'Pages for projects, news, donations and volunteers', 'Filterable photo gallery', 'Remembers the visitor’s language'],
    tech: ['Python', 'Flask', 'Jinja2', 'JavaScript', 'CSS'], repo_url: gh('Abbasia-trust'), live_url: 'https://abbasia-trust.vercel.app', images: shots('abbasia-welfare-trust', 3),
  },
  {
    slug: 'speedup-net', title: 'SpeedUP Net', category: 'Finance system', featured: true,
    summary: 'A web application that handles invoices, payment tracking and financial reports for SpeedUP Net.',
    features: ['Invoicing', 'Payment tracking', 'Financial reports', 'Secure sign-in'],
    tech: ['PHP', 'MySQL', 'Bootstrap', 'HTML'], images: shots('speedup-net', 3),
  },
  {
    slug: 'eduit', title: 'EduIT', category: 'Training institute', featured: true,
    summary: 'A responsive site for IT courses, with a page for each subject and an enrolment form.',
    features: ['Pages for web development, Python, AI, graphic design and cyber security', 'Enrolment and contact pages', 'Responsive layout'],
    tech: ['HTML', 'CSS', 'JavaScript'], repo_url: gh('it-web'), images: shots('eduit', 2),
  },
  {
    slug: 'netscan-pro', title: 'NetScan Pro', category: 'Security tool',
    summary: 'A network scanner for Kali Linux that finds live hosts, open ports and the services behind them. For networks you own or have permission to test.',
    features: ['Multi-threaded port scanning', 'Host discovery', 'Service banner grabbing', 'MAC address vendor lookup'],
    tech: ['Python', 'Kali Linux'], repo_url: gh('netscan-pro'), images: shots('netscan-pro', 2),
  },
  {
    slug: 'wifi-auditor', title: 'Wi-Fi Auditor', category: 'Security tool',
    summary: 'Tests how well a Wi-Fi network’s password holds up. For authorised penetration testing only.',
    features: ['Automatic and manual modes', 'Handshake capture', 'Password strength testing'],
    tech: ['Python', 'Kali Linux', 'aircrack-ng', 'hashcat'], repo_url: gh('speedUp'), images: shots('wifi-auditor', 1),
  },
  {
    slug: 'passguard', title: 'PassGuard', category: 'Security tool',
    summary: 'Checks how strong a password is and says exactly what to change. The password stays hidden while you type.',
    features: ['Length and character checks', 'A strength rating', 'A list of fixes for weak passwords'],
    tech: ['Python'], images: shots('passguard', 2),
  },
  {
    slug: 'cyber-pro', title: 'Cyber Pro', category: 'Education',
    summary: 'A cybersecurity learning site that sorts tools into offensive and defensive, with an admin area for adding more.',
    features: ['Offensive and defensive tool libraries', 'Admin dashboard', 'Lockout after three failed sign-ins'],
    tech: ['Python', 'Flask', 'JavaScript'], repo_url: gh('myapp'), images: shots('cyber-pro', 1),
  },
];

export const credentials = 'Our security work is certified: Certified Ethical Hacker (CEH), Cisco Certified Network Associate (CCNA) and an Advanced Diploma in Cybersecurity, all 2025.';
