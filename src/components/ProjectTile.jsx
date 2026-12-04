"use client";

import { useCallback, useRef } from "react";

// Featured projects shown as photo tiles in the home mosaic. Each is a black-and-
// white preview of the site; hovering colours it and pushes the camera in toward
// the cursor, so moving the mouse pans around inside the page. zoom = how far in;
// video (optional) plays in place of the still while hovered.
export const PROJECTS = [
  {
    key: "isometricboston",
    title: "Isometric Boston",
    description: "Greater Boston redrawn as a zoomable isometric pixel-art map.",
    href: "/isometricboston",
    image: "/projects/isometricboston.webp",
    alt: "Isometric pixel-art map of Beacon Hill, Boston Common and downtown Boston",
    zoom: 2.2,
  },
  {
    key: "copper",
    title: "Copper",
    description: "Open-source MCP server that lets AI apps design real circuit boards in KiCad.",
    href: "https://coppereda.com/",
    image: "/projects/copper.webp",
    video: "/projects/copper-turntable.webm",
    alt: "3D render of a USB-C power bank circuit board designed with Copper, turning slowly",
    zoom: 1.25,
  },
  {
    key: "chipscan",
    title: "Chip Scanner",
    description: "Automated optical inspection for wafers: microscope scan in, annotated defects out.",
    href: "https://github.com/claynicholson/Chipscan",
    image: "/projects/chipscan.webp",
    alt: "Heatmaps of defects found across a full 100 mm wafer",
    zoom: 1.8,
  },
];

export default function ProjectTile({ project }) {
  const ref = useRef(null);
  const videoRef = useRef(null);
  const external = project.href.startsWith("http");

  // Track the cursor as fractions of the tile; CSS turns them into the zoom
  // origin.
  const onMove = useCallback((e) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", ((e.clientX - r.left) / r.width).toFixed(3));
    el.style.setProperty("--my", ((e.clientY - r.top) / r.height).toFixed(3));
  }, []);

  const onEnter = useCallback(() => {
    videoRef.current?.play().catch(() => {});
  }, []);

  const onLeave = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--mx", "0.5");
    el.style.setProperty("--my", "0.5");
    videoRef.current?.pause();
  }, []);

  return (
    <a
      ref={ref}
      href={project.href}
      className="project-tile span-l-lg"
      style={{ "--zoom": project.zoom }}
      onMouseEnter={onEnter}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      aria-label={`${project.title}: ${project.description}`}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      <div className="project-tile-media">
        <img src={project.image} alt={project.alt} loading="lazy" decoding="async" className="project-tile-img" />
        {project.video && (
          <video
            ref={videoRef}
            src={project.video}
            className="project-tile-video"
            muted
            loop
            playsInline
            preload="none"
            aria-hidden="true"
          />
        )}
      </div>
      <div className="project-tile-caption">
        <span className="project-tile-title">
          {project.title}
          <span className="project-tile-arrow" aria-hidden="true">{external ? "↗" : "→"}</span>
        </span>
        <span className="project-tile-desc">{project.description}</span>
      </div>
    </a>
  );
}
