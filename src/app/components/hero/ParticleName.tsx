// The particle name, drawn with plain WebGL. The lazily loaded chunk; nothing here is in the
// first bundle.
import { createParticleName } from "./ParticleNameCore";
import { InteractiveParticlesGL } from "./particles/gl/InteractiveParticlesGL";

export default createParticleName(InteractiveParticlesGL);
