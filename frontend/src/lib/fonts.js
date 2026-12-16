// Free web fonts the AI can use, with loading instructions. Google Fonts + Fontshare (both free for commercial use).
const list = text => text.split(',').map(name => name.trim()).filter(Boolean);

export const GOOGLE_FONTS = {
  sans: list(`Inter, Inter Tight, Roboto, Roboto Flex, Roboto Condensed, Open Sans, Lato, Montserrat, Montserrat Alternates, Poppins, Source Sans 3,
    Raleway, Nunito, Nunito Sans, Work Sans, Rubik, Noto Sans, Noto Sans Display, PT Sans, Ubuntu, Mulish, DM Sans, Manrope, Plus Jakarta Sans, Outfit,
    Figtree, Onest, Geologica, Geist, Archivo, Archivo Narrow, Barlow, Barlow Condensed, Barlow Semi Condensed, Fira Sans, Fira Sans Condensed,
    IBM Plex Sans, IBM Plex Sans Condensed, Josefin Sans, Kanit, Karla, Lexend, Lexend Deca, Hind, Heebo, Assistant, Cabin, Quicksand, Oxygen,
    Titillium Web, Exo 2, Overpass, Red Hat Display, Red Hat Text, Sora, Space Grotesk, Urbanist, Epilogue, Be Vietnam Pro, Public Sans, Albert Sans,
    Hanken Grotesk, Schibsted Grotesk, Bricolage Grotesque, Instrument Sans, Golos Text, Wix Madefor Display, Wix Madefor Text, Readex Pro, Reddit Sans,
    Atkinson Hyperlegible, Encode Sans, Encode Sans Expanded, Encode Sans Condensed, Saira, Saira Condensed, Chivo, Asap, Asap Condensed, Signika,
    Maven Pro, Varela Round, Varela, M PLUS Rounded 1c, M PLUS 1p, Mukta, Catamaran, Questrial, Jost, Commissioner, Libre Franklin, Prompt, Sarabun,
    Didact Gothic, Darker Grotesque, Familjen Grotesk, Arimo, Tenor Sans, Gothic A1, Nanum Gothic, Alata, Antic, Pontano Sans, Gudea, Actor, Abel,
    Dosis, Spline Sans, Anek Latin, Kumbh Sans, Syne, Sofia Sans, Sofia Sans Condensed, Radio Canada, Radio Canada Big, Rethink Sans, Gabarito,
    Afacad, Gantari, Belanosima, Pathway Extreme, Bai Jamjuree, Chakra Petch, Rajdhani, League Spartan, Mada, Palanquin, Martel Sans, Khula, Sen,
    Proza Libre, Tomorrow, Aldrich, Exo, Electrolize, Cairo, Tajawal, Almarai, IBM Plex Sans Arabic, Noto Sans JP, Noto Sans KR, Hind Siliguri,
    Merriweather Sans, Alegreya Sans, Cantarell, Istok Web, Ysabeau, Ysabeau Office`),
  serif: list(`Playfair Display, Playfair Display SC, Playfair, Merriweather, Lora, PT Serif, Noto Serif, Noto Serif Display, Libre Baskerville,
    EB Garamond, Cormorant, Cormorant Garamond, Cormorant Infant, Crimson Text, Crimson Pro, Source Serif 4, DM Serif Display, DM Serif Text, Fraunces,
    Newsreader, Literata, Bitter, Arvo, Roboto Slab, Zilla Slab, Josefin Slab, Domine, Spectral, Alegreya, Cardo, Old Standard TT, Vollkorn, Gelasio,
    Libre Caslon Text, Libre Caslon Display, Bodoni Moda, Libre Bodoni, Prata, Cinzel, Cinzel Decorative, Marcellus, Instrument Serif, Young Serif,
    Gloock, Eczar, Martel, Noticia Text, Frank Ruhl Libre, Faustina, Petrona, Brygada 1918, Besley, Hahmlet, Castoro, Castoro Titling, Rufina, Unna,
    Sorts Mill Goudy, Goudy Bookletter 1911, IM Fell English, Lustria, Della Respira, Amiri, IBM Plex Serif, Tinos, Lusitana, Neuton, Quattrocento,
    Copse, Kreon, Aleo, Trirong, Ibarra Real Nova, Linden Hill, Rosarivo, Halant, Imbue, Bellefair, Mate, Radley, Average, Gowun Batang,
    Nanum Myeongjo, Shippori Mincho, Zen Old Mincho, Noto Serif JP, Crete Round, Bree Serif, Podkova, Alike, Fanwood Text, STIX Two Text,
    Charis SIL, Gentium Book Plus, Slabo 27px, Corben, Antic Didone, Gilda Display, Italiana, Forum, Rozha One, Abhaya Libre, Judson, Lancelot`),
  display: list(`Bebas Neue, Anton, Oswald, Archivo Black, Alfa Slab One, Abril Fatface, Righteous, Lobster, Lobster Two, Bungee, Bungee Shade,
    Bungee Inline, Bungee Spice, Fredoka, Baloo 2, Chewy, Luckiest Guy, Bangers, Black Ops One, Russo One, Monoton, Press Start 2P, Silkscreen,
    Rubik Mono One, Rubik Glitch, Rubik Bubbles, Rubik Wet Paint, Rubik Doodle Shadow, Rubik Moonrocks, Titan One, Passion One, Paytone One, Ultra,
    Rye, Staatliches, Big Shoulders Display, Big Shoulders Text, Big Shoulders Stencil Display, Tilt Warp, Tilt Neon, Tilt Prism, Climate Crisis,
    Rampart One, Bowlby One, Bowlby One SC, Bagel Fat One, Dela Gothic One, Shrikhand, Fascinate, Fugaz One, Squada One, Audiowide, Orbitron,
    Michroma, Syncopate, Major Mono Display, Poiret One, Comfortaa, Gravitas One, Limelight, Megrim, Nosifer, Creepster, Eater, Butcherman,
    Metal Mania, New Rocker, Pirata One, UnifrakturMaguntia, Grenze Gotisch, Jacquard 12, Jersey 10, Micro 5, Tiny5, Sixtyfour, Workbench, Handjet,
    Pixelify Sans, DotGothic16, Kablammo, Nabla, Honk, Foldit, Moirai One, Sonsie One, Erica One, Faster One, Plaster, Stardos Stencil,
    Allerta Stencil, Saira Stencil One, Kumar One, Lilita One, Sigmar One, Days One, Changa One, Racing Sans One, Teko, Khand, Unica One,
    Krona One, Lexend Zetta, Lexend Giga, Lexend Exa, Lexend Mega, Zen Dots, Goldman, Turret Road, Oxanium, Gugi, Black Han Sans, Do Hyeon,
    Poller One, Fjalla One, Six Caps, Antonio, League Gothic, Sansita, Sansita Swashed, Kavoon, Grandstander, Coiny, Modak, Lemon, Yatra One,
    Yeseva One, Playball, Cherry Cream Soda, Bevan, Holtwood One SC, Graduate, Special Elite, Train One, Reggae One, Stick, Potta One,
    Hachi Maru Pop, Mochiy Pop One, Darumadrop One, Unbounded, Syne Tactile, Bungee Hairline, Gajraj One`),
  handwriting: list(`Dancing Script, Pacifico, Caveat, Caveat Brush, Satisfy, Great Vibes, Sacramento, Kaushan Script, Shadows Into Light,
    Shadows Into Light Two, Indie Flower, Amatic SC, Permanent Marker, Patrick Hand, Gloria Hallelujah, Courgette, Cookie, Yellowtail, Allura,
    Parisienne, Alex Brush, Pinyon Script, Tangerine, Marck Script, Homemade Apple, Rock Salt, Architects Daughter, Reenie Beanie,
    Covered By Your Grace, Nanum Pen Script, Kalam, Handlee, Coming Soon, Schoolbell, Just Another Hand, Nothing You Could Do, La Belle Aurore,
    Mrs Saint Delafield, Monsieur La Doulaise, Petit Formal Script, Herr Von Muellerhoff, Mr Dafoe, Italianno, Qwigley, Rouge Script, Arizonia,
    Bad Script, Neucha, Delius, Short Stack, Sue Ellen Francisco, Waiting for the Sunrise, Zeyada, Dawning of a New Day, Cedarville Cursive,
    Over the Rainbow, Swanky and Moo Moo, Mynerve, Gochi Hand, Comic Neue, Sriracha, Mali, Pangolin, Grape Nuts, Ole, Ephesis, Water Brush,
    Birthstone, Birthstone Bounce, Corinthia, Lavishly Yours, Imperial Script, Ballet, Meow Script, Moon Dance, Updock, WindSong, Island Moments,
    Fuggles, Inspiration, Ms Madi, Puppies Play, Twinkle Star, Edu SA Beginner, Edu TAS Beginner, Edu NSW ACT Foundation, Edu VIC WA NT Beginner,
    Gamja Flower, Hi Melody, Yomogi, Klee One, Zen Kurenaido, Annie Use Your Telescope, Kristi, Loved by the King, Meddon, Sedgwick Ave,
    Nanum Brush Script, Square Peg, Whisper, Vujahday Script, Send Flowers, Licorice, Itim, Gaegu`),
  mono: list(`JetBrains Mono, Fira Code, Fira Mono, Source Code Pro, IBM Plex Mono, Roboto Mono, Space Mono, Ubuntu Mono, Inconsolata, DM Mono,
    Red Hat Mono, Geist Mono, Martian Mono, Sometype Mono, Azeret Mono, Spline Sans Mono, Noto Sans Mono, Overpass Mono, Courier Prime, Cousine,
    Anonymous Pro, Share Tech Mono, VT323, Xanh Mono, Chivo Mono, Kode Mono, Reddit Mono, Fragment Mono, Syne Mono, B612 Mono,
    Oxygen Mono, PT Mono, Cutive Mono, Nanum Gothic Coding`),
};

