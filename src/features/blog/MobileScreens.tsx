interface Screen {
  src: string;
  alt: string;
  width: number;
  height: number;
  caption: string;
}

export default function MobileScreens({ screens }: { screens: Screen[] }) {
  return (
    <div className="my-8 flex justify-center gap-3 sm:gap-6">
      {screens.map(({ caption, ...screen }) => (
        <figure key={screen.src} className="max-w-64 min-w-0 flex-1 text-center only:max-w-full">
          <a href={screen.src} className="inline-block max-w-full align-top">
            <img {...screen} loading="lazy" className="rounded-xl" />
          </a>
          <figcaption className="mt-3 text-sm text-balance text-foreground/70">
            {caption}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
