/* oxlint-disable react/no-unknown-property */
import 'server-only';

import type { ReactNode } from 'react';
import { ImageResponse } from 'takumi-js/response';
import { encode } from 'uqr';
import type { ShowDetail } from '@/domain/types';
import { SpacedText, loadInterFonts } from '@/lib/cardStyle';
import { durationToHHMMSS } from '@/lib/utils';
// The app's icon (public/relisten-v7-180.png), inlined: the route never fetches it.
import relistenIcon from './relisten-icon.png?inline';

// Share as Image: the app's now-playing screen, still. The show as its art
// sets it (artist between rules, MONTH | DAY | YEAR, the venue), a dotted
// rule, then the track, its show, the scrubber and the times, with the QR code
// where the screen's share and ⋯ buttons sit. Square, so it sits whole in a
// chat or a timeline. Drawn only from the catalog (and a published playlist's
// name): none of it is the sharer's text.

/** Square: the shape X's and Bluesky's timelines show uncropped, as chats do. */
export const SHARE_CARD_SIZE = { width: 1080, height: 1080 };

const PAD = 72;
/** The corner mark's distance from the bottom edge. */
const BRAND_INSET = 56;
const QR = 190;
/** The one space between sections: the show, the rule, the track, the scrubber. */
const GAP = 60;

/** The now-playing screen's colours. */
const NP = {
  ground: '#0b1820',
  glow: '#15404d',
  teal: '#6cb7cb',
  rule: 'rgba(108, 183, 203, 0.4)',
  dots: 'rgba(160, 190, 200, 0.35)',
  text: '#ffffff',
  muted: '#9aabb3',
  track: 'rgba(200, 208, 212, 0.45)',
  fill: '#5fc6ee',
  /**
   * The QR code: the teal at 80% on the ground, mixed ahead of time. Opaque, so
   * nothing in the code darkens where two of its boxes meet. Any dimmer and
   * decoders start to miss it.
   */
  code: '#5a97a9',
};

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export type ShareCardInput = {
  show: ShowDetail;
  artistName: string;
  title: string;
  /** Seconds: the file's. */
  duration: number;
  /** Seconds into the file. */
  t: number;
  /** A playlist entry's range, in seconds into the file, when it's trimmed. */
  clip?: { start?: number; end?: number };
  /** Played from a published playlist. */
  playlist?: { name: string; creator: string };
  /** The absolute URL the QR code opens. */
  link: string;
};

function titleSize(title: string) {
  if (title.length > 32) return 48;
  if (title.length > 20) return 56;
  return 66;
}

/** Letter-spaced capitals, as the now-playing screen sets its labels. */
function Spaced({ text, size, color }: { text: string; size: number; color: string }) {
  return (
    <div tw="flex" style={{ color, fontSize: size }}>
      <SpacedText gap={Math.round(size * 0.3)} wordGap={Math.round(size * 0.5)}>
        {text.toUpperCase()}
      </SpacedText>
    </div>
  );
}

/** A label between two rules, across the card. */
function Ruled({ children }: { children: ReactNode }) {
  return (
    <div tw="flex items-center w-full" style={{ gap: 32 }}>
      <div tw="flex-1" style={{ height: 2, background: NP.rule }} />
      {children}
      <div tw="flex-1" style={{ height: 2, background: NP.rule }} />
    </div>
  );
}

/** The screen's dotted rule between the show and the track. */
function Dots() {
  return (
    <div tw="flex w-full justify-between">
      {Array.from({ length: 64 }, (_, i) => (
        <div key={i} style={{ width: 4, height: 4, borderRadius: 2, background: NP.dots }} />
      ))}
    </div>
  );
}

/**
 * The QR code as rows of runs: a few hundred boxes, not one per module. Drawn
 * in the screen's teal straight on the ground, so it's part of the card: light
 * on dark, which phone cameras read (the ground is its quiet zone).
 */
function QrCode({ link, size }: { link: string; size: number }) {
  const { data } = encode(link, { ecc: 'M', border: 0 });
  const modules = data.length;
  // Whole pixels per module: every box lands on the pixel grid, so rows meet
  // without seams or overlaps. The code comes out a little under `size`.
  const cell = Math.floor(size / modules);
  const drawn = cell * modules;
  const runs: { x: number; y: number; w: number }[] = [];
  data.forEach((row, y) => {
    let x = 0;
    while (x < modules) {
      if (!row[x]) {
        x++;
        continue;
      }
      const from = x;
      while (x < modules && row[x]) x++;
      runs.push({ x: from, y, w: x - from });
    }
  });
  return (
    <div tw="flex relative" style={{ width: drawn, height: drawn }}>
      {runs.map((r, i) => (
        <div
          key={i}
          tw="absolute"
          style={{
            left: r.x * cell,
            top: r.y * cell,
            width: r.w * cell,
            height: cell,
            background: NP.code,
          }}
        />
      ))}
    </div>
  );
}

