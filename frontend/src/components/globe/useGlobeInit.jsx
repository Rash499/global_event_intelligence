import { useEffect } from "react";
import Globe from "globe.gl";
import * as THREE from "three";

export function useGlobeInit(containerRef, globeRef) {
  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      console.warn("Globe container is not available.");
      return;
    }

    // Attractive night-earth look, without the old WebGL texture error:
    // the earth texture is bundled with the app (public/textures/, copied
    // from the three-globe example assets) instead of hot-loaded from
    // unpkg, and it is loaded exactly once through our own TextureLoader
    // with fixed settings (sRGB, no re-uploads) and disposed on unmount.
    // The previous setup let globe.gl juggle remote globe+bump textures,
    // which produced "glTexStorage2D: Texture is immutable" in three.js.
    const earthTexture = new THREE.TextureLoader().load(
      "/textures/earth-night.jpg"
    );
    earthTexture.colorSpace = THREE.SRGBColorSpace;
    earthTexture.anisotropy = 4;

    const globe = Globe()(container)
      .globeMaterial(
        new THREE.MeshPhongMaterial({
          map: earthTexture,
          shininess: 12,
          specular: new THREE.Color("#1a3a52"),
        })
      )
      .backgroundColor("rgba(0,0,0,0)")
      .showAtmosphere(true)
      .atmosphereColor("#39c8ff")
      .atmosphereAltitude(0.18)
      .showGraticules(true)
      .pointsMerge(false)
      .enablePointerInteraction(true);

    globeRef.current = globe;

    // Cap the renderer's pixel ratio: uncapped high-DPI rendering makes
    // thin polygon edges crawl/alias while the globe rotates.
    globe.renderer()?.setPixelRatio?.(Math.min(window.devicePixelRatio || 1, 2));

    const controls = globe.controls();
    controls.enableZoom = true;
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.32;
    controls.minDistance = 160;
    controls.maxDistance = 520;

    // Altitude 1.95: the globe disc fills noticeably more of the canvas
    // than the old 2.15 while the full world stays framed (no limb
    // cropping, no excessive zoom). Resizing is handled by the
    // ResizeObserver below - this instance is never recreated for size.
    globe.pointOfView({ lat: 18, lng: 20, altitude: 1.95 }, 0);

    let resumeTimer;
    const pauseRotation = () => {
      controls.autoRotate = false;
      window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(() => {
        controls.autoRotate = true;
      }, 2200);
    };

    container.addEventListener("pointerdown", pauseRotation);
    container.addEventListener("wheel", pauseRotation, { passive: true });

    // Wheel policy: a plain mouse wheel scrolls the PAGE (the GEOINT
    // workspace is a scrolling page and the globe fills most of it, so
    // wheel-zoom-by-default made the page feel unscrollable). Zooming
    // the globe is Ctrl/Cmd+wheel, the toolbar buttons, or pinch.
    // Capture-phase stopPropagation keeps OrbitControls from
    // consuming plain wheel events before they can scroll; the event
    // is never preventDefaulted, so the browser's own scroll chaining
    // (and scrollbars/keyboard) works exactly as on any other page.
    const wheelPolicy = (event) => {
      if (event.ctrlKey || event.metaKey) return;
      event.stopPropagation();
    };
    container.addEventListener("wheel", wheelPolicy, { capture: true, passive: true });

    const resizeGlobe = () => {
      if (!container || !container.isConnected) {
        return;
      }

      const rect = container.getBoundingClientRect();

      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }

      globe.width(rect.width).height(rect.height);
    };

    const resizeObserver = new ResizeObserver(resizeGlobe);
    resizeObserver.observe(container);
    resizeGlobe();

    return () => {
      resizeObserver.disconnect();
      window.clearTimeout(resumeTimer);
      container.removeEventListener("pointerdown", pauseRotation);
      container.removeEventListener("wheel", pauseRotation);
      container.removeEventListener("wheel", wheelPolicy, { capture: true });

      globe.pointsData([]);
      globe.ringsData([]);
      globe.polygonsData([]);
      globe.controls()?.dispose();
      globe.renderer()?.dispose();
      // Dispose our texture/material so a remount (React StrictMode) never
      // reuses a texture already uploaded to a disposed WebGL context.
      earthTexture.dispose();
      globe.globeMaterial()?.dispose?.();

      if (globeRef.current === globe) {
        globeRef.current = null;
      }

      if (container.isConnected) {
        container.innerHTML = "";
      }
    };
  }, [containerRef, globeRef]);
}