// Tabletop camera shared by every 3D game: orbit with the left mouse button or
// one finger, pan with the right button or two fingers, zoom with the wheel or a
// pinch, arrow keys and WASD pan. "Reset camera" (ViewToggle) glides back to `home`.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { useViewPrefs } from '../viewPrefs.js';

/** Orbit / pan / zoom controls plus the smooth "reset camera" glide. */
export default function CameraRig({ home, target, panLimit = 8, minDistance = 6, maxDistance = 28 }) {
  const homePosition = useMemo(() => new THREE.Vector3(...home), [home.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const homeTarget = useMemo(() => new THREE.Vector3(...target), [target.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const controls = useRef();
  const resetting = useRef(false);
  const camera = useThree((s) => s.camera);
  const resetNonce = useViewPrefs((s) => s.cameraResetNonce);

  useEffect(() => {
    if (resetNonce) resetting.current = true;
  }, [resetNonce]);

  useEffect(() => {
    const c = controls.current;
    c.listenToKeyEvents(window); // arrow keys pan
    return () => c.stopListenToKeyEvents();
  }, []);

  // WASD: hold to glide across the table, relative to where the camera is looking.
  const keys = useRef(new Set());
  useEffect(() => {
    const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable;
    const down = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      const k = e.key.toLowerCase();
      if ('wasd'.includes(k) && k.length === 1) {
        keys.current.add(k);
        resetting.current = false;
      }
    };
    const up = (e) => keys.current.delete(e.key.toLowerCase());
    const clear = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);
  const move = useMemo(() => ({ forward: new THREE.Vector3(), right: new THREE.Vector3(), step: new THREE.Vector3() }), []);

  useFrame((_, dt) => {
    const held = keys.current;
    if (held.size && controls.current) {
      const c = controls.current;
      camera.getWorldDirection(move.forward);
      move.forward.y = 0;
      if (move.forward.lengthSq() < 1e-6) move.forward.set(0, 0, -1);
      move.forward.normalize();
      move.right.crossVectors(move.forward, camera.up).normalize();
      move.step.set(0, 0, 0);
      if (held.has('w')) move.step.add(move.forward);
      if (held.has('s')) move.step.sub(move.forward);
      if (held.has('d')) move.step.add(move.right);
      if (held.has('a')) move.step.sub(move.right);
      if (move.step.lengthSq() > 0) {
        // Faster when zoomed out, so crossing the board takes about the same time at any zoom.
        const speed = camera.position.distanceTo(c.target) * 0.9;
        move.step.normalize().multiplyScalar(speed * Math.min(dt, 0.05));
        const before = c.target.clone();
        c.target.add(move.step);
        c.target.x = THREE.MathUtils.clamp(c.target.x, -panLimit, panLimit);
        c.target.z = THREE.MathUtils.clamp(c.target.z, -panLimit, panLimit);
        c.target.y = 0;
        camera.position.add(c.target.clone().sub(before));
        c.update();
      }
    }
    if (!resetting.current) return;
    const c = controls.current;
    const k = 1 - Math.exp(-5 * dt);
    camera.position.lerp(homePosition, k);
    c.target.lerp(homeTarget, k);
    c.update();
    if (camera.position.distanceTo(homePosition) < 0.03) resetting.current = false;
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={target}
      enableDamping
      dampingFactor={0.05}
      minDistance={minDistance}
      maxDistance={maxDistance}
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI / 2.25}
      screenSpacePanning={false}
      zoomSpeed={0.9}
      mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
      touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
      onStart={() => {
        resetting.current = false;
      }}
      onChange={() => {
        // Keep the pivot on the table so panning can never lose the board.
        const t = controls.current?.target;
        if (!t) return;
        t.x = THREE.MathUtils.clamp(t.x, -panLimit, panLimit);
        t.z = THREE.MathUtils.clamp(t.z, -panLimit, panLimit);
        t.y = 0;
      }}
    />
  );
}
