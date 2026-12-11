"use client";

import { useEffect, useRef, type RefObject } from "react";

type Options = {
  enabled?: boolean;
  /** 스크롤 위치를 이 값(px)까지만 전달한다. 이 범위를 넘으면 값이 더 커지지 않는다. */
  distance: number;
  /** rAF마다 한 번, 0~distance 로 제한한 scrollTop 을 받는다. 변화가 0.25px 미만이면 호출하지 않는다. */
  onProgress: (scrollY: number) => void;
};

/**
 * 스크롤 컨테이너의 scrollTop 을 rAF 로 묶어 콜백에 전달한다. React 리렌더가 없다.
 *
 * 값을 CSS 변수로 쓰지 않고 콜백에서 필요한 요소의 style 을 직접 바꾸게 한 이유:
 * 사용자 정의 속성은 상속되므로 변수가 바뀌면 그 아래 모든 노드(숫자 애니메이션 라이브러리가 만드는
 * 자식 노드 포함)의 스타일이 매 프레임 재계산된다.
 */
export function useScrollProgress(
  containerRef: RefObject<HTMLElement | null>,
  { enabled = true, distance, onProgress }: Options,
) {
  const onProgressRef = useRef(onProgress);
  useEffect(() => {
    onProgressRef.current = onProgress;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    if (!enabled) {
      onProgressRef.current(0);
      return undefined;
    }

    let frame = 0;
    let last = -1;

    const update = () => {
      frame = 0;
      const next = Math.min(distance, Math.max(0, container.scrollTop));
      if (Math.abs(next - last) < 0.25) return;
      last = next;
      onProgressRef.current(next);
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    container.scrollTop = 0;
    last = 0;
    onProgressRef.current(0);
    container.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      container.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [containerRef, enabled, distance]);
}
