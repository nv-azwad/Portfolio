import { Nav } from "@/app/components/layout/Nav";
import { Hero } from "@/app/components/hero/Hero";
import { About } from "@/app/components/about/About";
import { Projects } from "@/app/components/projects/Projects";
import { Skills } from "@/app/components/skills/Skills";
import { Contact } from "@/app/components/contact/Contact";
import { Footer } from "@/app/components/layout/Footer";
import { SmoothScrollProvider } from "@/app/providers/SmoothScrollProvider";

export default function App() {
  return (
    <SmoothScrollProvider>
      <Nav />
      <main id="main">
        <Hero />
        <About />
        <Projects />
        <Skills />
        <Contact />
      </main>
      <Footer />
    </SmoothScrollProvider>
  );
}
