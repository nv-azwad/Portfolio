import { SITE } from "@/config/site";
import { PortraitLens } from "./PortraitLens";
import "./about.css";

const CERTIFICATES = [
  "Cisco: Introduction to Cyber Security",
  "Java Foundations",
  "Advanced Python for Analytics",
  "Evenesis Event Management",
] as const;

const AWARDS = ["Dean's List, March 2022", "Inter-University Tournament Champion, 2024"] as const;

/** "AI, Automations, SaaS, Security" as a sentence: "AI, automations, SaaS and security". */
function forteSentence(items: readonly string[]): string {
  const words = items.map((item) => (item === item.toUpperCase() || item === "SaaS" ? item : item.toLowerCase()));
  return words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}` : words.join("");
}

export function About() {
  return (
    <section id="about" className="about" aria-labelledby="about-title">
      <div className="about__inner">
        <PortraitLens />

        <div className="about__text">
          <h2 id="about-title" className="about__title">
            Where security meets the build
          </h2>
          <p>
            I&rsquo;m a computer science graduate from Taylor&rsquo;s University in Malaysia, where I
            specialised in cybersecurity. I build AI agents and automation systems, ship them as
            production full-stack apps and secure them end to end.
          </p>
          <p>
            On the security side the work is hands-on: penetration testing, ethical hacking and
            network defence. On the build side it&rsquo;s full-stack JavaScript and TypeScript.
            Working across both is how I bridge the gap between security and development.
          </p>

          <dl className="about__facts">
            <div>
              <dt>My forte</dt>
              <dd>{forteSentence(SITE.forte)}</dd>
            </div>
            <div>
              <dt>Based in</dt>
              <dd>{SITE.location}</dd>
            </div>
            <div className="about__fact--wide">
              <dt>Education</dt>
              <dd>
                Bachelor of Computer Science (Honours), specialising in Cybersecurity
                <span className="about__meta">Taylor&rsquo;s University, Malaysia &middot; Jan 2022 to Apr 2026</span>
              </dd>
            </div>
            <div>
              <dt>Certificates</dt>
              <dd>
                <ul>
                  {CERTIFICATES.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </dd>
            </div>
            <div>
              <dt>Awards</dt>
              <dd>
                <ul>
                  {AWARDS.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