// Fontshare (Indian Type Foundry): free, high-end designer fonts.
export const FONTSHARE = [
  ['Satoshi', 'sans'], ['General Sans', 'sans'], ['Switzer', 'sans'], ['Supreme', 'sans'], ['Cabinet Grotesk', 'sans'], ['Clash Grotesk', 'sans'],
  ['Chillax', 'sans'], ['Synonym', 'sans'], ['Author', 'sans'], ['Excon', 'sans'], ['Rowan', 'serif'], ['Pally', 'sans'], ['Ranade', 'sans'],
  ['Clash Display', 'display'], ['Panchang', 'display'], ['Tanker', 'display'], ['Stardom', 'display'], ['Telma', 'display'], ['Array', 'display'],
  ['Nippo', 'display'], ['Britney', 'display'], ['Melodrama', 'display'], ['Gambarino', 'display'], ['Alpino', 'display'], ['Bonny', 'display'],
  ['Kola', 'display'], ['Gambetta', 'serif'], ['Zodiak', 'serif'], ['Erode', 'serif'], ['Sentient', 'serif'], ['Boska', 'serif'],
  ['Bespoke Serif', 'serif'], ['Bespoke Slab', 'serif'],
].map(([name, category]) => ({ name, category, slug: name.toLowerCase().replace(/\s+/g, '-') }));

