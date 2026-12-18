import { Nav } from "@/app/components/layout/Nav";
import { Hero } from "@/app/components/hero/Hero";
import { About } from "@/app/components/about/About";
import { Projects } from "@/app/components/projects/Projects";
import { Skills } from "@/app/components/skills/Skills";
import { Contact } from "@/app/components/contact/Contact";
import { Footer } from "@/app/components/layout/Footer";
import { MessageDialog } from "@/app/components/contact/MessageDialog";
import { SmoothScrollProvider } from "@/app/providers/SmoothScrollProvider";

export default function App() {
  return (
    <SmoothScrollProvider>
      {/* The colour journey's layers behind the page (styles/journey.css); decorative only. */}
      <div className="journey" aria-hidden="true">
        <span className="journey__layer journey__layer--about" />
        <span className="journey__layer journey__layer--work" />
        <span className="journey__layer journey__layer--skills" />
        <span className="journey__layer journey__layer--contact" />
        <span className="journey__layer journey__layer--footer" />
      </div>
      <Nav />
      <main id="main">
        <Hero />
        <About />
        <Projects />
        <Skills />
        <Contact />
      </main>
      <Footer />
      <MessageDialog />
    </SmoothScrollProvider>
  );
}
