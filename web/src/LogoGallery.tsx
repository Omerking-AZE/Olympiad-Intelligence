import { useState } from "react";
import "./LogoGallery.css";

const options = [
  {
    "id": "sigma-geometry",
    "title": "Orbital Geometry Sigma",
    "description": "Your concept, redrawn as a crisp vector mark.",
    "category": "Reference-inspired",
    "image": "/logo-options/sigma-geometry.svg"
  },
  {
    "id": "minimal-sigma",
    "title": "Sigma Monogram",
    "description": "A bold, minimal mathematical identity.",
    "category": "Minimal",
    "image": "/logo-options/minimal-sigma.svg"
  },
  {
    "id": "orbit-sigma",
    "title": "Planetary Sigma",
    "description": "A sigma mark with precise orbital motion.",
    "category": "Orbital",
    "image": "/logo-options/orbit-sigma.svg"
  },
  {
    "id": "compass-math",
    "title": "Compass Geometry",
    "description": "Construction lines, compass geometry and a triangle.",
    "category": "Geometric",
    "image": "/logo-options/compass-math.svg"
  },
  {
    "id": "hexagon-olympiad",
    "title": "Hexagon Olympiad",
    "description": "A six-sided olympiad emblem with a mathematical core.",
    "category": "Geometric",
    "image": "/logo-options/hexagon-olympiad.svg"
  },
  {
    "id": "coordinate-constellation",
    "title": "Coordinate Constellation",
    "description": "A coordinate plane transformed into a connected constellation.",
    "category": "Scientific",
    "image": "/logo-options/coordinate-constellation.svg"
  },
  {
    "id": "infinity-proof",
    "title": "Infinity Proof",
    "description": "An infinity loop crossing a geometric construction.",
    "category": "Abstract",
    "image": "/logo-options/infinity-proof.svg"
  },
  {
    "id": "polyhedron-lab",
    "title": "Polyhedron Lab",
    "description": "A multi-face mathematical structure with connected vertices.",
    "category": "Scientific",
    "image": "/logo-options/polyhedron-lab.svg"
  },
  {
    "id": "triangle-prism",
    "title": "Triangle Prism",
    "description": "A clean prism drawn from parallel triangular planes.",
    "category": "Geometric",
    "image": "/logo-options/triangle-prism.svg"
  },
  {
    "id": "geometric-knot",
    "title": "Geometric Knot",
    "description": "A continuous, interlocking six-point construction.",
    "category": "Abstract",
    "image": "/logo-options/geometric-knot.svg"
  },
  {
    "id": "laurel-sigma",
    "title": "Laurel Sigma",
    "description": "An academic achievement emblem around sigma.",
    "category": "Academic",
    "image": "/logo-options/laurel-sigma.svg"
  },
  {
    "id": "axiom-cube",
    "title": "Axiom Cube",
    "description": "A dimensional cube with a mathematical core.",
    "category": "Scientific",
    "image": "/logo-options/axiom-cube.svg"
  },
  {
    "id": "orbiting-vertices",
    "title": "Orbiting Vertices",
    "description": "Three orbital planes and connected points.",
    "category": "Orbital",
    "image": "/logo-options/orbiting-vertices.svg"
  },
  {
    "id": "oi-monogram",
    "title": "OI Monogram",
    "description": "A custom Olympiad Intelligence monogram.",
    "category": "Monogram",
    "image": "/logo-options/oi-monogram.svg"
  },
  {
    "id": "star-polytope",
    "title": "Star Polytope",
    "description": "Layered polygons forming a bright central star.",
    "category": "Abstract",
    "image": "/logo-options/star-polytope.svg"
  }
];

export default function LogoGallery() {
  const [selected, setSelected] = useState(options[0].id);
  const current = options.find((item) => item.id === selected) || options[0];
  const selectedNumber = options.findIndex((item) => item.id === selected) + 1;

  return (
    <main className="oi-logo-gallery">
      <header className="oi-logo-gallery-heading">
        <a href="/en" className="oi-logo-gallery-back">← Olympiad Intelligence</a>
        <span>BRAND DESIGN / VECTOR COLLECTION</span>
        <h1>Find the mark.</h1>
        <p>15 original, hand-built SVG directions. Choose a card to compare it in the larger preview. Your selection will not change the live logo automatically.</p>
        <div className="oi-logo-gallery-count"><strong>15</strong><span>SCALABLE SVG CONCEPTS</span></div>
      </header>
      <div className="oi-logo-gallery-grid">
        {options.map((item, index) => (
          <button key={item.id} className={"oi-logo-option" + (selected === item.id ? " selected" : "")} type="button" onClick={() => setSelected(item.id)} aria-pressed={selected === item.id}>
            <span className="oi-logo-option-art">
              <img src={item.image} alt={item.title} loading="lazy" />
              <span className="oi-logo-option-index">{String(index + 1).padStart(2, "0")}</span>
            </span>
            <span className="oi-logo-option-copy">
              <span className="oi-logo-option-category">{item.category}</span>
              <strong>{item.title}</strong>
              <small>{item.description}</small>
            </span>
            <span className="oi-logo-option-check">{selected === item.id ? "Selected ✓" : "Preview option"}</span>
          </button>
        ))}
      </div>
      <section className="oi-logo-choice" aria-live="polite">
        <div className="oi-logo-choice-art"><img src={current.image} alt={current.title} /></div>
        <div className="oi-logo-choice-copy">
          <span>YOUR CURRENT SELECTION · {String(selectedNumber).padStart(2, "0")} / 15</span>
          <h2>{current.title}</h2>
          <p>{current.description}</p>
          <div className="oi-logo-choice-actions"><code>{current.id}.svg</code><a href={current.image} download>Download SVG ↗</a></div>
        </div>
      </section>
      <p className="oi-logo-gallery-note">All artwork in this gallery is vector SVG. The production logo remains unchanged until you explicitly choose one in the project chat.</p>
    </main>
  );
}
