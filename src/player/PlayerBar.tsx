'use client';

import { Link } from '@timber-js/app/client';
import React, { Suspense, use, useRef, useState } from 'react';
import { browser } from 'react-dom';

import { FastForwardIcon, ListMusicIcon, PauseIcon, PlayIcon, RewindIcon } from 'lucide-react';
import BufferedRanges from './BufferedRanges';
import OutsideRange, { RangeBand } from './OutsideRange';
import { next, previous, seek, setVolume as setPlayerVolume, togglePlayPause } from './commands';
import WaitingIcon from './WaitingIcon';
import {
  useCurrentItem,
  useIsPlaying,
  useQueue,
  useWaitingForAudio,
  usePlayback,
  usePlaybackFrame,
  usePlaybackTransition,
} from './hooks';
import type { PlaybackState } from './playback';
import { playingFromContext } from './queue/model';
import QueueButton from './QueuePanel';
import { durationToHHMMSS, removeLeadingZero, splitShowDate } from '@/lib/utils';
import Flex from '@/ui/base/Flex';
import { queuedShowHref } from '@/ui/shows/trackHref';
import Tooltip from '@/ui/base/Tooltip';

/** The playing track's length: the file's once known, else the item's. */
const lengthOf = (p: PlaybackState, fallback: number | undefined) =>
  Number.isFinite(p.duration) && p.duration > 0 ? p.duration : (fallback ?? 0);

// The times select the text they show, so they render once a second, not per
// frame, and as transitions, so a tick never interrupts a navigation.

function Elapsed() {
  return <div>{usePlaybackTransition((p) => durationToHHMMSS(p.currentTime))}</div>;
}

function Remaining({ fallback, end }: { fallback?: number; end?: number }) {
  const [showRemaining, setShowRemaining] = useState(false);
  // Both texts, whichever shows: the toggle picks one, never changes what's read.
  // What's left is what's left to play: to a trimmed entry's end, not the file's.
  const remaining = usePlaybackTransition((p) =>
    durationToHHMMSS(p.currentTime - (end ?? lengthOf(p, fallback)))
  );
  const total = usePlayback((p) => durationToHHMMSS(lengthOf(p, fallback)));
  return (
    <div onClick={() => setShowRemaining((r) => !r)} className="cursor-pointer">
      {showRemaining ? remaining : total}
    </div>
  );
}

function Progress({ fallback, start, end }: { fallback?: number; start?: number; end?: number }) {
  // A trimmed entry's bar is thicker, so the parts that don't play show.
  const trimmed = start !== undefined || end !== undefined;
  const duration = usePlayback((p) => lengthOf(p, fallback));
  const barRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const hoverTextRef = useRef<HTMLSpanElement>(null);

  usePlaybackFrame((p) => {
    const percent = `${(duration ? p.currentTime / duration : 0) * 100}%`;
    if (barRef.current) barRef.current.style.opacity = p.currentTime < 0.1 ? '0.8' : '1';
    if (fillRef.current) fillRef.current.style.width = percent;
    if (handleRef.current) handleRef.current.style.left = percent;
  });

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    seek(((e.clientX - rect.left) / rect.width) * duration);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    e.currentTarget.style.setProperty('--hover-x', `${x}px`);
    if (hoverTextRef.current) {
      hoverTextRef.current.textContent = durationToHHMMSS((x / rect.width) * duration);
    }
  };

  return (
    // Opacity, width and left are painted per frame (usePlaybackFrame), not rendered.
    <div
      ref={barRef}
      className={`
        group absolute bottom-0 left-0 z-1 w-full cursor-pointer touch-none bg-hairline
        before:absolute before:-top-2 before:left-0 before:h-3 before:w-full
        before:content-['']
        ${trimmed ? 'h-1.5' : 'h-1'}
      `}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
    >
      <RangeBand duration={duration} start={start} end={end} />
      <BufferedRanges duration={duration} />
      <div ref={fillRef} className="absolute inset-y-0 left-0 bg-accent" />
      <OutsideRange duration={duration} start={start} end={end} />
      <div ref={handleRef} className="absolute bottom-0 left-0 z-1 h-2 w-[3px] bg-text-primary" />
      <div
        className="
          pointer-events-none absolute bottom-full z-2 mb-2 hidden -translate-x-1/2 rounded-md
          bg-surface-raised px-2.5 py-1 text-xs text-text-primary tabular-nums shadow-lg
          ring-1 ring-hairline group-hover:block
        "
        style={{ left: 'var(--hover-x)' }}
      >
        <span ref={hoverTextRef} />
        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-surface-raised" />
      </div>
    </div>
  );
}

