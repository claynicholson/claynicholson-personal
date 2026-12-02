import MapViewer from "../isometricmit/MapViewer";
import "../isometricmit/isometricmit.css";

export const metadata = {
  title: "Isometric Boston",
  description:
    "Greater Boston redrawn as a zoomable isometric pixel-art map: Cambridge, Back Bay, downtown, the Seaport, Charlestown and East Boston.",
  alternates: { canonical: "/isometricboston" },
};

const FOCUS = { x: 0.6, y: 0.47, zoom: 1.6 };

// Where latitude/longitude land on the map. The map is a flat view from the south at 30 degrees above the
// horizon, 1024 px per 150 m: east-west is true to scale, north-south is halved. (lat0, lon0) is the map centre.
const PX_PER_M = 1024 / 150;
const GEO = {
  lat0: 42.358,
  lon0: -71.0765,
  x0: 29184,
  y0: 11712,
  kx: 111320 * Math.cos((42.358 * Math.PI) / 180) * PX_PER_M,
  ky: 110950 * 0.5 * PX_PER_M,
};

// Full-bleed map: the viewer paints its own dark surface under the site nav.
export default function IsometricBostonPage() {
  return (
    <main className="isomit">
      <MapViewer
        base="/isometricboston/tiles"
        focus={FOCUS}
        geo={GEO}
        label="Isometric pixel-art map of greater Boston. Drag to pan, scroll or pinch to zoom."
      />
      <div className="isomit-caption">
        <h1>Isometric Boston</h1>
        <p>Greater Boston as pixel art, from Allston to East Boston. Drag to pan, scroll or pinch to zoom.</p>
        <p className="isomit-credit">
          Imagery captured from Google Maps Photorealistic 3D Tiles and repainted with an image model trained for this
          map. Inspired by Isometric NYC and Isometric SF.
        </p>
      </div>
    </main>
  );
}
