import { useState } from 'react';
import { districtMedia } from './districtMedia';

export function DistrictGallery({ code, title, category }: { code: string; title: string; category: string }) {
  const [index, setIndex] = useState(0);
  const files = districtMedia[code];
  const filename = files[index];
  const label = index === 0 ? 'cover' : index === 1 ? 'poster' : `photo ${index - 1}`;
  const folder = code.slice('DISTRICT-'.length).toLowerCase();

  return (
    <div role="group" aria-label={`${title} images`}>
      <div className="district-image-frame">
        <img key={filename} src={`/district-media/${folder}/${filename}`} alt={`${title} ${label}`} loading="lazy" decoding="async" />
      </div>
      <div className="district-gallery-bar">
        <span className="category">{category}</span>
        {files.length > 1 && <div className="district-gallery-controls">
          <button type="button" className="button secondary" aria-label="Previous image"
            onClick={() => setIndex(current => (current + files.length - 1) % files.length)}>←</button>
          <span aria-live="polite">{index + 1} / {files.length}</span>
          <button type="button" className="button secondary" aria-label="Next image"
            onClick={() => setIndex(current => (current + 1) % files.length)}>→</button>
        </div>}
      </div>
    </div>
  );
}
