import { useState } from "react";
import "./LogoGallery.css";

const options = [
  { id:"sigma-geometry", title:"Sigma Geometry", description:"A mathematical sigma joined with a clean geometric construction.", image:"/logo-options/sigma-geometry.svg" },
  { id:"minimal-sigma", title:"Minimal Sigma", description:"A compact, confident sigma mark with almost no decoration.", image:"/logo-options/minimal-sigma.svg" },
  { id:"orbit-sigma", title:"Orbit Sigma", description:"A sigma at the centre of a precise orbital movement.", image:"/logo-options/orbit-sigma.svg" },
  { id:"compass-math", title:"Compass Geometry", description:"A compass, triangle and coordinate geometry in one emblem.", image:"/logo-options/compass-math.svg" },
  { id:"academic-star", title:"Academic Star", description:"A distinctive academic symbol built from mathematical lines.", image:"/logo-options/academic-star.svg" },
];

export default function LogoGallery() {
  const [selected, setSelected] = useState(options[0].id);
  const current = options.find((item) => item.id === selected) || options[0];
  return (
    <main className="oi-logo-gallery">
      <header className="oi-logo-gallery-heading">
        <a href="/en" className="oi-logo-gallery-back">← Olympiad Intelligence</a>
        <span>BRAND DESIGN / LOGO OPTIONS</span>
        <h1>Choose the mark</h1>
        <p>Five original SVG directions. Select the one that feels closest to the identity you want.</p>
      </header>
      <div className="oi-logo-gallery-grid">
        {options.map((item) => (
          <button key={item.id} className={"oi-logo-option" + (selected===item.id ? " selected" : "")} type="button" onClick={() => setSelected(item.id)} aria-pressed={selected===item.id}>
            <span className="oi-logo-option-art"><img src={item.image} alt={item.title}/></span>
            <span className="oi-logo-option-copy"><strong>{item.title}</strong><small>{item.description}</small></span>
            <span className="oi-logo-option-check">{selected===item.id ? "Selected ✓" : "Choose"}</span>
          </button>
        ))}
      </div>
      <section className="oi-logo-choice">
        <img src={current.image} alt={current.title}/>
        <div><span>YOUR CURRENT SELECTION</span><h2>{current.title}</h2><p>{current.description}</p><code>{current.id}.svg</code></div>
      </section>
      <p className="oi-logo-gallery-note">The live site logo is unchanged until you confirm your choice in the project chat.</p>
    </main>
  );
}
