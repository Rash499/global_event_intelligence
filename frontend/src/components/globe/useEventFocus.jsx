import { useEffect } from "react";

/**
 * Centre the globe camera on the selected event.
 *
 * For an incident pin the camera flies to the reported coordinates. A
 * country-level selection flies to the country display anchor at a
 * wider altitude - a "show me this country" move, not a claim about
 * where in the country the event happened. Events with no coordinates
 * at all never move the camera.
 */
export function useEventFocus({ globeRef, focusEvent }) {
  useEffect(() => {
    const globe = globeRef.current;
    if (!globe || !focusEvent) return;
    if (focusEvent.latitude == null || focusEvent.longitude == null) return;
    globe.pointOfView(
      {
        lat: focusEvent.latitude,
        lng: focusEvent.longitude,
        altitude: focusEvent.is_country_level ? 1.7 : 1.3,
      },
      900
    );
  }, [globeRef, focusEvent]);
}
