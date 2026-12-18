import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { ArrowUpRight } from "lucide-react";
import { useEffectGate } from "../effects/useEffectGate";
import { useGLLease } from "../effects/glBudget";
import type { FlexCarouselGLProps } from "./flex/FlexCarouselGL";
import { GlitchHeading } from "./GlitchHeading";
import { PerspectiveCarousel } from "./PerspectiveCarousel";
import { ProjectSlide, textureSource } from "./ProjectSlide";
import { PROJECTS, type Project } from "./projectsData";
import "./projects.css";
import "./workTheme.css";

// The WebGL view, on any device with hardware WebGL 2 (a lighter profile on phones and tablets),
// loaded only near the section and never with reduced motion. If its file fails to load, the CSS
// carousel simply stays; if it loses its context, a picture fails or the device measures too slow,
// it hands back to the CSS carousel for the rest of the visit.
const FlexCarouselGL = lazy<ComponentType<FlexCarouselGLProps>>(() =>
  import("./flex/FlexCarouselGL").catch(() => ({ default: () => null })),
);

const TEXTURES = PROJECTS.map((project) => ({
  avif: textureSource(project, "avif"),
  webp: textureSource(project, "webp"),
}));

/**
 * Work: the projects in a perspective carousel, and under it the active project's details.
 * Every project's details are in the page (the others hidden), so all of them are in the
 * prerendered HTML.
 */
export function Projects() {
  const [active, setActive] = useState(0);
  const sectionRef = useRef<HTMLElement>(null);
  const gated = useEffectGate(sectionRef, undefined, false);
  const [glFailed, setGlFailed] = useState(false);
  const [glLive, setGlLive] = useState(false);
  const hitRef = useRef<((clientX: number, clientY: number) => number) | null>(null);
  // One of the page's WebGL contexts (effects/glBudget.ts): let go a while after Work has left
  // the screen. Letting go is not a failure: the CSS carousel shows until the view is rebuilt.
  const leased = useGLLease(sectionRef, gated && !glFailed);
  const glAllowed = gated && !glFailed && leased;
  useEffect(() => {
    if (!leased) setGlLive(false);
  }, [leased]);
  const detailsRef = useRef<HTMLDivElement>(null);

  const onGlLive = useCallback((live: boolean) => {
    setGlLive(live);
    if (!live) setGlFailed(true); // a lost context or a slow device: back to the CSS carousel
  }, []);

  // A click on the centred card takes you to its details: scrolled into view if need be, focused
  // (so a keyboard or screen reader carries on from there) and lit once in amber.
  const showDetails = useCallback(() => {
    const panel = detailsRef.current?.querySelector<HTMLElement>(".pdetail:not([hidden])");
    if (!panel) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.focus({ preventScroll: true });
    panel.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
    panel.removeAttribute("data-flash");
    void panel.offsetWidth; // restart the highlight
    panel.setAttribute("data-flash", "");
  }, []);

  // A click on a side card brings it to the centre; on the centred card it shows its details.
  const onViewportClick = useCallback(
    (x: number, y: number) => {
      const index = hitRef.current?.(x, y) ?? -1;
      if (index < 0) return;
      if (index === active) showDetails();
      else setActive(index);
    },
    [active, showDetails],
  );

  return (
    <section ref={sectionRef} id="work" className="work" aria-labelledby="work-title">
      <div className="work__inner">
        <header className="work__head">
          <GlitchHeading id="work-title" className="work__title">
            Built and shipped
          </GlitchHeading>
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
          overlayLive={glLive && glAllowed}
          onViewportClick={glLive && glAllowed ? onViewportClick : undefined}
          onActiveClick={showDetails}
          overlay={
            glAllowed
              ? (drag) => (
                  <Suspense fallback={null}>
                    <FlexCarouselGL
                      sources={TEXTURES}
                      aspect={16 / 10}
                      active={active}
                      drag={drag}
                      onLiveChange={onGlLive}
                      hitRef={hitRef}
                    />
                  </Suspense>
                )
              : undefined
          }
        />

        <div ref={detailsRef} className="work__details">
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
    <article
      className="pdetail"
      hidden={hidden}
      tabIndex={-1}
      aria-labelledby={`project-${project.id}`}
      onAnimationEnd={(event) => {
        if (event.animationName === "pdetail-flash") event.currentTarget.removeAttribute("data-flash");
      }}
    >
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
