import { ImageResponse } from 'next/og';

export const alt = 'CourtEdge — Tennis Match Scoring & AI Coach';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 64,
          background: '#101512',
          color: '#f7f9f6',
          borderTop: '12px solid #c5f45b',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: 16,
              background: '#285d43',
              border: '4px solid #c5f45b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#c5f45b',
              fontSize: 28,
              fontWeight: 700,
            }}
          >
            CE
          </div>
          <span style={{ fontSize: 36, fontWeight: 700, letterSpacing: -1 }}>CourtEdge</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontSize: 60, fontWeight: 700, lineHeight: 1.1, letterSpacing: -2 }}>
            Courtside Scoring &amp; AI Coach
          </div>
          <div style={{ fontSize: 30, color: '#aebcb2', lineHeight: 1.35 }}>
            Instant match scoring, momentum &amp; clutch analytics, and personalized drills &mdash; no sign-up required.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 24, fontSize: 24, color: '#c5f45b', fontWeight: 600 }}>
          <span>Tournament Beta · Free</span>
          <span>•</span>
          <span>Offline-First PWA</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
