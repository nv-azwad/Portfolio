import type { CodeLine } from "./codeSamples";
import type { Project } from "./projectsData";

const SLIDES = "/assets/projects/slides";
/** How wide a slide is drawn, matching --slide-w in projects.css. */
const SIZES = "(min-width: 60rem) min(46vw, 44rem), (min-width: 40rem) 64vw, 80vw";
const SMALL_WIDTH = 800;
const ASPECT = 16 / 10;

/**
 * The picture the WebGL carousel draws for a project, at the small width: the screenshot, or for
 * a code slide, the image of its code panel made by scripts/make-project-shots.py.
 */
export function textureSource(project: Project, ext: "avif" | "webp"): string {
  const { slide } = project;
  return slide.kind === "code" ? `${SLIDES}/${project.id}-code-800.${ext}` : `${SLIDES}/${slide.name}-800.${ext}`;
}

/** A project's slide: its screenshot (AVIF, then WebP), or its code drawn as a small editor. */
export function ProjectSlide({ project }: { project: Project }) {
  const { slide } = project;
  if (slide.kind === "code") return <CodeSlide filename={slide.filename} lines={slide.lines} />;

  const srcset = (ext: string) =>
    `${SLIDES}/${slide.name}-800.${ext} ${SMALL_WIDTH}w, ${SLIDES}/${slide.name}-1440.${ext} ${slide.largeWidth}w`;
  return (
    <picture>
      <source type="image/avif" srcSet={srcset("avif")} sizes={SIZES} />
      <source type="image/webp" srcSet={srcset("webp")} sizes={SIZES} />
      <img
        className="pslide__img"
        src={`${SLIDES}/${slide.name}-800.webp`}
        alt={slide.alt}
        width={SMALL_WIDTH}
        height={SMALL_WIDTH / ASPECT}
        loading="lazy"
        decoding="async"
        draggable={false}
      />
    </picture>
  );
}

function CodeSlide({ filename, lines }: { filename: string; lines: readonly CodeLine[] }) {
  return (
    <div className="pslide__code" role="img" aria-label={`A short excerpt of code from ${filename}`}>
      <div className="pslide__code-bar" aria-hidden="true">
        <span className="pslide__code-file">{filename}</span>
      </div>
      <pre className="pslide__code-body" aria-hidden="true">
        <code>
          {lines.map((line, index) => (
            <span key={index} className="pslide__code-line">
              {line.tokens?.length
                ? line.tokens.map((token, i) => (
                    <span key={i} className={`tok tok--${token.kind}`}>
                      {token.value}
                    </span>
                  ))
                : line.text || " "}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
