import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { PerspectiveCarousel } from "./PerspectiveCarousel";
import { ProjectSlide } from "./ProjectSlide";
import { PROJECTS, type Project } from "./projectsData";
import "./projects.css";

/**
 * Work: the projects in a perspective carousel, and under it the active project's details.
 * Every project's details are in the page (the others hidden), so all of them are in the
 * prerendered HTML.
 */
export function Projects() {
  const [active, setActive] = useState(0);

  return (
    <section id="work" className="work" aria-labelledby="work-title">
      <div className="work__inner">
        <header className="work__head">
          <h2 id="work-title" className="work__title">
            Built and shipped
          </h2>
          <p className="work__intro">
            Seven projects, from live production systems to a final year research project.
          </p>
        </header>

        <PerspectiveCarousel
          items={PROJECTS}
          activeIndex={active}
          onActiveIndexChange={setActive}
          label="Projects"
          renderSlide={(project) => <ProjectSlide project={project} />}
        />

        <div className="work__details">
          {PROJECTS.map((project, index) => (
            <ProjectDetails key={project.id} project={project} hidden={index !== active} />
          ))}
        </div>
      </div>
    </section>
  );
}

function ProjectDetails({ project, hidden }: { project: Project; hidden: boolean }) {
  return (
    <article className="pdetail" hidden={hidden} aria-labelledby={`project-${project.id}`}>
      <div className="pdetail__main">
        {/* The caption above already shows the name; the heading stays for structure. */}
        <h3 id={`project-${project.id}`} className="visually-hidden">
          {project.title}
        </h3>
        {project.role && (
          <p className="pdetail__role">
            <span className="pdetail__label">Role</span> {project.role}
          </p>
        )}
        <p className="pdetail__text">{project.description}</p>
      </div>
      <div className="pdetail__side">
        <h4 className="pdetail__label">Stack</h4>
        <ul className="pdetail__chips">
          {project.tags.map((tag) => (
            <li key={tag} className="chip">
              {tag}
            </li>
          ))}
        </ul>
        <ul className="pdetail__links">
          {project.links.map((link) => {
            const external = link.href.startsWith("http");
            return (
              <li key={link.href}>
                <a
                  className="pdetail__link"
                  href={link.href}
                  {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                >
                  {link.label}
                  <ArrowUpRight aria-hidden="true" strokeWidth={1.75} />
                  {external && <span className="visually-hidden"> (opens in a new tab)</span>}
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </article>
  );
}
