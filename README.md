# Crashworthy

Agency ki website aur us ka apna admin panel. Node.js (Express), MySQL, GSAP aur WebGL.

## Chalane ka tareeqa (VS Code)

Zaroorat: [Node.js](https://nodejs.org) 20.12 ya naya, aur MySQL (XAMPP bhi chalega).

1. MySQL chalayein. XAMPP ho to Control Panel mein MySQL ke saamne Start dabayein.
2. Ye folder VS Code mein kholein, phir Terminal mein likhein:

```bash
npm install
npm run dev
```

3. Panel kholein: http://localhost:3000/admin
   Pehli dafa apna naam, email aur password likh kar account banayein.
4. Website: http://localhost:3000

Database aur tables khud ban jate hain. MySQL ka password hai to `.env` mein `DB_PASSWORD=` ke aage likhein.

## Purane version se aana

1. Naye folder ki `.env` mein wahi database likhein jo pehle tha.
2. Panel se apni tasveerein upload ki thin to purane folder se `uploads`, `public/img` aur `public/files` naye folder mein copy karein. Jo file pehle se mojood ho use Skip karein, Replace nahi.
3. `npm install`, phir `npm run dev`.

Aap ka likha hua, messages aur accounts waise hi rehte hain. Naye pages (Work, Services, Crash test, About, Contact), un ka menu, projects ke rang aur naya homepage khud aa jate hain. Homepage ka purana version us ke History mein hota hai.

## Panel mein kya kahan hai

| Kaam | Panel mein |
| --- | --- |
| Page badalna ya naya banana | Pages |
| Blog, categories, tags | Posts |
| Kaam ke namoone, un ki tarteeb | Projects |
| Tasveerein aur PDF | Media |
| Contact form ke messages, CSV | Messages |
| Comments manzoor karna, jawab dena | Comments |
| Google ke titles, sitemap, robots, redirects, 404 | SEO |
| Upar aur neeche ka menu | Menus |
| Rang aur animations | Appearance |
| Team ke accounts | Users |
| Backup, restore, GitHub se projects | Tools |
| Agency ka naam, phone, email, maintenance | Settings |

## Page badalna

- Kisi bhi likhai par click karein aur likhna shuru kar dein.
- Naya hissa: upar `+` dabayein, ya khali line par `/` likhein.
- Dayein taraf teen tab hain: Section (us hisse ki settings), Page (address, tasveer, tareekh) aur SEO.
- `Ctrl+S` save, `Ctrl+Z` wapas.
- Draft khud save hota hai. Jo page live hai wo sirf Update dabane par badalta hai.
- Har page ka apna rang hai: Page tab mein Page color.
- Bari headline mein nayi line ke liye Enter dabayein. Lafzon ki chaurai khud theek hoti hai.
- Purana version chahiye to Page tab mein History kholein.

## Project ki teen tasveerein

Har project mein PC, tablet aur mobile aik saath nazar aate hain. Projects mein project kholein, Project tab mein teen jagah hain:

| Jagah | Screenshot ka size |
| --- | --- |
| Computer screens (pehli tasveer) | 1440 x 900 |
| Tablet screen | 820 x 1180 |
| Phone screen | 390 x 844 |

Screenshot lene ke liye Chrome mein site kholein, `F12` phir `Ctrl+Shift+M` dabayein, upar size likhein, phir teen nuqton wale menu se Capture screenshot. Project ka rang bhi isi tab mein hai; Work page par wahi patti banti hai.

## Users

| Role | Kya kar sakta hai |
| --- | --- |
| Administrator | Sab kuch |
| Editor | Pages, posts, projects, media, messages, comments, SEO, menus |
| Author | Sirf apni posts aur media |

## Password bhool jayein

```bash
npm run admin:password -- aap@example.com
```

## Email

Naye message ki khabar aur password reset ki email ke liye `.env` mein `SMTP_` wali lines bharein (hosting ya Gmail app password). Khali hon to messages phir bhi panel mein aate hain.

## Backup

Tools mein Back up dabayein, aur ye teen folder bhi copy karein: `uploads`, `public/img`, `public/files`. Hosting par `UPLOADS_DIR` likha ho to in ki jagah wo folder copy karein.

## Online dalna

Hosting aisi chahiye jis mein Node.js 20.12 ya naya, aur MySQL dono hon. Misal: Hostinger ka Business plan ya us se upar. Vercel, Netlify aur GitHub Pages par ye site nahi chalegi, kyun ke wahan MySQL aur upload ki hui files rakhne ki jagah nahi hoti.

1. Hosting ke panel mein MySQL database banayein. Naam, user aur password sambhal lein.
2. Nayi Node.js app banayein, GitHub jorein aur ye repo chunein.
3. Hosting entry file mange to `start.cjs` likhein (Hostinger par yehi). Start command mange to `npm start`.
4. Environment variables mein ye likhein:

| Naam | Kya likhna hai |
| --- | --- |
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Pehle qadam wala database |
| `SITE_URL` | Site ka pura address, jaise `https://example.com` |
| `SETUP_CODE` | Apni marzi ka lamba code. Pehla account banate waqt panel yehi mange ga |
| `UPLOADS_DIR` | App ke folder se bahar ka folder, taake naya code aane par tasveerein na mitein |

5. Deploy karein, phir `/admin` kholein, setup code likhein aur apna account banayein.
6. Site theek chale to domain us par le aayein.
7. Panel mein SEO, Search engines mein Google Search Console ka code dalein, phir wahan `/sitemap.xml` jama karein.

### Domain Vercel par, hosting Hostinger par

Vercel mein Domains, apna domain, DNS Records: Type `A`, Name `its`, Value Hostinger ka IP. Jab tak ye record na ho, `vercel.json` visitors ko Hostinger wale muft pate par bhejta hai. Record lag jaye to Vercel ke projects ki zaroorat nahi rehti.

Panel mein login ke baad har kaam par "another site" wala error aaye to `PROXIES` mein `1` likhein.

## Code badalna ho

| Kya | Kahan |
| --- | --- |
| Design | `assets/css/site.css` |
| Animations | `assets/js/main.js`, `assets/js/crumple.js` |
| 3D dummy | `assets/js/dummy.js`, `assets/js/hero.js` |
| Services aur Crash test ke demo | `assets/js/demos.js` |
| Shuru ka likha hua | `data/starter.js` |
| Hisson ki list | `src/blocks.js`, `views/blocks/` |
| Panel | `assets/admin/`, `views/admin/` |
