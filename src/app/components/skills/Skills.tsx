import type { CSSProperties } from "react";
import { PressureTitle } from "./PressureTitle";
import "./skills.css";
import "./pressure.css";

type Tone = "violet" | "orchid" | "amber" | "champagne";

interface SkillGroup {
  title: string;
  tone: Tone;
  skills: readonly string[];
}

/** The owner's own skills list, grouped as before; no levels or percentages. */
const GROUPS: readonly SkillGroup[] = [
  {
    title: "Frontend development",
    tone: "violet",
    skills: ["React & Next.js", "React Native & Expo", "TypeScript", "Tailwind CSS"],
  },
  {
    title: "Backend development",
    tone: "orchid",
    skills: ["Node.js & Express", "PostgreSQL & Prisma", "Python & FastAPI", "REST APIs & JWT Auth"],
  },
  {
    title: "Automation and AI",
    tone: "amber",
    skills: ["AI Agents & AI-Assisted Dev", "Anthropic & OpenAI APIs", "N8N & Webhook Integration", "REST API Orchestration"],
  },
  {
    title: "DevOps and cybersecurity",
    tone: "champagne",
    skills: ["Docker & CI/CD", "AWS & VPS Deployment", "Kali Linux & Network Defence", "Git & Version Control"],
  },
];

const ALSO_FAMILIAR = [
  "Firebase",
  "MongoDB",
  "MySQL",
  "Google Apps Script",
  "Software Testing & QA",
  "Digital Forensics",
  "Java",
  "C++",
  "SSL/HTTPS",
  "Bug Tracking & Debugging",
  "Claude Code & Cursor",
] as const;

const toneStyle = (tone: Tone): CSSProperties => ({ "--chip-tone": `var(--tone-${tone})` }) as CSSProperties;

export function Skills() {
  return (
    <section id="skills" className="skills" aria-labelledby="skills-title">
      <div className="skills__inner">
        <header className="skills__head">
          <h2 id="skills-title" className="skills__title">
            <PressureTitle text="What I work with" />
          </h2>
          <p className="skills__intro">The tools I reach for, grouped by the work they do.</p>
        </header>

        <div className="skills__groups">
          {GROUPS.map((group) => (
            <div key={group.title} className="skills__group" style={toneStyle(group.tone)}>
              <h3 className="skills__group-title">{group.title}</h3>
              <ul className="skills__chips">
                {group.skills.map((skill) => (
                  <li key={skill} className="chip">
                    {skill}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div className="skills__group skills__group--also">
            <h3 className="skills__group-title">Also familiar with</h3>
            <ul className="skills__chips">
              {ALSO_FAMILIAR.map((skill) => (
                <li key={skill} className="chip">
                  {skill}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
