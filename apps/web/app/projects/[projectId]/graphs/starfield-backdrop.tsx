"use client";

import React, { useEffect, useRef } from "react";

import * as THREE from "three";

interface StarfieldBackdropProps {
  intensity?: number;
  motionReduced?: boolean;
}

export function StarfieldBackdrop({
  intensity = 1,
  motionReduced = false,
}: StarfieldBackdropProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;

    if (!mount) {
      return;
    }

    const target = mount;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 100);
    camera.position.set(0, 0, 9);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
    target.appendChild(renderer.domElement);

    const particleCount = 420;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const colorA = new THREE.Color("#8be9fd");
    const colorB = new THREE.Color("#bd93f9");
    const colorC = new THREE.Color("#ff79c6");

    for (let index = 0; index < particleCount; index += 1) {
      const radius = 2.4 + Math.random() * 6.2;
      const angle = Math.random() * Math.PI * 2;
      positions[index * 3] =
        Math.cos(angle) * radius * (0.72 + Math.random() * 0.42);
      positions[index * 3 + 1] =
        Math.sin(angle) * radius * (0.42 + Math.random() * 0.58);
      positions[index * 3 + 2] = (Math.random() - 0.5) * 4.2;

      const color =
        index % 3 === 0 ? colorA : index % 3 === 1 ? colorB : colorC;
      colors[index * 3] = color.r;
      colors[index * 3 + 1] = color.g;
      colors[index * 3 + 2] = color.b;
    }

    const particlesGeometry = new THREE.BufferGeometry();
    particlesGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );
    particlesGeometry.setAttribute(
      "color",
      new THREE.BufferAttribute(colors, 3),
    );

    const particlesMaterial = new THREE.PointsMaterial({
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.5,
      size: 0.032,
      transparent: true,
      vertexColors: true,
    });
    const particles = new THREE.Points(particlesGeometry, particlesMaterial);
    scene.add(particles);

    const clock = new THREE.Clock();
    let frameId: number | null = null;

    function resize() {
      const rect = target.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);

      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }

    function animate() {
      const elapsed = clock.getElapsedTime();
      const delta = clock.getDelta();

      particles.rotation.z += delta * 0.025 * intensity;
      particles.rotation.x = Math.sin(elapsed * 0.18) * 0.06;
      renderer.render(scene, camera);
      frameId = window.requestAnimationFrame(animate);
    }

    const observer = new ResizeObserver(resize);
    observer.observe(target);
    resize();
    if (motionReduced) {
      renderer.render(scene, camera);
    } else {
      animate();
    }

    return () => {
      observer.disconnect();
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
      scene.remove(particles);
      particlesGeometry.dispose();
      particlesMaterial.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [intensity, motionReduced]);

  return (
    <div
      ref={mountRef}
      className="kv-relation-graph__three"
      aria-hidden="true"
    />
  );
}
