// Texts that are not part of a project. Edit them here.
export const SECTIONS = [
  { id: 'company', title: 'Company work', text: 'Designs made for the companies I worked with.' },
  { id: 'tests', title: 'Design tests', text: 'Briefs that companies gave me to evaluate my design skills.' },
  { id: 'uiux', title: 'UI & UX Projects', text: 'Mobile apps, a dashboard and a landing page.' },
  { id: 'more', title: 'Logos and 3D', text: 'Wordmarks and 3D scenes.' }
];

export const COMPANIES = {
  'Milky Mist Asal': 'Food campaign',
  'BosonQ Psi': 'Graphic Designer, Aug 2024 – Nov 2024',
  StarAgile: 'Graphic Designer & Video Editor, Dec 2023 – Mar 2024'
};

export const JOBS = [
  ['Aug 2024 – Nov 2024', 'Graphic Designer', 'BosonQ Psi. Social posts, white paper launches, expo standees, booth graphics, thumbnails and festive animation.'],
  ['Dec 2023 – Mar 2024', 'Graphic Designer & Video Editor', 'StarAgile. Course ads, brochures, blog banners and video covers.'],
  ['Mar 2023 – May 2023', 'Creative Design Intern', '88GB'],
  ['2022 – present', 'Founder & Freelance Designer', 'Pixel’D Club, Coimbatore and Kaunas'],
  ['2025 – present', 'MSc Data Science & AI', 'Kaunas University of Technology']
];

export const TOOLS = ['Illustrator', 'Photoshop', 'InDesign', 'Figma', 'Premiere Pro', 'After Effects', 'Canva'];

export const SERVICES = [
  ['Brand & social', 'Campaign posts, launch graphics and festive greetings that keep a brand consistent across channels.', 'asal'],
  ['Event & print', 'Standees, booth counters, brochures and posters designed to be noticed on the expo floor.', 'brochures'],
  ['UI/UX design', 'App screens, landing pages and dashboards with clear structure and a strong visual system.', 'eventhq'],
  ['3D & motion', 'Product renders, explainer animations and animated titles for social and video.', 'threed']
];

export const SUMMARY = [
  ['Looking for', 'A graphic design role in Lithuania or remote, and freelance projects'],
  ['Based in', 'Kaunas, Lithuania'],
  ['Studying', 'MSc Data Science & AI, Kaunas University of Technology'],
  ['Languages', 'Tamil (native), English (fluent), German (A1, learning)']
];

// Contact details. Every link marked data-link="..." in index.html takes its address from here.
export const EMAIL = 'srihari.j20@gmail.com';
export const CONTACTS = [
  { id: 'email', name: 'Email', text: EMAIL, href: `mailto:${EMAIL}?subject=${encodeURIComponent('Your portfolio')}` },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    text: '+370 693 06134',
    href: `https://wa.me/37069306134?text=${encodeURIComponent('Hello Srihari, I saw your portfolio.')}`
  },
  { id: 'resume', name: 'Resume', text: 'Download resume', href: 'resume/Srihari-J-Resume.pdf' },
  { id: 'behance', name: 'Behance', text: 'sriharijothima1', href: 'https://www.behance.net/sriharijothima1' }
];
