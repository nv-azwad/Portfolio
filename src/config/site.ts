/**
 * The site's facts, defined once. The page, the prerendered <head> (scripts/prerender.mjs),
 * the sitemap and robots.txt all read from here.
 */
export const SITE = {
  url: "https://azwad-portfolio.vercel.app",
  name: "Azwad Jilani",
  role: "Cybersecurity and full-stack developer",
  title: "Azwad Jilani | Cybersecurity and Full-Stack Developer",
  description:
    "Azwad Jilani is a cybersecurity and full-stack developer who builds AI agents, automations and secure web apps that run in production. Based in Dhaka.",
  locale: "en_GB",
  location: "Dhaka, Bangladesh",
  forte: ["AI", "Automations", "SaaS", "Security"],
  email: "jilaniazwad@gmail.com",
  phone: { display: "+880 1747 917106", href: "tel:+8801747917106" },
  cv: "/assets/Azwad-Jilani-CV.pdf",
  ogImage: "/og-image.png",
  socials: {
    github: "https://github.com/nv-azwad",
    linkedin: "https://linkedin.com/in/azwad-jilani/",
  },
} as const;

/**
 * Sections in page order: the menu and the active-section tracking read this list. The last
 * section is labelled "Connect" but keeps the id "contact", so old links to #contact still land;
 * #connect is an alias (an anchor at the same spot, see contact/Contact.tsx).
 */
export const SECTIONS = [
  { id: "about", label: "About" },
  { id: "work", label: "Work" },
  { id: "skills", label: "Skills" },
  { id: "contact", label: "Connect" },
] as const;

/** The message form's dialog (contact/MessageDialog.tsx): its id, so #message opens it. */
export const MESSAGE_ID = "message";
