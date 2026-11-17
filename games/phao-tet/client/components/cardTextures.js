// Card faces for the 3D table. The SVG face (see cardFace.js) is drawn onto a
// canvas texture as soon as it has loaded; textures are cached per card kind and
// shared by every mesh.
import * as THREE from 'three';
import { CARDS } from '@games/phao-tet-engine';
import { FACE_H, FACE_W, backUrl, faceUrl } from './cardFace.js';

export const CARD_W = 0.9;
export const CARD_H = 1.3;
export const CARD_T = 0.014;

const cache = new Map();

function make(key, url, placeholder) {
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = FACE_W;
  canvas.height = FACE_H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = placeholder;
  ctx.fillRect(0, 0, FACE_W, FACE_H);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const img = new Image();
  img.onload = () => {
    ctx.drawImage(img, 0, 0, FACE_W, FACE_H);
    texture.needsUpdate = true;
  };
  img.src = url;
  cache.set(key, texture);
  return texture;
}

export const backTexture = () => make('back', backUrl(), '#b91c1c');

export function cardTexture(kind) {
  if (!kind || !CARDS[kind]) return backTexture();
  return make(kind, faceUrl(kind), '#f3ead6');
}
