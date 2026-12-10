// Kleine Helfer, die mehrere Module brauchen.
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));   // framerate-unabhängiges Glätten
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
