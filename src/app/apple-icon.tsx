import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#101512',
        }}
      >
        <div
          style={{
            width: 136,
            height: 136,
            borderRadius: 24,
            background: '#285d43',
            border: '6px solid #c5f45b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#c5f45b',
            fontSize: 56,
            fontWeight: 700,
          }}
        >
          CE
        </div>
      </div>
    ),
    { ...size }
  );
}
