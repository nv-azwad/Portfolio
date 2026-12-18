import { aiPortfolioCode, uavFypCode, type CodeLine } from "./codeSamples";

/** A slide's picture: a screenshot made by scripts/make-project-shots.py (16:10, two widths). */
export interface ProjectShot {
  kind: "shot";
  /** The file stem in /assets/projects/slides/: {name}-800 and {name}-1440, as AVIF and WebP. */
  name: string;
  /** The large file's real width (a screenshot narrower than 1440 is never upscaled). */
  largeWidth: number;
  alt: string;
}

/** A slide drawn as code, for the projects whose value is the code itself. */
export interface ProjectCode {
  kind: "code";
  filename: string;
  lines: CodeLine[];
}

export interface ProjectLink {
  label: string;
  href: string;
}

export interface Project {
  id: string;
  title: string;
  /** Only where the owner has stated it. */
  role?: string;
  description: string;
  tags: readonly string[];
  slide: ProjectShot | ProjectCode;
  links: readonly ProjectLink[];
}

/** The owner's projects, in the order they are shown. Descriptions and tags are the owner's own. */
export const PROJECTS: readonly Project[] = [
  {
    id: "u4b",
    title: "U4B Full Stack Application",
    role: "Sole developer, internship",
    description:
      "Single-handedly developed the complete Upcycle 4 Better web application during my internship, transforming a manual email-based donation verification process into a streamlined digital platform. The app serves 50+ bin locations across Malaysia, featuring QR code scanning for automatic bin registration, in-app video recording with GPS verification to prevent fraud, and a comprehensive admin dashboard for donation approval. Built with Next.js 16, React 19, TypeScript, and Node.js/Express backend with PostgreSQL database. Reduced verification time from 3-5 days to under 24 hours.",
    tags: ["Next.js", "TypeScript", "Node.js", "PostgreSQL", "Full Stack"],
    slide: {
      kind: "shot",
      name: "u4b",
      largeWidth: 1440,
      alt: "The U4B app's home screen: a donor's activity, and buttons to donate, get a voucher, find bins and see history.",
    },
    links: [
      { label: "Case study (PDF)", href: "/assets/reports/U4B-Case-Study.pdf" },
    ],
  },
  {
    id: "masjid",
    title: "Gausul Azam Jameh Masjid: Digital Mosque Management System",
    role: "Sole developer",
    description:
      "A full-stack mosque management platform built for Gausul Azam Jameh Masjid (Uttara, Dhaka, Bangladesh). Solo-developed the entire system end-to-end: a Next.js admin dashboard and a cross-platform mobile app (Android + PWA) serving the mosque community. Features include real-time prayer time management with auto-sync via Vercel cron, cross-platform push notifications (FCM + Web Push), full Quran reader with Arabic/Bengali/English translations, Qibla compass, Islamic calendar events, community post moderation, role-based access control, and offline support with network-first caching strategy. The system runs entirely on free tiers with zero recurring cost, serving a real community.",
    tags: ["Next.js", "React Native", "Expo", "PostgreSQL", "Prisma", "Firebase", "PWA"],
    slide: {
      kind: "shot",
      name: "masjid",
      largeWidth: 1264,
      alt: "The mosque app's opening screen: the Bismillah in Arabic calligraphy with its English meaning.",
    },
    links: [
      { label: "Live app", href: "https://gausul-azam-masjid.vercel.app/" },
      { label: "GitHub", href: "https://github.com/nv-azwad/Masjid" },
    ],
  },
  {
    id: "ai-engineering",
    title: "AI Engineering Portfolio",
    description:
      "Built a complete AI engineering system from scratch in JavaScript using LangChain and Ollama, fully local, no API keys required. Includes a RAG pipeline that reads any PDF and answers questions with zero hallucination, a hierarchical multi-agent system where a manager agent dynamically routes tasks to specialised worker agents, and an LLM function calling demo with autonomous tool selection. Tested the RAG pipeline on a real 68-page technical document with accurate retrieval.",
    tags: ["LangChain", "Ollama", "RAG", "Multi-Agent", "Node.js", "JavaScript"],
    slide: { kind: "code", filename: "agent.ts", lines: aiPortfolioCode },
    links: [{ label: "GitHub", href: "https://github.com/nv-azwad/ai-engineering-portfolio" }],
  },
  {
    id: "cubextech",
    title: "CubeXTech Company Website",
    role: "Tech lead",
    description:
      "Designed and developed the official company website for CubeX Technology, a premium tech solutions provider based in Malaysia. Built with React and modern web technologies, featuring a sleek dark theme with teal gradient accents. The website showcases the company's services including CubeX Home residential security, custom software development, and automation systems. Highlights include an animated 3D wireframe cube hero section, smooth scroll animations, responsive design, and a professional contact form with PHP backend.",
    tags: ["React", "Vite", "Tailwind CSS", "Framer Motion", "PHP"],
    slide: {
      kind: "shot",
      name: "cubex-website",
      largeWidth: 1439,
      alt: "The CubeXTech website's hero: the headline \"Your premium tech partner\" beside a glowing wireframe cube.",
    },
    links: [{ label: "Live site", href: "https://cubextech.net" }],
  },
  {
    id: "cubex-vms",
    title: "CubeX Visitor Management System",
    role: "Tech lead",
    description:
      "Production VMS currently serving 3+ condominiums across Malaysia including PJS 1, MMC Ampang, and Sri Ara Residences. Built with PHP backend and Google Sheets API for data management. Features include multi-property visitor registration with custom branding per site, QR code generation for entry verification, guard verification portal with PIN authentication, resident lookup functionality, automated Telegram notifications to guards, and scheduled daily/monthly PDF reports to property managers via Google Apps Script automation.",
    tags: ["PHP", "Google Sheets API", "Telegram Bot", "QR Code", "VPS"],
    slide: {
      kind: "shot",
      name: "vms",
      largeWidth: 1275,
      alt: "The visitor management system's start page, where a visitor picks one of three properties to register.",
    },
    links: [{ label: "Live system", href: "https://vms.cubextech.net" }],
  },
  {
    id: "cubexhome",
    title: "CubeXHome: Property Security Platform",
    role: "Tech lead",
    description:
      "Comprehensive property security and management platform designed for Malaysian condominiums. The ecosystem includes 3 role-based web dashboards (Security Head with teal theme, Site Management with purple theme, Super Admin with crimson theme) and a multi-role mobile app serving Residents, Guards, and Security Heads. Key features include OTP + biometric authentication, real-time guard tracking with patrol verification, incident management system, resident billing & feedback, visitor pre-registration, emergency SOS alerts, and an automated service killswitch for subscription management. Built with React, Node.js, PostgreSQL, Prisma, and React Native/Expo.",
    tags: ["React", "React Native", "Node.js", "PostgreSQL", "Prisma", "Security"],
    slide: {
      kind: "shot",
      name: "cubexhome",
      largeWidth: 1384,
      alt: "The CubeXHome security head dashboard: active guards, open incidents, today's patrols and recent incidents.",
    },
    links: [{ label: "Case study (PDF)", href: "/assets/reports/CubeXHome-Case-Study.pdf" }],
  },
  {
    id: "uav-fyp",
    title: "UAV Communication & Mobility (FYP)",
    description:
      "Final Year Project implementing reinforcement learning algorithms and Terahertz (THz) communication for enhanced UAV communication and mobility in Flying Ad-hoc Networks (FANETs). Using NS3 network simulator to create real-life simulations of UAV mobility models. Research focuses on optimising communication reliability, analysing network security vulnerabilities, and improving data transmission efficiency in dynamic aerial environments.",
    tags: ["Python", "NS3 Simulator", "Machine Learning", "Network Security", "Research"],
    slide: { kind: "code", filename: "fanet_train.py", lines: uavFypCode },
    links: [{ label: "Report (PDF)", href: "/assets/reports/UAV_FYP_Report.pdf" }],
  },
];