export const FONT_PAIRINGS = [
  ['Playfair Display', 'Inter', 'Editorial luxury'], ['Fraunces', 'Manrope', 'Warm modern brand'], ['Space Grotesk', 'Inter', 'Tech startup'],
  ['Clash Display', 'Satoshi', 'Bold agency (Fontshare)'], ['Instrument Serif', 'Geist', 'Minimal premium'], ['DM Serif Display', 'DM Sans', 'Clean editorial'],
  ['Syne', 'Work Sans', 'Art / creative studio'], ['Bricolage Grotesque', 'Plus Jakarta Sans', 'Friendly SaaS'], ['Cormorant Garamond', 'Montserrat', 'Wedding / fashion'],
  ['Bebas Neue', 'Barlow', 'Sport / fitness'], ['Unbounded', 'Onest', 'Web3 / bold product'], ['Libre Caslon Display', 'Libre Franklin', 'Classic publishing'],
  ['Gambetta', 'General Sans', 'Refined portfolio (Fontshare)'], ['Archivo Black', 'Archivo', 'Brutalist'], ['Young Serif', 'Figtree', 'Food / cafe'],
  ['Sora', 'Inter', 'Fintech dashboard'], ['Lora', 'Source Sans 3', 'Blog / long reading'], ['Cabinet Grotesk', 'Switzer', 'Modern studio (Fontshare)'],
  ['Pacifico', 'Nunito', 'Playful / kids'], ['Press Start 2P', 'Space Mono', 'Retro game'], ['Cinzel', 'EB Garamond', 'Historic / luxury'],
  ['Fredoka', 'Nunito', 'Friendly app'], ['Zodiak', 'Satoshi', 'Elegant brand (Fontshare)'], ['JetBrains Mono', 'Inter', 'Developer tool'],
].map(([heading, body, mood]) => ({ heading, body, mood }));

