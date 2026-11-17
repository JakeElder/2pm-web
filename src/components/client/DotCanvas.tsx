"use client";

import { useEffect, useRef } from "react";

import css from "./DotCanvas.module.css";

const DOT_RADIUS = 1.5;

export const DotCanvas = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width === 0 || height === 0) {
        return;
      }
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);

      const context = canvas.getContext("2d");
      if (!context) {
        return;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.imageSmoothingEnabled = false;
      context.clearRect(0, 0, width, height);
      context.globalAlpha = 0.4;
      const computed = getComputedStyle(canvas);
      const pitch = 6;
      const headerHeight =
        Number.parseFloat(computed.getPropertyValue("--header-height")) || 112;
      const footer = document.querySelector("footer");
      const footerTop = footer
        ? footer.getBoundingClientRect().top + window.scrollY
        : height - 64;
      const eqDot = document.querySelector("[data-dot-eq-dot]");
      const eqRect = eqDot?.getBoundingClientRect();
      const offsetX = eqRect
        ? (((eqRect.left + eqRect.width / 2) % pitch) + pitch) % pitch
        : 0;
      const offsetY = eqRect
        ? (((eqRect.top + window.scrollY + eqRect.height / 2) % pitch) +
            pitch) %
          pitch
        : 0;
      context.fillStyle = computed.getPropertyValue("--mantle").trim();

      // One path per dot field; header mutations trigger full redraws.
      const drawRegion = (startY: number, endY: number, gridOffset = 0) => {
        context.beginPath();
        for (let y = startY + gridOffset; y < endY; y += pitch) {
          for (let x = offsetX; x < width; x += pitch) {
            context.moveTo(x + DOT_RADIUS, y);
            context.arc(x, y, DOT_RADIUS, 0, Math.PI * 2);
          }
        }
        context.fill();
      };
      drawRegion(0, headerHeight, offsetY);
      drawRegion(footerTop, height);

      context.globalAlpha = 0.9;
      context.fillStyle = computed.getPropertyValue("--overlay0").trim();
      const drawBoundary = (y: number) => {
        context.beginPath();
        for (let x = offsetX; x < width; x += pitch) {
          context.moveTo(x + DOT_RADIUS, y);
          context.arc(x, y, DOT_RADIUS, 0, Math.PI * 2);
        }
        context.fill();
      };
      drawBoundary(headerHeight);
      drawBoundary(footerTop);
      context.globalAlpha = 1;
    };

    const resizeObserver = new ResizeObserver(draw);
    resizeObserver.observe(document.documentElement);
    const themeObserver = new MutationObserver(draw);
    if (canvas.parentElement) {
      themeObserver.observe(canvas.parentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }
    const header = document.querySelector("header");
    if (header) {
      themeObserver.observe(header, { childList: true, subtree: true });
    }
    const darkMode = window.matchMedia("(prefers-color-scheme: dark)");
    darkMode.addEventListener("change", draw);
    draw();

    return () => {
      resizeObserver.disconnect();
      themeObserver.disconnect();
      darkMode.removeEventListener("change", draw);
    };
  }, []);

  return <canvas ref={canvasRef} className={css["root"]} aria-hidden="true" />;
};
