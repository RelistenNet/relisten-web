'use client';

import { trackHref, type TrackRoute } from './trackHref';
import { href } from '@timber-js/app/routes';
import { Fragment, type MouseEvent, type ReactNode } from 'react';
import { durationToHHMMSS, removeLeadingZero } from '@/lib/utils';

import { sourceQuery, sourceSearchParamsLoader } from '@/lib/searchParams/sourceSearchParam';
import type { SongsSet, SongsShow, SongsSource, SongsTrack } from '@/lib/showProjection';
import Column from '@/ui/base/Column';
import Row from '@/ui/base/Row';
import RowHeader from '@/ui/base/RowHeader';
import Tag from '@/ui/base/Tag';
import { activeTape, sortSources, type SortableSource } from '@/lib/sortSources';
import { useAdminTools } from '@/hooks/useAdminTools';
import { Link } from '@timber-js/app/client';
import ShowHeader from './ShowHeader';
import { recordingKind } from '@/lib/recordingNotes';

const getSetTime = (set: SongsSet): string =>
  durationToHHMMSS(
    set.tracks?.reduce((memo, next) => {
      return memo + (next?.duration ?? 0);
    }, 0)
  );

/** Which show a column is for, from the URL. */
export type ShowDateProps = {
  artistSlug?: string;
  year?: string;
  month?: string;
  day?: string;
};

export type Props = ShowDateProps & {
  show?: SongsShow;
  /** Which pages the track links go to (the site, or an embed). */
  trackRoute?: TrackRoute;
};

/** Web Audio load state of a track ('LOADED' means it can play gaplessly). */
type TrackLoadState = 'NONE' | 'LOADING' | 'LOADED' | 'ERROR';

/** What's playing, from the player (src/ui doesn't read the player itself). */
export type PlayingTrack = {
  trackId: string;
  sourceId: string;
  /** Load states by track id, for the playing tape. */
  statuses: Record<string, TrackLoadState>;
};

interface SourceData<S> {
  activeSourceId: string | undefined;
  displayDate: string | undefined;
  activeSourceObj: S | undefined;
  sourcesData: S[];
}

/** A column's tapes in display order, and the one `?source=` picks. Each column passes its own slimmed tapes. */
export const useSourceData = <S extends SortableSource>({
  year,
  month,
  day,
  show,
  source,
}: ShowDateProps & { show?: { sources: S[] }; source: string }): SourceData<S> => {
  const displayDate = year && month && day ? [year, month, day].join('-') : undefined;

  const sourcesData = sortSources(show?.sources ?? []);
  const activeSourceObj = activeTape(sourcesData, source);

  return {
    activeSourceId: activeSourceObj?.id,
    displayDate,
    activeSourceObj,
    sourcesData,
  };
};

