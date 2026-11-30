import MapViewer from "./MapViewer";
import "./isometricmit.css";

export const metadata = {
  title: "Isometric MIT",
  description:
    "MIT and Kendall Square redrawn as a zoomable isometric pixel-art map, from the Charles River to East Cambridge.",
  alternates: { canonical: "/isometricmit" },
};

// Full-bleed map: the viewer paints its own dark surface under the site nav.
export default function IsometricMitPage() {
  return (
    <main className="isomit">
      <MapViewer />
      <div className="isomit-caption">
        <h1>Isometric MIT</h1>
        <p>MIT and Kendall Square as pixel art. Drag to pan, scroll or pinch to zoom.</p>
        <p className="isomit-credit">
          Imagery captured from Google Maps Photorealistic 3D Tiles and repainted with an image model. Inspired by
          Isometric NYC and Isometric SF.
        </p>
      </div>
    </main>
  );
}