export const FONT_CATEGORIES = { sans: 'Sans serif', serif: 'Serif', display: 'Display', handwriting: 'Handwriting', mono: 'Monospace' };

export function allFonts() {
  const seen = new Set(), result = [];
  for (const [category, names] of Object.entries(GOOGLE_FONTS)) for (const name of names) if (!seen.has(name)) { seen.add(name); result.push({ name, category, source: 'google' }); }
  for (const font of FONTSHARE) if (!seen.has(font.name)) { seen.add(font.name); result.push({ ...font, source: 'fontshare' }); }
  return result;
}
export const FONT_COUNT = allFonts().length;
const fontshareByName = new Map(FONTSHARE.map(f => [f.name, f]));
export const isFontshare = name => fontshareByName.has(name);

// One stylesheet URL per font keeps a single bad request from breaking others.
export function fontCssUrl(name) {
  const fontshare = fontshareByName.get(name);
  if (fontshare) return `https://api.fontshare.com/v2/css?f[]=${fontshare.slug}@400,500,700&display=swap`;
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}&display=swap`;
}

// Catalogue + loading rules for the system prompt (compact: names only).
export function fontPrompt(framework) {
  const load = framework === 'next'
    ? `- Google Fonts: use next/font/google (import { Playfair_Display, Inter } from 'next/font/google'; spaces become underscores), call it at module level with subsets: ['latin'] and the weights you need (or none for variable fonts), and apply .className / .variable in app/layout.jsx.
- Fontshare fonts: add @import url('https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700&display=swap'); as the FIRST line of app/globals.css and use font-family: 'Satoshi', sans-serif.`
    : framework === 'react'
      ? `- Add the font stylesheet as a <link rel="stylesheet"> in index.html <head> (with preconnect to fonts.googleapis.com and fonts.gstatic.com), or as an @import url(...) on the FIRST line of src/index.css.`
      : `- Add the stylesheet with <link rel="stylesheet"> in each page <head>, after <link rel="preconnect" href="https://fonts.googleapis.com"> and <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>.`;
  return `# Fonts
You have ${FONT_COUNT} real, free web fonts. Choose fonts deliberately to fit the brand (usually one display/heading font + one body font, optionally a mono). Avoid defaulting to Inter/Roboto/Arial unless asked; system fonts only as fallbacks.
How to load them:
${load}
- Google Fonts URL: https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;700&family=Inter:wght@400;500;600&display=swap (spaces → +). Only request weights a family really has: display, handwriting and pixel fonts usually have ONLY 400 (write just family=Bebas+Neue). If unsure, omit :wght@ entirely. An invalid weight makes Google reject the whole URL, so prefer one family per <link>.
- Fontshare URL: https://api.fontshare.com/v2/css?f[]=clash-display@500,600,700&display=swap (lower-case, spaces → hyphens).
- Always give a fallback stack, e.g. font-family: 'Fraunces', Georgia, serif;
Google Fonts — sans: ${GOOGLE_FONTS.sans.join(', ')}
Serif: ${GOOGLE_FONTS.serif.join(', ')}
Display: ${GOOGLE_FONTS.display.join(', ')}
Handwriting/script: ${GOOGLE_FONTS.handwriting.join(', ')}
Monospace: ${GOOGLE_FONTS.mono.join(', ')}
Fontshare (free, distinctive): ${FONTSHARE.map(f => f.name).join(', ')}
Proven pairings (heading + body): ${FONT_PAIRINGS.map(p => `${p.heading} + ${p.body} (${p.mood})`).join('; ')}`;
}
