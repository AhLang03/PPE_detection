// frontend/src/components/detection/BoundingBoxes.tsx
import React, { useRef, useEffect } from 'react';

interface BoundingBox {
  class: string;
  confidence: number;
  bbox: [number, number, number, number]; // [x1, y1, x2, y2]
}

interface BoundingBoxesProps {
  boxes: BoundingBox[];
  imageWidth: number;
  imageHeight: number;
  containerWidth?: number;
  containerHeight?: number;
}

const BoundingBoxes: React.FC<BoundingBoxesProps> = ({
  boxes,
  imageWidth,
  imageHeight,
  containerWidth,
  containerHeight
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Set canvas dimensions
    if (containerWidth && containerHeight) {
      canvas.width = containerWidth;
      canvas.height = containerHeight;
    } else {
      canvas.width = imageWidth;
      canvas.height = imageHeight;
    }

    // Calculate scale factors
    const scaleX = canvas.width / imageWidth;
    const scaleY = canvas.height / imageHeight;

    // Draw each bounding box
    boxes.forEach((box) => {
      const [x1, y1, x2, y2] = box.bbox;
      
      // Scale coordinates
      const scaledX1 = x1 * scaleX;
      const scaledY1 = y1 * scaleY;
      const scaledX2 = x2 * scaleX;
      const scaledY2 = y2 * scaleY;
      
      const width = scaledX2 - scaledX1;
      const height = scaledY2 - scaledY1;

      // Determine color based on class
      let color = '#3b82f6'; // default blue
      if (box.class === 'denim_jacket') {
        color = '#f59e0b'; // orange
      } else if (box.class.includes('face_mask')) {
        color = '#10b943'; // green
      } else if (box.class.includes('good_strap')) {
        color = '#e52e04'; // red
      } else if (box.class.includes('motorcycle_helmets')) {
        color = '#b944ef'; // purple
      } else if (box.class.includes('person')) {
        color = '#f97316'; // orange
      } else if (box.class.includes('safety_belt')) {
        color = '#06b6d4'; // cyan
      } else if (box.class.includes('safety_boots')) {
        color = '#f91665'; // dark pink
      } else if (box.class.includes('safety_gloves')) {
        color = '#f97316'; // orange
      } else if (box.class.includes('safety_goggles')) {
        color = '#8b5cf6'; // purple
      } else if (box.class.includes('safety_helmet')){
        color = '#a94506'; //blue
      } else if (box.class.includes('weld_helmet')){
        color = '#0ea5e5'; // light blue
      }

      // Draw rectangle
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(scaledX1, scaledY1, width, height);

      // Draw label background
      ctx.fillStyle = color;
      const label = `${box.class} ${Math.round(box.confidence * 100)}%`;
      const labelWidth = ctx.measureText(label).width + 10;
      const labelHeight = 20;
      
      ctx.fillRect(scaledX1, scaledY1 - labelHeight, labelWidth, labelHeight);

      // Draw label text
      ctx.fillStyle = '#ffffff';
      ctx.font = '12px Arial';
      ctx.fillText(label, scaledX1 + 5, scaledY1 - 5);
    });
  }, [boxes, imageWidth, imageHeight, containerWidth, containerHeight]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute top-0 left-0 w-full h-full pointer-events-none"
      style={{ objectFit: 'contain' }}
    />
  );
};

export default BoundingBoxes;