export async function shareCard(input: ShareCardInput): Promise<Response> {
  const { show, artistName, title, duration, t, clip, playlist, link } = input;
  const fonts = await loadInterFonts();
  const progress = duration > 0 ? Math.min(t / duration, 1) : 0;
  const [year = '', month = '', day = ''] = show.date.split('-');
  const venueLine = [show.venue?.name, show.venue?.location].filter(Boolean).join(' · ');
  const clipLabel =
    clip && (clip.start !== undefined || clip.end !== undefined)
      ? `Clip ${durationToHHMMSS(clip.start ?? 0)} – ${durationToHHMMSS(clip.end ?? duration)}`
      : null;

  return new ImageResponse(
    <div
      tw="flex flex-col justify-center w-full h-full relative"
      style={{
        padding: PAD,
        gap: GAP,
        fontFamily: 'Inter',
        backgroundColor: NP.ground,
        backgroundImage: `radial-gradient(ellipse 70% 45% at 50% 24%, ${NP.glow}, ${NP.ground})`,
      }}
    >
      {/* The show, as its art sets it. */}
      <div tw="flex flex-col items-center" style={{ gap: 14 }}>
        <Ruled>
          <Spaced text={artistName} size={34} color={NP.teal} />
        </Ruled>
        <div tw="flex items-center" style={{ gap: 40 }}>
          <div tw="flex justify-end" style={{ width: 200 }}>
            <Spaced text={MONTHS[Number(month) - 1] ?? month} size={56} color={NP.teal} />
          </div>
          <div style={{ width: 2, height: 144, background: NP.rule }} />
          <div style={{ color: NP.teal, fontSize: 200, fontWeight: 300, lineHeight: 1 }}>{day}</div>
          <div style={{ width: 2, height: 144, background: NP.rule }} />
          <div tw="flex" style={{ width: 200 }}>
            <Spaced text={year} size={56} color={NP.teal} />
          </div>
        </div>
        {show.venue?.name && (
          <Ruled>
            <Spaced text={show.venue.name} size={32} color={NP.teal} />
          </Ruled>
        )}
        {show.venue?.location && <Spaced text={show.venue.location} size={24} color={NP.text} />}
      </div>

      <Dots />

      {/* The track, beside the QR code where the screen's buttons sit. */}
      <div tw="flex items-center" style={{ gap: 40 }}>
        <div tw="flex flex-col flex-1" style={{ gap: 10, minWidth: 0 }}>
          <div
            style={{
              color: NP.text,
              fontSize: titleSize(title),
              fontWeight: 700,
              textWrap: 'balance',
            }}
          >
            {title}
          </div>
          <div style={{ color: NP.text, fontSize: 34 }}>{artistName}</div>
          {venueLine && (
            <div
              style={{
                color: NP.muted,
                fontSize: 30,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {venueLine}
            </div>
          )}
          {playlist && (
            <div style={{ color: NP.muted, fontSize: 24, marginTop: 4 }}>
              {`From “${playlist.name}” by ${playlist.creator}`}
            </div>
          )}
        </div>
        <QrCode link={link} size={QR} />
      </div>

      {/* The scrubber, and the times under it. */}
      <div tw="flex flex-col" style={{ gap: 18 }}>
        <div
          tw="flex relative w-full"
          style={{ height: 10, borderRadius: 5, background: NP.track }}
        >
          <div
            tw="absolute"
            style={{
              left: 0,
              top: 0,
              bottom: 0,
              width: `${progress * 100}%`,
              borderRadius: 5,
              background: NP.fill,
            }}
          />
          <div
            tw="absolute"
            style={{
              left: `${progress * 100}%`,
              top: -12,
              width: 34,
              height: 34,
              marginLeft: -17,
              borderRadius: 17,
              background: NP.fill,
            }}
          />
        </div>
        <div tw="flex items-center justify-between" style={{ fontSize: 30 }}>
          <div style={{ color: NP.text, fontWeight: 700 }}>{durationToHHMMSS(t)}</div>
          {clipLabel && <div style={{ color: NP.muted }}>{clipLabel}</div>}
          <div style={{ color: NP.text, fontWeight: 700 }}>
            {duration > 0 ? durationToHHMMSS(duration) : ''}
          </div>
        </div>
      </div>

      {/* Relisten, in the corner: its icon and where to find it. */}
      <div tw="absolute flex items-center" style={{ right: PAD, bottom: BRAND_INSET, gap: 14 }}>
        <img src={relistenIcon} width={40} height={40} alt="" style={{ borderRadius: 9 }} />
        <div style={{ color: NP.muted, fontSize: 24 }}>relisten.net</div>
      </div>
    </div>,
    { ...SHARE_CARD_SIZE, fonts }
  );
}