function PlayerInner() {
  use(browser());

  const activeTrack = useCurrentItem();
  const isPlaying = useIsPlaying();
  const waiting = useWaitingForAudio();
  const volume = usePlayback((p) => p.volume);

  const { year, month, day } = splitShowDate(activeTrack?.date);
  // The playing show's page, on the playing tape.
  const showHref = queuedShowHref(activeTrack);
  const artistName = activeTrack?.artistName;
  // The playlist it's playing from, while it's one of the playlist's own entries
  // (not one queued with Play Next). A string, so the bar renders only when it changes.
  const fromHref = useQueue((q) =>
    playingFromContext(q) && q.context?.playlist ? (q.context.href ?? null) : null
  );
  const fromLabel = useQueue((q) => q.context?.label ?? '');

  const updateVolume = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nextVolume = Math.max(
      0,
      Math.min(1, (rect.height - (e.clientY - rect.top)) / rect.height)
    );
    setPlayerVolume(nextVolume);
  };

  return (
    <Flex
      key={activeTrack ? 'active' : 'empty'}
      // Below lg the player has a row of its own (NavBar), sized by --nav-height.
      data-player-active={activeTrack ? '' : undefined}
      className={`relative content h-[50px] flex-1 ${
        activeTrack
          ? 'animate-in duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] fade-in max-lg:border-t max-lg:border-hairline motion-reduce:animate-none'
          : 'max-lg:hidden'
      }`}
    >
      {activeTrack && (
        <Flex
          className="
            playpause min-w-[44px] cursor-pointer items-center justify-center text-text-muted
            active:text-text-primary lg:w-[40px] lg:min-w-0
          "
          onClick={() => togglePlayPause()}
        >
          {!isPlaying ? (
            <PlayIcon
              size={20}
              className="fas fa fa-play fill-text-muted active:fill-text-primary"
            />
          ) : waiting ? (
            // Playing, no audio yet: a spinner (a click still pauses).
            <WaitingIcon className="size-5 text-text-muted" />
          ) : (
            <PauseIcon
              size={20}
              className="fas fa fa-pause fill-text-muted active:fill-text-primary"
            />
          )}
        </Flex>
      )}
      {activeTrack && (
        <div className="relative h-full flex-1">
          <Flex className="info h-full justify-center transition-all duration-[1s] ease-in-out">
            <div
              className="
              timing absolute top-1/2 left-[8px] translate-x-0 translate-y-[-50%] text-left
              text-[0.8em] text-text-muted
            "
            >
              <div
                className="-m-2 cursor-pointer p-2 max-lg:-m-3.5 max-lg:p-3.5"
                onClick={() => previous()}
              >
                <RewindIcon className="fill-text-muted" size={16} />
              </div>
              <Elapsed />
            </div>
            <Flex column className="justify-center pb-1">
              <div className="song-title relative top-1 text-center text-[1em] text-text-primary">
                {activeTrack.title}
              </div>

              <div className="flex items-center justify-center gap-1.5 text-[0.8em] text-text-muted">
                {/* Their own color: the player sits in .content, whose links are the accent. */}
                <Link href={showHref} className="band-title text-text-muted">
                  {artistName} – {removeLeadingZero(month)}/{removeLeadingZero(day)}/{year.slice(2)}
                </Link>
                {/* The playlist it's playing from: an icon that names it on hover and
                    opens it. The date still opens the show's browse view. */}
                {fromHref && (
                  <Tooltip content={`Playing from ${fromLabel}`} align="bottom" className="flex">
                    <Link
                      href={fromHref}
                      aria-label={`Playing from ${fromLabel}`}
                      className="
                        relative flex items-center text-text-muted after:absolute
                        after:-inset-2 after:content-[''] hover:text-text-primary
                      "
                    >
                      <ListMusicIcon className="size-3.5" aria-hidden />
                    </Link>
                  </Tooltip>
                )}
              </div>
            </Flex>
            <div
              className="
              timing duration absolute top-1/2 right-[8px] translate-x-0 translate-y-[-50%]
              text-right text-[0.8em] text-text-muted
            "
            >
              <div
                className="-m-2 cursor-pointer p-2 max-lg:-m-3.5 max-lg:p-3.5"
                onClick={() => next()}
              >
                <FastForwardIcon className="fill-text-muted" size={16} />
              </div>
              <Remaining fallback={activeTrack.duration} end={activeTrack.end} />
            </div>
          </Flex>
          <Progress
            fallback={activeTrack.duration}
            start={activeTrack.start}
            end={activeTrack.end}
          />
        </div>
      )}
      {activeTrack && (
        // Phones have volume buttons; the slider is too thin a target for a finger.
        <div className="volume-control max-lg:hidden">
          <div
            className="relative h-full w-[6px] cursor-pointer touch-none bg-hairline"
            onPointerDown={updateVolume}
          >
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 bg-text-muted"
              style={{
                height: `${volume * 100}%`,
              }}
            />
          </div>
        </div>
      )}
      {activeTrack && <QueueButton />}
    </Flex>
  );
}

const Player = () => (
  <Suspense fallback={<div className="lg:h-[50px]" />}>
    <PlayerInner />
  </Suspense>
);

export default Player;
