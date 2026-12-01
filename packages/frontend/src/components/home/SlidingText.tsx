// Slow enough to read the text while it moves.
const SLIDE_PIXELS_PER_SECOND = 90;

/**
 * Text that never widens or wraps its container, so cards and rows keep one
 * height and width. One that doesn't fit fades out at the right edge, and while
 * an ancestor marked `group/slide` is hovered, focused or highlighted it slides left
 * until its end shows, then eases back.
 *
 * The span is a size container, so `100cqw` is the room available and `100%` in
 * a translate is the text's own width. A name that fits gets a positive
 * difference, which `min` turns into no movement.
 *
 * CSS can't turn a distance into a time, so the duration is set from the
 * measured overflow, which makes every name slide at the same speed: a fixed
 * time would send a long title across the page far faster than a short name
 * crosses a card. The way back needs no reading, so it takes half that time.
 */
export function SlidingText({ children }: { children: string }) {
  return (
    <span className="-my-1 block min-w-0 flex-1 py-1 [container-type:inline-size] overflow-hidden whitespace-nowrap [mask-image:linear-gradient(to_right,black_calc(100%-1rem),transparent)] group-hover/slide:[mask-image:none] group-focus-visible/slide:[mask-image:none] group-data-[highlighted]/slide:[mask-image:none]">
      <span
        ref={(inner) => {
          const outer = inner?.parentElement;
          if (!inner || !outer) return;
          const update = () => {
            const overflow = Math.max(0, inner.offsetWidth - outer.clientWidth);
            inner.style.setProperty(
              "--slide-duration",
              `${overflow / SLIDE_PIXELS_PER_SECOND}s`,
            );
          };
          // The room changes with the window and while a menu settles to its
          // width, so it is measured again whenever either box resizes.
          const observer = new ResizeObserver(update);
          observer.observe(inner);
          observer.observe(outer);
          return () => observer.disconnect();
        }}
        className="inline-block transition-transform ease-in-out [transition-duration:calc(var(--slide-duration)*0.5)] group-hover/slide:[transition-duration:var(--slide-duration)] group-hover/slide:[translate:min(0rem,calc(100cqw_-_100%))] group-focus-visible/slide:[transition-duration:var(--slide-duration)] group-focus-visible/slide:[translate:min(0rem,calc(100cqw_-_100%))] group-data-[highlighted]/slide:[transition-duration:var(--slide-duration)] group-data-[highlighted]/slide:[translate:min(0rem,calc(100cqw_-_100%))]"
      >
        {children}
      </span>
    </span>
  );
}