const TrackList = ({
  playing,
  trackActions,
  headerActions,
  trackHrefFor,
  showHrefFor,
  onPlayTrack,
  ...props
}: Props & {
  playing?: PlayingTrack | null;
  /** Per-track controls beside the row (a "⋯" menu); src/ui doesn't know what they do. */
  trackActions?: (track: SongsTrack, source: SongsSource) => ReactNode;
  /**
   * The show's link (the heading, Share), in place of its show page: a
   * collection's show is itself, as its performer may have no page.
   */
  showHrefFor?: (source: SongsSource) => string;
  /** A track row's link, in place of its track page (a collection's show links back to itself). */
  trackHrefFor?: (track: SongsTrack, source: SongsSource) => string;
  /** The header's controls for the selected tape (play, queue, share its show page), likewise. */
  headerActions?: (source: SongsSource, showPageHref: string | undefined) => ReactNode;
  /**
   * A plain click on a track. The row still links to the track's page; call
   * `event.preventDefault()` to stay on this one.
   */
  onPlayTrack?: (
    event: MouseEvent<HTMLAnchorElement>,
    track: SongsTrack,
    source: SongsSource
  ) => void;
}) => {
  const [{ source: sourceId }] = sourceSearchParamsLoader.useQueryStates();
  const { activeSourceObj, displayDate, sourcesData } = useSourceData({
    ...props,
    source: sourceId,
  });
  // Both are full v4 ids (`source_…`, `track_…`).
  const isActiveSourcePlaying = !!playing && activeSourceObj?.id === playing.sourceId;
  const adminTools = useAdminTools();
  const { artistSlug, year, month, day } = props;
  const show = artistSlug && year && month && day ? { artistSlug, year, month, day } : null;
  // The show's own page, on this tape. Embeds stay on the show.
  const showPageHref =
    activeSourceObj && showHrefFor
      ? showHrefFor(activeSourceObj)
      : activeSourceObj && artistSlug && displayDate && (props.trackRoute ?? 'site') === 'site'
        ? href(
            '/artists/[artistSlug]/shows/[showDate]',
            { artistSlug, showDate: displayDate },
            sourceQuery(activeSourceObj.id)
          )
        : undefined;

  return (
    <Column
      heading={
        activeSourceObj ? (
          <ShowHeading
            label={`${removeLeadingZero(props.month)}/${removeLeadingZero(props.day)}/${props.year?.slice(2)}`}
            href={showPageHref}
          />
        ) : (
          'Songs'
        )
      }
    >
      {activeSourceObj && props.show && (
        <ShowHeader
          show={props.show}
          artistSlug={artistSlug}
          tape={activeSourceObj}
          tapeNumber={sourcesData.indexOf(activeSourceObj) + 1}
          tapeCount={sourcesData.length}
          linkVenue={(props.trackRoute ?? 'site') === 'site'}
          actions={headerActions?.(activeSourceObj, showPageHref)}
          // A collection's show has no page stacking its tapes; there, plain text below lg.
          sourcesHref={showPageHref && !showHrefFor ? `${showPageHref}#sources` : undefined}
          venueForAllArtists={!!showHrefFor}
          tapes={
            showHrefFor
              ? sourcesData.map((source) => ({
                  href: showHrefFor(source),
                  // "SBD · Charlie Miller · 2:45:39", as the tape strip reads.
                  label: [
                    recordingKind(source.recordingType, source) ?? '?',
                    source.taper || source.transferrer,
                    source.duration ? durationToHHMMSS(source.duration) : undefined,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  current: source.id === activeSourceObj.id,
                }))
              : undefined
          }
        />
      )}
      {activeSourceObj &&
        activeSourceObj.sets?.map((set, setIdx) => (
          <Fragment key={set.id}>
            {set.tracks?.map((track, trackIdx) => {
              const trackIsActive = isActiveSourcePlaying && track.id === playing.trackId;

              const loadState = isActiveSourcePlaying ? playing.statuses[track.id] : undefined;

              const actions = trackActions?.(track, activeSourceObj);
              return (
                <div key={track.id}>
                  {trackIdx === 0 && Number(activeSourceObj.sets?.length) > 1 && (
                    <RowHeader>
                      {set.name || `Set ${setIdx + 1}`} <div>{getSetTime(set)}</div>
                    </RowHeader>
                  )}
                  <div className="relative">
                    {adminTools && show && track.slug && (
                      <Link
                        href={href(
                          '/admin/clip/[artistSlug]/[year]/[month]/[day]/[songSlug]',
                          { ...show, songSlug: track.slug },
                          sourceQuery(activeSourceObj.id)
                        )}
                        prefetch={false}
                        title="Create clip"
                        className="
                          absolute top-1/2 right-10 z-10 -translate-y-1/2 rounded bg-surface px-1.5
                          py-0.5 text-xs hover:bg-surface-hover
                        "
                      >
                        {'✂'}
                      </Link>
                    )}
                    <Row
                      key={track.id}
                      href={
                        trackHrefFor
                          ? trackHrefFor(track, activeSourceObj)
                          : show && track.slug
                            ? trackHref(
                                props.trackRoute ?? 'site',
                                { ...show, songSlug: track.slug },
                                sourceQuery(activeSourceObj.id)
                              )
                            : undefined
                      }
                      active={trackIsActive}
                      onActivate={
                        onPlayTrack && ((event) => onPlayTrack(event, track, activeSourceObj))
                      }
                    >
                      <div>
                        <div>{track.title}</div>
                        {track.duration && (
                          <div className="text-xxs text-foreground-muted">
                            {durationToHHMMSS(track.duration)}
                          </div>
                        )}
                      </div>
                      <div className={actions ? 'shrink-0 pr-9 text-right' : 'shrink-0 text-right'}>
                        {loadState === 'LOADED' && <Tag variant="success">{'\u2713'} GAPLESS</Tag>}
                        {loadState === 'LOADING' && <Tag variant="warning">LOADING</Tag>}
                        {loadState === 'ERROR' && <Tag variant="error">ERROR</Tag>}
                      </div>
                    </Row>
                    {actions && (
                      <div className="absolute top-1/2 right-1 z-10 -translate-y-1/2">
                        {actions}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </Fragment>
        ))}
      {activeSourceObj && <RowHeader>FIN</RowHeader>}
      {activeSourceObj &&
        activeSourceObj.links &&
        activeSourceObj.links.map((link) => (
          <a href={link.url} target="_blank" key={link.url} rel="noreferrer">
            <Row>{link.label}</Row>
          </a>
        ))}
    </Column>
  );
};

/** The column's date heading, linking to the show's page when there is one. */
const ShowHeading = ({ label, href }: { label: string; href?: string }) =>
  href ? (
    <Link href={href} className="hover:underline">
      {label}
    </Link>
  ) : (
    label
  );

export default TrackList;
